"use strict";

function parseYouTubeLink(text) {
  let link;
  try {
    link = new URL(text.trim());
  } catch {
    return null;
  }

  if (!["http:", "https:"].includes(link.protocol) || link.username || link.password || link.port) {
    return null;
  }

  const hosts = new Set([
    "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
    "www.youtube-nocookie.com", "youtu.be",
  ]);
  if (!hosts.has(link.hostname)) return null;

  const [, route, routeId] = link.pathname.split("/");
  let id;
  if (link.hostname === "youtu.be") id = route;
  else if (route === "watch") id = link.searchParams.get("v");
  else if (["shorts", "live", "embed"].includes(route)) id = routeId;

  const list = link.searchParams.get("list");
  const validVideo = /^[\w-]{11}$/.test(id ?? "");
  const validList = /^[\w-]{10,100}$/.test(list ?? "");
  if (!validVideo && !(validList && ["playlist", "watch", "embed"].includes(route))) return null;

  const embed = new URL(validVideo ? `/embed/${id}` : "/embed/videoseries", "https://www.youtube-nocookie.com");
  const external = new URL(validVideo ? "/watch" : "/playlist", "https://www.youtube.com");
  if (validVideo) external.searchParams.set("v", id);
  if (validList) {
    embed.searchParams.set("list", list);
    external.searchParams.set("list", list);
  }
  return { embed: embed.href, external: external.href };
}

let youtubeApiRequest;

function loadYouTubeApi() {
  if (typeof window.YT?.Player === "function") return Promise.resolve(window.YT);
  if (!youtubeApiRequest) {
    youtubeApiRequest = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const previousCallback = window.onYouTubeIframeAPIReady;
      const wait = setTimeout(fail, 12_000);

      function cleanup() {
        clearTimeout(wait);
        if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previousCallback;
      }

      function ready() {
        cleanup();
        resolve(window.YT);
        previousCallback?.();
      }

      function fail() {
        cleanup();
        script.remove();
        reject(new Error("YouTube ses denetimi yüklenemedi."));
      }

      window.onYouTubeIframeAPIReady = ready;
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.addEventListener("error", fail, { once: true });
      document.head.append(script);
    }).catch((error) => {
      youtubeApiRequest = undefined;
      throw error;
    });
  }
  return youtubeApiRequest;
}

function makeYouTubeFrame(urls, title, scene = false) {
  const embed = new URL(urls.embed);
  embed.searchParams.set("enablejsapi", "1");
  embed.searchParams.set("hl", document.documentElement.lang);
  if (location.origin !== "null") embed.searchParams.set("origin", location.origin);
  if (scene) {
    embed.searchParams.set("loop", "1");
    if (!embed.searchParams.has("list")) embed.searchParams.set("playlist", embed.pathname.split("/").at(-1));
  }
  const iframe = document.createElement("iframe");
  localize(iframe, title, undefined, "title");
  iframe.src = embed.href;
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  iframe.allowFullscreen = true;
  return iframe;
}

function updateSoundIcon(button, icon, label) {
  button.querySelector(".icon").textContent = icon;
  localize(button, label, undefined, "aria-label");
}

function setupYouTube(state, save, pauseLocalAudio) {
  const panel = byId("youtube-panel");
  const frame = byId("youtube-frame");
  const linkInput = byId("youtube-link");
  const status = byId("youtube-status");
  const volume = byId("youtube-volume");
  const output = byId("youtube-volume-value");
  const mute = byId("youtube-mute");
  let player;
  let ready = false;
  let connectionTimer;
  let lastVolume = state.youtubeVolume || 55;

  function setStatus(message = "") {
    localize(status, message);
    status.hidden = !message;
  }

  function displayVolume() {
    const muted = state.youtubeMuted || state.youtubeVolume === 0;
    const value = String(state.youtubeVolume);
    if (volume.value !== value) volume.value = value;
    output.textContent = new Intl.NumberFormat(languageLocale(), { style: "percent" }).format(muted ? 0 : Number(value) / 100);
    updateSoundIcon(mute, muted ? "volume_off" : "volume_up", muted ? "YouTube sesini aç" : "YouTube sesini kapat");
    mute.setAttribute("aria-pressed", String(muted));
    volume.disabled = !ready;
    mute.disabled = !ready;
  }

  function applyVolume() {
    if (!ready) return;
    player.setVolume(state.youtubeVolume);
    if (state.youtubeMuted || state.youtubeVolume === 0) player.mute();
    else player.unMute();
  }

  function close() {
    clearTimeout(connectionTimer);
    const previousPlayer = player;
    player = undefined;
    ready = false;
    previousPlayer?.destroy();
    frame.replaceChildren();
    panel.hidden = true;
    setStatus();
  }

  function unavailable(iframe, message) {
    if (frame.firstElementChild !== iframe) return;
    clearTimeout(connectionTimer);
    ready = false;
    displayVolume();
    setStatus(message);
  }

  async function connect(iframe) {
    const waiting = "YouTube ses denetimi bağlanıyor…";
    const fallback = "Ses denetimi bağlanamadı. Videonun kendi ses ayarını kullanabilirsin.";
    setStatus(waiting);
    connectionTimer = setTimeout(() => unavailable(iframe, fallback), 12_000);
    try {
      const api = await loadYouTubeApi();
      if (frame.firstElementChild !== iframe) return;
      player = new api.Player(iframe, {
        events: {
          onReady(event) {
            if (frame.firstElementChild !== iframe) return;
            player = event.target;
            ready = true;
            clearTimeout(connectionTimer);
            applyVolume();
            displayVolume();
            setStatus();
          },
          onError() {
            unavailable(iframe, "Video burada oynatılamıyor. YouTube’da açabilirsin.");
          },
        },
      });
    } catch {
      unavailable(iframe, fallback);
    }
  }

  function openLink() {
    const urls = parseYouTubeLink(linkInput.value);
    if (!urls) {
      setStatus("Geçerli bir YouTube video veya liste bağlantısı gir.");
      return;
    }

    close();
    pauseLocalAudio();
    const iframe = makeYouTubeFrame(urls, "YouTube oynatıcı");
    iframe.id = "youtube-video-player";
    frame.append(iframe);
    byId("youtube-external").href = urls.external;
    panel.hidden = false;
    displayVolume();
    connect(iframe);
  }

  byId("youtube-form").addEventListener("submit", (event) => {
    event.preventDefault();
    openLink();
  });

  for (const button of document.querySelectorAll("[data-youtube-video]")) {
    button.addEventListener("click", () => {
      linkInput.value = `https://www.youtube.com/watch?v=${button.dataset.youtubeVideo}`;
      openLink();
      const list = button.closest("details");
      list.open = false;
      list.querySelector("summary").focus();
    });
  }

  volume.addEventListener("input", () => {
    state.youtubeVolume = Number(volume.value);
    if (state.youtubeVolume > 0) {
      lastVolume = state.youtubeVolume;
      state.youtubeMuted = false;
    }
    applyVolume();
    displayVolume();
  });
  volume.addEventListener("change", save);
  document.addEventListener(languageChange, displayVolume);

  mute.addEventListener("click", () => {
    if (state.youtubeVolume === 0) {
      state.youtubeVolume = lastVolume;
      state.youtubeMuted = false;
    } else {
      state.youtubeMuted = !state.youtubeMuted;
    }
    applyVolume();
    displayVolume();
    save();
  });

  byId("youtube-close").addEventListener("click", () => {
    close();
    linkInput.focus();
  });

  return close;
}

function parseSpotifyLink(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  let match = text.match(/^spotify:(playlist|album|track):([A-Za-z0-9]{22})$/);
  if (!match) {
    let url;
    try {
      url = new URL(text);
    } catch {
      return null;
    }
    if (!["http:", "https:"].includes(url.protocol) || url.hostname !== "open.spotify.com"
      || url.username || url.password || url.port) return null;
    match = url.pathname.match(/^(?:\/intl-[a-z]{2}(?:-[a-z]{2})?)?(?:\/embed)?\/(playlist|album|track)\/([A-Za-z0-9]{22})\/?$/i);
  }
  if (!match) return null;

  const path = `${match[1].toLowerCase()}/${match[2]}`;
  return {
    embed: `https://open.spotify.com/embed/${path}`,
    external: `https://open.spotify.com/${path}`,
  };
}

function setupSpotify(state, save) {
  const panel = byId("spotify-widget");
  const frame = byId("spotify-frame");
  const linkInput = byId("spotify-link");
  const status = byId("spotify-status");
  const presets = [...document.querySelectorAll("[data-spotify-list]")];
  const playlistLink = (id) => `https://open.spotify.com/playlist/${id}`;

  function highlight(activeLink) {
    for (const preset of presets) {
      preset.setAttribute("aria-pressed", String(playlistLink(preset.dataset.spotifyList) === activeLink));
    }
  }

  function close() {
    frame.replaceChildren();
    panel.hidden = true;
    status.hidden = true;
    highlight("");
  }

  function openLink() {
    const urls = parseSpotifyLink(linkInput.value);
    if (!urls) {
      localize(status, "Geçerli bir Spotify liste, albüm veya şarkı bağlantısı gir.");
      status.hidden = false;
      return;
    }
    status.hidden = true;
    linkInput.value = urls.external;
    if (frame.firstElementChild?.getAttribute("src") === urls.embed) return;

    const player = document.createElement("iframe");
    localize(player, "Spotify oynatıcı", undefined, "title");
    player.src = urls.embed;
    player.width = "100%";
    player.height = "352";
    player.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
    player.allowFullscreen = true;
    frame.replaceChildren(player);
    byId("spotify-external").href = urls.external;
    panel.hidden = false;
    highlight(urls.external);
    state.spotifyLink = urls.external;
    save();
  }

  linkInput.value = state.spotifyLink;
  byId("spotify-form").addEventListener("submit", (event) => {
    event.preventDefault();
    openLink();
  });
  for (const preset of presets) {
    preset.addEventListener("click", () => {
      linkInput.value = playlistLink(preset.dataset.spotifyList);
      openLink();
    });
  }
  byId("spotify-close").addEventListener("click", () => {
    close();
    linkInput.focus();
  });

  return close;
}

function setupNoiseSounds() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const status = byId("noise-status");
  const recordings = new Map();
  const stopAll = [];
  let context;

  function recording(name) {
    if (!recordings.has(name)) {
      recordings.set(name, fetch(`assets/${name}-loop.wav`)
        .then((response) => {
          if (!response.ok) throw new Error("Gürültü dosyası açılamadı.");
          return response.arrayBuffer();
        })
        .then((data) => context.decodeAudioData(data))
        .catch((error) => {
          recordings.delete(name);
          throw error;
        }));
    }
    return recordings.get(name);
  }

  for (const button of document.querySelectorAll(".noise-button")) {
    let requested = false;
    let version = 0;
    let current;

    function stopNoise() {
      if (!current) return;
      const { source, gain } = current;
      current = undefined;
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, .018);
      source.stop(now + .10);
    }

    stopAll.push(() => {
      requested = false;
      version += 1;
      button.setAttribute("aria-pressed", "false");
      stopNoise();
    });

    button.addEventListener("click", async () => {
      const run = ++version;
      requested = !requested;
      status.hidden = true;
      button.setAttribute("aria-pressed", String(requested));
      if (!requested) {
        stopNoise();
        return;
      }

      try {
        context ??= new AudioContext();
        const [, buffer] = await Promise.all([context.resume(), recording(button.dataset.noise)]);
        if (run !== version) return;

        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        gain.connect(context.destination);
        const now = context.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(.48, now + .065);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        source.start();
        current = { source, gain };
      } catch {
        if (run !== version) return;
        requested = false;
        button.setAttribute("aria-pressed", "false");
        localize(status, "Gürültü sesi açılamadı.");
        status.hidden = false;
      }
    });
  }
  return () => stopAll.forEach((stop) => stop());
}

function setupSound(state, save) {
  const audio = byId("audio");
  const closeYouTube = setupYouTube(state, save, () => {
    if (!audio.paused) audio.pause();
  });
  const closeSpotify = setupSpotify(state, save);
  const stopNoise = setupNoiseSounds();
  const sources = [...document.querySelectorAll("[data-music-source]")];

  function stopMusic() {
    if (!audio.paused) audio.pause();
    closeYouTube();
    closeSpotify();
  }

  function displaySource() {
    for (const button of sources) {
      const current = button.dataset.musicSource === state.musicSource;
      button.setAttribute("aria-pressed", String(current));
      byId(button.getAttribute("aria-controls")).hidden = !current;
    }
  }

  function selectSource(source) {
    if (source === state.musicSource) return;
    stopMusic();
    state.musicSource = source;
    displaySource();
    save();
  }

  for (const button of sources) {
    button.addEventListener("click", () => selectSource(button.dataset.musicSource));
  }
  displaySource();

  const storm = byId("storm-audio");
  const stormButton = byId("storm-sound");
  const noiseStatus = byId("noise-status");
  storm.volume = .46;
  for (const type of ["play", "pause"]) {
    storm.addEventListener(type, () => stormButton.setAttribute("aria-pressed", String(!storm.paused)));
  }
  stormButton.addEventListener("click", async () => {
    noiseStatus.hidden = true;
    if (!storm.paused) {
      storm.pause();
      return;
    }
    try {
      await storm.play();
    } catch (error) {
      if (error.name === "AbortError") return;
      localize(noiseStatus, "Fırtına sesi açılamadı.");
      noiseStatus.hidden = false;
    }
  });

  const trackSelect = byId("track-select");
  const volume = byId("audio-volume");
  const audioStatus = byId("audio-status");
  const fileInput = byId("local-file");
  const fileOption = byId("local-file-option");
  let fileUrl;
  let playAttempt = 0;

  function renderAudio() {
    updateSoundIcon(byId("audio-play"), audio.paused ? "play_arrow" : "pause", audio.paused ? "Sesi oynat" : "Sesi duraklat");
    const isQuiet = audio.muted || audio.volume === 0;
    updateSoundIcon(byId("audio-mute"), isQuiet ? "volume_off" : "volume_up", isQuiet ? "Sesi aç" : "Sesi kapat");
  }

  async function playAudio() {
    const attempt = ++playAttempt;
    audioStatus.hidden = true;
    try {
      await audio.play();
    } catch (error) {
      if (attempt === playAttempt && error.name !== "AbortError") {
        localize(audioStatus, "Ses açılamadı. Yeniden oynatmayı dene.");
        audioStatus.hidden = false;
      }
    }
  }

  byId("audio-play").addEventListener("click", () => {
    if (audio.paused) {
      playAudio();
    } else {
      audio.pause();
    }
  });

  function selectTrack(track, start = false) {
    const shouldPlay = start || !audio.paused;
    const url = track === "file" ? fileUrl : `assets/${track}.mp3`;
    if (!url) return;
    if (audio.getAttribute("src") !== url) {
      trackSelect.value = track;
      audioStatus.hidden = true;
      audio.src = url;
      if (track !== "file") {
        state.track = track;
        save();
      }
    }
    if (shouldPlay) playAudio();
  }

  trackSelect.addEventListener("change", () => selectTrack(trackSelect.value));
  byId("choose-local-file").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|m4a|aac|wav|ogg|opus|flac|webm)$/i.test(file.name)) {
      localize(audioStatus, "Bir ses dosyası seç.");
      audioStatus.hidden = false;
      return;
    }
    const previousUrl = fileUrl;
    fileUrl = URL.createObjectURL(file);
    fileOption.removeAttribute("data-i18n");
    fileOption.textContent = file.name;
    fileOption.hidden = false;
    fileOption.disabled = false;
    selectTrack("file", true);
    if (previousUrl) URL.revokeObjectURL(previousUrl);
  });

  volume.addEventListener("input", () => {
    state.volume = Number(volume.value) / 100;
    state.muted = false;
    audio.volume = state.volume;
    audio.muted = false;
    renderAudio();
  });
  volume.addEventListener("change", save);

  byId("audio-mute").addEventListener("click", () => {
    if (audio.volume === 0) {
      audio.volume = 0.55;
      audio.muted = false;
    } else {
      audio.muted = !audio.muted;
    }
    state.volume = audio.volume;
    state.muted = audio.muted;
    volume.value = Math.round(state.volume * 100);
    save();
  });

  for (const type of ["play", "pause", "volumechange"]) {
    audio.addEventListener(type, renderAudio);
  }

  audio.addEventListener("error", () => {
    localize(audioStatus, "Ses dosyası yüklenemedi.");
    audioStatus.hidden = false;
  });

  audio.src = `assets/${state.track}.mp3`;
  audio.volume = state.volume;
  audio.muted = state.muted;
  volume.value = Math.round(state.volume * 100);
  trackSelect.value = state.track;
  renderAudio();
  return {
    playSceneMusic(track) {
      selectSource("local");
      selectTrack(track, true);
    },
    stopMusic,
    stopAmbient() {
      stopNoise();
      if (!storm.paused) storm.pause();
    },
  };
}

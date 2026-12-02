"use strict";

function createBackdropPlayer(videos, onUnavailable) {
  const overlapSeconds = 0.72;
  const transitionMilliseconds = 420;
  let revision = 0;
  let clip;
  let active;
  let swapping = false;
  let cleanup;

  function resetVideo(video) {
    video.classList.remove("video-front", "video-visible");
    video.hidden = true;
    if (video.hasAttribute("src")) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
  }

  function prepare(video) {
    video.preload = "auto";
    video.muted = true;
    video.src = clip;
    video.hidden = false;
  }

  async function swap(current) {
    if (current !== active || swapping || !Number.isFinite(current.duration)
      || current.duration - current.currentTime > overlapSeconds) return;

    const next = videos.find((video) => video !== current);
    if (!next || next.error) return;
    const run = revision;
    swapping = true;

    try {
      await next.play();
      if (run !== revision) return;
    } catch {
      if (run === revision) swapping = false;
      return;
    }

    current.classList.remove("video-front");
    next.classList.add("video-front", "video-visible");
    active = next;
    cleanup = setTimeout(() => {
      current.classList.remove("video-visible");
      current.pause();
      current.currentTime = 0;
      swapping = false;
    }, transitionMilliseconds);
  }

  for (const video of videos) {
    video.addEventListener("timeupdate", () => swap(video));
  }

  return async (nextClip) => {
    if (clip === nextClip) return;
    clip = nextClip;
    const run = ++revision;
    clearTimeout(cleanup);
    active = undefined;
    swapping = false;
    videos.forEach(resetVideo);
    if (!clip) return;

    const [first, next] = videos;
    prepare(first);
    try {
      await first.play();
      if (run !== revision) return;
    } catch {
      if (run === revision) {
        clip = null;
        resetVideo(first);
        onUnavailable();
      }
      return;
    }

    first.classList.add("video-front", "video-visible");
    active = first;
    prepare(next);
  };
}


function createYouTubeScenePlayer() {
  const container = byId("youtube-scene");
  const frame = byId("youtube-scene-frame");
  const status = byId("youtube-scene-playback-status");
  let activeLink;
  let player;

  return async (urls) => {
    if (activeLink === urls?.external && status.hidden) return;
    activeLink = urls?.external;
    player?.destroy();
    player = undefined;
    frame.replaceChildren();
    container.hidden = !urls;
    status.hidden = true;
    if (!urls) return;

    const iframe = makeYouTubeFrame(urls, "YouTube odak videosu", true);
    iframe.id = "youtube-environment-player";
    frame.append(iframe);
    byId("youtube-scene-external").href = urls.external;
    try {
      const api = await loadYouTubeApi();
      if (frame.firstElementChild !== iframe) return;
      player = new api.Player(iframe, {
        events: {
          onError() {
            if (frame.firstElementChild !== iframe) return;
            localize(status, "Video burada oynatılamıyor. YouTube’da açabilirsin.");
            status.hidden = false;
          },
        },
      });
    } catch {
      // The embedded player's own controls remain available.
    }
  };
}

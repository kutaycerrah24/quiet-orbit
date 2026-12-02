"use strict";

const minuteLimits = { focus: 180, break: 60 };
const alarmFiles = {
  gong: "assets/alarm.mp3",
  can: "assets/alarm-can.mp3",
  saat: "assets/alarm-saat.mp3",
  bip: "assets/alarm-bip.mp3",
};

function validMinutes(value, mode, fallback) {
  const minutes = Number(value);
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= minuteLimits[mode]
    ? minutes : fallback;
}

function readTimer(saved) {
  const mode = saved?.mode === "break" ? "break" : "focus";
  const minutes = {
    focus: validMinutes(saved?.minutes?.focus ?? saved?.duration, "focus", 25),
    break: validMinutes(saved?.minutes?.break, "break", 5),
  };
  const totalSeconds = minutes[mode] * 60;
  const remaining = Number.isFinite(saved?.remaining)
    ? Math.max(0, Math.min(totalSeconds, saved.remaining)) : totalSeconds;
  const endsAt = Number.isFinite(saved?.endsAt) ? saved.endsAt : null;
  const runId = typeof saved?.runId === "string" && saved.runId
    ? saved.runId : endsAt === null ? null : `legacy-${mode}-${endsAt}`;
  return { mode, minutes, remaining, endsAt, runId, finished: endsAt === null && remaining === 0 };
}

function createTimerAlarm(audio) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  let context;
  const recordings = new Map();
  let source;
  let scheduledFor;
  let revision = 0;

  function cancel() {
    revision += 1;
    scheduledFor = undefined;
    if (source) {
      source.stop();
      source = undefined;
    }
  }

  async function schedule(deadline) {
    cancel();
    if (!AudioContext) return;
    const run = revision;
    try {
      context ??= new AudioContext();
      const resumed = context.resume();
      const url = audio.src;
      let recording = recordings.get(url);
      if (!recording) {
        recording = fetch(url)
          .then((response) => {
            if (!response.ok) throw new Error("Alarm dosyası açılamadı.");
            return response.arrayBuffer();
          })
          .then((data) => context.decodeAudioData(data))
          .catch((error) => {
            recordings.delete(url);
            throw error;
          });
        recordings.set(url, recording);
      }
      const [, buffer] = await Promise.all([resumed, recording]);
      const delay = (deadline - Date.now()) / 1000;
      if (run !== revision || delay <= 0) return;

      const bell = context.createBufferSource();
      bell.buffer = buffer;
      bell.connect(context.destination);
      bell.onended = () => {
        if (source === bell) source = undefined;
      };
      bell.start(context.currentTime + delay);
      source = bell;
      scheduledFor = deadline;
    } catch {
      // The audio element can still be tried when the timer reaches zero.
    }
  }

  function preview() {
    audio.currentTime = 0;
    return audio.play();
  }

  function finish(deadline) {
    if (scheduledFor === deadline && context?.state === "running") return;
    cancel();
    preview().catch(() => {});
  }

  return { cancel, schedule, preview, finish };
}

function setupTimer(state, save, completionMessage, recordSession) {
  const timer = state.timer;
  const labels = {
    focus: { name: "Odak seansı", complete: "Odak tamamlandı", next: "Molayı başlat" },
    break: { name: "Mola", complete: "Mola tamamlandı", next: "Odağa dön" },
  };
  const time = byId("timer-time");
  const ring = byId("timer-ring");
  const phase = byId("timer-phase");
  const completion = byId("session-completion");
  const play = byId("timer-play");
  const action = byId("timer-action");
  const status = byId("timer-status");
  const modes = [...document.querySelectorAll(".timer-mode[data-mode]")];
  const fields = { focus: byId("focus-minutes"), break: byId("break-minutes") };
  const alarmSelect = byId("alarm-sound");
  const alarmAudio = byId("timer-alarm");
  const alarm = createTimerAlarm(alarmAudio);
  alarmSelect.value = state.alarm;
  alarmAudio.src = alarmFiles[state.alarm];
  let ticker;

  function remainingTime() {
    if (timer.endsAt === null) return timer.remaining;
    return Math.max(0, (timer.endsAt - Date.now()) / 1000);
  }

  function render(playMissedAlarm = true) {
    const remaining = remainingTime();
    if (remaining === 0 && timer.endsAt !== null) {
      const deadline = timer.endsAt;
      timer.endsAt = null;
      timer.remaining = 0;
      timer.finished = true;
      clearInterval(ticker);
      recordSession({
        id: timer.runId,
        mode: timer.mode,
        seconds: timer.minutes[timer.mode] * 60,
        endedAt: deadline,
      });
      save();
      if (playMissedAlarm) alarm.finish(deadline);
    }

    const seconds = Math.ceil(remaining);
    const formatted = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    if (time.textContent !== formatted) time.textContent = formatted;

    const total = timer.minutes[timer.mode] * 60;
    const progress = Math.max(0, Math.min(1, 1 - remaining / total));
    ring.style.setProperty("--progress", `${progress * 360}deg`);
    ring.dataset.finished = String(timer.finished);
    phase.textContent = translate(timer.finished ? labels[timer.mode].complete : labels[timer.mode].name);

    const running = timer.endsAt !== null;
    play.querySelector(".icon").textContent = running ? "pause" : "play_arrow";
    action.textContent = translate(running ? "Duraklat" : timer.finished ? labels[timer.mode].next : "Başla");
    for (const button of modes) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === timer.mode));
    }
    for (const [mode, input] of Object.entries(fields)) {
      input.disabled = running && mode === timer.mode;
    }

    const message = timer.finished ? completionMessage(timer.mode) : "";
    if (completion.textContent !== message) completion.textContent = message;
    completion.hidden = message === "";
  }

  function reset() {
    clearInterval(ticker);
    alarm.cancel();
    timer.endsAt = null;
    timer.remaining = timer.minutes[timer.mode] * 60;
    timer.runId = null;
    timer.finished = false;
  }

  function begin() {
    timer.runId ??= makeId();
    timer.endsAt = Date.now() + timer.remaining * 1000;
    alarm.schedule(timer.endsAt);
    ticker = setInterval(render, 150);
  }

  for (const button of modes) {
    button.addEventListener("click", () => {
      if (button.dataset.mode === timer.mode) return;
      timer.mode = button.dataset.mode;
      reset();
      save();
      render();
    });
  }

  for (const [mode, input] of Object.entries(fields)) {
    input.value = timer.minutes[mode];
    input.addEventListener("change", () => {
      const minutes = validMinutes(input.value, mode, timer.minutes[mode]);
      input.value = minutes;
      if (minutes === timer.minutes[mode] || (mode === timer.mode && timer.endsAt !== null)) return;
      timer.minutes[mode] = minutes;
      if (mode === timer.mode && timer.endsAt === null && !timer.finished) reset();
      save();
      render();
    });
  }

  play.addEventListener("click", () => {
    render();
    if (timer.finished) {
      timer.mode = timer.mode === "focus" ? "break" : "focus";
      reset();
      begin();
    } else if (timer.endsAt !== null) {
      timer.remaining = remainingTime();
      timer.endsAt = null;
      alarm.cancel();
      clearInterval(ticker);
    } else {
      begin();
    }
    save();
    render();
  });

  byId("timer-reset").addEventListener("click", () => {
    reset();
    save();
    render();
  });

  alarmSelect.addEventListener("change", () => {
    if (!Object.hasOwn(alarmFiles, alarmSelect.value)) return;
    state.alarm = alarmSelect.value;
    status.hidden = true;
    alarmAudio.pause();
    alarmAudio.src = alarmFiles[state.alarm];
    if (timer.endsAt !== null) alarm.schedule(timer.endsAt);
    save();
  });

  byId("test-alarm").addEventListener("click", async () => {
    status.hidden = true;
    try {
      await alarm.preview();
    } catch {
      localize(status, "Alarm sesi açılamadı.");
      status.hidden = false;
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) render();
  });
  document.addEventListener(languageChange, () => render());
  render(false);
  if (timer.endsAt !== null) ticker = setInterval(render, 150);
}

"use strict";

const byId = (id) => document.getElementById(id);
const storageKey = "mola-masasi-v1";

const scenes = {
  kafe: { category: "calisma", title: "Kafe Köşesi", location: "Sıcak bir masa" },
  oda: { category: "calisma", title: "Pencere Kenarı", location: "Dağ evinde bir masa" },
  tren: { category: "calisma", title: "Tren Yolculuğu", location: "Pencere koltuğu", video: "tren-dongu.mp4" },
  kar: { category: "calisma", title: "Karlı Pencere", location: "Karla örtülü manzara" },
  saganak: { category: "calisma", title: "Sağanak", location: "Geceye düşen yağmur", video: "saganak-dongu.mp4" },
  kulube: {
    category: "calisma", title: "Küp Kulübe", location: "Göl kenarında akşam",
    video: "kulube-dongu.mp4", music: "kulube-piyano",
  },
  "gece-sokagi": { category: "gece", title: "Gece Sokağı", location: "Sokak lambalarının altında" },
  "gece-surusu": { category: "gece", title: "Gece Sürüşü", location: "Arabanın camından", video: "gece-surusu-dongu.mp4" },
  ay: { category: "uzay", title: "Ay", location: "Ay’ın Dünya’ya bakan yüzü" },
  saturn: { category: "uzay", title: "Satürn", location: "Cassini’nin gördüğü halkalar" },
  dunya: { category: "uzay", title: "Dünya", location: "Gece ışıkları" },
};
const sceneButtons = [...document.querySelectorAll(".scene-button")];
const categoryButtons = [...document.querySelectorAll("[data-scene-category]")];
const workspaceButtons = [...document.querySelectorAll("[data-workspace-mode]")];
const tracks = ["piyano", "caz", "gitar", "ambient", "lofi", "yagmur", "kulube-piyano"];

function initialScene(saved) {
  const name = Object.hasOwn(scenes, saved.scene) ? saved.scene : "kafe";
  if (!["kafe", "oda", "tren"].includes(name)) return name;
  if (saved.season === "kis" || saved.weather === "snow") return "kar";
  if (saved.weather === "rain" || saved.weather === "storm") return "saganak";
  return name;
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
}

function blankNote() {
  return { id: makeId(), title: "", body: "" };
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? {};
  } catch {
    return {};
  }
}

const saved = load();
const savedVideo = parseYouTubeLink(saved.youtubeSceneLink);
const state = {
  scene: initialScene(saved),
  workspaceMode: saved.workspaceMode === "youtube" || (saved.scene === "youtube" && savedVideo)
    ? "youtube" : "local",
  widgets: readWidgetLayout(saved.widgets),
  track: tracks.includes(saved.track) ? saved.track : "piyano",
  alarm: Object.hasOwn(alarmFiles, saved.alarm) ? saved.alarm : "gong",
  reminder: typeof saved.reminder === "string" ? saved.reminder.slice(0, 160) : "",
  volume: Number.isFinite(saved.volume) ? Math.min(1, Math.max(0, saved.volume)) : 0.55,
  muted: saved.muted === true,
  youtubeVolume: Number.isFinite(saved.youtubeVolume)
    ? Math.max(0, Math.min(100, Math.round(saved.youtubeVolume))) : 55,
  musicSource: ["local", "spotify", "youtube"].includes(saved.musicSource) ? saved.musicSource : "local",
  spotifyLink: parseSpotifyLink(saved.spotifyLink)?.external ?? "",
  youtubeSceneLink: savedVideo?.external ?? "",
  youtubeMuted: saved.youtubeMuted === true,
  notes: Array.isArray(saved.notes) ? saved.notes : [],
  activeNote: saved.activeNote,
  tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
  timer: readTimer(saved.timer),
};

let storageWorks = true;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    storageWorks = true;
  } catch {
    storageWorks = false;
  }
  showSaveStatus();
}

function showSaveStatus() {
  const hint = byId("save-hint");
  hint.querySelector(".icon").hidden = !storageWorks;
  localize(byId("save-text"), storageWorks ? "Bu tarayıcıya kaydedildi" : "Tarayıcıya kaydedilemedi");
}

let hideToast;
let undoLast;

function notify(message, undo) {
  const toast = byId("toast");
  localize(byId("announcement"), message);
  localize(byId("toast-text"), message);
  byId("undo").hidden = !undo;
  undoLast = undo;
  toast.hidden = false;
  clearTimeout(hideToast);
  if (!undo) {
    hideToast = setTimeout(() => { toast.hidden = true; }, 4500);
  }
}

byId("undo").addEventListener("click", () => {
  undoLast?.();
  notify("Geri alındı.");
});

const sceneBackdrop = byId("scene-image");
const showYouTubeScene = createYouTubeScenePlayer();
const sceneStatus = byId("scene-status");
const startBackdrop = createBackdropPlayer([...document.querySelectorAll(".scene-video")], () => {
  localize(sceneStatus, "Video yüklenemedi. Ortamın fotoğrafı gösteriliyor.");
  sceneStatus.hidden = false;
});

const sceneMedia = byId("scene-media");
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
let panFrame;
let panX = 0;
let panY = 0;

function applyPan() {
  sceneMedia.style.setProperty("--pan-x", `${panX}px`);
  sceneMedia.style.setProperty("--pan-y", `${panY}px`);
  panFrame = undefined;
}

function returnToCenter() {
  panX = 0;
  panY = 0;
  if (panFrame !== undefined) cancelAnimationFrame(panFrame);
  applyPan();
}

window.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse" || reducedMotion?.matches) return;
  panX = (event.clientX / window.innerWidth - 0.5) * 24;
  panY = (event.clientY / window.innerHeight - 0.5) * 14;
  panFrame ??= requestAnimationFrame(applyPan);
}, { passive: true });

document.documentElement.addEventListener("pointerleave", returnToCenter);
window.addEventListener("blur", returnToCenter);
reducedMotion?.addEventListener?.("change", () => {
  returnToCenter();
  renderEnvironment();
});

sceneBackdrop.addEventListener("load", () => sceneBackdrop.classList.add("scene-enter"));

function showCategory(category) {
  for (const button of categoryButtons) {
    const active = button.dataset.sceneCategory === category;
    button.setAttribute("aria-pressed", String(active));
    byId(button.getAttribute("aria-controls")).hidden = !active;
  }
}

function renderEnvironment() {
  const scene = scenes[state.scene];
  document.body.dataset.scene = state.scene;
  for (const button of sceneButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.scene === state.scene));
  }
  const image = `assets/${scene.image ?? (state.scene + ".webp")}`;
  if (sceneBackdrop.getAttribute("src") !== image) {
    sceneBackdrop.classList.remove("scene-enter");
    sceneBackdrop.src = image;
  }
  localize(byId("scene-title"), scene.title);
  localize(byId("scene-location"), scene.location);
  sceneStatus.hidden = true;
  startBackdrop(state.workspaceMode === "local" && scene.video && !reducedMotion?.matches
    ? `assets/${scene.video}` : null);
}

for (const button of categoryButtons) {
  button.addEventListener("click", () => showCategory(button.dataset.sceneCategory));
}

for (const button of sceneButtons) {
  button.addEventListener("click", () => {
    const selected = button.dataset.scene;
    if (state.scene !== selected || !sceneStatus.hidden) {
      state.scene = selected;
      renderEnvironment();
      save();
    }
    const music = scenes[selected].music;
    if (music) playSceneMusic(music);
  });
}

const youtubeSceneLink = byId("youtube-scene-link");
const youtubeSceneStatus = byId("youtube-scene-status");
const youtubePresets = [...document.querySelectorAll("[data-scene-youtube]")];
const youtubeVideoLink = (id) => `https://www.youtube.com/watch?v=${id}`;

function renderYouTubeScene(urls) {
  youtubeSceneStatus.hidden = true;
  for (const preset of youtubePresets) {
    preset.setAttribute("aria-pressed", String(youtubeVideoLink(preset.dataset.sceneYoutube) === urls?.external));
  }
  showYouTubeScene(urls);
}

function chooseYouTubeScene() {
  const urls = parseYouTubeLink(youtubeSceneLink.value);
  if (!urls) {
    localize(youtubeSceneStatus, "Geçerli bir YouTube video veya liste bağlantısı gir.");
    youtubeSceneStatus.hidden = false;
    return;
  }
  youtubeSceneLink.value = urls.external;
  state.youtubeSceneLink = urls.external;
  renderYouTubeScene(urls);
  save();
}

function renderWorkspace() {
  const youtube = state.workspaceMode === "youtube";
  document.body.dataset.workspace = state.workspaceMode;
  for (const button of workspaceButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.workspaceMode === state.workspaceMode));
  }
  if (youtube) {
    sound.stopMusic();
    sound.stopAmbient();
    youtubeSceneLink.value = state.youtubeSceneLink || youtubeVideoLink(youtubePresets[0].dataset.sceneYoutube);
    renderYouTubeScene(parseYouTubeLink(youtubeSceneLink.value));
  } else {
    renderYouTubeScene(null);
  }
  renderEnvironment();
}

for (const button of workspaceButtons) {
  button.addEventListener("click", () => {
    if (state.workspaceMode === button.dataset.workspaceMode) return;
    state.workspaceMode = button.dataset.workspaceMode;
    renderWorkspace();
    save();
  });
}

byId("youtube-scene-form").addEventListener("submit", (event) => {
  event.preventDefault();
  chooseYouTubeScene();
});
for (const preset of youtubePresets) {
  preset.addEventListener("click", () => {
    youtubeSceneLink.value = youtubeVideoLink(preset.dataset.sceneYoutube);
    chooseYouTubeScene();
  });
}

const noteSelect = byId("note-select");
const noteTitle = byId("note-title");
const noteBody = byId("note-body");

function currentNote() {
  return state.notes.find((note) => note.id === state.activeNote);
}

function noteLabel(note) {
  const preview = note.body.trim().split("\n")[0].slice(0, 36);
  return note.title.trim() || preview || translate("Başlıksız not");
}

function renderNotes() {
  if (state.notes.length === 0) state.notes.push(blankNote());
  const note = currentNote() ?? state.notes[0];
  state.activeNote = note.id;
  noteSelect.replaceChildren(...state.notes.map((item) => new Option(noteLabel(item), item.id)));
  noteSelect.value = note.id;
  noteTitle.value = note.title;
  noteBody.value = note.body;
  byId("delete-note").disabled = state.notes.length === 1 && !note.title && !note.body;
}

function editNote() {
  const note = currentNote();
  note.title = noteTitle.value;
  note.body = noteBody.value;
  noteSelect.selectedOptions[0].textContent = noteLabel(note);
  byId("delete-note").disabled = state.notes.length === 1 && !note.title && !note.body;
  save();
}

noteTitle.addEventListener("input", editNote);
noteBody.addEventListener("input", editNote);

noteSelect.addEventListener("change", () => {
  state.activeNote = noteSelect.value;
  renderNotes();
  save();
});

byId("new-note").addEventListener("click", () => {
  const active = currentNote();
  if (active.title || active.body) {
    const note = blankNote();
    state.notes.unshift(note);
    state.activeNote = note.id;
    renderNotes();
    save();
  }
  noteTitle.focus();
});

byId("delete-note").addEventListener("click", () => {
  const index = state.notes.findIndex((note) => note.id === state.activeNote);
  const [removed] = state.notes.splice(index, 1);
  state.activeNote = state.notes[Math.min(index, state.notes.length - 1)]?.id;
  renderNotes();
  save();
  noteSelect.focus();
  notify("Not silindi.", () => {
    state.notes.splice(index, 0, removed);
    state.activeNote = removed.id;
    renderNotes();
    save();
    noteSelect.focus();
  });
});

const taskList = byId("task-list");
const taskInput = byId("task-input");

function updateTaskCount() {
  const done = state.tasks.filter((task) => task.done).length;
  const count = byId("task-count");
  count.textContent = `${done} / ${state.tasks.length}`;
  localize(count, "{total} görevden {done} tanesi tamamlandı", { total: state.tasks.length, done }, "aria-label");
  byId("task-empty").hidden = state.tasks.length > 0;
}

function renderTasks() {
  taskList.replaceChildren();
  for (const task of state.tasks) {
    const row = byId("task-template").content.cloneNode(true);
    const checkbox = row.querySelector("input");
    const remove = row.querySelector("button");
    checkbox.checked = task.done;
    row.querySelector("label span").textContent = task.title;
    localize(remove, "Görevi sil: {title}", { title: task.title }, "aria-label");
    checkbox.addEventListener("change", () => {
      task.done = checkbox.checked;
      updateTaskCount();
      save();
    });
    remove.addEventListener("click", () => {
      const index = state.tasks.indexOf(task);
      state.tasks.splice(index, 1);
      renderTasks();
      save();
      taskInput.focus();
      notify("Görev silindi.", () => {
        state.tasks.splice(index, 0, task);
        renderTasks();
        save();
        taskInput.focus();
      });
    });
    taskList.append(row);
  }
  updateTaskCount();
}

byId("task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = taskInput.value.trim();
  if (!title) return;
  state.tasks.push({ title, done: false });
  taskInput.value = "";
  renderTasks();
  save();
  taskInput.focus();
});

const reminder = byId("session-reminder");
const reminderDot = byId("reminder-dot");
reminder.value = state.reminder;
reminderDot.hidden = !state.reminder.trim();
reminder.addEventListener("input", () => {
  state.reminder = reminder.value;
  reminderDot.hidden = !state.reminder.trim();
  save();
});

function completionMessage(mode) {
  if (mode === "break") return translate("Mola bitti.");
  const note = state.reminder.trim();
  return note ? translate("Hatırlatma · {note}", { note }) : translate("Odak süren doldu.");
}

showCategory(scenes[state.scene].category);
renderNotes();
renderTasks();
const sound = setupSound(state, save);
const widgetIsVisible = setupWidgets(state, save, sound);
const playSceneMusic = (track) => {
  if (widgetIsVisible("music")) sound.playSceneMusic(track);
};
setupTimer(state, save, completionMessage, setupStudySummary());
renderWorkspace();
if (Object.keys(saved).length > 0) showSaveStatus();
document.addEventListener(languageChange, renderNotes);

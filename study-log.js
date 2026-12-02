"use strict";

const studyPrefix = "mola-masasi-study:";

function studyDateFormats() {
  const format = (options) => new Intl.DateTimeFormat(languageLocale(), options);
  return {
    date: format({ day: "numeric", month: "long", year: "numeric" }),
    short: format({ day: "numeric", month: "short" }),
    weekday: format({ weekday: "short" }),
    time: format({ hour: "2-digit", minute: "2-digit" }),
  };
}

function studyDay(timestamp, offset = 0) {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

function studyDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return translate("{count} dk", { count: minutes });
  const hourLabel = translate("{count} sa", { count: hours });
  return remainder ? `${hourLabel} ${translate("{count} dk", { count: remainder })}` : hourLabel;
}

function summarizeStudy(sessions) {
  let rounds = 0;
  let focus = 0;
  let breaks = 0;
  for (const session of sessions) {
    if (session.mode === "focus") {
      rounds += 1;
      focus += session.seconds;
    } else {
      breaks += session.seconds;
    }
  }
  return { rounds, focus, breaks, total: focus + breaks };
}

function setupStudySummary() {
  const sessions = new Map();
  const dialog = byId("statistics-dialog");
  const historyTabs = [...dialog.querySelectorAll("[data-history-view]")];
  const chart = byId("statistics-bars");
  const historyList = byId("history-list");
  const reflectionCard = byId("reflection-card");
  const reflectionForm = byId("reflection-form");
  const reflectionNote = byId("reflection-note");
  const reflectionSave = byId("save-reflection");
  const reflectionAnnouncement = byId("reflection-announcement");
  const pendingReflections = [];
  let reflectionId;
  let view = "daily";
  let selectedDate = studyDay(Date.now());
  let renderedToday;
  let dateFormats = studyDateFormats();

  function readSession(key, raw) {
    sessions.delete(key);
    try {
      const session = JSON.parse(raw);
      if (["focus", "break"].includes(session?.mode) && Number.isFinite(session.endedAt)
        && Number.isFinite(new Date(session.endedAt).getTime())
        && Number.isInteger(session.seconds) && session.seconds > 0) {
        const { mode, endedAt, seconds } = session;
        const rating = Number.isInteger(session.rating) && session.rating >= 1 && session.rating <= 5
          ? session.rating : null;
        const note = typeof session.note === "string" ? session.note.trim().slice(0, 240) : "";
        sessions.set(key, { id: key.slice(studyPrefix.length), mode, endedAt, seconds, rating, note });
      }
    } catch {
      // Ignore a damaged entry and retain the other sessions.
    }
  }

  function storeSession(key, session) {
    sessions.set(key, session);
    try {
      localStorage.setItem(key, JSON.stringify(session));
      return true;
    } catch {
      return false;
    }
  }

  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(studyPrefix)) readSession(key, localStorage.getItem(key));
    }
  } catch {
    // The summary still works in memory when the browser blocks storage.
  }

  function sessionsBetween(start, end) {
    return [...sessions.values()].filter((session) => session.endedAt >= start && session.endedAt < end);
  }

  function renderChart(days, weekSessions, today) {
    const focusByDay = new Map(days.map((day) => [+day, 0]));
    for (const session of weekSessions) {
      if (session.mode !== "focus") continue;
      const day = +studyDay(session.endedAt);
      focusByDay.set(day, focusByDay.get(day) + session.seconds);
    }

    const maxFocus = Math.max(3600, ...focusByDay.values());
    const template = byId("statistics-day-template");
    chart.replaceChildren(...days.map((day) => {
      const row = template.content.firstElementChild.cloneNode(true);
      const button = row.firstElementChild;
      const seconds = focusByDay.get(+day);
      const length = studyDuration(seconds);
      button.setAttribute("aria-label", translate("{date} · {duration} odak", { date: dateFormats.date.format(day), duration: length }));
      button.setAttribute("aria-pressed", String(view === "daily" && +day === +selectedDate));
      button.disabled = day > today;
      row.querySelector(".statistics-day-duration").textContent = seconds ? length : "–";
      row.querySelector(".statistics-weekday").textContent = dateFormats.weekday.format(day);
      row.querySelector(".statistics-track span").style.height = `${seconds / maxFocus * 100}%`;
      button.addEventListener("click", () => {
        view = "daily";
        selectedDate = day;
        renderHistory();
        chart.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      });
      return row;
    }));
  }

  function renderHistory() {
    const today = studyDay(Date.now());
    const weekly = view === "weekly";
    const monday = studyDay(selectedDate, -((selectedDate.getDay() + 6) % 7));
    const days = Array.from({ length: 7 }, (_, index) => studyDay(monday, index));
    const weekSessions = sessionsBetween(monday, studyDay(monday, 7));
    const dayEnd = studyDay(selectedDate, 1);
    const entries = weekly ? weekSessions
      : weekSessions.filter((session) => session.endedAt >= selectedDate && session.endedAt < dayEnd);
    const totals = summarizeStudy(entries);

    for (const tab of historyTabs) {
      tab.setAttribute("aria-pressed", String(tab.dataset.historyView === view));
    }
    byId("statistics-date").textContent = weekly ? dateFormats.date.formatRange(monday, days[6])
      : dateFormats.date.format(selectedDate);
    byId("statistics-previous").setAttribute("aria-label", translate(weekly ? "Önceki hafta" : "Önceki gün"));
    const next = byId("statistics-next");
    next.setAttribute("aria-label", translate(weekly ? "Sonraki hafta" : "Sonraki gün"));
    next.disabled = studyDay(selectedDate, weekly ? 7 : 1) > today;
    byId("statistics-today").disabled = +selectedDate === +today;
    byId("history-focus").textContent = studyDuration(totals.focus);
    byId("history-break").textContent = studyDuration(totals.breaks);
    byId("history-total").textContent = studyDuration(totals.total);
    byId("history-rounds").textContent = totals.rounds;
    renderChart(days, weekSessions, today);

    byId("history-heading").textContent = translate(weekly ? "Haftalık seanslar"
      : +selectedDate === +today ? "Bugün yapılanlar" : "Günlük seanslar");
    byId("history-empty").hidden = entries.length > 0;
    const template = byId("history-item-template");
    historyList.replaceChildren(...entries.sort((first, second) => second.endedAt - first.endedAt).map((session) => {
      const item = template.content.firstElementChild.cloneNode(true);
      const mode = translate(session.mode === "focus" ? "Odak" : "Mola");
      item.querySelector(".history-item-mode").textContent = `${mode} · ${studyDuration(session.seconds)}`;
      const time = item.querySelector("time");
      time.dateTime = new Date(session.endedAt).toISOString();
      time.textContent = weekly
        ? `${dateFormats.short.format(session.endedAt)} · ${dateFormats.time.format(session.endedAt)}`
        : dateFormats.time.format(session.endedAt);
      const rating = item.querySelector(".history-item-rating");
      if (session.rating) {
        rating.textContent = `★ ${session.rating}/5`;
        rating.dataset.rating = session.rating;
        rating.hidden = false;
      }
      const note = item.querySelector(".history-item-note");
      if (session.note) {
        note.textContent = session.note;
        note.hidden = false;
      }
      return item;
    }));
  }

  function render() {
    const today = studyDay(Date.now());
    renderedToday = +today;
    const { rounds, focus, breaks, total } = summarizeStudy(sessionsBetween(today, studyDay(today, 1)));
    byId("focus-rounds").textContent = translate(rounds === 1 ? "1 tur" : "{count} tur", { count: rounds });
    byId("focus-total").textContent = translate("{count} dk", { count: Math.round(focus / 60) });
    byId("break-total").textContent = translate("{count} dk", { count: Math.round(breaks / 60) });
    byId("session-total").textContent = translate("{count} dk", { count: Math.round(total / 60) });
    if (dialog.open) renderHistory();
  }

  byId("open-statistics").addEventListener("click", () => {
    selectedDate = studyDay(Date.now());
    renderHistory();
    dialog.showModal();
  });
  for (const tab of historyTabs) {
    tab.addEventListener("click", () => {
      view = tab.dataset.historyView;
      renderHistory();
    });
  }
  for (const [direction, button] of [[-1, byId("statistics-previous")], [1, byId("statistics-next")]]) {
    button.addEventListener("click", () => {
      selectedDate = studyDay(selectedDate, direction * (view === "weekly" ? 7 : 1));
      renderHistory();
    });
  }
  byId("statistics-today").addEventListener("click", () => {
    selectedDate = studyDay(Date.now());
    renderHistory();
  });

  function showNextReflection() {
    reflectionId = undefined;
    while (pendingReflections.length > 0) {
      const key = pendingReflections.shift();
      const session = sessions.get(key);
      if (session && !session.rating && !session.note) {
        reflectionId = key;
        break;
      }
    }
    reflectionForm.reset();
    reflectionSave.disabled = true;
    reflectionCard.hidden = !reflectionId;
    localize(reflectionAnnouncement, reflectionId ? "Venüs soruyor. Çalışman nasıl geçti?" : "");
  }

  byId("dismiss-reflection").addEventListener("click", showNextReflection);
  reflectionForm.addEventListener("input", () => {
    reflectionSave.disabled = !reflectionForm.elements.rating.value && !reflectionNote.value.trim();
  });
  reflectionForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const session = sessions.get(reflectionId);
    if (!session) return;
    const rating = Number(reflectionForm.elements.rating.value) || null;
    const note = reflectionNote.value.trim().slice(0, 240);
    if (!rating && !note) return;

    const saved = storeSession(reflectionId, { ...session, rating, note });
    showNextReflection();
    render();
    notify(saved ? "Seans değerlendirmesi geçmişe kaydedildi." : "Seans değerlendirmesi bu sekmede tutuluyor.");
  });

  function refreshDate() {
    if (+studyDay(Date.now()) !== renderedToday) render();
  }

  window.addEventListener("storage", (event) => {
    if (event.key === null) {
      sessions.clear();
    } else {
      if (!event.key.startsWith(studyPrefix)) return;
      readSession(event.key, event.newValue);
    }
    if (reflectionId && !sessions.has(reflectionId)) showNextReflection();
    render();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDate();
  });
  document.addEventListener(languageChange, () => {
    dateFormats = studyDateFormats();
    render();
  });
  window.setInterval(refreshDate, 60_000);
  render();

  return (session) => {
    const key = studyPrefix + session.id;
    if (sessions.has(key)) return;
    try {
      // Another tab may have recorded the same running timer.
      readSession(key, localStorage.getItem(key));
    } catch {
      // Storage is optional for the current tab.
    }
    if (sessions.has(key)) {
      render();
      return;
    }

    storeSession(key, session);
    render();
    if (session.mode === "focus") {
      pendingReflections.push(key);
      if (!reflectionId) showNextReflection();
    }
  };
}

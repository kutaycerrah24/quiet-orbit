"use strict";

const widgetDefaults = [
  { id: "scenes", title: "Ortamlar", side: "left" },
  { id: "ambient", title: "Ortam sesleri", side: "left" },
  { id: "music", title: "Müzik", side: "right" },
  { id: "study", title: "Bugünkü çalışma", side: "right" },
  { id: "notes", title: "Notlarım", side: "right" },
  { id: "tasks", title: "Yapılacaklar", side: "right" },
  { id: "reminder", title: "Hatırlatıcı", side: "right" },
];

function readWidgetLayout(saved) {
  const available = new Map(widgetDefaults.map((widget) => [widget.id, widget]));
  const layout = [];
  if (Array.isArray(saved)) {
    for (const entry of saved) {
      const expected = available.get(entry?.id);
      if (!expected) continue;
      layout.push({
        id: expected.id,
        visible: entry.visible !== false,
        side: ["left", "right"].includes(entry.side) ? entry.side : expected.side,
      });
      available.delete(expected.id);
    }
  }
  for (const { id, side } of available.values()) layout.push({ id, visible: true, side });
  return layout;
}

function setupWidgets(state, save, sound) {
  const studio = document.querySelector(".studio");
  const columns = { left: byId("widgets-left"), right: byId("widgets-right") };
  const nodes = new Map([...document.querySelectorAll("[data-widget]")].map((node) => [node.dataset.widget, node]));
  const list = byId("widget-settings-list");
  const dialog = byId("widget-settings");
  const rows = new Map();

  function settingsFor(id) {
    return state.widgets.find((item) => item.id === id);
  }

  function neighbors(side) {
    return state.widgets.filter((item) => item.side === side && item.id !== "reminder");
  }

  function placeWidget(column, element, before) {
    if (typeof column.moveBefore === "function") {
      column.moveBefore(element, before);
    } else {
      if (element.dataset.widget === "music") sound.stopMusic();
      column.insertBefore(element, before);
    }
  }

  function render() {
    for (const item of state.widgets) {
      const node = nodes.get(item.id);
      if (!item.visible && !node.hidden) {
        if (item.id === "music") sound.stopMusic();
        if (item.id === "ambient") sound.stopAmbient();
      }
      node.hidden = !item.visible;
      const row = rows.get(item.id);
      row.toggle.checked = item.visible;
      row.side.value = item.side;
      if (item.id === "reminder") {
        node.dataset.side = item.side;
        continue;
      }
      const siblings = neighbors(item.side);
      const position = siblings.indexOf(item);
      row.up.disabled = position === 0;
      row.down.disabled = position === siblings.length - 1;
    }

    for (const [side, column] of Object.entries(columns)) {
      const items = neighbors(side);
      items.forEach((item, index) => {
        const node = nodes.get(item.id);
        const before = column.children[index];
        if (before !== node) placeWidget(column, node, before ?? null);
      });
      column.hidden = !items.some((item) => item.visible);
      studio.dataset[side === "left" ? "leftEmpty" : "rightEmpty"] = String(column.hidden);
    }
  }

  function commit() {
    render();
    save();
  }

  for (const { id, title } of widgetDefaults) {
    const row = byId("widget-setting-template").content.firstElementChild.cloneNode(true);
    localize(row.querySelector(".widget-setting-name"), title);
    const toggle = row.querySelector("input");
    const side = row.querySelector("select");
    const [up, down] = row.querySelectorAll("[data-widget-move]");
    function updateLabels() {
      const values = { title: translate(title) };
      toggle.setAttribute("aria-label", translate("{title} aracını göster", values));
      side.setAttribute("aria-label", translate("{title} konumu", values));
      up.setAttribute("aria-label", translate("{title} aracını yukarı taşı", values));
      down.setAttribute("aria-label", translate("{title} aracını aşağı taşı", values));
    }
    updateLabels();
    document.addEventListener(languageChange, updateLabels);

    if (id === "reminder") {
      localize(side.options[0], "Sol alt");
      localize(side.options[1], "Sağ alt");
      row.querySelector(".widget-order").hidden = true;
    }

    toggle.addEventListener("change", () => {
      settingsFor(id).visible = toggle.checked;
      commit();
    });
    side.addEventListener("change", () => {
      const item = settingsFor(id);
      item.side = side.value;
      state.widgets = [...state.widgets.filter((widget) => widget !== item), item];
      commit();
    });
    for (const button of [up, down]) {
      button.addEventListener("click", () => {
        const item = settingsFor(id);
        const siblings = neighbors(item.side);
        const adjacent = siblings[siblings.indexOf(item) + Number(button.dataset.widgetMove)];
        if (!adjacent) return;
        const from = state.widgets.indexOf(item);
        const to = state.widgets.indexOf(adjacent);
        [state.widgets[from], state.widgets[to]] = [state.widgets[to], state.widgets[from]];
        commit();
        if (button.disabled) (button === up ? down : up).focus();
      });
    }

    rows.set(id, { toggle, side, up, down });
    list.append(row);
  }

  byId("open-settings").addEventListener("click", () => dialog.showModal());
  byId("widget-reset").addEventListener("click", () => {
    state.widgets = readWidgetLayout();
    commit();
  });

  render();
  return (id) => settingsFor(id).visible;
}

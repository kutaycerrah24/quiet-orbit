"use strict";

const languageKey = "quiet-orbit-language";
const languageChange = "quiet-orbit-languagechange";
const locales = { en: "en-GB", de: "de-DE", tr: "tr-TR" };
const translatedAttributes = ["text", "aria-label", "title", "placeholder", "label", "content"];
const translationSelector = translatedAttributes.map((attribute) => `[${translationAttribute(attribute)}]`).join(",");
const translationArguments = new WeakMap();

function translationAttribute(attribute) {
  return attribute === "text" ? "data-i18n" : `data-i18n-${attribute}`;
}

function languageLocale() {
  return locales[document.documentElement.lang];
}

function translate(key, values = {}) {
  const language = document.documentElement.lang;
  const entry = translations[key];
  const message = (language === "en" ? entry?.[0] : language === "de" ? entry?.[1] : key) ?? key;
  return message.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(values, name) ? values[name] : match);
}

function translateElement(element) {
  const values = translationArguments.get(element);
  for (const attribute of translatedAttributes) {
    const key = element.getAttribute(translationAttribute(attribute));
    if (key === null) continue;
    const message = translate(key, values);
    if (attribute === "text") {
      if (element.textContent !== message) element.textContent = message;
    } else {
      element.setAttribute(attribute, message);
    }
  }
}

function localize(element, key, values, attribute = "text") {
  element.setAttribute(translationAttribute(attribute), key);
  translationArguments.set(element, values);
  translateElement(element);
}

function translateTree(root) {
  root.querySelectorAll(translationSelector).forEach(translateElement);
  root.querySelectorAll("template").forEach((template) => translateTree(template.content));
}

function setupLanguages() {
  const welcome = document.getElementById("welcome-dialog");
  const buttons = [...document.querySelectorAll("[data-choose-language]")];
  let storedLanguage;
  try {
    storedLanguage = localStorage.getItem(languageKey);
  } catch {
    // The chooser is still usable when storage is disabled.
  }

  function applyLanguage(language) {
    document.documentElement.lang = language;
    translateTree(document);
    for (const button of buttons) {
      if (button.hasAttribute("aria-pressed")) {
        button.setAttribute("aria-pressed", String(button.dataset.chooseLanguage === language));
      }
    }
  }

  function selectLanguage(language) {
    const changed = document.documentElement.lang !== language;
    applyLanguage(language);
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      // The selected language remains active in this tab.
    }
    if (changed) document.dispatchEvent(new Event(languageChange));
    if (welcome?.open) {
      welcome.close();
      document.querySelector(`.language-switcher [data-choose-language="${language}"]`)?.focus();
    }
  }

  for (const button of buttons) {
    button.addEventListener("click", () => selectLanguage(button.dataset.chooseLanguage));
  }
  const hasPreference = Object.hasOwn(locales, storedLanguage);
  applyLanguage(hasPreference ? storedLanguage : "en");
  if (welcome && !hasPreference) {
    welcome.addEventListener("cancel", (event) => {
      event.preventDefault();
      selectLanguage("en");
    });
    welcome.showModal?.();
  }
}

setupLanguages();

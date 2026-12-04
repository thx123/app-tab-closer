"use strict";

// Defaults and the app list come from rules.js, which options.html loads first.
const MAX_DELAY = 60;

const delayInput = document.getElementById("delay-input");
const delayError = document.getElementById("delay-error");
const statusEl = document.getElementById("status");
const appsEl = document.getElementById("apps");

const checkboxes = new Map();
for (const rule of APP_TAB_RULES) {
  const label = document.createElement("label");
  label.className = "app";
  const box = document.createElement("input");
  box.type = "checkbox";
  const text = document.createElement("span");
  const title = document.createElement("strong");
  title.textContent = rule.name;
  const hint = document.createElement("span");
  hint.className = "hint";
  hint.textContent = rule.description;
  text.append(title, document.createElement("br"), hint);
  label.append(box, text);
  appsEl.append(label);
  checkboxes.set(rule.id, box);
}

function show(settings) {
  delayInput.value = settings.delaySeconds;
  for (const [id, box] of checkboxes) box.checked = !settings.disabled.includes(id);
}

function showSaved() {
  statusEl.classList.add("saved");
  setTimeout(() => statusEl.classList.remove("saved"), 2000);
}

function readDelay() {
  const value = Number(delayInput.value);
  if (delayInput.value.trim() === "" || !Number.isInteger(value) || value < 0 || value > MAX_DELAY) {
    delayError.textContent = `Enter a whole number from 0 to ${MAX_DELAY}.`;
    return null;
  }
  delayError.textContent = "";
  return value;
}

function save(settings) {
  chrome.storage.sync.set(settings, () => {
    show(settings);
    showSaved();
  });
}

document.getElementById("save-btn").addEventListener("click", () => {
  const delaySeconds = readDelay();
  if (delaySeconds === null) return;
  const disabled = [...checkboxes].filter(([, box]) => !box.checked).map(([id]) => id);
  save({ delaySeconds, disabled });
});

document.getElementById("reset-btn").addEventListener("click", () => {
  delayError.textContent = "";
  save({ ...APP_TAB_DEFAULTS });
});

chrome.storage.sync.get(APP_TAB_DEFAULTS, show);

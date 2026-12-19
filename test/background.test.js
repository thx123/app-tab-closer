const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function loadBackground() {
  const removed = [];
  let listener;
  const chrome = {
    runtime: { onMessage: { addListener: (fn) => (listener = fn) } },
    tabs: { remove: (id) => removed.push(id) },
  };
  const context = vm.createContext({ chrome, URL });
  context.importScripts = (file) => vm.runInContext(read(file), context);
  vm.runInContext(read("background.js"), context);
  return { removed, send: (message, sender) => listener(message, sender) };
}

test("closes the sending tab for every supported app", () => {
  const bg = loadBackground();
  bg.send({ type: "closeTab" }, { tab: { id: 7 }, url: "https://example.zoom.us/j/123" });
  bg.send({ type: "closeTab" }, { tab: { id: 8 }, url: "https://example.slack.com/docs/T1/F1" });
  bg.send({ type: "closeTab" }, { tab: { id: 9 }, url: "https://teams.live.com/meet/1" });
  bg.send({ type: "closeTab" }, { tab: { id: 10 }, url: "https://app.t3.codes/threads/e1/t1" });
  assert.deepEqual(bg.removed, [7, 8, 9, 10]);
});

test("ignores other senders and messages", () => {
  const bg = loadBackground();
  bg.send({ type: "closeTab" }, { tab: { id: 1 }, url: "https://example.com/" });
  bg.send({ type: "closeTab" }, { tab: { id: 2 }, url: "https://zoom.us.example.com/j/1" });
  bg.send({ type: "closeTab" }, { tab: { id: 3 }, url: "https://app.slack.com/client/T1/C1" });
  bg.send({ type: "closeTab" }, { tab: { id: 5 }, url: "https://app.t3.codes/settings" });
  bg.send({ type: "closeTab" }, { url: "https://zoom.us/j/1" }); // not from a tab
  bg.send({ type: "other" }, { tab: { id: 4 }, url: "https://zoom.us/j/1" });
  assert.deepEqual(bg.removed, []);
});

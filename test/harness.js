// Loads rules.js + content.js into a jsdom page with fake Chrome APIs, a
// fake clock, and a stand-in for the Navigation API (which jsdom lacks).
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const RULES_JS = read("rules.js");
const CONTENT_JS = read("content.js");

const flush = () => new Promise((resolve) => setImmediate(resolve));

const ZOOM = "https://example.zoom.us/j/123456789?pwd=abc";
const SLACK = "https://example.slack.com/docs/T0123456789/F0123456789";

async function loadPage({ url = ZOOM, referrer = "", settings = {} } = {}) {
  const dom = new JSDOM(
    `<!doctype html><html><body>
      <button id="launch">Join from the app</button>
      <a id="browser-join" href="/wc/join/123456789">Join from your browser</a>
    </body></html>`,
    { url, ...(referrer && { referrer }), runScripts: "outside-only" }
  );
  const w = dom.window;

  // Content scripts run at document_start, before the page has loaded: let
  // jsdom finish loading, then pretend it hasn't. page.finishLoad() ends it.
  await flush();
  Object.defineProperty(w.document, "readyState", { value: "loading", configurable: true });

  // Fake clock: timers only run when the test calls tick().
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const addTimer = (fn, ms = 0, repeat = false) => {
    const id = nextId++;
    timers.set(id, { fn, at: now + ms, ms, repeat });
    return id;
  };
  w.setTimeout = (fn, ms) => addTimer(fn, ms);
  w.setInterval = (fn, ms) => addTimer(fn, ms, true);
  w.clearTimeout = w.clearInterval = (id) => timers.delete(id);

  async function tick(ms) {
    const end = now + ms;
    for (;;) {
      let due = null;
      for (const [id, t] of timers) if (t.at <= end && (!due || t.at < due.t.at)) due = { id, t };
      if (!due) break;
      now = due.t.at;
      if (due.t.repeat) due.t.at += due.t.ms;
      else timers.delete(due.id);
      due.t.fn();
      await flush();
    }
    now = end;
    await flush();
  }

  // Focus: the page starts focused, as a newly opened link tab is.
  let focused = true;
  w.document.hasFocus = () => focused;

  const sent = [];
  w.chrome = {
    storage: {
      sync: { get: (defaults, cb) => queueMicrotask(() => cb({ ...defaults, ...settings })) },
      onChanged: { addListener() {} },
    },
    runtime: { sendMessage: (msg) => sent.push(msg) },
  };

  w.navigation = new w.EventTarget();

  w.eval(RULES_JS);
  w.eval(CONTENT_JS);
  await flush();

  const page = {
    window: w,
    sent,
    tick,
    closed: () => sent.some((m) => m.type === "closeTab"),
    // The page navigating to its app's URL scheme.
    launch(launchUrl = "zoomus://example.zoom.us/join?action=join&confno=123456789") {
      const e = new w.Event("navigate", { cancelable: true });
      e.destination = { url: launchUrl };
      w.navigation.dispatchEvent(e);
    },
    // The page finishing loading (what arms redirect pages like Slack's).
    async finishLoad() {
      Object.defineProperty(w.document, "readyState", { value: "complete", configurable: true });
      w.dispatchEvent(new w.Event("load"));
      await flush();
    },
    // The app (or Chrome's "Open <app>?" prompt) taking focus.
    async blur() {
      focused = false;
      w.dispatchEvent(new w.Event("blur"));
      await flush();
    },
    async focus() {
      focused = true;
      w.dispatchEvent(new w.Event("focus"));
      await flush();
    },
    toast() {
      const host = w.document.querySelector("app-tab-closer-toast");
      return host && host.shadowRoot;
    },
    toastText() {
      const root = page.toast();
      return root ? root.querySelector(".message").textContent : null;
    },
  };
  return page;
}

module.exports = { loadPage, flush, ZOOM, SLACK };

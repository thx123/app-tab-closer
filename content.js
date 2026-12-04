(() => {
  "use strict";

  // rules.js (loaded first) says which apps this page belongs to.
  const rule = matchTabRule(location.href);
  if (!rule) return;

  // How long after a launch to wait for the app (or Chrome's "Open
  // <app>?" prompt) to take focus from the page.
  const HANDOFF_MS = 3000;

  const settings = { ...APP_TAB_DEFAULTS };
  const settingsLoaded = new Promise((resolve) =>
    chrome.storage.sync.get(APP_TAB_DEFAULTS, (data) => {
      Object.assign(settings, data);
      resolve();
    })
  );
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const key in APP_TAB_DEFAULTS) if (changes[key]) settings[key] = changes[key].newValue;
  });
  const enabled = () => !settings.disabled.includes(rule.id);

  // idle -> waiting (launch seen) -> counting (focus left) -> closing.
  // Any user input, Cancel, or the app never taking focus returns to idle;
  // a later launch (e.g. clicking "Join from the app") arms it again.
  let state = "idle";
  let handoffTimer = null;
  let tickTimer = null;
  let remaining = 0;
  let toast = null;

  function clearTimers() {
    clearTimeout(handoffTimer);
    clearInterval(tickTimer);
    handoffTimer = tickTimer = null;
  }

  function reset() {
    clearTimers();
    removeToast();
    state = "idle";
  }

  // The page tried to open its app. Wait for the page to lose focus, which
  // is the only sign a page gets that the app (or Chrome's prompt) opened.
  function onLaunch() {
    // countdownOnOpen pages are already counting (Slack's page navigates to
    // slack:// ~0.4s in); a launch must not restart or re-arm them.
    if (state === "closing" || rule.countdownOnOpen) return;
    clearTimers();
    removeToast();
    state = "waiting";
    handoffTimer = setTimeout(reset, HANDOFF_MS);
  }

  function onFocusLost() {
    if (state === "waiting") startCountdown();
  }

  // Back on the page while counting down: the user dismissed Chrome's
  // prompt, or came back to the tab. Stop, and close only if focus leaves
  // again soon (clicking "Open" in the prompt hands focus to the app).
  function onFocusBack() {
    if (state !== "counting" || rule.countdownOnOpen) return;
    clearTimers();
    removeToast();
    state = "waiting";
    handoffTimer = setTimeout(reset, HANDOFF_MS);
  }

  async function startCountdown() {
    clearTimers();
    state = "counting";
    await settingsLoaded;
    if (state !== "counting") return;
    if (!enabled()) return reset();
    remaining = Math.max(0, Math.round(Number(settings.delaySeconds) || 0));
    if (remaining === 0) return closeTab();
    showToast();
    tickTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) closeTab();
      else updateToast();
    }, 1000);
  }

  function closeTab() {
    clearTimers();
    state = "closing";
    // A content script can't window.close() a tab it didn't open.
    chrome.runtime.sendMessage({ type: "closeTab" });
  }

  function cancel() {
    if (state === "waiting" || state === "counting") reset();
  }

  // --- Toast ---

  function showToast() {
    removeToast();
    const host = document.createElement("app-tab-closer-toast");
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        .toast {
          position: fixed; z-index: 2147483647; top: 16px; left: 50%;
          transform: translateX(-50%);
          display: flex; align-items: center; gap: 12px;
          padding: 10px 12px 10px 16px; border-radius: 8px;
          background: #1f2328; color: #fff;
          font: 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
        }
        button {
          font: inherit; color: #fff; background: #0b5cff; border: 0;
          border-radius: 6px; padding: 4px 12px; cursor: pointer;
        }
        button:hover { background: #0a4fdb; }
      </style>
      <div class="toast" role="status">
        <span class="message"></span>
        <button type="button">Cancel</button>
      </div>`;
    root.querySelector("button").addEventListener("click", cancel);
    toast = { host, message: root.querySelector(".message") };
    updateToast();
    document.documentElement.appendChild(host);
  }

  function updateToast() {
    if (!toast) return;
    const unit = remaining === 1 ? "second" : "seconds";
    // countdownOnOpen pages can't tell whether the app really opened.
    const what = rule.countdownOnOpen ? `Opening in the ${rule.name} app.` : `${rule.name} opened.`;
    toast.message.textContent = `${what} Closing this tab in ${remaining} ${unit}`;
  }

  function removeToast() {
    if (toast) toast.host.remove();
    toast = null;
  }

  // --- Listeners ---

  if (window.navigation) {
    window.navigation.addEventListener("navigate", (e) => {
      if (rule.launch.test(e.destination.url)) onLaunch();
    });
  }

  // Redirect pages (Slack): count down as soon as the page opens. Focus is
  // no signal here: for a link clicked in another app, the app opens before
  // Chrome activates, so the page never loses focus, and Chrome then sits
  // in front of the app with the tab focused. Clicking, typing or Cancel
  // still keeps the tab.
  if (rule.countdownOnOpen) startCountdown();

  // Fallback for launches the Navigation API doesn't report (e.g. from a
  // hidden iframe): the page marks itself after trying. By then its own
  // focus check has run, so only count it if focus has already left.
  if (rule.successHash) {
    window.addEventListener("hashchange", () => {
      if (location.hash !== rule.successHash || state !== "idle") return;
      onLaunch();
      if (!document.hasFocus()) startCountdown();
    });
  }

  window.addEventListener("blur", onFocusLost);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") onFocusLost();
  });
  window.addEventListener("focus", onFocusBack);

  // Typing or clicking on the page (e.g. "Join from your browser") keeps
  // the tab. Clicks inside the toast are handled by its button.
  const isToast = (e) => toast && e.target === toast.host;
  window.addEventListener("keydown", (e) => { if (!isToast(e)) cancel(); }, true);
  window.addEventListener("pointerdown", (e) => { if (!isToast(e)) cancel(); }, true);
})();

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPage, flush, SLACK } = require("./harness");

const TEAMS = "https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc/0";

// --- Zoom: launch is a navigation to zoommtg:// / zoomus:// ---

test("closes the tab after the countdown once the app takes focus", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  assert.equal(page.toastText(), "Zoom opened. Closing this tab in 5 seconds");
  await page.tick(4000);
  assert.equal(page.toastText(), "Zoom opened. Closing this tab in 1 second");
  assert.equal(page.closed(), false);
  await page.tick(1000);
  assert.equal(JSON.stringify(page.sent), JSON.stringify([{ type: "closeTab" }]));
});

test("Cancel keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  page.toast().querySelector("button").click();
  assert.equal(page.toast(), null);
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("doesn't close if the app never launched (no focus change)", async () => {
  const page = await loadPage();
  page.launch();
  await page.tick(30000);
  assert.equal(page.toast(), null);
  assert.equal(page.closed(), false);
});

test("a focus change long after a failed launch doesn't close the tab", async () => {
  const page = await loadPage();
  page.launch();
  await page.tick(3000);
  await page.blur(); // e.g. the user switching windows later
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("doesn't close without a launch, even if the page loses focus", async () => {
  const page = await loadPage();
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("ignores navigations that aren't an app launch", async () => {
  const page = await loadPage();
  page.launch("https://example.zoom.us/wc/join/123456789");
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("another app's URL scheme doesn't arm a rule", async () => {
  const page = await loadPage(); // a Zoom page
  page.launch("slack://channel?team=T1");
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("typing on the page keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  page.window.document.body.dispatchEvent(new page.window.KeyboardEvent("keydown", { key: "a", bubbles: true }));
  assert.equal(page.toast(), null);
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("clicking Join from your browser keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  await page.focus();
  const link = page.window.document.getElementById("browser-join");
  link.dispatchEvent(new page.window.Event("pointerdown", { bubbles: true }));
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("typing before the app takes focus also keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  page.window.document.body.dispatchEvent(new page.window.KeyboardEvent("keydown", { key: "a", bubbles: true }));
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("coming back to the page (e.g. dismissing Chrome's prompt) stops the countdown", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  await page.tick(2000);
  await page.focus();
  assert.equal(page.toast(), null);
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("clicking Open in Chrome's prompt still closes the tab", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur(); // Chrome's "Open zoom.us?" prompt
  await page.tick(1000);
  await page.focus(); // the prompt closes
  await page.blur(); // the app opens
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("relaunching after Cancel arms it again", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  page.toast().querySelector("button").click();
  await page.focus();
  page.launch(); // the user clicks "Join from Zoom Workplace app"
  await page.blur();
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("uses the configured delay", async () => {
  const page = await loadPage({ settings: { delaySeconds: 2 } });
  page.launch();
  await page.blur();
  assert.equal(page.toastText(), "Zoom opened. Closing this tab in 2 seconds");
  await page.tick(1000);
  assert.equal(page.closed(), false);
  await page.tick(1000);
  assert.equal(page.closed(), true);
});

test("a delay of 0 closes as soon as the app takes focus", async () => {
  const page = await loadPage({ settings: { delaySeconds: 0 } });
  page.launch();
  await page.blur();
  assert.equal(page.toast(), null);
  assert.equal(page.closed(), true);
});

test("closes tabs opened from anywhere, with or without a referrer", async () => {
  for (const referrer of ["https://calendar.google.com/", "https://app.slack.com/", ""]) {
    const page = await loadPage({ referrer });
    page.launch();
    await page.blur();
    await page.tick(5000);
    assert.equal(page.closed(), true, `referrer ${referrer || "(none)"}`);
  }
});

test("#success counts as a launch only if focus already left", async () => {
  const unfocused = await loadPage();
  await unfocused.blur();
  unfocused.window.location.hash = "success";
  unfocused.window.dispatchEvent(new unfocused.window.HashChangeEvent("hashchange"));
  await flush();
  await unfocused.tick(5000);
  assert.equal(unfocused.closed(), true);

  const focused = await loadPage();
  focused.window.location.hash = "success";
  focused.window.dispatchEvent(new focused.window.HashChangeEvent("hashchange"));
  await flush();
  await focused.tick(30000);
  assert.equal(focused.closed(), false);
});

// --- Slack: a redirect page; finishing loading is the launch ---

test("Slack: closes after the page loads and the app takes focus", async () => {
  const page = await loadPage({ url: SLACK });
  await page.finishLoad();
  await page.blur();
  assert.equal(page.toastText(), "Slack opened. Closing this tab in 5 seconds");
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("Slack: stays open if the app never takes focus", async () => {
  const page = await loadPage({ url: SLACK });
  await page.finishLoad();
  await page.tick(30000);
  assert.equal(page.toast(), null);
  assert.equal(page.closed(), false);
});

test("Slack: losing focus before the page has loaded doesn't close it", async () => {
  const page = await loadPage({ url: SLACK });
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("Slack: clicking the page's 'Open in browser' keeps the tab", async () => {
  const page = await loadPage({ url: SLACK });
  await page.finishLoad();
  page.window.document.getElementById("browser-join").dispatchEvent(new page.window.Event("pointerdown", { bubbles: true }));
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("Slack: an /archives link closes too", async () => {
  const page = await loadPage({ url: "https://example.slack.com/archives/C0123456789/p1234567890123456" });
  await page.finishLoad();
  await page.blur();
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("Slack in the browser (app.slack.com) is never touched", async () => {
  const page = await loadPage({ url: "https://app.slack.com/client/T1/C1" });
  await page.finishLoad();
  page.launch("slack://channel?team=T1");
  await page.blur();
  await page.tick(30000);
  assert.equal(page.toast(), null);
  assert.equal(page.closed(), false);
});

// --- Teams ---

test("Teams: closes after msteams:// launches and the app takes focus", async () => {
  const page = await loadPage({ url: TEAMS });
  page.launch("msteams://teams.microsoft.com/l/meetup-join/19%3ameeting_abc/0");
  await page.blur();
  assert.equal(page.toastText(), "Microsoft Teams opened. Closing this tab in 5 seconds");
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("Teams: doesn't arm on load alone", async () => {
  const page = await loadPage({ url: TEAMS });
  await page.finishLoad();
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

// --- Per-app switch ---

test("a disabled app's tab is left open", async () => {
  const slack = await loadPage({ url: SLACK, settings: { disabled: ["slack"] } });
  await slack.finishLoad();
  await slack.blur();
  await slack.tick(30000);
  assert.equal(slack.toast(), null);
  assert.equal(slack.closed(), false);

  // Other apps still close.
  const zoom = await loadPage({ settings: { disabled: ["slack"] } });
  zoom.launch();
  await zoom.blur();
  await zoom.tick(5000);
  assert.equal(zoom.closed(), true);
});

test("a page no rule covers does nothing", async () => {
  const page = await loadPage({ url: "https://example.com/" });
  page.launch();
  await page.blur();
  await page.tick(30000);
  assert.equal(page.toast(), null);
  assert.equal(page.closed(), false);
});

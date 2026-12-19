# App Tab Closer

Closes the leftover browser tab after a link hands off to a desktop app: Zoom meeting links, Slack links, Microsoft Teams meeting links and T3 Code thread links, wherever you clicked them. Once the app opens, the tab shows a countdown (5 seconds by default) with a **Cancel** button, then closes.

It replaces the standalone `zoom-tab-closer` and `close-slack-tabs` extensions. Load this one instead of both.

## What it closes

| App | Pages | Never |
| --- | --- | --- |
| Zoom | `*.zoom.us` `/j/`, `/s/`, `/my/`, `/w/` | |
| Slack | `*.slack.com` `/archives`, `/app_redirect`, `/docs` | `app.slack.com` (Slack in the browser) |
| Microsoft Teams | `teams.microsoft.com/l/meetup-join/`, `teams.live.com/meet/` | |
| T3 Code | `app.t3.codes/threads/<environment>/<thread>` | the rest of `app.t3.codes` (T3 Code in the browser) |

Clicking or typing on the page (e.g. **Join from your browser**), or pressing **Cancel**, always keeps the tab.

## How it decides

**Zoom, Teams and T3 Code** close only once the app has really taken over. The page navigates to the app's URL scheme (`zoommtg://`, `msteams://`, `t3code://`), then has 3 seconds to lose focus, which is the only sign a page gets that the app (or Chrome's *Open … ?* prompt) opened. Then the countdown starts. The tab stays open if the app never takes focus (e.g. it isn't installed) or you come back to the tab during the countdown.

A T3 Code thread link opens a chooser page first. Clicking **Open in desktop app** (or having ticked **Remember my choice** for it) is the launch; **Continue in browser** keeps the tab.

**Slack** redirect pages start the countdown as soon as they open. Focus is no signal there: for a link clicked in another app, Slack opens before Chrome comes to the front, so the page never loses focus, and Chrome then sits in front of Slack. The trade-off: if the Slack app isn't installed, the tab still closes unless you cancel.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder (the one containing `manifest.json`).
3. The first time Chrome asks to open an app, tick **Always allow … to open links of this type**. Otherwise the tab can close before you click **Open**.
4. Remove the old Zoom Tab Closer and Close Slack redirect tabs extensions, or the two will race to close the same tab.

## Options

Right-click the icon → **Options**:

- **Close after (seconds):** 0–60. 0 closes right away.
- **Close tabs for:** a switch per app.

## Adding another app

1. Add a rule to `rules.js` (URL patterns, the app's URL scheme, and a couple of `examples` / `nonExamples`).
2. Add the matching URL pattern(s) to `content_scripts.matches` in `manifest.json`.
3. Run the tests. `test/rules.test.js` fails if a rule's examples aren't covered by the manifest.

## Permissions

Host access to the pages in the table above, plus `storage` for the options. No `tabs` permission, no tokens, no network requests.

## Tests

```sh
npm install
npm test
```

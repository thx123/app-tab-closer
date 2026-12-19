// The apps this extension cleans up after. Shared by content.js,
// background.js and options.js. To support another app: add a rule here and
// the matching URL pattern(s) to "content_scripts.matches" in manifest.json
// (test/rules.test.js fails if the two disagree).
//
// A rule fires on a page that hands a link off to a desktop app:
//   urls       pages the rule applies to (https only). A url entry matches
//              when `host` and `path` both match and `notHost` doesn't.
//   launch     the app's URL scheme. The page navigating to it is the
//              "app is opening" signal.
//   countdownOnOpen  true for redirect pages whose only job is to hand off
//              (Slack): the countdown starts as soon as the page opens,
//              without waiting for the app to take focus. Focus is no
//              signal there: for a link clicked in another app, the app
//              opens before Chrome activates, so the page never loses focus.
//   successHash  optional fragment the page sets after a launch it tried.
(function (root) {
  const RULES = [
    {
      id: "zoom",
      name: "Zoom",
      description: "Zoom meeting links (zoom.us /j/, /s/, /my/, /w/)",
      urls: [{ host: /(^|\.)zoom\.us$/, path: /^\/(j|s|my|w)\// }],
      launch: /^(zoommtg|zoomus):/i,
      successHash: "#success",
      examples: ["https://example.zoom.us/j/123456789?pwd=abc", "https://zoom.us/my/someone"],
      nonExamples: ["https://zoom.us/profile", "https://zoom.us.example.com/j/1"],
    },
    {
      id: "slack",
      name: "Slack",
      description: "Slack links (slack.com /archives, /app_redirect, /docs), never Slack in the browser (app.slack.com)",
      urls: [{ host: /(^|\.)slack\.com$/, notHost: /^app\.slack\.com$/, path: /^\/(archives|app_redirect|docs)(\/|$)/ }],
      launch: /^slack:/i,
      countdownOnOpen: true,
      examples: [
        "https://example.slack.com/archives/C0123456789/p1234567890123456",
        "https://example.slack.com/docs/T0123456789/F0123456789",
        "https://example.slack.com/app_redirect?channel=C1",
      ],
      nonExamples: ["https://app.slack.com/client/T1/C1", "https://app.slack.com/docs/T1/F1", "https://slack.com/pricing"],
    },
    {
      id: "teams",
      name: "Microsoft Teams",
      description: "Microsoft Teams meeting links",
      urls: [
        { host: /^teams\.microsoft\.com$/, path: /^\/l\/meetup-join\// },
        { host: /^teams\.live\.com$/, path: /^\/meet\// },
      ],
      launch: /^msteams:/i,
      examples: ["https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc/0", "https://teams.live.com/meet/123"],
      nonExamples: ["https://teams.microsoft.com/v2/", "https://teams.microsoft.com.example.com/l/meetup-join/1"],
    },
    {
      // app.t3.codes thread links (what T3 Code hands to outside apps) open
      // a chooser page; "Open in desktop app", or a remembered choice,
      // navigates to t3code://app/threads/...
      id: "t3code",
      name: "T3 Code",
      description: "T3 Code thread links (app.t3.codes/threads/...)",
      urls: [{ host: /^app\.t3\.codes$/, path: /^\/threads\/[^/]+\/[^/]+\/?$/ }],
      launch: /^t3code(-dev)?:/i,
      examples: ["https://app.t3.codes/threads/11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222"],
      nonExamples: ["https://app.t3.codes/", "https://app.t3.codes/settings", "https://app.t3.codes/threads/", "https://t3.codes/threads/a/b"],
    },
  ];

  const DEFAULTS = { delaySeconds: 5, disabled: [] };

  function matchRule(href) {
    let url;
    try {
      url = new URL(href);
    } catch {
      return null;
    }
    if (url.protocol !== "https:") return null;
    return (
      RULES.find((rule) =>
        rule.urls.some((u) => u.host.test(url.hostname) && !(u.notHost && u.notHost.test(url.hostname)) && u.path.test(url.pathname))
      ) || null
    );
  }

  root.APP_TAB_RULES = RULES;
  root.APP_TAB_DEFAULTS = DEFAULTS;
  root.matchTabRule = matchRule;
  if (typeof module !== "undefined") module.exports = { RULES, DEFAULTS, matchRule };
})(typeof globalThis !== "undefined" ? globalThis : self);

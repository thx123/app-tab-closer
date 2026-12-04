// Closes the tab a launch page asks to close. Content scripts can't
// window.close() a tab they didn't open, but the extension can remove it
// without the "tabs" permission.
importScripts("rules.js");

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "closeTab" || !sender.tab) return;
  // Only tabs still on a page one of our rules covers, in case something
  // else sends this.
  if (!matchTabRule(sender.url)) return;
  chrome.tabs.remove(sender.tab.id);
});

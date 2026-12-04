const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RULES, matchRule } = require("../rules.js");

test("every rule matches its examples and none of its non-examples", () => {
  for (const rule of RULES) {
    for (const url of rule.examples) assert.equal(matchRule(url)?.id, rule.id, url);
    for (const url of rule.nonExamples) assert.equal(matchRule(url), null, url);
  }
});

test("only https pages match", () => {
  assert.equal(matchRule("http://zoom.us/j/1"), null);
  assert.equal(matchRule("not a url"), null);
});

test("rule ids are unique", () => {
  assert.equal(new Set(RULES.map((r) => r.id)).size, RULES.length);
});

// manifest.json's match patterns must let the content script run on every
// example, or the rule is dead code.
function patternToRegExp(pattern) {
  const [, scheme, host, pathPart] = pattern.match(/^(https):\/\/([^/]+)(\/.*)$/);
  const escape = (s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  const hostRe = host.startsWith("*.") ? `(?:[^/]+\\.)?${escape(host.slice(2))}` : escape(host);
  return new RegExp(`^${scheme}://${hostRe}${escape(pathPart).replace(/\*/g, ".*")}$`);
}

test("manifest match patterns cover every rule example", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"));
  const patterns = manifest.content_scripts[0].matches.map(patternToRegExp);
  for (const rule of RULES) {
    for (const url of rule.examples) {
      assert.ok(patterns.some((re) => re.test(url)), `no manifest pattern matches ${url}`);
    }
  }
});

test("manifest loads rules.js before content.js", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8"));
  assert.deepEqual(manifest.content_scripts[0].js, ["rules.js", "content.js"]);
});

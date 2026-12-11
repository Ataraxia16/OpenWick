// What's new (lib/releases.js, public/js/release-notes.js): the release notes read from
// CHANGELOG.md, the version compared with the newest release, and the notes' bits of Markdown.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { parseVersion, compareVersions, versionStatus, parseChangelog, readChangelog } from "../lib/releases.js";
import { mdInline, releaseHtml } from "../public/js/release-notes.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

test("versions are compared by number, not as text", () => {
  assert.deepEqual(parseVersion("v0.5.1"), [0, 5, 1]);
  assert.deepEqual(parseVersion("1.10.0"), [1, 10, 0]);
  for (const bad of ["", "v1.2", "1.2.3-beta", "latest", null]) assert.equal(parseVersion(bad), null, String(bad));
  assert.ok(compareVersions("0.5.1", "0.5.10") < 0);
  assert.ok(compareVersions("v1.0.0", "0.9.9") > 0);
  assert.equal(compareVersions("0.5.1", "v0.5.1"), 0);
});

test("green when this is the newest release, grey when a newer one is out or GitHub can't be asked", () => {
  assert.equal(versionStatus("0.5.1", "0.5.1"), "latest");
  assert.equal(versionStatus("0.5.2", "0.5.1"), "latest", "a copy built from newer code");
  assert.equal(versionStatus("0.5.1", "0.6.0"), "old");
  assert.equal(versionStatus("0.5.1", null), "unknown");
});

test("the changelog's releases, newest first, with nested points; Unreleased is left out", () => {
  const text = ["# Changelog", "", "Intro.", "", "## Unreleased", "", "### Added", "", "- Not out yet.", "",
    "## v0.2.0", "", "### Added", "", "- **One.** First.", "  - A point under it.", "  - Another.", "- Two.", "", "### Fixed", "", "- Three.", "",
    "## v0.1.0", "", "The first release.", "", "- Plain item, no heading."].join("\r\n");
  const r = parseChangelog(text);
  assert.deepEqual(r.map((x) => x.version), ["0.2.0", "0.1.0"]);
  assert.deepEqual(r[0].groups.map((g) => g.title), ["Added", "Fixed"]);
  assert.deepEqual(r[0].groups[0].items, [{ text: "**One.** First.", sub: ["A point under it.", "Another."] }, { text: "Two.", sub: [] }]);
  assert.deepEqual(r[0].text, []);
  assert.deepEqual(r[1].text, ["The first release."]);
  assert.deepEqual(r[1].groups, [{ title: "", items: [{ text: "Plain item, no heading.", sub: [] }] }]);
});

test("the real CHANGELOG.md reads, and its newest release is package.json's version", () => {
  const rels = readChangelog(`${ROOT}/CHANGELOG.md`);
  const pkg = JSON.parse(fs.readFileSync(`${ROOT}/package.json`, "utf8"));
  assert.ok(rels.length >= 5);
  assert.equal(rels[0].version, pkg.version);
  for (const r of rels) assert.ok(r.text.length || r.groups.some((g) => g.items.length), `v${r.version} has notes`);
  assert.deepEqual(readChangelog(`${ROOT}/no-such-file.md`), []);
});

test("the notes' Markdown: bold, code and https links; everything else stays text", () => {
  assert.equal(mdInline("**Bold.** and `a<b`"), "<b>Bold.</b> and <code>a&lt;b</code>");
  assert.equal(mdInline("`**not bold**`"), "<code>**not bold**</code>");
  assert.equal(mdInline("**BSE symbols (`.BO`) are BSE**"), "<b>BSE symbols (<code>.BO</code>) are BSE</b>", "bold around code");
  assert.equal(mdInline("a\u00000\u0000b"), "a0b", "no stray placeholders");
  assert.match(mdInline("[the page](https://github.com/openwickhq/OpenWick)"), /^<a href="https:\/\/github.com\/openwickhq\/OpenWick" target="_blank" rel="noopener">the page<\/a>$/);
  assert.equal(mdInline("[x](javascript:alert(1))"), "[x](javascript:alert(1))");
  assert.equal(mdInline('<img src=x onerror="y">'), "&lt;img src=x onerror=&quot;y&quot;&gt;");
  const html = releaseHtml({ version: "0.2.0", text: ["Hello **there**."], groups: [{ title: "Added", items: [{ text: "One", sub: ["Under"] }] }] }, { current: true, label: (t) => `[${t}]` });
  assert.equal(html, '<section class="wn-rel current" id="v0.2.0"><h2>v0.2.0</h2><p>Hello <b>there</b>.</p><h3>[Added]</h3><ul><li>One<ul><li>Under</li></ul></li></ul></section>');
});

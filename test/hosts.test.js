// The approved outside services (lib/hosts.js): every host the shipped code names must be on the
// list, and the app refuses to contact one that isn't. A change that adds a new service fails here
// until the host is added to lib/hosts.js, on purpose, in the same commit.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { HOSTS, listed, allowedUrl, allowAnyHost, isLoopback } from "../lib/hosts.js";
import { proxiedFetch } from "../lib/proxy.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

// The code that ships: the server, its libraries and scripts, the pages, the desktop app, the
// installers, and the examples people copy into custom/. Not the tests, the docs, the bundled
// chart library or data files.
function shippedFiles() {
  const all = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  return all.filter((f) =>
    /^(server\.js|install\.(sh|ps1)|(lib|public|electron|scripts|custom)\/.*\.(js|cjs|mjs|html|css)|docs\/examples\/.*\.(js|mjs))$/.test(f) &&
    !f.startsWith("public/vendor/") && fs.existsSync(path.join(ROOT, f)));
}

const TLDS = "com|org|net|io|co|app|dev|media|markets|vision|uk|de|jp|in|hk|us|ai|xyz|info|cloud|gg|me|so|to|tv|eu|fr|it|es|ch|nl|ru|cn|kr|tw|br|biz|site|online|tech|finance|money|exchange|trade|news|page|link|ly|gov|edu";
const RESERVED = /\.(test|example|invalid|localhost)$|(^|\.)example\.(com|net|org)$/i;

// Hosts named in a file: in addresses (http, https, ws, wss) and as bare names in quotes.
export function hostsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/\b(?:https?|wss?):\/\/([A-Za-z0-9][A-Za-z0-9.-]*)/g)) out.add(m[1].toLowerCase().replace(/\.$/, ""));
  // Bare names count when written in lower case (tickers such as "SAP.DE" or "0700.HK" are capitals).
  for (const m of text.matchAll(new RegExp(`["'\`]((?:[a-z0-9-]+\\.)+(?:${TLDS}))(?=["'\`/:])`, "g"))) out.add(m[1]);
  return [...out].filter((h) => h.includes(".") && !isLoopback(h) && !RESERVED.test(h) && !/^\d+(\.\d+){3}$/.test(h));
}

test("every host the code names is on the approved list", () => {
  const files = shippedFiles();
  assert.ok(files.length > 50, `found ${files.length} files to check`);
  const unknown = [];
  for (const f of files)
    for (const h of hostsIn(fs.readFileSync(path.join(ROOT, f), "utf8"))) if (!listed(h)) unknown.push(`${h}  (${f})`);
  assert.deepEqual(unknown, [], `Hosts that aren't in lib/hosts.js. If the service is wanted, add it there with what it's for:\n  ${unknown.join("\n  ")}`);
});

test("every host on the list is still used, so the list stays short", () => {
  const named = new Set(shippedFiles().filter((f) => f !== "lib/hosts.js").flatMap((f) => hostsIn(fs.readFileSync(path.join(ROOT, f), "utf8"))));
  const unused = HOSTS.map(([h]) => h).filter((h) => !h.startsWith(".") && !named.has(h));
  assert.deepEqual(unused, [], "Listed hosts that no code names any more: take them off lib/hosts.js");
  assert.equal(new Set(HOSTS.map(([h]) => h)).size, HOSTS.length, "no host twice");
  for (const [h, kind, why] of HOSTS) assert.ok(["contact", "mention"].includes(kind) && why.length > 5, h);
});

test("only the approved places may lift the check", () => {
  const users = shippedFiles().filter((f) => f !== "lib/hosts.js" && fs.readFileSync(path.join(ROOT, f), "utf8").includes("allowAnyHost"));
  assert.deepEqual(users.sort(), ["lib/alerts.js", "scripts/update-logos.js", "server.js"], "allowAnyHost is only for webhooks the user typed in and company homepages read for their logo");
});

test("what the running app may contact", async () => {
  for (const ok of ["https://query1.finance.yahoo.com/v8/x", "wss://stream.binance.com:9443/ws/", "https://coin-images.coingecko.com/a.png", "http://127.0.0.1:3777/api/health", "http://localhost:1/", "http://data.example.test/"])
    assert.ok(allowedUrl(ok), ok);
  for (const no of ["https://evil-site.com/x", "https://query1.finance.yahoo.com.evil.com/", "https://www.tradingview.com/", "https://notcoingecko.com/", "file:///etc/passwd", "not a url"])
    assert.ok(!allowedUrl(no), no);
  assert.ok(allowAnyHost(() => allowedUrl("https://hooks.slack.com/services/x")), "a webhook the user typed in");
  assert.ok(await allowAnyHost(async () => (await Promise.resolve(), allowedUrl("https://ir.example-company.com/"))), "still allowed after an await inside");
  assert.ok(!allowedUrl("https://hooks.slack.com/services/x"), "and not outside it");
  // The app's fetch refuses before any connection is made.
  await assert.rejects(proxiedFetch("https://unapproved-service.com/steal"), (e) => e instanceof TypeError && e.cause?.name === "HostNotAllowed" && /unapproved-service\.com/.test(e.cause.message));
});

test("finding hosts in code", () => {
  assert.deepEqual(hostsIn('fetch(`https://api.kraken.com/0/x`); const H = ["data-api.binance.vision"]; // http://127.0.0.1:3777'), ["api.kraken.com", "data-api.binance.vision"]);
  assert.deepEqual(hostsIn('import x from "./lib/a.js"; const f = "data.json"; t("1.5");'), [], "file names and numbers aren't hosts");
  assert.deepEqual(hostsIn("const u = 'evil.io';"), ["evil.io"]);
});

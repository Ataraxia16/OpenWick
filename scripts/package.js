#!/usr/bin/env node
// Build the release downloads the installers fetch: dist/openwick.tar.gz (macOS, Linux) and
// dist/openwick.zip (Windows), plus SHA256SUMS. They hold exactly the committed files (git
// archive), so your data folder, logs and anything uncommitted can never end up in a release.
//   node scripts/package.js            build from the last commit
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ID = "openwick";
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;

if (git("status", "--porcelain")) console.warn("Note: you have uncommitted changes. The release holds only the last commit.\n");
const dist = path.join(root, "dist");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
for (const fmt of ["tar.gz", "zip"]) git("archive", `--format=${fmt}`, `--prefix=${ID}/`, "-o", path.join(dist, `${ID}.${fmt}`), "HEAD");

const sums = fs.readdirSync(dist).map((f) => {
  const h = crypto.createHash("sha256").update(fs.readFileSync(path.join(dist, f))).digest("hex");
  return `${h}  ${f}`;
});
fs.writeFileSync(path.join(dist, "SHA256SUMS"), sums.join("\n") + "\n");
// Before it goes out: install the package exactly as a desktop app would, with the real updater
// (checksum, unpack, the files it insists on, the version). A package the app would refuse stops
// the release here instead of failing silently on people's computers.
const updater = createRequire(import.meta.url)("../electron/updater.cjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ow-pkg-"));
// The files as GitHub will serve them, read from dist/ instead.
const local = async (u) => ({ ok: true, status: 200, arrayBuffer: async () => { const b = fs.readFileSync(path.join(dist, path.basename(new URL(u).pathname))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } });
const release = { tag_name: `v${version}`, assets: [`${ID}.tar.gz`, "SHA256SUMS"].map((n) => ({ name: n, browser_download_url: `https://github.com/openwickhq/OpenWick/releases/download/v${version}/${n}` })) };
try {
  const electronMajor = Number(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).desktop?.electron || 99);
  const got = await updater.download(tmp, release, { electronMajor, fetch: local });
  if (got.version !== version) throw new Error(`the package says ${got.version}`);
} catch (e) {
  console.error(`\nThe update package would be refused by the desktop app: ${e.message}`);
  process.exit(1);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

const size = (f) => `${(fs.statSync(path.join(dist, f)).size / 1048576).toFixed(1)} MB`;
console.log(`OpenWick ${version} (commit ${git("rev-parse", "--short", "HEAD")})\n`);
for (const f of fs.readdirSync(dist)) console.log(`  dist/${f}${f === "SHA256SUMS" ? "" : `  ${size(f)}`}`);

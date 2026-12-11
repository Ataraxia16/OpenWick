// The desktop app's self-update (electron/updater.cjs): packages are checked and unpacked
// safely, the right version is started, and a broken or skipped one never is.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const up = require("../electron/updater.cjs");
const ROOT = fileURLToPath(new URL("..", import.meta.url));

// A minimal ustar archive, like `git archive --prefix=openwick/` writes.
function tar(files) {
  const blocks = [];
  for (const [name, content] of Object.entries(files)) {
    const body = Buffer.from(content);
    const h = Buffer.alloc(512);
    h.write(name, 0, 100, "utf8");
    h.write("0000644\0", 100);
    h.write("0000000\0", 108);
    h.write("0000000\0", 116);
    h.write(body.length.toString(8).padStart(11, "0") + "\0", 124);
    h.write("00000000000\0", 136);
    h.write("        ", 148);
    h.write("0", 156);
    h.write("ustar\0", 257);
    h.write("00", 263);
    let sum = 0;
    for (const b of h) sum += b;
    h.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
    blocks.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}
const appFiles = (version, electron = 45) => ({
  "openwick/package.json": JSON.stringify({ name: "openwick", version, desktop: { electron } }),
  "openwick/server.js": "// server",
  "openwick/electron/app.cjs": "// app",
  "openwick/public/index.html": "<!doctype html>",
});
// A fake GitHub release serving the package and its checksum.
function release(version, files, { badSum = false } = {}) {
  const gz = zlib.gzipSync(tar(files));
  const sum = badSum ? "0".repeat(64) : crypto.createHash("sha256").update(gz).digest("hex");
  const dl = `https://github.com/openwickhq/OpenWick/releases/download/v${version}/`;
  const served = { [`${dl}openwick.tar.gz`]: gz, [`${dl}SHA256SUMS`]: Buffer.from(`${sum}  openwick.tar.gz\nabc  openwick.zip\n`) };
  const fetch = async (u) => ({ ok: !!served[u], status: served[u] ? 200 : 404, arrayBuffer: async () => served[u] });
  return {
    rel: { tag_name: `v${version}`, html_url: "https://x/rel", assets: [{ name: "openwick.tar.gz", browser_download_url: `${dl}openwick.tar.gz` }, { name: "SHA256SUMS", browser_download_url: `${dl}SHA256SUMS` }] },
    fetch,
  };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ow-upd-"));
function installedApp(version) {
  const d = tmp();
  fs.writeFileSync(path.join(d, "package.json"), JSON.stringify({ version, desktop: { electron: 45 } }));
  return d;
}

test("updater: version order", () => {
  assert.ok(up.newer("0.3.1", "0.3.0"));
  assert.ok(up.newer("v0.10.0", "0.9.9"));
  assert.ok(!up.newer("0.3.0", "0.3.0"));
  assert.ok(!up.newer("0.2.9", "0.3.0"));
});

test("updater: unpacking never writes outside its folder", () => {
  const d = tmp();
  const n = up.untar(tar({ "openwick/ok.txt": "fine", "openwick/../../evil.txt": "no", "openwick/a/../../evil2.txt": "no" }), d, 1);
  assert.equal(n, 1);
  assert.equal(fs.readFileSync(path.join(d, "ok.txt"), "utf8"), "fine");
  assert.ok(!fs.existsSync(path.join(d, "..", "evil.txt")));
  assert.ok(!fs.existsSync(path.join(path.dirname(d), "evil2.txt")));
});

test("updater: download checks the checksum and the Electron version", async () => {
  const home = tmp();
  const good = release("0.3.1", appFiles("0.3.1"));
  const r = await up.download(home, good.rel, { electronMajor: 45, fetch: good.fetch });
  assert.equal(r.version, "0.3.1");
  assert.ok(up.ready(home, "0.3.1"));
  // A wrong checksum: rejected, nothing left behind.
  const bad = release("0.3.2", appFiles("0.3.2"), { badSum: true });
  await assert.rejects(up.download(home, bad.rel, { electronMajor: 45, fetch: bad.fetch }), (e) => e.reason === "checksum");
  assert.ok(!up.ready(home, "0.3.2"));
  // Files from anywhere but the release's own downloads on GitHub: refused before anything is fetched.
  for (const url of ["https://evil-site.com/openwick.tar.gz", "http://github.com/o/r/releases/download/v0.3.3/openwick.tar.gz", "https://github.com/o/r/releases/download/v9.9.9/openwick.tar.gz", "https://github.com.evil-site.com/o/r/releases/download/v0.3.3/x"]) {
    const elsewhere = release("0.3.3", appFiles("0.3.3"));
    elsewhere.rel.assets[0].browser_download_url = url;
    let fetched = false;
    await assert.rejects(up.download(home, elsewhere.rel, { electronMajor: 45, fetch: async (u) => ((fetched = true), elsewhere.fetch(u)) }), (e) => e.reason === "no-package", url);
    assert.equal(fetched, false, url);
  }
  // Built for a newer Electron: the installer is needed instead.
  const newer = release("0.4.0", appFiles("0.4.0", 46));
  await assert.rejects(up.download(home, newer.rel, { electronMajor: 45, fetch: newer.fetch }), (e) => e.reason === "needs-installer");
  assert.ok(!up.ready(home, "0.4.0"));
  // A release without an update package.
  await assert.rejects(up.download(home, { tag_name: "v0.4.1", assets: [] }, { electronMajor: 45, fetch: good.fetch }), (e) => e.reason === "no-package");
});

test("updater: start-up picks a working newer version, and falls back from a broken one", async () => {
  const home = tmp();
  const installed = installedApp("0.3.0");
  assert.equal(up.pickVersion(home, installed, 45), null, "nothing downloaded: the installed app");
  const a = release("0.3.1", appFiles("0.3.1"));
  await up.download(home, a.rel, { electronMajor: 45, fetch: a.fetch });
  const dir = up.pickVersion(home, installed, 45);
  assert.ok(dir && dir.endsWith("0.3.1"));
  up.confirm(home, "0.3.1");
  assert.ok(up.pickVersion(home, installed, 45)?.endsWith("0.3.1"), "confirmed: used again");
  up.confirm(home, "0.3.1");
  // 0.3.2 starts but never confirms (its window never opened): the next start goes back to 0.3.1.
  const b = release("0.3.2", appFiles("0.3.2"));
  await up.download(home, b.rel, { electronMajor: 45, fetch: b.fetch });
  assert.ok(up.pickVersion(home, installed, 45).endsWith("0.3.2"));
  assert.ok(up.pickVersion(home, installed, 45).endsWith("0.3.1"), "the broken one is set aside");
  // An older Electron than a download needs: the installed app.
  assert.equal(up.pickVersion(home, installed, 44), null);
});

test("updater: an installer run (upgrade or rollback) clears downloads; skip is remembered", async () => {
  const home = tmp();
  const a = release("0.3.1", appFiles("0.3.1"));
  await up.download(home, a.rel, { electronMajor: 45, fetch: a.fetch });
  assert.ok(up.pickVersion(home, installedApp("0.3.0"), 45));
  // Rolled back by installing 0.2.0: what was downloaded is cleared and the installer's version runs.
  assert.equal(up.pickVersion(home, installedApp("0.2.0"), 45), null);
  assert.equal(up.downloaded(home).length, 0);
  // Skip this version.
  const installed = installedApp("0.3.0");
  up.pickVersion(home, installed, 45);
  await up.download(home, a.rel, { electronMajor: 45, fetch: a.fetch });
  up.skip(home, "0.3.1");
  assert.ok(up.skipped(home, "0.3.1"));
  assert.equal(up.pickVersion(home, installed, 45), null);
});

test("updater: package.json's desktop.electron matches the Electron the installers are built with", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const yml = fs.readFileSync(path.join(ROOT, "electron", "builder.yml"), "utf8");
  const built = parseInt(/electronVersion:\s*(\d+)/.exec(yml)[1], 10);
  assert.equal(pkg.desktop.electron, built, "update package.json desktop.electron when Electron changes");
  assert.match(pkg.scripts.desktop, new RegExp(`electron@${built}\\.`));
});

// The update package is `git archive` of the repo (scripts/package.js). It must hold everything the
// updater insists on, or every installed app refuses the update without a word (v0.4.0 did).
test("the release archive holds the files the updater needs", async () => {
  const { execFileSync } = await import("node:child_process");
  let list;
  try {
    list = execFileSync("git", ["archive", "--format=tar", "--worktree-attributes", "--prefix=openwick/", "HEAD"], { cwd: ROOT, maxBuffer: 1 << 30 });
  } catch {
    return; // not a git checkout (an unpacked release): nothing to check
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ow-arch-"));
  try {
    up.untar(list, dir, 1);
    for (const f of ["package.json", "server.js", "electron/app.cjs", "electron/main.cjs", "electron/updater.cjs", "public/index.html", "electron/icon.png"]) {
      assert.ok(fs.existsSync(path.join(dir, f)), `${f} is in the release archive`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the portable Windows app keeps its data next to the .exe and links to the new portable .exe", () => {
  assert.equal(up.portableHome({}), null, "an installed or source copy isn't portable");
  assert.equal(up.portableHome({ PORTABLE_EXECUTABLE_DIR: path.join("/media", "usb", "OpenWick") }), path.join("/media", "usb", "OpenWick", "OpenWick-data"));
  const rel = (names) => ({ tag_name: "v0.5.0", assets: names.map((name) => ({ name, browser_download_url: `https://github.com/o/r/releases/download/v0.5.0/${name}` })) });
  assert.equal(
    up.portableDownload(rel(["OpenWick-0.5.0-win-x64-setup.exe", "OpenWick-0.5.0-win-x64-portable.exe", "openwick.tar.gz"])),
    "https://github.com/o/r/releases/download/v0.5.0/OpenWick-0.5.0-win-x64-portable.exe",
  );
  // A release without one (older ones), or an odd link, sends people to the download page.
  assert.equal(up.portableDownload(rel(["OpenWick-0.4.3-win-x64.exe"])), up.DOWNLOAD_PAGE);
  assert.equal(up.portableDownload({ assets: [{ name: "OpenWick-0.5.0-win-x64-portable.exe", browser_download_url: "javascript:x" }] }), up.DOWNLOAD_PAGE);
  assert.equal(up.portableDownload(null), up.DOWNLOAD_PAGE);
});

test("the Windows installer and portable app have their own file names, and a release uploads both", () => {
  const yml = fs.readFileSync(path.join(ROOT, "electron", "builder.yml"), "utf8").replace(/\r\n/g, "\n"); // CRLF on a Windows checkout
  assert.match(yml, /^\s*target: \[nsis, portable\]/m);
  const name = (section) => new RegExp(`^${section}:\\n(?:[ \\t]+.*\\n)*?[ \\t]+artifactName: (\\S+)`, "m").exec(yml)?.[1];
  assert.equal(name("nsis"), "OpenWick-${version}-win-${arch}-setup.${ext}");
  assert.equal(name("portable"), "OpenWick-${version}-win-${arch}-portable.${ext}");
  const release = fs.readFileSync(path.join(ROOT, ".github", "workflows", "release.yml"), "utf8");
  for (const f of ["*-setup.exe", "*-portable.exe", "*.dmg", "*.AppImage", "*.deb"]) assert.ok(release.includes(`dist/desktop/${f}`), f);
});

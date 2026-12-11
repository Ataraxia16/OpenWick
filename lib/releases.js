// What's new: the release notes from CHANGELOG.md (each "## vX.Y.Z" section, newest first), and
// whether this copy is the newest release on GitHub. The home page shows the version in green when
// it is, in grey when a newer one is out; /whats-new shows the notes.
import fs from "node:fs";
import { getJson, cached } from "./providers.js";

export const REPO = "openwickhq/OpenWick";
export const RELEASES_URL = `https://github.com/${REPO}/releases`;

// "v1.2.3" or "1.2.3" → [1, 2, 3]; anything else → null.
export function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? "").trim());
  return m ? m.slice(1).map(Number) : null;
}

// Negative when a is older than b, positive when newer, 0 when the same or either can't be read.
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

// "latest": this is the newest release (or newer, a copy built from the code); "old": a newer
// release is out; "unknown": GitHub couldn't be asked.
export function versionStatus(current, latest) {
  if (!parseVersion(current) || !parseVersion(latest)) return "unknown";
  return compareVersions(current, latest) < 0 ? "old" : "latest";
}

// CHANGELOG.md → [{ version: "0.5.1", text: [paragraphs], groups: [{ title: "Added", items: [{ text, sub: [text…] }] }] }],
// newest first. Only released versions: the Unreleased section isn't in a release yet. An indented
// "  - " line is a point under the item above it; a line of plain text is a paragraph.
export function parseChangelog(text) {
  const releases = [];
  let rel = null, group = null;
  for (const raw of String(text || "").replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const h2 = /^## (.+)$/.exec(line);
    if (h2) {
      const v = parseVersion(h2[1]);
      rel = v ? { version: v.join("."), text: [], groups: [] } : null;
      if (rel) releases.push(rel);
      group = null;
      continue;
    }
    if (!rel) continue;
    const h3 = /^### (.+)$/.exec(line);
    if (h3) {
      rel.groups.push((group = { title: h3[1].trim(), items: [] }));
      continue;
    }
    const li = /^(\s*)[-*] (.+)$/.exec(line);
    if (!li) {
      if (line.trim()) rel.text.push(line.trim());
      continue;
    }
    if (!group) rel.groups.push((group = { title: "", items: [] }));
    const last = group.items.at(-1);
    if (li[1].length && last) last.sub.push(li[2].trim());
    else group.items.push({ text: li[2].trim(), sub: [] });
  }
  return releases;
}

export function readChangelog(file) {
  try {
    return parseChangelog(fs.readFileSync(file, "utf8"));
  } catch {
    return [];
  }
}

// The newest release on GitHub, asked at most every 6 hours (through the proxy setting, like every
// other request). { version, url } or null when GitHub can't be reached (or OW_OFFLINE is set, as in
// the offline tests).
export async function latestRelease() {
  if (process.env.OW_OFFLINE === "1") return null;
  try {
    const r = await cached("github:latest-release", 6 * 3600e3, () =>
      getJson(`https://api.github.com/repos/${REPO}/releases/latest`, { Accept: "application/vnd.github+json" }),
    );
    const v = parseVersion(r?.tag_name);
    if (!v) return null;
    const url = typeof r.html_url === "string" && r.html_url.startsWith("https://github.com/") ? r.html_url : RELEASES_URL;
    return { version: v.join("."), url };
  } catch {
    return null;
  }
}

export async function versionInfo(current) {
  const latest = await latestRelease();
  return { version: current, latest: latest?.version ?? null, url: latest?.url ?? RELEASES_URL, status: versionStatus(current, latest?.version) };
}

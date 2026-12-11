// What's new: the release notes of the newest version in this copy's CHANGELOG.md, marked when it's
// this copy's version, and a line saying whether it's the newest release on GitHub. Older versions
// are on GitHub (the link at the top).
import { api, esc } from "./api.js";
import { $, mountSite } from "./site.js";
import { loc, locx, lang } from "./i18n.js";
import { releaseHtml } from "./release-notes.js";

// The headings CHANGELOG.md uses, translated where they're shown.
const HEADINGS = [locx("Added"), locx("Changed"), locx("Fixed"), locx("New")];

await mountSite("");

const [log, ver] = await Promise.all([api.get("/api/changelog").catch(() => null), api.get("/api/version").catch(() => null)]);
const version = log?.version || ver?.version || "";

const status = $("#status");
const latest = ver?.status === "latest";
status.className = `wn-status ${latest ? "live" : "old"}`;
status.innerHTML = `<span class="wn-dot"></span>${
  ver?.status === "latest"
    ? esc(loc("You have v{version}, the newest version.", { version }))
    : ver?.status === "old"
      ? `${esc(loc("You have v{version}. Version {latest} is out.", { version, latest: ver.latest }))} <a href="${esc(ver.url)}" target="_blank" rel="noopener">${esc(loc("See the release"))}</a>`
      : esc(loc("You have v{version}. GitHub couldn't be reached to check for a newer version.", { version }))
}${lang === "en" ? "" : ` <span class="muted">${esc(loc("The release notes are in English."))}</span>`}`;

const last = log?.releases?.[0];
$("#notes").innerHTML = last
  ? releaseHtml(last, { current: last.version === version, label: (t) => (HEADINGS.includes(t) ? loc(t) : t) })
  : `<div class="empty">${esc(loc("The release notes aren't in this copy of OpenWick."))}</div>`;
// Mark this copy's version.
const mine = document.getElementById(`v${version}`);
if (mine) mine.querySelector("h2").insertAdjacentHTML("beforeend", ` <span class="wn-tag${latest ? " live" : ""}">${esc(loc("Your version"))}</span>`);

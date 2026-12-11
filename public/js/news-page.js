// News page: the picked country's market headlines and crypto's, or headlines for one stock or coin.
import { api, esc, fmtPct } from "./api.js";
import { $, mountSite, ago, newsNote, pageUrl, cls } from "./site.js";
import { home, countryCode } from "./country.js";
import { loc } from "./i18n.js";
const C_CODE = countryCode();

const H = home();
const MARKET = H.news; // "india", "market:US"…
const qp = new URLSearchParams(location.search);
let topic = qp.get("symbol") ? null : qp.get("topic") === "crypto" ? "crypto" : MARKET;

// The companies and coins a headline names, as small tags; their price moves fill in once fetched.
const tagLabel = (id) => String(id).split(":").pop().replace(/\.(NS|BO|L|T|DE|HK)$/, "").replace(/USDT$/, "");
const tags = (n) =>
  n.symbols?.length
    ? `<span class="n-tags">${n.symbols.map((s) => `<span class="n-tag" data-sym="${esc(s)}" title="${esc(s)}">${esc(tagLabel(s))}<i></i></span>`).join("")}</span>`
    : "";
async function fillTags(items) {
  const ids = [...new Set(items.flatMap((n) => n.symbols || []))];
  if (!ids.length) return;
  const q = await api.get(`/api/quotes?symbols=${encodeURIComponent(ids.join(","))}`).catch(() => ({}));
  for (const el of document.querySelectorAll("#list .n-tag")) {
    const r = q[el.dataset.sym];
    if (!r) continue;
    if (r.title) el.title = r.title;
    if (r.changePct == null) continue;
    el.querySelector("i").textContent = fmtPct(r.changePct);
    el.querySelector("i").className = cls(r.changePct);
  }
}

async function show(symbol, label) {
  document.querySelectorAll("#topics button").forEach((b) => b.classList.toggle("active", b.dataset.t === symbol));
  $("#list").innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  $("#newsNote").textContent = "";
  try {
    const r = await api.get(`/api/news?symbol=${encodeURIComponent(symbol)}`);
    $("#newsNote").textContent = newsNote(r);
    const items = r.items || [];
    $("#list").innerHTML = items.length
      ? items.map((n, i) => `<a class="story ${i === 0 ? "lead" : ""}" href="${esc(n.url)}" target="_blank" rel="noopener">
          <span class="src">${esc(n.source || "")}${n.time ? ` · ${esc(ago(n.time))}` : ""}</span>
          <b>${esc(n.title)}</b>
          ${n.summary ? `<p>${esc(n.summary)}</p>` : ""}
          ${tags(n)}
        </a>`).join("")
      : `<div class="empty">${loc("No headlines right now.")}</div>`;
    fillTags(items);
  } catch (e) {
    $("#list").innerHTML = `<div class="empty">${loc("News isn't loading right now ({error}).", { error: esc(e.message) })}</div>`;
  }
}

// A tag opens that company's or coin's page instead of the article.
$("#list").addEventListener("click", (e) => {
  const tag = e.target.closest(".n-tag");
  if (!tag) return;
  e.preventDefault();
  location.href = pageUrl(tag.dataset.sym);
});

$("#topics").onclick = (e) => {
  const t = e.target.closest("[data-t]")?.dataset.t;
  if (!t) return;
  $("#forSym").value = "";
  history.replaceState(null, "", t === "crypto" ? "/news?topic=crypto" : "/news");
  show(t);
};
$("#forSym").onkeydown = (e) => {
  const q = $("#forSym").value.trim();
  if (e.key !== "Enter" || !q) return;
  history.replaceState(null, "", `/news?symbol=${encodeURIComponent(q)}`);
  show(q, q);
};

await mountSite("news");
{
  const b = $("#topics").querySelector('[data-t="india"]');
  b.dataset.t = MARKET;
  b.textContent = loc(H.marketsHead);
  const eg = { US: "AAPL, NVDA", GB: "SHEL, AZN", JP: "Toyota, 7203", DE: "SAP, Siemens", HK: "Tencent, 0700" }[C_CODE];
  if (eg) $("#forSym").placeholder = loc("News for a stock or coin: {examples}, SOL…", { examples: eg });
}
if (topic) show(topic);
else {
  $("#forSym").value = qp.get("symbol");
  show(qp.get("symbol"), qp.get("symbol"));
}
setInterval(() => {
  if (!$("#forSym").value) show(document.querySelector("#topics .active")?.dataset.t || MARKET);
}, 10 * 60e3);

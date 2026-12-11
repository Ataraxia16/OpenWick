// Shared top bar for the full pages (home, screener, heatmap, news): logo, search with Ctrl+K,
// page links, light/dark switch and the "Charts" button.
import { api, esc, fmtNum, ticker, logoUrl, logoImg } from "./api.js";
import { loc, locx, lang, LANGS, savedLang, setLang } from "./i18n.js";
import { FILTERS, POPULAR, POPULAR_TITLE, categoryOf, recentSymbols, rememberSymbol, localSearch } from "./sym-search.js";
import INDEX_NAMES from "./index-names.js";
import SYMBOLS from "./symbol-index.js";
import { askText, notice } from "./dialog.js";
import "./selects.js";
import { country, setCountry, PICKS, placeName } from "./country.js";
import { firstRun } from "./first-run.js";
import { exchangeStatus } from "./market-status.js";
import { adoptOld, onThemeChange as onTheme, toggleTheme } from "./theme.js";
import { EXCHANGES, sessionNow, shortName, bigMoney } from "../lib/markets.js";

// The captions the server sends (lib/market-info.js), translated here.
locx("Latest Indian market headlines"); locx("Latest crypto headlines"); locx("Latest {place} market headlines");
locx("Headlines about {name}"); locx("No recent headlines about {name}, so these are the latest {place} market headlines");
locx("{place} market headlines (for {index})"); locx("No recent headlines about {name}, so these are the latest Indian market headlines");
locx("Indian market headlines (for {index})"); locx("Headlines mentioning {name}");
locx("Few headlines mention {name} right now, so these are the latest crypto headlines"); locx("Headlines for {name} from Nasdaq");
locx("No headlines found for {name}"); locx("No headlines for this symbol.");
export const newsNote = (r) => (r?.noteKey ? loc(r.noteKey, { ...r.noteVars, ...(r.noteVars?.place ? { place: loc(r.noteVars.place) } : {}) }) : r?.note || "");

export const $ = (s, el = document) => el.querySelector(s);
export const chartUrl = (sym) => `/chart?symbol=${encodeURIComponent(sym)}`;
// Stocks and indices on OpenWick's lists have their own page (/symbol/RELIANCE, /symbol/NIFTY-50,
// /symbol/AAPL.US, /symbol/SHEL.L, /symbol/S-AND-P-500); the rest open the chart.
let LISTED = null;
const listed = (s) => (LISTED ||= new Set(SYMBOLS.filter((r) => r[2] === "stock").map((r) => r[0]))).has(s);
export const pageUrl = (sym) => {
  const s = String(sym || "");
  if (/^US:/.test(s)) return listed(s) ? `/symbol/${encodeURIComponent(s.slice(3))}.US` : chartUrl(s);
  if (/^YAHOO:.+\.(L|T|DE|HK)$/.test(s) && !INDEX_NAMES[s.slice(6)]) return listed(s) ? `/symbol/${encodeURIComponent(s.slice(6))}` : chartUrl(s);
  if (!/^YAHOO:/.test(s) || /\.BO$/.test(s)) return chartUrl(s);
  const t = s.slice(6);
  if (INDEX_NAMES[t]) return `/symbol/${INDEX_NAMES[t].toUpperCase().replace(/&/g, " AND ").replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  return `/symbol/${encodeURIComponent(t.endsWith(".NS") ? t.slice(0, -3) : t)}`;
};
export const cls = (v) => (v == null ? "" : v >= 0 ? "up" : "down");

const LOGO = `<img src="/img/logo.svg" width="30" height="30" alt="" />`;
const LINKS = [
  ["markets", "/movers", loc("Markets")],
  ["screener", "/screener", loc("Screener")],
  ["heatmap", "/heatmap", loc("Heatmap")],
  ["news", "/news", loc("News")],
  ["portfolio", "/portfolio", loc("Portfolio")],
  ["journal", "/journal", loc("Journal")],
];
const NOTES_ICON = '<svg viewBox="0 0 24 24"><path d="M14 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM14 4v5h5M8.5 13h7M8.5 16.5h4.5" /></svg>';
const LANG_ICON = '<svg viewBox="0 0 24 24"><path d="M4 5.5h9M8.5 3.5v2M11 5.5c-.6 3.4-2.8 6.4-6.5 8.5M6.5 9c1.2 2.2 3 3.8 5.2 4.8M12.5 20.5l4-9 4 9M14 17.5h5" /></svg>';
// The language button's label: short, so the top bar keeps its room.
const LANG_SHORT = { en: "EN", "zh-CN": "简体", "zh-TW": "繁體", ja: "日本語", ko: "한국어", es: "ES", "pt-BR": "PT", de: "DE", fr: "FR", it: "IT" };
const GLOBE_ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.5 3.6 5.3 3.6 8.5s-1.2 6-3.6 8.5c-2.4-2.5-3.6-5.3-3.6-8.5s1.2-6 3.6-8.5z" /></svg>';
// Pages redraw their charts and colours when the theme changes (theme.js), with the base: "dark" or "light".
export const onThemeChange = (fn) => onTheme((base) => fn(base));

// Live search box with filter tabs (All, Stocks, Indices, Crypto, Forex). Empty, it suggests your
// recent symbols and popular ones; typing shows matches. Results open the stock or index page (others
// the chart); Enter opens the highlighted one, or whatever was typed.
export function wireSearch(input, box) {
  let results = [], items = [], sel = 0, timer, filter = "all", loading = false;
  const keep = (r) => filter === "all" || categoryOf(r) === filter;
  const rowHtml = (r, i) => `<a href="${pageUrl(r.symbol)}" data-i="${i}" class="${i === sel ? "sel" : ""}"><b class="with-logo">${logoUrl(r.symbol) ? `<span class="badge logo sm" data-bg="transparent" data-t="">${logoImg(logoUrl(r.symbol))}</span>` : ""}${esc(ticker(r.symbol))}</b><span class="t">${esc(r.exchange || r.type || "")}</span><span class="n">${esc(r.name || "")}</span></a>`;
  const draw = (open = true) => {
    const q = input.value.trim();
    const chips = `<div class="hs-filters">${FILTERS.map(([k, l]) => `<button type="button" data-f="${k}" class="${k === filter ? "on" : ""}">${l}</button>`).join("")}</div>`;
    let html = "";
    if (!q) {
      const recent = recentSymbols().filter(keep).slice(0, 5);
      const seen = new Set(recent.map((r) => r.symbol));
      const popular = POPULAR[filter].filter((r) => !seen.has(r.symbol));
      items = [...recent, ...popular];
      let i = 0;
      if (recent.length) html += `<div class="hs-h">${loc("Recent")}</div>${recent.map((r) => rowHtml(r, i++)).join("")}`;
      html += `<div class="hs-h">${loc(POPULAR_TITLE.all)}</div>${popular.map((r) => rowHtml(r, i++)).join("")}`;
    } else {
      items = results.filter(keep).slice(0, 12);
      const allFilters = filter === "all";
      html = items.map(rowHtml).join("") || `<div class="hs-empty">${loading ? loc("Searching…") : loc(allFilters ? "Nothing found for “{q}”. Press Enter to open it on the chart." : "Nothing found for “{q}” here. Press Enter to open it on the chart.", { q: esc(q) })}</div>`;
    }
    box.innerHTML = chips + html;
    box.classList.toggle("open", open);
  };
  const remember = (r) => r && rememberSymbol({ symbol: r.symbol, name: r.name, type: r.type, exchange: r.exchange });
  // Built-in matches at once; the server's extra ones join the end when they arrive.
  const run = () => {
    clearTimeout(timer);
    const q = input.value.trim();
    sel = 0;
    results = localSearch(q);
    loading = false;
    draw();
    if (q.length < 2) return;
    loading = !results.length;
    timer = setTimeout(async () => {
      let r = [];
      try { r = await api.search(q); } catch { r = []; }
      if (input.value.trim() !== q) return;
      const have = new Set(results.map((x) => x.symbol));
      const extra = r.filter((x) => !have.has(x.symbol));
      loading = false;
      if (!extra.length && results.length) return;
      results = [...results, ...extra];
      draw();
    }, 250);
  };
  input.oninput = run;
  // Clicking the filter tabs mustn't take the focus away (that would close the list).
  box.onmousedown = (e) => e.target.closest("[data-f]") && e.preventDefault();
  box.onclick = (e) => {
    const f = e.target.closest("[data-f]");
    if (f) { filter = f.dataset.f; sel = 0; draw(); return; }
    const a = e.target.closest("a[data-i]");
    if (a) remember(items[Number(a.dataset.i)]);
  };
  input.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length);
      draw();
      box.querySelector("a.sel")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      const q = input.value.trim();
      if (items[sel]) { remember(items[sel]); location.href = pageUrl(items[sel].symbol); }
      else if (q) location.href = chartUrl(q);
    } else if (e.key === "Escape") {
      box.classList.remove("open");
      input.blur();
    }
  };
  input.onblur = () => setTimeout(() => box.classList.remove("open"), 150);
  input.onfocus = () => draw();
}

// ---------- "Add to watchlist" (star buttons and the list menu) ----------
// Any element with data-watch="<symbol>" opens a menu of your watchlists with ticks; picking one
// adds or removes the symbol there. The chart page picks up the change straight away.
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>';
let WL = null;
async function loadWatchlists() {
  const st = (await api.get("/api/state")) || {};
  WL = { lists: st.watchlists || { Main: [] }, active: st.activeWatchlist };
  return WL;
}
export const inWatchlist = (sym) => !!WL && Object.values(WL.lists).some((l) => l.includes(sym));
export const starButton = (sym, label = "") =>
  `<button type="button" class="wstar ${inWatchlist(sym) ? "on" : ""} ${label ? "labelled" : ""}" data-watch="${esc(sym)}" title="${loc("Add to a watchlist")}">${STAR}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
const markStars = (sym) => document.querySelectorAll("[data-watch]").forEach((b) => b.dataset.watch === sym && b.classList.toggle("on", inWatchlist(sym)));

export async function openWatchMenu(sym, x, y) {
  document.querySelector(".wpop")?.remove();
  try {
    await loadWatchlists();
  } catch {
    return;
  }
  const m = document.createElement("div");
  m.className = "wpop";
  const draw = () => {
    m.innerHTML = `<div class="wpop-h">${loc("Add {symbol} to", { symbol: esc(ticker(sym)) })}</div>${Object.entries(WL.lists)
      .map(([n, l]) => `<button data-l="${esc(n)}" class="${l.includes(sym) ? "in" : ""}"><span class="tick">${l.includes(sym) ? "✓" : ""}</span><span>${esc(n)}</span><span class="n">${l.filter((s) => !s.startsWith("###")).length}</span></button>`)
      .join("")}<button data-new="1"><span class="tick">+</span><span>${loc("New list…")}</span></button>`;
  };
  draw();
  document.body.appendChild(m);
  m.style.left = `${Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8))}px`;
  m.style.top = `${Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8))}px`;
  m.onclick = async (e) => {
    e.stopPropagation();
    const b = e.target.closest("button");
    if (!b) return;
    let body;
    if (b.dataset.new) {
      const name = await askText(loc("Name for the new list:"), "", { ok: loc("Create"), field: { placeholder: loc("e.g. Swing ideas"), max: 60 } });
      if (!name?.trim()) return;
      body = { action: "create", list: name.trim(), symbol: sym };
    } else body = { action: WL.lists[b.dataset.l].includes(sym) ? "remove" : "add", list: b.dataset.l, symbol: sym };
    try {
      const r = await api.post("/api/watchlist", body);
      WL.lists = r.watchlists;
      draw();
      markStars(sym);
    } catch (err) {
      notice(err.message);
    }
  };
  setTimeout(() => document.addEventListener("click", function close(e) {
    if (m.contains(e.target)) return document.addEventListener("click", close, { once: true });
    m.remove();
  }, { once: true }));
}

// The country picker's menu: each market with its exchange and whether it's open now.
function openCountryMenu(btn) {
  document.querySelector(".country-menu")?.remove();
  const cur = country().code;
  const m = document.createElement("div");
  m.className = "dd-menu country-menu";
  m.setAttribute("role", "menu");
  m.innerHTML = `<div class="cm-title">${loc("Market")}</div>${PICKS.map((c) => {
    const st = sessionNow(c.ex);
    return `<button role="menuitemradio" aria-checked="${c.code === cur}" data-c="${c.code}" class="${c.code === cur ? "on" : ""}"><span class="cm-name">${esc(loc(c.name))}</span><span class="cm-ex">${esc(loc(EXCHANGES[c.ex].name))}</span><span class="cm-dot ${st.open ? "open" : ""}" title="${esc(exchangeStatus(c.ex).text)}"></span></button>`;
  }).join("")}<div class="cm-foot">${loc("Charts, watchlists and notes work for every market, whichever is picked. Crypto is on every page.")}</div>`;
  document.body.append(m);
  const r = btn.getBoundingClientRect();
  m.style.top = `${r.bottom + 8}px`;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  m.onclick = (e) => {
    const c = e.target.closest("[data-c]")?.dataset.c;
    if (c && c !== cur) setCountry(c);
    else if (c) m.remove();
  };
  wireMenu(m, btn);
}

// Arrow keys move through a top-bar menu, Escape closes it, and a click outside it closes it.
function wireMenu(m, btn) {
  m.querySelector("button.on")?.focus();
  m.onkeydown = (e) => {
    const items = [...m.querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
    } else if (e.key === "Escape") {
      m.remove();
      btn.focus();
    }
  };
  setTimeout(() => document.addEventListener("click", function close(ev) {
    if (m.contains(ev.target)) return document.addEventListener("click", close, { once: true });
    m.remove();
  }, { once: true }));
}

// The language picker's menu, the same choice as Settings → General → Language. A new language
// loads the page again in it.
function openLangMenu(btn) {
  document.querySelector(".country-menu")?.remove();
  const cur = savedLang();
  const m = document.createElement("div");
  m.className = "dd-menu country-menu lang-menu";
  m.setAttribute("role", "menu");
  m.innerHTML = `<div class="cm-title">${loc("Language")}</div>${[["auto", loc("Same as the system")], ...LANGS].map(([code, name]) =>
    `<button role="menuitemradio" aria-checked="${code === cur}" data-l="${code}" class="${code === cur ? "on" : ""}"${code === "auto" ? "" : ` lang="${code}"`}><span class="cm-name">${esc(name)}</span></button>`).join("")}`;
  document.body.append(m);
  const r = btn.getBoundingClientRect();
  m.style.top = `${r.bottom + 8}px`;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  m.onclick = (e) => {
    const l = e.target.closest("[data-l]")?.dataset.l;
    if (!l) return;
    m.remove();
    if (l === cur) return;
    setLang(l);
    location.reload();
  };
  wireMenu(m, btn);
}

// The page menu, for when the top bar has no room for the page links (narrow windows).
function openPagesMenu(btn, active) {
  document.querySelector(".country-menu")?.remove();
  const m = document.createElement("div");
  m.className = "dd-menu country-menu pages-menu";
  m.setAttribute("role", "menu");
  const pages = [...LINKS, ["notes", "/notes", loc("Notes")], ["chart", "/chart", loc("Charts")]];
  m.innerHTML = pages.map(([k, href, label]) => `<button role="menuitem" data-href="${href}" class="${k === active ? "on" : ""}"><span class="cm-name">${label}</span></button>`).join("") +
    // On the narrowest bar the language button folds away too, so it's here.
    (btn.closest(".h-nav")?.classList.contains("f5") ? `<div class="cm-sep"></div><button role="menuitem" data-lang><span class="cm-name">${loc("Language")}</span></button>` : "");
  document.body.append(m);
  const r = btn.getBoundingClientRect();
  m.style.top = `${r.bottom + 8}px`;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  m.onclick = (e) => {
    const href = e.target.closest("[data-href]")?.dataset.href;
    if (href) location.href = href;
    else if (e.target.closest("[data-lang]")) {
      e.stopPropagation();
      m.remove();
      openLangMenu(btn);
    }
  };
  wireMenu(m, btn);
}

// Keeps the top bar on one line: folds it a step at a time (see .f1 to .f4 in site.css) until it fits.
const FOLDS = ["f1", "f2", "f3", "f4", "f5", "f6"];
function fitHeader(header) {
  const search = header.querySelector(".h-search");
  // The folded search box is a round button: a click anywhere on it puts the cursor in it.
  search.addEventListener("mousedown", (e) => {
    if (header.classList.contains("f2") && e.target !== search.querySelector("input") && !e.target.closest(".h-results")) {
      e.preventDefault();
      search.querySelector("input").focus();
    }
  });
  const fit = () => {
    header.classList.remove(...FOLDS);
    for (const f of FOLDS) {
      if (header.scrollWidth <= header.clientWidth + 1) break;
      header.classList.add(f);
    }
  };
  let raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fit);
  }).observe(header);
  document.fonts?.ready.then(fit);
  fit();
}

// Fills <header class="h-nav"> and applies the saved theme. `active` names the current page.
export async function mountSite(active) {
  await firstRun();
  const header = $("header.h-nav");
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  header.innerHTML = `<a class="h-brand" href="/">${LOGO}<span>OpenWick</span></a>
    <nav class="h-links">${LINKS.map(([k, href, label]) => `<a href="${href}" class="${k === active ? "active" : ""}"${k === active ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
    <span class="spacer"></span>
    <div class="h-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg><input id="navQ" placeholder="${loc("Search")}" aria-label="${loc("Search")}" autocomplete="off" /><kbd class="h-kbd" aria-hidden="true">${mac ? "⌘K" : "Ctrl K"}</kbd><div class="h-results" id="navResults"></div></div>
    <div class="h-tools">
    <button class="h-country" id="countryBtn" title="${loc("Pick the market the pages show")}" aria-haspopup="menu">${GLOBE_ICON}<span>${esc(placeName(country()))}</span><svg class="chev" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg></button>
    <button class="h-country h-lang" id="langBtn" title="${loc("Language")}" aria-label="${loc("Language")}" aria-haspopup="menu">${LANG_ICON}<span>${esc(LANG_SHORT[lang] || lang)}</span><svg class="chev" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg></button>
    <a class="h-icon ${active === "notes" ? "active" : ""}" href="/notes" title="${loc("Notes")}" aria-label="${loc("Notes")}">${NOTES_ICON}</a>
    <button class="h-icon" id="themeBtn" title="${loc("Light / dark")}"><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg></button>
    </div>
    <a class="h-btn" href="/chart">${loc("Charts")}</a>
    <button class="h-icon h-menu" id="menuBtn" title="${loc("Menu")}" aria-label="${loc("Menu")}" aria-haspopup="menu"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>`;
  wireSearch($("#navQ"), $("#navResults"));
  $("#countryBtn").onclick = (e) => {
    e.stopPropagation();
    openCountryMenu($("#countryBtn"));
  };
  $("#langBtn").onclick = (e) => {
    e.stopPropagation();
    openLangMenu($("#langBtn"));
  };
  $("#menuBtn").onclick = (e) => {
    e.stopPropagation();
    openPagesMenu($("#menuBtn"), active);
  };
  fitHeader(header);
  // Star buttons anywhere on the page (captured first, so a star inside a link or row only opens the menu).
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-watch]");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const r = b.getBoundingClientRect();
    openWatchMenu(b.dataset.watch, r.left, r.bottom + 6);
  }, true);
  loadWatchlists().then(() => document.querySelectorAll("[data-watch]").forEach((b) => b.classList.toggle("on", inWatchlist(b.dataset.watch)))).catch(() => {});
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      $("#navQ").focus();
    }
  });
  // The theme is kept on this computer (theme.js). An older light or dark choice, kept with the charts
  // before, is taken over once.
  $("#themeBtn").onclick = () => toggleTheme();
  try {
    const state = (await api.get("/api/state")) || {};
    adoptOld(state.settings?.theme);
  } catch {
    /* the theme on this computer, or the system's, stays */
  }
}

// "5 min ago", "3 h ago", "2 Nov".
export function ago(t) {
  if (!t) return "";
  const m = Math.round((Date.now() - t) / 60e3);
  if (m < 1) return loc("just now");
  if (m < 60) return loc("{n} min ago", { n: m });
  if (m < 24 * 60) return loc("{n} h ago", { n: Math.round(m / 60) });
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// Market cap: Indian companies in crore (₹18.29 L Cr = 18.29 lakh crore), coins in dollars.
// `cur`: true for rupees (crore), a currency code (USD, GBP, JPY…) for millions and billions, or
// nothing for dollars.
export function fmtCap(v, cur) {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  return bigMoney(v, cur === true ? "INR" : cur || "USD");
}

const BADGE_COLORS = ["#6b6b6b", "#18a57b", "#e5803a", "#8a6d3b", "#d9468f", "#0f9488", "#a16207", "#525252"];
export function badge(sym, text) {
  let h = 0;
  for (const c of sym) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const bg = BADGE_COLORS[h % BADGE_COLORS.length], t = String(text).slice(0, 2), url = logoUrl(sym);
  return url
    ? `<span class="badge logo" data-bg="${bg}" data-t="${esc(t)}">${logoImg(url)}</span>`
    : `<span class="badge" style="background:${bg}">${esc(t)}</span>`;
}

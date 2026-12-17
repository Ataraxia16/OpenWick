// Side panel (watchlist, alerts, calendar, news) and bottom panel (tester, paper, editor, seasonals, financials).
// The screener and heatmap have their own pages (public/screener.html, public/heatmap.html).
import { countryCode, PICKS, placeName } from "./country.js";
import { checkLivePaperOrders, livePaperTicket, migrateLivePaperOrders } from "../lib/paper-live-orders.js";
import { loc, locx } from "./i18n.js";
import { currencyOf } from "./currency.js";
import { exchangeOf, dayShift } from "../lib/markets.js";
import {
  api,
  download,
  esc,
  fmtPrice,
  fmtPct,
  fmtNum,
  ticker,
  exchange,
  logoUrl,
  logoImg,
} from "./api.js";
import { BY_ID, INDICATORS } from "../lib/indicators.js";
import { openScriptEditor, signalRules } from "./script-editor.js";
import { renderNews } from "./research.js";
import { marketStatus as sharedStatus } from "./market-status.js";
import { initViews } from "./views.js";
import { objectsPanel } from "./objects.js";
import { notesPanel } from "./notes.js";
import { isSection, sectionName, symbolsOf, exportList, importList, moveEntry, sectionsOf } from "./watchlist-io.js";
import { mountQuantChecks } from "./quantui.js";
import { makeResizable, LIMITS } from "./resize.js";
import {
  backtest,
  tradesCsv,
  EXAMPLE_STRATEGIES,
  magnifierTf,
} from "../lib/backtest.js";
import { parseTf, isIntraday } from "../lib/series.js";
import { PRICE, OP_LABEL, outputsOf, ruleHtml, bindRules, readRules, compileRules, toOperand, defaultRule } from "./rules.js";
import { ask, askText } from "./dialog.js";

const $ = (s, el = document) => el.querySelector(s);
const LW = window.LightweightCharts;
const css = (n) =>
  getComputedStyle(document.documentElement).getPropertyValue(n).trim();


// ==========================================================================================
export function initPanels(app) {
  const side = $("#sideBody"),
    bottom = $("#bottomBody"),
    bottomEl = $("#bottom");
  const objects = objectsPanel(side, app);
  const notes = notesPanel(side, app);
  window.addEventListener("pagehide", () => notes.flush());
  let sideTab = "watchlist",
    bottomTab = "tester";
  const P = {};
  makeResizable(bottomEl, bottomEl.parentElement, { axis: "y", key: "ow-bottom-height", limits: LIMITS.bottom, title: loc("Drag to resize, double-click to reset") });
  makeResizable($(".side"), $(".main"), { axis: "x", key: "ow-side-width", limits: LIMITS.side, title: loc("Drag to resize, double-click to reset") });

  // ---------- tabs ----------
  // Icon rail: a panel icon opens that panel (or hides it if it's already open); the others open
  // a bottom tab.
  $("#sideTabs").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.tab) showSide(b.dataset.tab, true);
  };
  // The bottom panel holds the Strategy tester (button in the range bar); closed, it takes no room
  // at all. Its expand button fills the window with it (Esc or the button again to shrink it back).
  // Scripts (indicators and coded strategies) are written in the full-screen script editor.
  $("#bottomToggle").onclick = () => { bottomEl.classList.add("collapsed"); setBottomMax(false); };
  const setBottomMax = (on) => {
    bottomEl.classList.toggle("max", on);
    const b = $("#bottomMax");
    if (b) {
      b.title = on ? loc("Back to the chart (Esc)") : loc("Full screen");
      b.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
    }
    setTimeout(() => window.dispatchEvent(new Event("resize")), 30);
  };
  $("#bottomMax").onclick = () => setBottomMax(!bottomEl.classList.contains("max"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && bottomEl.classList.contains("max") && !document.querySelector(".ow-dlg-wrap, .sx")) setBottomMax(false);
  }, true);
  $("#testerBtn").onclick = () => showBottom("tester", true);
  const syncTesterBtn = () => $("#testerBtn").classList.toggle("on", bottomTab === "tester" && !bottomEl.classList.contains("collapsed"));
  new MutationObserver(syncTesterBtn).observe(bottomEl, { attributes: true, attributeFilter: ["class"] });

  // Paper trading: a panel docked on the left, opened from the drawing toolbar.
  const paperDock = $("#paperDock"),
    paperEl = $("#paperBody");
  const paperOpen = () => !paperDock.classList.contains("hidden");
  function togglePaper(open = !paperOpen()) {
    paperDock.classList.toggle("hidden", !open);
    document.querySelector('#drawbar [data-act="paper"]')?.classList.toggle("active", open);
    if (open) renderPaper();
  }
  $("#paperClose").onclick = () => togglePaper(false);
  makeResizable(paperDock, $(".main"), { axis: "x", key: "ow-paper-width", limits: LIMITS.paper, edge: "right", title: loc("Drag to resize, double-click to reset") });

  function showSide(t, toggle = false) {
    const sideEl = $(".side");
    if (toggle && t === sideTab && !sideEl.classList.contains("hidden-panel")) {
      sideEl.classList.add("hidden-panel");
      document.querySelectorAll("#sideTabs button").forEach((b) => b.classList.remove("active"));
      return;
    }
    sideEl.classList.remove("hidden-panel");
    sideTab = t;
    document
      .querySelectorAll("#sideTabs button")
      .forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
    renderSide();
  }
  function showBottom(t, toggle = false) {
    // Old names (links with ?tab=): paper trading has its own panel; seasonals and financials are views.
    if (t === "paper") return togglePaper(true);
    if (["seasonals", "financials", "technicals", "news"].includes(t)) return P.setView?.(t);
    if (t === "editor") return openScriptEditor(app);
    t = "tester";
    if (
      toggle &&
      t === bottomTab &&
      !bottomEl.classList.contains("collapsed")
    ) {
      bottomEl.classList.add("collapsed");
      return;
    }
    bottomTab = t;
    bottomEl.classList.remove("collapsed");
    $("#bottomTitle").textContent = loc("Strategy tester");
    syncTesterBtn();
    return renderBottom();
  }
  const renderSide = () =>
    ({
      watchlist: renderWatchlist,
      alerts: renderAlerts,
      calendar: renderCalendar,
      news: () => renderNews(side, app),
      notes: () => notes.render(),
      objects: () => objects.render(),
    })[sideTab]();
  const renderBottom = () => {
    if (!bottomEl.classList.contains("collapsed"))
      return renderTester();
  };

  // ======================= WATCHLIST =======================
  // Header (list name, add, menu), column titles, rows grouped by kind (folding), and a details
  // card for the chart's symbol underneath.
  let quotes = {};
  const GROUPS = [["index", loc("Indices")], ["stock", loc("Stocks")], ["crypto", loc("Crypto")], ["forex", loc("Forex")], ["other", loc("Other")]];
  const CRYPTO_EX = ["BINANCE", "COINBASE", "KRAKEN", "BYBIT", "BLOFIN"];
  function kindOf(s) {
    if (quotes[s]?.kind) return quotes[s].kind;
    if (CRYPTO_EX.includes(exchange(s))) return "crypto";
    if (exchange(s) === "FX") return "forex";
    if (/^YAHOO:(\^|NIFTY|BSE-|HSTECH)/.test(s)) return "index";
    if (/^YAHOO:.*\.(NS|BO)$/.test(s) || (exchangeOf(s) && /^(YAHOO|US):/.test(s))) return "stock";
    return "other";
  }
  const labelFor = (s) => quotes[s]?.label || ticker(s).replace(/\.(NS|BO)$/, "");
  const MARKET_NAME = { NSE: "NSE", US: "US", LSE: "LSE", TSE: "Tokyo", XETRA: "Xetra", HKEX: "HKEX" };
  const marketFor = (s) => quotes[s]?.market || (/\.BO$|^YAHOO:\^BSE/.test(s) ? "BSE" : MARKET_NAME[exchangeOf(s)] || exchange(s));
  const BADGE_COLORS = ["#6b6b6b", "#18a57b", "#e5803a", "#8a6d3b", "#d9468f", "#0f9488", "#a16207", "#525252"];
  function badge(s) {
    const l = labelFor(s).replace(/^(NIFTY|BSE)\s+/, "");
    const k = kindOf(s);
    const txt = k === "index" ? (labelFor(s).match(/\d+/)?.[0] || l.slice(0, 2)) : l.replace(/USDT?$|-USD$/, "").slice(0, 2);
    let h = 0;
    for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const bg = BADGE_COLORS[h % BADGE_COLORS.length], url = logoUrl(s);
    return url
      ? `<span class="badge logo" data-bg="${bg}" data-t="${esc(txt.slice(0, 3))}">${logoImg(url)}</span>`
      : `<span class="badge" style="background:${bg}">${esc(txt.slice(0, 3))}</span>`;
  }
  const absChange = (price, pct) => (price != null && pct != null ? price - price / (1 + pct / 100) : null);
  // The list as stored (symbols and "###Section" headers), and just its symbols.
  const wlList = () => app.state.watchlists[app.state.activeWatchlist] || (app.state.watchlists[app.state.activeWatchlist] = []);
  const wlSymbols = () => symbolsOf(wlList());
  const setList = (list) => { app.state.watchlists[app.state.activeWatchlist] = list; app.persist(); drawRows(); };
  function addToList(sym) {
    const list = wlList();
    if (!list.includes(sym)) list.push(sym);
    app.persist();
    drawRows();
    refreshQuotes();
  }
  // Colour flags, one per symbol across all lists.
  const FLAGS = { red: [locx("Red flag"), "#ef5350"], orange: [locx("Orange flag"), "#e5a43a"], green: [locx("Green flag"), "#18a57b"], blue: [locx("Blue flag"), "#3b82f6"], purple: [locx("Purple flag"), "#a78bfa"] };
  const flagOf = (s) => app.state.wlFlags?.[s];
  function setFlag(s, f) {
    const flags = { ...(app.state.wlFlags || {}) };
    if (f) flags[s] = f;
    else delete flags[s];
    app.state.wlFlags = flags;
    app.persist();
    drawRows();
  }
  const flagItems = (s) => [
    ...Object.entries(FLAGS).map(([k, [name, color]]) => ({ label: `● ${loc(name)}`, color, current: flagOf(s) === k, run: () => setFlag(s, flagOf(s) === k ? null : k) })),
    ...(flagOf(s) ? [{ label: loc("Remove flag"), run: () => setFlag(s, null) }] : []),
  ];
  const at = (x, y) => ({ getBoundingClientRect: () => ({ left: x, bottom: y }) });
  async function askSection(title, value = "") {
    const n = (await askText(title, value, { ok: value ? loc("Rename") : loc("Add"), field: { max: 40 } }))?.trim().slice(0, 40);
    return n || null;
  }
  // Sorting by a column: off, then one way, then the other, then off again.
  const SORTS = { sym: loc("Symbol"), last: loc("Last"), chg: loc("Chg"), pct: loc("Chg%") };
  function sortValue(s, k) {
    const q = quotes[s] || {};
    const live = app.prices[s] ?? q.price;
    if (k === "sym") return labelFor(s);
    if (k === "last") return live;
    if (k === "chg") return absChange(live, q.changePct);
    return q.changePct;
  }
  function sorted(items) {
    const so = app.settings.wlSort;
    if (!so?.k) return items;
    return [...items].sort((a, b) => {
      const x = sortValue(a, so.k), y = sortValue(b, so.k);
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * so.dir;
    });
  }
  function importFromFile() {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".txt,.csv,text/plain";
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      const { list, skipped } = importList(await f.text());
      if (!symbolsOf(list).length) return app.toast(loc("No symbols OpenWick knows were found in {file}.", { file: esc(f.name) }), "err");
      let name = f.name.replace(/\.[^.]+$/, "").slice(0, 50) || loc("Imported");
      for (let i = 2; app.state.watchlists[name]; i++) name = `${name.replace(/ \d+$/, "")} ${i}`;
      app.state.watchlists[name] = list;
      app.state.activeWatchlist = name;
      app.persist();
      renderWatchlist();
      refreshQuotes();
      app.toast(loc("Imported {n} symbols into “{name}”.", { n: symbolsOf(list).length, name: esc(name) }) + (skipped.length ? ` ${loc("Left out {n} from other markets ({list}).", { n: skipped.length, list: esc(skipped.slice(0, 4).join(", ")) + (skipped.length > 4 ? "…" : "") })}` : ""));
    };
    inp.click();
  }
  function popMenu(anchor, items) {
    document.querySelector(".wl-menu")?.remove();
    const m = document.createElement("div");
    m.className = "wl-menu";
    m.innerHTML = items.map((it, i) => it.sep ? '<div class="sep"></div>' : `<button data-i="${i}" class="${it.current ? "current" : ""}"${it.color ? ` style="--fc:${it.color}"` : ""}><span class="${it.color ? "fl" : ""}">${esc(it.label)}</span>${it.note != null ? `<span class="n">${esc(it.note)}</span>` : ""}</button>`).join("");
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    m.style.top = `${r.bottom + 4}px`;
    m.style.left = `${Math.min(r.left, window.innerWidth - m.offsetWidth - 8)}px`;
    if (r.bottom + 4 + m.offsetHeight > window.innerHeight - 8) m.style.top = `${Math.max(8, window.innerHeight - m.offsetHeight - 8)}px`;
    m.onclick = (e) => {
      const i = e.target.closest("[data-i]")?.dataset.i;
      if (i == null) return;
      m.remove();
      items[i].run();
    };
    setTimeout(() => document.addEventListener("click", () => m.remove(), { once: true }));
  }
  function renderWatchlist() {
    side.innerHTML = `<div class="wl-top"><span class="wl-label">${loc("Watchlist")}</span><button class="wl-title" id="wlTitle" title="${loc("Switch to another list")}">${esc(app.state.activeWatchlist)}<svg class="caret" viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2"><path d="M7 10l5 5 5-5"/></svg></button><span class="spacer"></span><button class="tb icon" id="wlAddBtn" title="${loc("Add symbol")}"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button class="tb icon" id="wlMore" title="${loc("List options")}"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg></button></div>
      <div class="wl-cols">${Object.entries(SORTS).map(([k, l]) => { const so = app.settings.wlSort; const on = so?.k === k; return `<span data-sort="${k}" class="${on ? "sorted" : ""}" title="${loc("Sort by {column}", { column: l })}">${on ? `${so.dir < 0 ? "↓" : "↑"} ` : ""}${l}</span>`; }).join("")}</div>
      <div class="wl-scroll" id="wlRows"></div><div class="wl-split" id="wlSplit" title="${loc("Drag to resize, double-click to reset")}"></div><div class="details" id="wlDetails"></div>`;
    $("#wlTitle").onclick = (e) => {
      e.stopPropagation();
      popMenu(e.currentTarget, Object.entries(app.state.watchlists).map(([n, l]) => ({
        label: n, note: symbolsOf(l).length, current: n === app.state.activeWatchlist,
        run: () => { app.state.activeWatchlist = n; app.persist(); renderWatchlist(); refreshQuotes(); },
      })));
    };
    $("#wlAddBtn").onclick = () => app.openSymbolSearch("", addToList, loc("Add to {list}", { list: app.state.activeWatchlist }));
    $("#wlMore").onclick = (e) => {
      e.stopPropagation();
      popMenu(e.currentTarget, [
        { label: loc("Add symbol…"), run: () => app.openSymbolSearch("", addToList, loc("Add to {list}", { list: app.state.activeWatchlist })) },
        { label: loc("Add the chart's symbol"), run: () => app.active && addToList(app.active.cfg.symbol) },
        { label: loc("Add a section…"), run: async () => {
          const n = await askSection(loc("Section name (it goes at the bottom; drag symbols under it):"));
          if (n) setList([...wlList(), `###${n}`]);
        } },
        { label: app.settings.wlFlaggedOnly ? loc("Show all symbols") : loc("Show flagged only"), run: () => { app.settings.wlFlaggedOnly = !app.settings.wlFlaggedOnly; app.persist(); drawRows(); } },
        ...(app.settings.wlSort?.k ? [{ label: loc("Turn sorting off"), note: SORTS[app.settings.wlSort.k], run: () => { app.settings.wlSort = null; app.persist(); renderWatchlist(); } }] : []),
        { sep: true },
        { label: loc("Import list…"), note: ".txt", run: importFromFile },
        { label: loc("Export list"), note: ".txt", run: () => download(`${app.state.activeWatchlist}.txt`, exportList(wlList())) },
        { sep: true },
        { label: loc("New list…"), run: async () => {
          const n = (await askText(loc("Name for the new list:"), "", { ok: loc("Create"), field: { placeholder: loc("e.g. Swing ideas"), max: 60 } }))?.trim();
          if (!n || app.state.watchlists[n]) return;
          app.state.watchlists[n] = [];
          app.state.activeWatchlist = n;
          app.persist();
          renderWatchlist();
        } },
        { label: loc("Rename list…"), run: async () => {
          const old = app.state.activeWatchlist;
          const n = (await askText(loc("New name for the list:"), old, { ok: loc("Rename"), field: { max: 60 } }))?.trim();
          if (!n || n === old || app.state.watchlists[n]) return;
          const entries = Object.entries(app.state.watchlists).map(([k, v]) => [k === old ? n : k, v]);
          app.state.watchlists = Object.fromEntries(entries);
          app.state.activeWatchlist = n;
          app.persist();
          renderWatchlist();
        } },
        { label: loc("Delete list"), run: async () => {
          if (Object.keys(app.state.watchlists).length < 2) return app.toast(loc("Keep at least one list."));
          if (!(await ask(loc("Delete the list “{name}”?", { name: app.state.activeWatchlist }), { ok: loc("Delete"), danger: true }))) return;
          delete app.state.watchlists[app.state.activeWatchlist];
          app.state.activeWatchlist = Object.keys(app.state.watchlists)[0];
          app.persist();
          renderWatchlist();
        } },
      ]);
    };
    side.querySelector(".wl-cols").onclick = (e) => {
      const k = e.target.closest("[data-sort]")?.dataset.sort;
      if (!k) return;
      const so = app.settings.wlSort;
      const first = k === "sym" ? 1 : -1;
      app.settings.wlSort = so?.k !== k ? { k, dir: first } : so.dir === first ? { k, dir: -first } : null;
      app.persist();
      renderWatchlist();
    };
    const rowsEl = $("#wlRows");
    rowsEl.oncontextmenu = (e) => {
      const head = e.target.closest(".wl-section");
      const row = e.target.closest(".wl-row");
      if (!head && !row) return;
      e.preventDefault();
      e.stopPropagation();
      const list = wlList();
      if (head) {
        const h = head.dataset.h;
        return popMenu(at(e.clientX, e.clientY), [
          { label: loc("Rename section…"), run: async () => { const n = await askSection(loc("New name:"), sectionName(h)); if (n) setList(list.map((x) => (x === h ? `###${n}` : x))); } },
          { label: loc("Remove section"), note: loc("keeps its symbols"), run: () => setList(list.filter((x) => x !== h)) },
        ]);
      }
      const s = row.dataset.sym;
      const mine = list.slice(0, list.indexOf(s)).filter(isSection).at(-1);
      const sections = list.filter((x) => isSection(x) && x !== mine);
      const items = [
        ...flagItems(s),
        { sep: true },
        ...sections.map((h) => ({ label: loc("Move to {section}", { section: sectionName(h) }), run: () => { const i = list.indexOf(h); setList(moveEntry(list, s, list.slice(i + 1).find((x) => isSection(x)) ?? null)); } })),
        { label: loc("Add a section above…"), run: async () => { const n = await askSection(loc("Section name:")); if (n) { const l = [...list]; l.splice(l.indexOf(s), 0, `###${n}`); setList(l); } } },
        ...(/^YAHOO:/.test(s) ? [{ label: loc("Open the stock page"), run: () => window.open(/\.(NS|BO)$/.test(s) ? `/symbol/${encodeURIComponent(ticker(s).replace(/\.(NS|BO)$/, ""))}` : `/symbol/${encodeURIComponent(labelFor(s))}`, "_blank") }] : []),
        { label: loc("Remove from list"), run: () => setList(list.filter((x) => x !== s)) },
      ];
      popMenu(at(e.clientX, e.clientY), items);
    };
    // Drag a row to reorder it, or onto a section title to move it into that section.
    let dragSym = null;
    const clearMarks = () => rowsEl.querySelectorAll(".drop-before,.drop-after").forEach((x) => x.classList.remove("drop-before", "drop-after"));
    rowsEl.ondragstart = (e) => {
      const row = e.target.closest(".wl-row");
      if (!row) return;
      dragSym = row.dataset.sym;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", dragSym);
      row.classList.add("dragging");
    };
    rowsEl.ondragover = (e) => {
      const t = e.target.closest(".wl-row, .wl-section");
      if (!dragSym || !t) return;
      e.preventDefault();
      clearMarks();
      const r = t.getBoundingClientRect();
      t.classList.add(t.classList.contains("wl-section") || e.clientY > r.top + r.height / 2 ? "drop-after" : "drop-before");
    };
    rowsEl.ondragleave = (e) => { if (!rowsEl.contains(e.relatedTarget)) clearMarks(); };
    rowsEl.ondrop = (e) => {
      const t = e.target.closest(".wl-row, .wl-section");
      if (!dragSym || !t) return;
      e.preventDefault();
      const list = wlList();
      const key = t.dataset.sym || t.dataset.h;
      const after = t.classList.contains("drop-after");
      clearMarks();
      const rest = list.filter((x) => x !== dragSym);
      const before = after ? rest[rest.indexOf(key) + 1] ?? null : key;
      setList(moveEntry(list, dragSym, before));
      dragSym = null;
    };
    rowsEl.ondragend = () => { dragSym = null; clearMarks(); rowsEl.querySelector(".dragging")?.classList.remove("dragging"); };
    rowsEl.onclick = (e) => {
      const fl = e.target.closest(".flag");
      if (fl) {
        e.stopPropagation();
        const s = fl.closest(".wl-row").dataset.sym;
        return popMenu(fl, flagItems(s));
      }
      const g = e.target.closest(".wl-group");
      if (g) {
        const key = `${app.state.activeWatchlist}:${g.dataset.g}`;
        app.settings.wlClosed = { ...(app.settings.wlClosed || {}), [key]: !app.settings.wlClosed?.[key] };
        app.persist();
        return drawRows();
      }
      const row = e.target.closest(".wl-row");
      if (!row) return;
      if (e.target.closest(".x")) {
        return setList(wlList().filter((s) => s !== row.dataset.sym));
      }
      app.setSymbol(row.dataset.sym);
    };
    drawRows();
    wireDetailsSplit();
  }

  // ---------- drag bar between the watchlist and the details card ----------
  // Dragging up makes the card taller. The height is remembered; double-click goes back to automatic.
  const DETAILS_KEY = "ow-details-height";
  function sizeDetails(h) {
    const box = $("#wlDetails");
    if (!box) return;
    if (!h) {
      box.style.height = "";
      box.style.maxHeight = "";
      return;
    }
    const room = side.clientHeight - 140; // keep the list header and a few rows in view
    box.style.height = `${Math.round(Math.max(48, Math.min(room, h)))}px`;
    box.style.maxHeight = "none";
  }
  function wireDetailsSplit() {
    const bar = $("#wlSplit");
    if (!bar) return;
    sizeDetails(Number(localStorage.getItem(DETAILS_KEY)) || null);
    bar.onpointerdown = (e) => {
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      const startY = e.clientY;
      const startH = $("#wlDetails").getBoundingClientRect().height;
      document.body.classList.add("resizing-y");
      bar.classList.add("dragging");
      bar.onpointermove = (ev) => sizeDetails(startH + (startY - ev.clientY));
      bar.onpointerup = bar.onpointercancel = () => {
        bar.onpointermove = bar.onpointerup = bar.onpointercancel = null;
        document.body.classList.remove("resizing-y");
        bar.classList.remove("dragging");
        try { localStorage.setItem(DETAILS_KEY, String(parseFloat($("#wlDetails").style.height))); } catch { /* storage off */ }
      };
    };
    bar.ondblclick = () => {
      try { localStorage.removeItem(DETAILS_KEY); } catch { /* storage off */ }
      sizeDetails(null);
    };
  }
  window.addEventListener("resize", () => sizeDetails(Number(localStorage.getItem(DETAILS_KEY)) || null));

  function drawRows() {
    const box = $("#wlRows");
    if (!box) return;
    const cur = app.active?.cfg.symbol;
    const raw = wlList();
    const onlyFlagged = app.settings.wlFlaggedOnly;
    const keep = (s) => !onlyFlagged || flagOf(s);
    const canDrag = !app.settings.wlSort?.k;
    const row = (s) => {
      const q = quotes[s] || {};
      const live = app.prices[s] ?? q.price;
      const pct = q.changePct;
      const abs = absChange(live, pct);
      const cls = pct == null ? "" : pct >= 0 ? "up" : "down";
      const f = flagOf(s);
      return `<div class="wl-row ${s === cur ? "current" : ""} ${f ? "flagged" : ""}" data-sym="${esc(s)}" title="${esc(q.title || s)}" ${canDrag ? 'draggable="true"' : ""}><button class="flag" title="${loc("Flag")}" ${f ? `style="--fc:${FLAGS[f]?.[1]}"` : ""}><svg viewBox="0 0 24 24"><path d="M6 21V4h11l-2 4 2 4H6"/></svg></button><span class="sym">${badge(s)}<b>${esc(labelFor(s))}</b></span><span>${fmtPrice(live)}</span><span class="${cls}">${abs == null ? "—" : (abs >= 0 ? "+" : "") + fmtPrice(abs)}</span><span class="${cls}">${fmtPct(pct)}</span><button class="x" title="${loc("Remove")}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
    };
    // Your own sections when the list has any; otherwise grouped by kind (indices, stocks, crypto…).
    let groups;
    if (raw.some(isSection)) {
      groups = sectionsOf(raw).map((g) => ({ key: g.name == null ? null : `s:${g.name}`, title: g.name, header: g.header, items: g.items }));
    } else {
      const byKind = {};
      for (const s of raw) (byKind[kindOf(s)] ||= []).push(s);
      const present = GROUPS.filter(([k]) => byKind[k]);
      groups = present.length < 2 ? [{ key: null, items: raw }] : present.map(([k, title]) => ({ key: k, title, items: byKind[k] }));
    }
    const shown = symbolsOf(raw).filter(keep).length;
    box.innerHTML = !raw.length
      ? `<div class="wl-empty">${loc("Empty list. Press + to add a symbol.")}</div>`
      : !shown && onlyFlagged
        ? `<div class="wl-empty">${loc("No flagged symbols in this list. Right-click a symbol, or click the flag at its left, to flag it.")}</div>`
        : groups.map((g) => {
          const items = sorted(g.items.filter(keep));
          if (g.key == null) return items.map(row).join("");
          const closed = app.settings.wlClosed?.[`${app.state.activeWatchlist}:${g.key}`];
          return `<div class="wl-group ${g.header ? "wl-section" : ""} ${closed ? "closed" : ""}" data-g="${esc(g.key)}" ${g.header ? `data-h="${esc(g.header)}" title="${loc("Right-click to rename or remove")}"` : ""}><svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>${esc(g.title)}<span class="muted">${g.items.length}</span></div>${closed ? "" : items.map(row).join("")}`;
        }).join("");
    drawDetails();
  }

  // ---------- details card for the chart's symbol ----------
  const newsCache = {};
  // "Market open · closes 15:30 IST", "Lunch break · reopens 13:00 Tokyo time"… (market-status.js)
  function marketStatus(s) {
    const m = sharedStatus(s, kindOf(s));
    return [!!m.open, /^(Open|Closed)/.test(m.text) ? `Market ${m.text[0].toLowerCase()}${m.text.slice(1)}` : m.text];
  }
  function drawDetails() {
    const box = $("#wlDetails");
    const p = app.active;
    if (!box || !p) return;
    const s = p.cfg.symbol;
    const q = quotes[s] || {};
    const bars = p.shown?.length ? p.shown : p.bars;
    const last = bars.at(-1);
    const price = app.prices[s] ?? q.price ?? last?.close;
    const pct = q.changePct;
    const abs = absChange(price, pct);
    const cls = pct == null ? "" : pct >= 0 ? "up" : "down";
    const k = kindOf(s);
    const cur = k === "stock" || k === "index" ? (k === "stock" ? currencyOf(s) || "" : "") : k === "crypto" ? (/USDT$/.test(s) ? "USDT" : "USD") : "";
    // Today's bars from the chart (UTC day: covers NSE hours and the crypto day).
    const dayStart = last ? Math.floor(last.time / 86400) * 86400 : 0;
    const today = bars.filter((b) => b.time >= dayStart);
    const hi = today.length ? Math.max(...today.map((b) => b.high)) : null;
    const lo = today.length ? Math.min(...today.map((b) => b.low)) : null;
    const vol = today.reduce((a, b) => a + (b.volume || 0), 0);
    const prev = pct != null && price != null ? price / (1 + pct / 100) : null;
    const pos = hi != null && hi > lo ? Math.max(0, Math.min(100, ((price - lo) / (hi - lo)) * 100)) : 50;
    const [open, status] = marketStatus(s);
    const sub = [q.title && q.title !== labelFor(s) ? q.title : "", marketFor(s), q.sector || (k === "index" ? loc("Index") : "")].filter(Boolean);
    const news = newsCache[s];
    box.innerHTML = `<div class="d-head">${badge(s)}<span class="d-sym">${esc(labelFor(s))}</span></div>
      <div class="d-name">${sub.map(esc).join(" · ")}</div>
      <div class="d-price">${fmtPrice(price)}<small>${cur}</small></div>
      <div class="d-chg ${cls}">${abs == null ? "" : `${abs >= 0 ? "+" : ""}${fmtPrice(abs)}`} &nbsp;${fmtPct(pct)}</div>
      <div class="d-status ${open ? "open" : ""}"><i></i>${esc(status)}</div>
      ${hi != null ? `<div class="d-range">${loc("Day's range")}<div class="d-bar"><i style="left:${pos}%"></i></div><div><span>${fmtPrice(lo)}</span><span>${fmtPrice(hi)}</span></div></div>` : ""}
      <div class="d-stats">
        <div>${loc("Open")}<b>${fmtPrice(today[0]?.open)}</b></div>
        <div>${loc("Prev close")}<b>${fmtPrice(prev)}</b></div>
        <div>${loc("Volume")}<b>${vol ? fmtNum(vol, 0) : "—"}</b></div>
        <div>${loc("Chart")}<b>${esc(p.cfg.tf)} · ${esc(p.provider || exchange(s))}</b></div>
      </div>
      ${news?.title ? `<a class="d-news" href="${esc(news.url)}" target="_blank" rel="noopener"><span>${loc("News")}</span>${esc(news.title)}</a>` : ""}`;
    if (k !== "other" && !(s in newsCache)) {
      newsCache[s] = null;
      api.get(`/api/news?symbol=${encodeURIComponent(s)}`).then((r) => {
        newsCache[s] = r.items?.[0] || {};
        if (app.active?.cfg.symbol === s) drawDetails();
      }).catch(() => { newsCache[s] = {}; });
    }
  }
  async function refreshQuotes() {
    const syms = [...new Set([...wlSymbols(), ...paperSymbols(), ...app.panes.map((p) => p.cfg.symbol)])];
    if (!syms.length) return;
    try {
      const q = await api.quotes(syms);
      Object.assign(quotes, q);
      for (const [s, v] of Object.entries(q))
        if (v.price) app.onPrice(s, v.price);
      if (sideTab === "watchlist") drawRows();
      app.syncToolbar();
    } catch {
      /* offline */
    }
  }
  setInterval(refreshQuotes, 5000);
  refreshQuotes();

  // ======================= ALERTS =======================
  async function renderAlerts() {
    side.innerHTML =
      `<div class="pad row-flex"><button class="btn primary" id="alNew">${loc("New alert")}</button><button class="btn" id="alPerm">${loc("Desktop notifications")}</button></div><div id="alList"></div><div id="alScreens"></div><h4 class="pad" style="margin:0;padding-bottom:0">${loc("Recent")}</h4><div id="alLog"></div>`;
    $("#alNew").onclick = () => openAlertDialog();
    const perm = $("#alPerm");
    if (!("Notification" in window) || Notification.permission === "granted")
      perm.remove();
    else
      perm.onclick = () =>
        Notification.requestPermission().then(() => renderAlerts());
    drawScreenAlerts();
    let list = [],
      log = [];
    try {
      [list, log] = await Promise.all([
        api.get("/api/alerts"),
        api.get("/api/alerts/log"),
      ]);
    } catch {
      /* server down */
    }
    $("#alList").innerHTML =
      list
        .map(
          (a) =>
            `<div class="card" data-id="${a.id}"><div class="top"><div><b>${a.watchlist ? loc("Watchlist: {name}", { name: esc(a.watchlist) }) : esc(ticker(a.symbol))}</b> <span class="muted">${esc(a.tf)}</span><div>${esc(describeAlert(a))}</div><div class="sub">${a.active ? loc("Active") : loc("Stopped")} · ${{ once: loc("only once"), oncePerBar: loc("once per bar"), oncePerBarClose: loc("once per bar close") }[a.trigger] || a.trigger}${a.webhook ? ` · ${loc("webhook")}` : ""}${a.fired ? ` · ${loc("fired {n}x", { n: a.fired })}` : ""}</div></div><div class="row-flex" style="flex-wrap:nowrap"><button class="btn small" data-act="toggle">${a.active ? loc("Stop") : loc("Restart")}</button><button class="btn small danger" data-act="del">${loc("Delete")}</button></div></div></div>`,
        )
        .join("") ||
      `<div class="pad hint-text">${loc("No alerts yet. They run inside the app, so they keep firing with this tab closed as long as the app is running.")}</div>`;
    $("#alLog").innerHTML =
      log
        .slice(0, 30)
        .map(
          (e) =>
            `<div class="card"><div>${esc(e.text)}</div><div class="sub">${new Date(e.at).toLocaleString()}${e.webhook ? ` · webhook ${esc(e.webhook)}` : ""}</div></div>`,
        )
        .join("") || `<div class="pad hint-text">${loc("Nothing has fired yet.")}</div>`;
    $("#alList").onclick = async (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const id = btn.closest("[data-id]").dataset.id;
      const a = list.find((x) => x.id === id);
      if (btn.dataset.act === "del") await api.del(`/api/alerts/${id}`);
      if (btn.dataset.act === "toggle")
        await api.patch(`/api/alerts/${id}`, {
          active: !a.active,
          lastBar: null,
          lastBars: {},
        });
      renderAlerts();
    };
  }
  // Screener alerts are made on the screener page; here they can be paused or deleted.
  async function drawScreenAlerts() {
    let list = [];
    try {
      list = await api.get("/api/screen-alerts");
    } catch {
      return;
    }
    const box = $("#alScreens");
    if (!box) return;
    const MK = { nse: "NIFTY 500", indices: loc("India indices"), crypto500: loc("Top 500 coins"), crypto: loc("Binance pairs"), us: "S&P 500 + Nasdaq-100", gb: "FTSE 350", jp: "Nikkei 225", de: loc("DAX and MDAX"), hk: loc("Hang Seng Index") };
    box.innerHTML = `<h4 class="pad" style="margin:0;padding-bottom:0">${loc("Screener alerts")}</h4>${list.map((a) =>
      `<div class="card" data-sid="${esc(a.id)}"><div class="top"><div><b>${esc(a.name)}</b> <span class="muted">${esc(MK[a.universe] || a.universe)}</span><div class="sub">${a.active ? loc("Active") : loc("Paused")} · ${loc("alerts when a new one matches")}${a.matching != null ? ` · ${loc("{n} matching", { n: a.matching })}` : ""}${a.webhook ? ` · ${loc("webhook")}` : ""}${a.fired ? ` · ${loc("fired {n}x", { n: a.fired })}` : ""}</div></div><div class="row-flex" style="flex-wrap:nowrap"><button class="btn small" data-sact="toggle">${a.active ? loc("Pause") : loc("Resume")}</button><button class="btn small danger" data-sact="del">${loc("Delete")}</button></div></div></div>`).join("") ||
      `<div class="pad hint-text">${loc("None yet. Set filters on the {screener} and press “Alert on new matches”.", { screener: `<a href="/screener" target="_blank">${loc("Screener")}</a>` })}</div>`}`;
    box.onclick = async (e) => {
      const b = e.target.closest("[data-sact]");
      if (!b) return;
      const id = b.closest("[data-sid]").dataset.sid;
      const a = list.find((x) => x.id === id);
      try {
        if (b.dataset.sact === "del") {
          if (!(await ask(loc("Delete the screener alert “{name}”?", { name: a.name }), { ok: loc("Delete"), danger: true }))) return;
          await api.del(`/api/screen-alerts/${id}`);
        } else await api.patch(`/api/screen-alerts/${id}`, { active: !a.active });
      } catch (err) {
        app.toast(err.message, "err");
      }
      drawScreenAlerts();
    };
  }

  function describeAlert(a) {
    if (a.message) return a.message;
    const name = (x) => {
      if (typeof x === "number") return fmtPrice(x);
      if (PRICE.includes(x)) return x === "close" ? loc("Price") : x;
      const [k, out] = String(x).split(".");
      const s = a.indicators?.[k];
      const def = BY_ID[s?.id];
      return def
        ? `${def.name.replace(/ \(.*\)$/, "")} ${Object.values(s.params || {}).join(" ")}${out && outputsOf(def).length > 1 ? ` ${out}` : ""}`
        : x;
    };
    const conds = a.conditions?.length ? a.conditions : [{ left: a.left, op: a.op, right: a.right }];
    const nm = (x) => (x && typeof x === "object" && x.line ? loc("your drawn line") : name(x));
    return conds.map((c) => loc("{left} {op} {right}", { left: nm(c.left), op: OP_LABEL[c.op] ? loc(OP_LABEL[c.op]) : c.op, right: nm(c.right) })).join(a.match === "any" ? ` ${loc("or")} ` : ` ${loc("and")} `);
  }
  function openAlertDialog(preset = {}) {
    const p = app.active;
    const price = p?.shown.at(-1)?.close ?? 0;
    const rules = preset.rules || [preset.rule || {
      left: { kind: "price", field: "close" },
      op: "crossesAbove",
      right: { kind: "value", v: Number(price.toPrecision(6)) },
    }];
    const card = app.modal(
      loc("Create alert"),
      `<div class="form-grid"><label class="field">${loc("Symbol")}<input id="aSym" value="${esc(preset.symbol || p?.cfg.symbol || "")}"></label><label class="field">${loc("Check")}<select id="aScope"><option value="">${loc("Just this symbol")}</option>${Object.keys(app.state.watchlists || {}).map((n) => `<option value="${esc(n)}">${loc("Every symbol on {list}", { list: esc(n) })}</option>`).join("")}</select></label><label class="field">${loc("Timeframe")}<input id="aTf" value="${esc(p?.cfg.tf || "1h")}"></label></div>
      <h4>${loc("Conditions")}</h4><div class="rules" id="aRule">${rules.map(ruleHtml).join("")}</div>
      <div class="row-flex"><button class="btn small" id="aAdd">${loc("+ Condition")}</button><label class="field" style="flex-direction:row;align-items:center;gap:6px">${loc("Fire when")}<select id="aMatch"><option value="all">${loc("all are true")}</option><option value="any">${loc("any is true")}</option></select></label><span class="hint-text">${loc("Up to 5.")}</span></div>
      <div class="form-grid"><label class="field">${loc("Trigger")}<select id="aTrig"><option value="once">${loc("Only once")}</option><option value="oncePerBar">${loc("Once per bar")}</option><option value="oncePerBarClose">${loc("Once per bar close")}</option></select></label><label class="field">${loc("Message (optional)")}<input id="aMsg" placeholder="${loc("BTC broke out")}"></label></div>
      <h4>${loc("Also send to (optional)")}</h4><div class="row-flex"><input class="in" id="aHook" placeholder="${loc("Discord, Slack or Telegram webhook URL")}" style="flex:1"><button class="btn" id="aTest">${loc("Test")}</button></div>
      <p class="hint-text">Telegram: https://api.telegram.org/bot&lt;token&gt;/sendMessage?chat_id=&lt;your id&gt;. ${loc("Alerts are checked every 15 seconds while the app runs.")}</p>`,
      {
        foot: `<button class="btn primary" id="aOk">${loc("Create alert")}</button>`,
        wide: true,
      },
    );
    bindRules(card.querySelector("#aRule"));
    card.querySelector("#aAdd").onclick = () => {
      const box = card.querySelector("#aRule");
      if (box.querySelectorAll(".rule").length >= 5) return app.toast(loc("An alert can have up to 5 conditions."));
      box.insertAdjacentHTML("beforeend", ruleHtml({ left: { kind: "price", field: "close" }, op: ">", right: { kind: "value", v: Number(price.toPrecision(6)) } }));
    };
    card.querySelector("#aTest").onclick = async () => {
      try {
        const r = await api.post("/api/webhook-test", {
          url: card.querySelector("#aHook").value.trim(),
        });
        app.toast(
          r.ok ? loc("Test message sent.") : loc("Webhook replied HTTP {status}", { status: r.status }),
          r.ok ? "" : "err",
        );
      } catch (e) {
        app.toast(e.message, "err");
      }
    };
    card.querySelector("#aOk").onclick = async () => {
      const rs = readRules(card.querySelector("#aRule"));
      if (!rs.length) return app.toast(loc("Add a condition."), "err");
      const c = compileRules({ rules: rs });
      try {
        const watchlist = card.querySelector("#aScope").value;
        // Pre-market and after-hours bars count when the chart it's set on shows them (US stocks,
        // intraday). Any other symbol follows the default, on; the server ignores it where it
        // doesn't apply.
        const aSym = card.querySelector("#aSym").value.trim();
        const ext = !(app.active && aSym === app.active.cfg.symbol && !app.active.extOn());
        await api.post("/api/alerts", {
          symbol: aSym,
          watchlist: watchlist || undefined,
          ext,
          tf: card.querySelector("#aTf").value.trim(),
          left: c.rules[0].left,
          op: c.rules[0].op,
          right: c.rules[0].right,
          conditions: c.rules,
          match: card.querySelector("#aMatch").value,
          indicators: c.indicators,
          trigger: card.querySelector("#aTrig").value,
          message: card.querySelector("#aMsg").value.trim(),
          webhook: card.querySelector("#aHook").value.trim(),
        });
        app.closeModal();
        app.toast(loc("Alert created."));
        if ("Notification" in window && Notification.permission === "default")
          Notification.requestPermission();
        showSide("alerts");
      } catch (e) {
        app.toast(e.message, "err");
      }
    };
  }

  // ======================= CALENDAR =======================
  // India's own calendar (RBI, F&O expiry, NSE holidays) when India is picked; the world feed otherwise.
  // The calendar: one country's events (the country picked in the top bar to start with), the whole
  // world's week, or earnings / dividends.
  const CAL_COUNTRIES = PICKS.filter((c) => c.code !== "CRYPTO");
  let calFilter = "Medium", calView = CAL_COUNTRIES.some((c) => c.code === countryCode()) ? countryCode() : "economic", calMine = false;
  const CAL_KIND = { rbi: "RBI", data: loc("Data"), expiry: loc("Expiry"), market: loc("Market"), budget: loc("Budget"), bank: loc("Central bank") };
  const CAL_NOTE = {
    IN: loc("Dates follow the RBI's published schedule, NSE's holiday list and the usual release days for government data. Times are IST, shown in your local time."),
    other: loc("This week's releases come from the live economic calendar; central-bank decisions (from each bank's published schedule) and index expiries are worked out by OpenWick. Times are shown in your local time."),
  };
  // How important a calendar event is, as the calendar sources name it.
  const IMPACT = { High: locx("High"), Medium: locx("Medium"), Low: locx("Low"), Holiday: locx("Holiday") };
  const impactText = (v) => (IMPACT[v] ? loc(IMPACT[v]) : v);
  async function renderCalendar() {
    side.innerHTML = `<div class="pad row-flex"><select class="in" id="calV">${CAL_COUNTRIES.map((c) => `<option value="${c.code}">${esc(placeName(c))}</option>`).join("")}<option value="economic">${loc("World (this week)")}</option></select><span class="spacer"></span>${
      calView === "economic" || CAL_COUNTRIES.some((c) => c.code === calView)
        ? `<select class="in" id="calF"><option value="all">${loc("All")}</option><option value="Medium">${loc("Medium + high")}</option><option value="High">${loc("High impact")}</option></select>`
        : `<label class="hint-text"><input type="checkbox" id="calMine" ${calMine ? "checked" : ""}> ${loc("My watchlists")}</label>`
    }</div><div id="calList" class="pad hint-text">${loc("Loading…")}</div>`;
    $("#calV").value = calView;
    $("#calV").onchange = (e) => { calView = e.target.value; renderCalendar(); };
    if ($("#calF")) { $("#calF").value = calFilter; $("#calF").onchange = (e) => { calFilter = e.target.value; renderCalendar(); }; }
    if ($("#calMine")) $("#calMine").onchange = (e) => { calMine = e.target.checked; renderCalendar(); };
    const list = $("#calList");
    const dayHead = (label) => `<h4 class="pad" style="margin:0;padding-bottom:0">${esc(label)}</h4>`;
    const fmtDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
    const mine = new Set(Object.values(app.state.watchlists || {}).flat());
    try {
      if (CAL_COUNTRIES.some((c) => c.code === calView)) {
        const rows = (await api.get(calView === "IN" ? "/api/calendar" : `/api/calendar?country=${calView}`)).filter((r) => Date.parse(r.date) > Date.now() - 12 * 3600e3);
        const keep = (r) => calFilter === "all" || r.impact === "High" || (calFilter === "Medium" && r.impact === "Medium");
        let day = "";
        list.className = "";
        list.innerHTML = rows.filter(keep).slice(0, 120).map((r) => {
          const d = new Date(r.date);
          const label = d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
          const head = label !== day ? dayHead((day = label)) : "";
          const time = (r.kind === "market" && /holiday/i.test(r.title)) || r.impact === "Holiday" ? loc("All day") : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
          const extra = [r.note, r.forecast ? loc("forecast {value}", { value: r.forecast }) : "", r.previous ? loc("previous {value}", { value: r.previous }) : ""].filter(Boolean).map(esc).join(" · ");
          const tag = CAL_KIND[r.kind] && r.kind !== "bank" && !r.title.startsWith(CAL_KIND[r.kind]) ? `<b>${esc(CAL_KIND[r.kind])}</b> ` : "";
          return `${head}<div class="card"><div class="top"><span>${tag}${esc(r.title)}</span><span class="impact-${esc(r.impact)}">${esc(impactText(r.impact))}</span></div><div class="sub">${esc(time)}${extra ? ` · ${extra}` : ""}</div></div>`;
        }).join("") + `<p class="pad hint-text">${CAL_NOTE[calView] || CAL_NOTE.other}</p>`;
        return;
      }
      if (calView === "economic") {
        const rows = await api.get("/api/calendar?region=world");
        const keep = (r) => calFilter === "all" || r.impact === "High" || (calFilter === "Medium" && r.impact === "Medium");
        let day = "";
        list.className = "";
        list.innerHTML = rows.filter(keep).map((r) => {
          const d = new Date(r.date);
          const label = d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
          const head = label !== day ? dayHead((day = label)) : "";
          return `${head}<div class="card"><div class="top"><span><b>${esc(r.country)}</b> ${esc(r.title)}</span><span class="impact-${esc(r.impact)}">${esc(impactText(r.impact))}</span></div><div class="sub">${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}${r.forecast ? ` · ${esc(loc("forecast {value}", { value: r.forecast }))}` : ""}${r.previous ? ` · ${esc(loc("previous {value}", { value: r.previous }))}` : ""}</div></div>`;
        }).join("") || `<div class="pad hint-text">${loc("Nothing at this impact level this week.")}</div>`;
        return;
      }
      const rows = (await api.get(`/api/${calView}?days=5`)).filter((r) => !calMine || mine.has(r.symbol));
      rows.sort((x, y) => x.date.localeCompare(y.date) || (mine.has(y.symbol) - mine.has(x.symbol)) || (y.marketCap || 0) - (x.marketCap || 0));
      let day = "";
      list.className = "";
      list.innerHTML = rows.slice(0, 250).map((r) => {
        const head = r.date !== day ? dayHead(fmtDay((day = r.date))) : "";
        const star = mine.has(r.symbol) ? ` <span class="up" title="${loc("On your watchlist")}">●</span>` : "";
        const sub = calView === "earnings"
          ? `${esc(r.when)}${r.epsForecast ? ` · EPS forecast ${esc(r.epsForecast)}` : ""}${r.lastYearEps ? ` · last year ${esc(r.lastYearEps)}` : ""}${r.marketCap ? ` · cap ${fmtNum(r.marketCap)}` : ""}`
          : `${r.amount != null ? `${fmtPrice(r.amount)} a share` : ""}${r.payDate ? ` · paid ${esc(r.payDate)}` : ""}${r.annual ? ` · ${fmtPrice(r.annual)} a year` : ""}`;
        return `${head}<div class="card cal-row" data-sym="${esc(r.symbol)}" style="cursor:pointer"><div class="top"><span><b>${esc(r.ticker)}</b>${star} <span class="muted">${esc((r.name || "").slice(0, 34))}</span></span></div><div class="sub">${sub}</div></div>`;
      }).join("") || `<div class="pad hint-text">${calMine ? loc("None of your watchlist symbols in the next five trading days.") : loc("Nothing listed for the next five trading days.")}</div>`;
      list.onclick = (e) => { const row = e.target.closest(".cal-row"); if (row) app.setSymbol(row.dataset.sym); };
    } catch (e) {
      list.textContent = loc("Calendar unavailable: {error}", { error: e.message });
    }
  }

  // ======================= STRATEGY TESTER =======================
  let lastResult = null,
    equityChart = null;
  const tState = {
    groups: null,
    settings: {
      direction: "long",
      stopLossPct: 0,
      takeProfitPct: 0,
      trailingStopPct: 0,
      exitMatch: "all",
      maxBarsInTrade: 0,
      initialCapital: 10000,
      positionPct: 100,
      feePct: 0.1,
      slippagePct: 0.05,
      spreadPct: 0,
      intrabar: "worst",
    },
  };
  // A strategy written in code, as tester rules: trade its position output, with its own settings.
  function codedStrategy(id) {
    const d = BY_ID[id];
    if (!d?.strategy) return null;
    const settings = Object.fromEntries(Object.entries(d.strategy).filter(([k]) => ["initialCapital", "positionPct", "feePct", "slippagePct", "spreadPct", "stopLossPct", "takeProfitPct", "trailingStopPct", "maxBarsInTrade", "intrabar", "exitMatch"].includes(k)));
    return { ...settings, ...signalRules(id) };
  }
  function strategyToUi(s) {
    const ind = s.indicators || {};
    const g = (k) =>
      (s[k] || []).map((r) => ({
        left: toOperand(r.left, ind),
        op: r.op,
        right: toOperand(r.right, ind),
      }));
    tState.groups = {
      entryLong: g("entryLong"),
      exitLong: g("exitLong"),
      entryShort: g("entryShort"),
      exitShort: g("exitShort"),
    };
    for (const k of ["stopLossPct", "takeProfitPct", "trailingStopPct", "maxBarsInTrade"])
      tState.settings[k] = s[k] || 0;
    tState.settings.exitMatch = s.exitMatch === "any" ? "any" : "all";
  }
  if (!tState.groups) strategyToUi(EXAMPLE_STRATEGIES["EMA cross (9/21)"]);

  function readTester() {
    const groups = {};
    for (const k of ["entryLong", "exitLong", "entryShort", "exitShort"])
      groups[k] = readRules(bottom.querySelector(`[data-g="${k}"]`));
    tState.groups = groups;
    bottom.querySelectorAll("[data-s]").forEach((el) => {
      tState.settings[el.dataset.s] =
        el.type === "number" ? Number(el.value) : el.value;
    });
    return { ...compileRules(groups), ...tState.settings };
  }

  function renderTester() {
    const group = (k, title) =>
      `<h4>${title}</h4><div class="rules" data-g="${k}">${(tState.groups[k] || []).map(ruleHtml).join("")}</div><button class="btn small" data-add="${k}">${loc("+ Condition")}</button>`;
    const num = (k, label, step = "any") =>
      `<label class="field">${label}<input data-s="${k}" type="number" step="${step}" value="${tState.settings[k]}"></label>`;
    const saved = Object.keys(app.state.strategies || {});
    const coded = INDICATORS.filter((d) => d.strategy && d.id.startsWith("custom:"));
    bottom.innerHTML = `<div class="tester"><div class="left">
      <div class="row-flex"><select class="in" id="tPreset"><option value="">${loc("Load a strategy…")}</option><optgroup label="${loc("Examples")}">${Object.keys(
        EXAMPLE_STRATEGIES,
      )
        .map((n) => `<option value="ex:${esc(n)}">${esc(n)}</option>`)
        .join(
          "",
        )}</optgroup>${saved.length ? `<optgroup label="${loc("Saved")}">${saved.map((n) => `<option value="sv:${esc(n)}">${esc(n)}</option>`).join("")}</optgroup>` : ""}${coded.length ? `<optgroup label="${loc("Written in code")}">${coded.map((d) => `<option value="cs:${esc(d.id)}">${esc(d.name)}</option>`).join("")}</optgroup>` : ""}</select><button class="btn primary" id="tRun">${loc("Run on chart")}</button><button class="btn" id="tCode" title="${loc("Write a strategy in JavaScript, in the full-screen script editor")}">${loc("Write in code")}</button></div>
      <p class="hint-text">${loc("Entry conditions must all be true. Exits can need all of theirs or just one. Leave a section empty to skip it. Signals use the bar's close and fill at the next bar's open.")}</p>
      ${group("entryLong", loc("Buy (enter long) when"))}${group("exitLong", loc("Sell (exit long) when"))}${group("entryShort", loc("Enter short when"))}${group("exitShort", loc("Exit short when"))}
      <h4>${loc("Exits")}</h4><div class="row-flex"><label class="field">${loc("Exit when")}<select class="in" data-s="exitMatch"><option value="all"${tState.settings.exitMatch === "any" ? "" : " selected"}>${loc("all exit conditions are true")}</option><option value="any"${tState.settings.exitMatch === "any" ? " selected" : ""}>${loc("any one exit condition is true")}</option></select></label>${num("maxBarsInTrade", loc("Exit after this many bars (0 = off)"), 1)}</div>
      <h4>${loc("Risk")}</h4><div class="row-flex">${num("stopLossPct", loc("Stop loss %"))}${num("takeProfitPct", loc("Take profit %"))}${num("trailingStopPct", loc("Trailing stop %"))}</div>
      <h4>${loc("Money")}</h4><div class="row-flex">${num("initialCapital", loc("Starting capital"))}${num("positionPct", loc("Position size %"))}${num("feePct", loc("Fee % per side"))}${num("slippagePct", loc("Slippage % per side"))}${num("spreadPct", loc("Spread % (bid to ask)"))}<button class="btn small" id="tSpread" title="${loc("Read the live bid and ask (crypto)")}">${loc("Live spread")}</button></div>
      <h4>${loc("Fills inside a bar")}</h4><div class="row-flex"><label class="field">${loc("Stops and targets")}<select class="in" data-s="intrabar">${[
        ["worst", loc("Stop first when a bar touches both (cautious)")],
        ["ohlc", loc("Standard path: open, nearer extreme, far extreme, close")],
        ["magnifier", loc("Bar magnifier: real lower-timeframe bars inside each bar")],
      ]
        .map(([v, t]) => `<option value="${v}"${tState.settings.intrabar === v ? " selected" : ""}>${t}</option>`)
        .join("")}</select></label></div>
      <h4>${loc("Your own data")}</h4><div class="row-flex"><button class="btn small" id="tImpBars">${loc("Import bars (CSV)")}</button><button class="btn small" id="tImpSig">${loc("Import signal (CSV)")}</button><input type="file" id="tImpFile" accept=".csv,.txt,text/csv" hidden></div>
      <p class="hint-text">${loc("Bars: time, open, high, low, close and volume, one symbol per file. They chart as CSV:NAME on their own timeframe and longer. Signal: time and position, 1 long, 0 flat, -1 short, from that bar's close. It loads here as rules, so Run on chart and the quant checks test your strategy as written.")}</p>
      <div class="row-flex" style="margin-top:12px"><button class="btn" id="tSave">${loc("Save strategy")}</button><button class="btn" id="tJson">${loc("Edit as JSON")}</button></div>
    </div><div class="right" id="tOut"><div class="hint-text">${loc("Pick or build a strategy, then press <b>Run on chart</b>. It runs on the active chart's symbol and timeframe.")}</div></div></div>`;
    for (const k of ["entryLong", "exitLong", "entryShort", "exitShort"])
      bindRules(bottom.querySelector(`[data-g="${k}"]`));
    bottom.querySelectorAll("[data-add]").forEach((b) => {
      b.onclick = () => {
        bottom
          .querySelector(`[data-g="${b.dataset.add}"]`)
          .insertAdjacentHTML("beforeend", ruleHtml(defaultRule()));
      };
    });
    $("#tCode").onclick = () => openScriptEditor(app, { template: "strat-ema" });
    $("#tPreset").onchange = (e) => {
      const v = e.target.value;
      if (!v) return;
      const s = v.startsWith("ex:")
        ? EXAMPLE_STRATEGIES[v.slice(3)]
        : v.startsWith("cs:")
          ? codedStrategy(v.slice(3))
          : app.state.strategies[v.slice(3)];
      if (!s) return;
      strategyToUi(s);
      tState.name = v.slice(3);
      for (const k of [
        "initialCapital",
        "positionPct",
        "feePct",
        "slippagePct",
        "spreadPct",
        "intrabar",
      ])
        if (s[k] != null) tState.settings[k] = s[k];
      renderTester();
    };
    $("#tRun").onclick = runTester;
    let impKind = "bars";
    const pickFile = (kind) => {
      impKind = kind;
      $("#tImpFile").value = "";
      $("#tImpFile").click();
    };
    $("#tImpBars").onclick = () => pickFile("bars");
    $("#tImpSig").onclick = () => pickFile("signal");
    $("#tImpFile").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        app.toast(loc("Reading {file}…", { file: f.name }));
        const res = await fetch(`/api/import/${impKind}?name=${encodeURIComponent(f.name)}`, {
          method: "POST",
          headers: { "x-ow": "1", "Content-Type": "text/csv" },
          body: await f.text(),
        });
        const r = await res.json();
        if (!res.ok) throw new Error(r.error || `HTTP ${res.status}`);
        if (impKind === "bars") {
          const pane = app.active;
          if (pane && parseTf(pane.cfg.tf).seconds < parseTf(r.tf).seconds) pane.cfg.tf = r.tf;
          app.setSymbol(r.symbol);
          app.toast(r.skipped
            ? loc("Imported {n} {tf} bars as {symbol} (skipped {skipped} rows with no price). Pick any timeframe from {tf} up.", { n: r.bars.toLocaleString(), tf: r.tf, symbol: r.symbol, skipped: r.skipped })
            : loc("Imported {n} {tf} bars as {symbol}. Pick any timeframe from {tf} up.", { n: r.bars.toLocaleString(), tf: r.tf, symbol: r.symbol }));
        } else {
          if (!(await app.importCustom(r.file))) return;
          strategyToUi(r.strategy);
          tState.name = loc("Signal {name}", { name: r.name });
          renderTester();
          app.toast(loc("Loaded your signal {name}: {n} position changes. Open the bars it was made on, then press Run on chart.", { name: r.name, n: r.changes.toLocaleString() }));
        }
      } catch (err) {
        app.toast(err.message, "err");
      }
    };
    $("#tSpread").onclick = async () => {
      const sym = app.active?.cfg.symbol;
      try {
        const r = await api.get(`/api/spread?symbol=${encodeURIComponent(sym)}`);
        bottom.querySelector('[data-s="spreadPct"]').value = Number(r.spreadPct.toPrecision(2));
        app.toast(loc("{symbol} on {source}: bid {bid}, ask {ask}. Spread set to {pct}%.", { symbol: ticker(r.symbol), source: r.source, bid: fmtPrice(r.bid), ask: fmtPrice(r.ask), pct: Number(r.spreadPct.toPrecision(2)) }));
      } catch (e) {
        app.toast(e.message, "err");
      }
    };
    $("#tSave").onclick = async () => {
      const name = (await askText(loc("Name this strategy:"), "", { ok: loc("Save"), field: { max: 60 } }))?.trim();
      if (!name) return;
      app.state.strategies = {
        ...(app.state.strategies || {}),
        [name]: readTester(),
      };
      app.persist();
      app.toast(loc("Saved “{name}”.", { name }));
    };
    $("#tJson").onclick = () => {
      const card = app.modal(
        loc("Strategy JSON"),
        `<p class="hint-text">${loc("The same format your AI agent can write. Operands: numbers, price fields, indicator keys, or key.output.")}</p><textarea class="in" id="tJ" rows="22">${esc(JSON.stringify(readTester(), null, 2))}</textarea>`,
        {
          foot: '<button class="btn primary" id="tJOk">Apply</button>',
          wide: true,
        },
      );
      card.querySelector("#tJOk").onclick = () => {
        try {
          const s = JSON.parse(card.querySelector("#tJ").value);
          strategyToUi(s);
          for (const k of [
            "initialCapital",
            "positionPct",
            "feePct",
            "slippagePct",
            "spreadPct",
            "intrabar",
          ])
            if (s[k] != null) tState.settings[k] = s[k];
          app.closeModal();
          renderTester();
        } catch (e) {
          app.toast(loc("Invalid JSON: {error}", { error: e.message }), "err");
        }
      };
    };
    if (lastResult) showResult(lastResult);
  }

  async function runTester() {
    const p = app.active;
    if (!p?.bars.length)
      return app.toast(loc("The active chart has no data yet."), "err");
    let strat;
    try {
      strat = readTester();
    } catch (e) {
      return app.toast(e.message, "err");
    }
    if (!strat.entryLong.length && !strat.entryShort.length)
      return app.toast(loc("Add at least one entry condition."), "err");
    try {
      const bars = p.replay ? p.bars.slice(0, p.replay.index + 1) : p.bars.slice();
      // Indicators that start again each day read a US intraday bar's day in New York.
      bars.dayShift = dayShift(p.cfg.symbol, isIntraday(p.cfg.tf));
      let subBars = null;
      if (strat.intrabar === "magnifier") {
        const sec = parseTf(p.cfg.tf).seconds;
        const m = magnifierTf(sec, bars.at(-1).time - bars[0].time + sec);
        if (!m) app.toast(loc("This chart is already as fine as the bar magnifier goes, so it uses the OHLC path."));
        else {
          app.toast(loc("Loading {tf} bars for the bar magnifier…", { tf: m.tf }));
          const span = bars.at(-1).time - bars[0].time + sec;
          const r = await api.candles(p.cfg.symbol, m.tf, Math.ceil(span / m.seconds) + 10, p.extOn());
          subBars = r.candles.filter((c) => c.time >= bars[0].time && c.time < bars.at(-1).time + sec);
        }
      }
      const r = backtest(bars, strat, { subBars });
      lastResult = { ...r, symbol: p.cfg.symbol, tf: p.cfg.tf, bars, strat, subBars };
      p.extraMarkers = r.trades.flatMap((t) => [
        {
          time: t.entryTime,
          position: t.side === "long" ? "belowBar" : "aboveBar",
          shape: t.side === "long" ? "arrowUp" : "arrowDown",
          color: t.side === "long" ? css("--accent") : "#ff6d00",
          text: t.side === "long" ? loc("Buy") : loc("Short"),
        },
        {
          time: t.exitTime,
          position: t.side === "long" ? "aboveBar" : "belowBar",
          shape: "circle",
          color: t.pnl >= 0 ? "#18a57b" : "#ef4f5e",
          text: `${t.pnlPct >= 0 ? "+" : ""}${t.pnlPct.toFixed(1)}%`,
        },
      ]);
      p.render(false);
      showResult(lastResult);
    } catch (e) {
      app.toast(e.message, "err");
    }
  }

  function showResult(r) {
    const out = $("#tOut");
    if (!out) return;
    const s = r.stats;
    const stat = (k, v, cls = "") =>
      `<div class="stat"><div class="k">${k}</div><div class="v ${cls}">${v ?? "—"}</div></div>`;
    const pc = (v) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`);
    const st = r.strat || {};
    const costs = loc("{fee}% fee + {slippage}% slippage per side", { fee: st.feePct ?? 0, slippage: st.slippagePct ?? 0 }) + (st.spreadPct ? ` + ${loc("{pct}% spread", { pct: st.spreadPct })}` : "");
    const fills = st.intrabar === "magnifier"
      ? (s.intrabarCovered < r.bars.length
        ? loc("Bar magnifier: lower-timeframe bars inside {n} of {of} bars, the rest on the OHLC path", { n: s.intrabarCovered, of: r.bars.length })
        : loc("Bar magnifier: lower-timeframe bars inside {n} of {of} bars", { n: s.intrabarCovered, of: r.bars.length }))
      : st.intrabar === "ohlc" ? loc("OHLC path: open, nearer extreme, far extreme, close") : loc("Stop first when a bar touches both");
    out.innerHTML = `<div class="row-flex"><b>${esc(ticker(r.symbol))} ${esc(r.tf)}</b><span class="hint-text">${loc("{n} bars · {from} to {to}", { n: r.bars.length, from: new Date(r.bars[0].time * 1000).toLocaleDateString(), to: new Date(r.bars.at(-1).time * 1000).toLocaleDateString() })} · ${esc(costs)} · ${esc(fills)}</span><span class="spacer"></span><button class="btn small" id="tCsv">${loc("Export trades (CSV)")}</button><button class="btn small" id="tClear">${loc("Clear chart marks")}</button></div>
      <div class="stats">${stat(loc("Net profit"), pc(s.netProfitPct), s.netProfitPct >= 0 ? "up" : "down")}${stat(loc("Buy and hold"), pc(s.buyHoldPct), s.buyHoldPct >= 0 ? "up" : "down")}${stat(loc("Max drawdown"), s.maxDrawdownPct == null ? "—" : `-${s.maxDrawdownPct}%`, "down")}${stat(loc("Trades"), s.totalTrades)}${stat(loc("Win rate"), s.winRatePct == null ? "—" : `${s.winRatePct}%`)}${stat(loc("Profit factor"), s.profitFactor)}${stat("Sharpe", s.sharpe)}${stat("Sortino", s.sortino)}${stat(loc("Avg trade"), pc(s.avgTradePct))}${stat(loc("Time in market"), s.exposurePct == null ? "—" : `${s.exposurePct}%`)}</div>
      <div class="equity" id="tEq"></div>
      <div id="tQuant"></div>
      <table class="t"><thead><tr><th>${loc("Side")}</th><th>${loc("Entry")}</th><th>${loc("Exit")}</th><th>${loc("Entry price")}</th><th>${loc("Exit price")}</th><th>${loc("P&amp;L %")}</th><th>${loc("Bars")}</th><th class="l">${loc("Exit reason")}</th></tr></thead><tbody>${r.trades
        .slice()
        .reverse()
        .slice(0, 300)
        .map(
          (t) =>
            `<tr data-t="${t.entryTime}"><td>${t.side === "long" ? loc("Long") : t.side === "short" ? loc("Short") : esc(t.side)}</td><td>${new Date(t.entryTime * 1000).toLocaleString()}</td><td>${new Date(t.exitTime * 1000).toLocaleString()}</td><td>${fmtPrice(t.entryPrice)}</td><td>${fmtPrice(t.exitPrice)}</td><td class="${t.pnl >= 0 ? "up" : "down"}">${t.pnlPct.toFixed(2)}%</td><td>${t.bars}</td><td class="l">${esc(loc(t.exitReason))}</td></tr>`,
        )
        .join("")}</tbody></table>`;
    $("#tCsv").onclick = () =>
      download(`${ticker(r.symbol)}-${r.tf}-trades.csv`, tradesCsv(r.trades));
    $("#tClear").onclick = () => {
      app.active.extraMarkers = [];
      app.active.render(false);
    };
    equityChart?.remove();
    const el = $("#tEq");
    equityChart = LW.createChart(el, {
      autoSize: true,
      layout: {
        background: { type: "solid", color: css("--bg") },
        textColor: css("--text"),
        fontSize: 10,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: css("--grid") },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
    });
    const eq = equityChart.addSeries(LW.AreaSeries, {
      lineColor: css("--accent"),
      topColor: "rgba(158,158,158,.25)",
      bottomColor: "rgba(158,158,158,0)",
      lineWidth: 2,
      title: loc("Strategy"),
    });
    eq.setData(r.equity.map((e) => ({ time: e.time, value: e.value })));
    const bh = equityChart.addSeries(LW.LineSeries, {
      color: "#787b86",
      lineWidth: 1,
      title: loc("Buy & hold"),
      priceLineVisible: false,
    });
    const c0 = r.bars[0].close;
    bh.setData(
      r.bars.map((b) => ({
        time: b.time,
        value: (r.strat.initialCapital * b.close) / c0,
      })),
    );
    equityChart.timeScale().fitContent();
    mountQuantChecks($("#tQuant"), r);
  }

  // The backtest's exit reasons (lib/backtest.js), translated where the trade list shows them.
  locx("Stop"); locx("Target"); locx("Exit long"); locx("Exit short"); locx("Reverse"); locx("Time exit"); locx("End of data");

  // ======================= PAPER TRADING =======================
  // While the active chart is in bar replay, paper trading uses a separate practice account that
  // fills at the replayed bar's prices, so replay trades never mix with the live paper account.
  const replayPane = () => (app.active?.replay ? app.active : null);
  const freshAccount = () => ({ initial: 100000, cash: 100000, feePct: 0.05, positions: {}, orders: [], history: [] });
  const paper = () => (replayPane() ? (app.state.replayPaper ||= freshAccount()) : livePaper());
  const livePaper = () =>
    (app.state.paper ||= {
      initial: 100000,
      cash: 100000,
      feePct: 0.05,
      positions: {},
      orders: [],
      history: [],
    });
  const price = (s) => {
    const rp = replayPane();
    if (rp && s === rp.cfg.symbol) return rp.bars[rp.replay.index]?.close;
    return rp ? null : app.prices[s];
  };
  function paperSymbols() {
    const p = app.state.paper;
    return p
      ? [...Object.keys(p.positions), ...p.orders.map((o) => o.symbol)]
      : [];
  }
  function fill(sym, side, qty, px, note = "", acct = null) {
    const p = acct || paper();
    const rp = acct ? null : replayPane();
    const signed = side === "buy" ? qty : -qty;
    const pos = p.positions[sym] || { qty: 0, avg: 0 };
    const fee = Math.abs(qty * px) * (p.feePct / 100);
    let realized = 0;
    if (pos.qty !== 0 && Math.sign(pos.qty) !== Math.sign(signed)) {
      const closing =
        Math.sign(signed) * Math.min(Math.abs(signed), Math.abs(pos.qty));
      realized = -closing * (px - pos.avg);
    }
    const nq = pos.qty + signed;
    if (nq === 0) delete p.positions[sym];
    else if (pos.qty === 0 || Math.sign(nq) !== Math.sign(pos.qty))
      p.positions[sym] = { qty: nq, avg: px };
    else if (Math.sign(signed) === Math.sign(pos.qty))
      p.positions[sym] = {
        qty: nq,
        avg: (pos.qty * pos.avg + signed * px) / nq,
      };
    else p.positions[sym] = { qty: nq, avg: pos.avg };
    p.cash -= signed * px + fee;
    p.history.unshift({
      time: rp ? rp.bars[rp.replay.index].time * 1000 : Date.now(),
      symbol: sym,
      side,
      qty,
      price: px,
      fee,
      realized: realized - fee,
      note,
    });
    p.history = p.history.slice(0, 500);
    // Live-order callers persist the final state after resizing or arming exits.
    if (!acct) app.persist();
    app.toast(
      loc(side === "buy" ? "Paper buy {qty} {symbol} at {price}" : "Paper sell {qty} {symbol} at {price}", { qty: fmtNum(qty, 4), symbol: ticker(sym), price: fmtPrice(px) }),
    );
  }
  function cleanLegacyLivePaperOrders(p) {
    if (!p || !migrateLivePaperOrders(p)) return false;
    app.persist();
    app.toast(loc("Old paper stop and target orders were canceled. Review your positions."));
    return true;
  }
  function checkOrders(sym, px) {
    const p = app.state.paper;
    const migrated = cleanLegacyLivePaperOrders(p);
    const changed = p && checkLivePaperOrders(p, sym, px, fill);
    if (changed) app.persist();
    if ((migrated || changed) && paperOpen()) renderPaper();
  }
  app.priceListeners.add((sym, px) => {
    checkOrders(sym, px);
    if (
      paperOpen() &&
      app.state.paper?.positions[sym]
    )
      drawPaperNumbers();
  });
  function equity() {
    const p = paper();
    return (
      p.cash +
      Object.entries(p.positions).reduce(
        (a, [s, pos]) => a + pos.qty * (price(s) ?? pos.avg),
        0,
      )
    );
  }
  function drawPaperNumbers() {
    const p = paper();
    const eq = equity();
    const el = $("#ppEq");
    if (el) {
      el.innerHTML = `<div class="stat"><div class="k">${loc("Equity")}</div><div class="v">${fmtPrice(eq)}</div></div><div class="stat"><div class="k">${loc("Cash")}</div><div class="v">${fmtPrice(p.cash)}</div></div><div class="stat"><div class="k">${loc("Total P&amp;L")}</div><div class="v ${eq >= p.initial ? "up" : "down"}">${fmtPrice(eq - p.initial)} (${fmtPct(((eq - p.initial) / p.initial) * 100)})</div></div>`;
    }
    const pos = $("#ppPos");
    if (pos) {
      pos.innerHTML =
        Object.entries(p.positions)
          .map(([s, x]) => {
            const px = price(s) ?? x.avg,
              pnl = x.qty * (px - x.avg);
            return `<tr data-s="${esc(s)}"><td><b>${esc(ticker(s))}</b></td><td>${x.qty > 0 ? loc("Long") : loc("Short")}</td><td>${fmtNum(Math.abs(x.qty), 4)}</td><td>${fmtPrice(x.avg)}</td><td>${fmtPrice(px)}</td><td class="${pnl >= 0 ? "up" : "down"}">${fmtPrice(pnl)} (${fmtPct(((px - x.avg) / x.avg) * 100 * Math.sign(x.qty))})</td><td><button class="btn small" data-close="${esc(s)}">${loc("Close")}</button></td></tr>`;
          })
          .join("") ||
        `<tr><td colspan="7" class="l muted">${loc("No open positions.")}</td></tr>`;
    }
  }
  const sideText = (s) => (s === "buy" ? loc("buy") : s === "sell" ? loc("sell") : esc(s));
  const typeText = (t) => ({ market: loc("Market"), limit: loc("Limit"), stop: loc("Stop") })[t] || esc(t);
  let liveOrderSeq = 0;
  function renderPaper() {
    const p = paper();
    if (!replayPane()) cleanLegacyLivePaperOrders(p);
    const sym = app.active?.cfg.symbol || "";
    const px = price(sym) ?? app.active?.bars.at(-1)?.close;
    paperEl.innerHTML = `<div class="tester paper"><div class="left">
      <h4 style="margin-top:0">${loc("Order ticket")} · ${esc(ticker(sym))} ${px ? `<span class="muted">${fmtPrice(px)}</span>` : ""}</h4>
      <div class="row-flex"><label class="field">${loc("Type")}<select id="ppType"><option value="market">${loc("Market")}</option><option value="limit">${loc("Limit")}</option><option value="stop">${loc("Stop")}</option></select></label><label class="field">${loc("Price")}<input id="ppPrice" type="number" step="any" value="${px ? Number(px.toPrecision(6)) : ""}" style="width:110px"></label><label class="field">${loc("Amount")}<input id="ppAmt" type="number" step="any" value="1000" style="width:100px"></label></div>
      <div class="row-flex" style="margin-top:6px"><label class="field">${loc("Stop loss % (optional)")}<input id="ppSl" type="number" step="any" style="width:90px"></label><label class="field">${loc("Take profit % (optional)")}<input id="ppTp" type="number" step="any" style="width:90px"></label></div>
      <div class="row-flex" style="margin-top:10px"><button class="btn primary" id="ppBuy" style="background:var(--up);border-color:var(--up)">${loc("Buy")}</button><button class="btn primary" id="ppSell" style="background:var(--down);border-color:var(--down)">${loc("Sell / short")}</button></div>
      <h4>${loc("Account")}</h4><div class="row-flex"><label class="field">${loc("Starting balance")}<input id="ppInit" type="number" value="${p.initial}" style="width:110px"></label><label class="field">${loc("Fee % per trade")}<input id="ppFee" type="number" step="any" value="${p.feePct}" style="width:80px"></label><button class="btn danger" id="ppReset" style="align-self:end">${loc("Reset account")}</button></div>
      <p class="hint-text">${replayPane() ? loc("<b>Replay trading.</b> Orders fill at the replayed bars' prices in a separate practice account. Step or play the replay to fill limit and stop orders. Exit replay to go back to your live paper account.") : loc("Simulated fills at the live price. No real money, no exchange connection.")}</p>
    </div><div class="right"><div class="stats" id="ppEq"></div>
      <h4>${loc("Positions")}</h4><table class="t"><thead><tr><th>${loc("Symbol")}</th><th>${loc("Side")}</th><th>${loc("Qty")}</th><th>${loc("Avg price")}</th><th>${loc("Last")}</th><th>${loc("P&amp;L")}</th><th></th></tr></thead><tbody id="ppPos"></tbody></table>
      <h4>${loc("Working orders")}</h4><table class="t"><thead><tr><th>${loc("Symbol")}</th><th>${loc("Side")}</th><th>${loc("Type")}</th><th>${loc("Price")}</th><th>${loc("Qty")}</th><th></th></tr></thead><tbody>${p.orders.map((o) => `<tr><td><b>${esc(ticker(o.symbol))}</b></td><td>${sideText(o.side)}</td><td>${typeText(o.type)}${o.oco ? ` ${loc("(bracket)")}` : ""}</td><td>${fmtPrice(o.price)}</td><td>${fmtNum(o.qty, 4)}</td><td><button class="btn small" data-cancel="${esc(o.id)}">${loc("Cancel")}</button></td></tr>`).join("") || `<tr><td colspan="6" class="l muted">${loc("None.")}</td></tr>`}</tbody></table>
      <h4>${loc("History")}</h4><table class="t"><thead><tr><th>${loc("Time")}</th><th>${loc("Symbol")}</th><th>${loc("Side")}</th><th>${loc("Qty")}</th><th>${loc("Price")}</th><th>${loc("Realised")}</th></tr></thead><tbody>${p.history
        .slice(0, 100)
        .map(
          (h) =>
            `<tr><td>${new Date(h.time).toLocaleString()}</td><td>${esc(ticker(h.symbol))}</td><td>${sideText(h.side)}</td><td>${fmtNum(h.qty, 4)}</td><td>${fmtPrice(h.price)}</td><td class="${h.realized >= 0 ? "up" : "down"}">${h.realized ? fmtPrice(h.realized) : ""}</td></tr>`,
        )
        .join("")}</tbody></table>
    </div></div>`;
    drawPaperNumbers();
    const ticketPane = app.active;
    let liveTicketPending = false;
    const placeLive = async (side) => {
      if (liveTicketPending || !sym || app.active !== ticketPane || app.active?.cfg.symbol !== sym) return;
      const type = $("#ppType").value;
      const amount = Number($("#ppAmt").value);
      const requested = Number($("#ppPrice").value);
      const sl = Number($("#ppSl").value);
      const tp = Number($("#ppTp").value);
      if (!(Number.isFinite(amount) && amount > 0))
        return app.toast(loc("Need a live price and an amount."), "err");
      let entry = requested;
      if (type === "market") {
        entry = price(sym) ?? app.active?.bars.at(-1)?.close;
        if (!entry) {
          liveTicketPending = true;
          try {
            entry = (await api.quotes([sym]))[sym]?.price;
          } catch {
            /* none */
          } finally {
            liveTicketPending = false;
          }
        }
        if (replayPane() || app.state.paper !== p || app.active !== ticketPane || app.active?.cfg.symbol !== sym) return;
        if (!(Number.isFinite(entry) && entry > 0))
          return app.toast(loc("Need a live price and an amount."), "err");
      } else if (!(Number.isFinite(entry) && entry > 0)) {
        return app.toast(loc("Set a price for the order."), "err");
      }
      const qty = amount / entry;
      if (!(Number.isFinite(qty) && qty > 0))
        return app.toast(loc("Need a live price and an amount."), "err");
      let id;
      do { id = `live-${Date.now()}-${++liveOrderSeq}`; }
      while (p.orders.some((order) => order.id === id || order.oco === id));
      livePaperTicket(p, { id, symbol: sym, side, type, price: entry, qty, sl, tp }, fill);
      if (type !== "market")
        app.toast(loc("{type} {side} order placed.", { type: typeText(type), side: sideText(side) }));
      app.persist();
      renderPaper();
      refreshQuotes();
    };
    const place = async (side) => {
      if (!replayPane()) return placeLive(side);
      const type = $("#ppType").value,
        amt = Number($("#ppAmt").value);
      let cur = price(sym) ?? app.active?.bars.at(-1)?.close;
      if (!cur) {
        try {
          cur = (await api.quotes([sym]))[sym]?.price;
        } catch {
          /* none */
        }
      }
      if (!cur || !(amt > 0))
        return app.toast(loc("Need a live price and an amount."), "err");
      const qty = amt / cur;
      const sl = Number($("#ppSl").value),
        tp = Number($("#ppTp").value);
      const entry = type === "market" ? cur : Number($("#ppPrice").value);
      const exitSide = side === "buy" ? "sell" : "buy",
        dir = side === "buy" ? 1 : -1;
      const addBracket = () => {
        const oco = sl > 0 && tp > 0 ? `oco${Date.now()}` : null;
        if (sl > 0)
          paper().orders.push({
            id: `o${Date.now()}s`,
            symbol: sym,
            side: exitSide,
            type: "stop",
            price: entry * (1 - (dir * sl) / 100),
            qty,
            oco,
            note: "stop loss",
          });
        if (tp > 0)
          paper().orders.push({
            id: `o${Date.now()}t`,
            symbol: sym,
            side: exitSide,
            type: "limit",
            price: entry * (1 + (dir * tp) / 100),
            qty,
            oco,
            note: "take profit",
          });
      };
      if (type === "market") {
        fill(sym, side, qty, cur);
        addBracket();
      } else {
        if (!(entry > 0)) return app.toast(loc("Set a price for the order."), "err");
        paper().orders.push({
          id: `o${Date.now()}`,
          symbol: sym,
          side,
          type,
          price: entry,
          qty: amt / entry,
        });
        addBracket();
        app.toast(loc("{type} {side} order placed.", { type: typeText(type), side: sideText(side) }));
      }
      app.persist();
      renderPaper();
      refreshQuotes();
    };
    $("#ppBuy").onclick = () => place("buy");
    $("#ppSell").onclick = () => place("sell");
    $("#ppReset").onclick = async () => {
      if (!(await ask(loc("Reset the paper account?\nPositions, orders and history are cleared."), { ok: loc("Reset"), danger: true }))) return;
      app.state[replayPane() ? "replayPaper" : "paper"] = {
        initial: Number($("#ppInit").value) || 100000,
        cash: Number($("#ppInit").value) || 100000,
        feePct: Number($("#ppFee").value) || 0,
        positions: {},
        orders: [],
        history: [],
      };
      app.persist();
      renderPaper();
    };
    $("#ppFee").onchange = (e) => {
      paper().feePct = Number(e.target.value) || 0;
      app.persist();
    };
    paperEl.onclick = (e) => {
      const close = e.target.closest("[data-close]")?.dataset.close;
      if (close) {
        const pos = paper().positions[close];
        const px2 = price(close) ?? pos.avg;
        fill(
          close,
          pos.qty > 0 ? "sell" : "buy",
          Math.abs(pos.qty),
          px2,
          "closed",
        );
        paper().orders = paper().orders.filter((o) => o.symbol !== close);
        app.persist();
        renderPaper();
      }
      const cancel = e.target.closest("[data-cancel]")?.dataset.cancel;
      if (cancel) {
        paper().orders = paper().orders.filter((o) => o.id !== cancel);
        app.persist();
        renderPaper();
      }
    };
  }

  // Limit and stop orders in the replay account fill when a replayed bar's range reaches them.
  function checkReplayOrders(pane, bar) {
    const p = app.state.replayPaper;
    if (!p?.orders.length) return;
    for (const o of [...p.orders]) {
      if (o.symbol !== pane.cfg.symbol) continue;
      let px = null;
      if (o.type === "limit" && o.side === "buy" && bar.low <= o.price) px = Math.min(o.price, bar.open);
      if (o.type === "limit" && o.side === "sell" && bar.high >= o.price) px = Math.max(o.price, bar.open);
      if (o.type === "stop" && o.side === "buy" && bar.high >= o.price) px = Math.max(o.price, bar.open);
      if (o.type === "stop" && o.side === "sell" && bar.low <= o.price) px = Math.min(o.price, bar.open);
      if (px == null) continue;
      p.orders = p.orders.filter((x) => x !== o && (!o.oco || x.oco !== o.oco));
      fill(o.symbol, o.side, o.qty, px, o.note || `${o.type} order`);
    }
  }
  let paperRenderAt = 0;
  P.onReplayBar = (pane, bar) => {
    if (pane !== app.active || !bar) return;
    checkReplayOrders(pane, bar);
    if (paperOpen() && Date.now() - paperRenderAt > 250) { paperRenderAt = Date.now(); renderPaper(); }
  };
  P.onReplayChange = () => {
    if (paperOpen()) renderPaper();
  };

  // ---------- hooks for the app ----------
  P.showBottom = showBottom;
  P.showSide = (t) => showSide(t);
  P.togglePaper = togglePaper;
  // From My scripts in the indicator picker: the editor, optionally starting a new indicator.
  P.openEditor = (fresh, opts = {}) => openScriptEditor(app, { fresh, ...opts });
  // From the indicator picker: open the Strategy tester with a strategy ("ex:Name" or "sv:Name") and run it.
  P.loadStrategy = (key) => {
    showBottom("tester");
    const sel = $("#tPreset");
    if (!sel) return;
    sel.value = key;
    sel.onchange?.({ target: sel });
    $("#tRun")?.click();
  };
  // The name the top bar shows for a symbol: index names (NIFTY 50) rather than codes (^NSEI).
  P.labelOf = (s) => (kindOf(s) === "index" ? labelFor(s) : null);
  P.reloadWatchlist = () => { renderWatchlist(); refreshQuotes(); };
  // Object tree and data window: the chart calls these as the crosshair moves and objects change.
  const objectsOpen = () => sideTab === "objects" && !$(".side").classList.contains("hidden-panel");
  P.onCrosshair = (pane, index) => objectsOpen() && pane === app.active && objects.crosshair(index);
  P.onObjectsChanged = () => objectsOpen() && objects.changed();
  P.marketOf = (s) => {
    const m = marketFor(s);
    return m === "Yahoo" ? null : m;
  };
  P.openAlertDialog = openAlertDialog;
  let lastSymbol = null;
  P.onActiveChange = () => {
    if (sideTab === "watchlist") drawRows();
    const sym = app.active?.cfg.symbol;
    if (sym !== lastSymbol) {
      lastSymbol = sym;
      if (sideTab === "news") renderNews(side, app);
      if (sideTab === "notes") notes.onSymbol();
      P.onViewSymbol?.();
    }
    if (paperOpen()) renderPaper();
  };
  P.onAlertFired = () => {
    if (sideTab === "alerts") renderAlerts();
  };
  P.onTheme = () => {
    renderBottom();
  };
  showSide("watchlist");
  initViews(app, P);
  return P;
}

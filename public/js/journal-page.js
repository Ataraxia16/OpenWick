// Journal page: import trades from a broker file, see each one on its chart with MAE/MFE, replay it
// bar by bar, tag setups and mistakes, and read win rate, R, expectancy and the equity curve,
// broken down by setup, symbol, weekday and time of day.
//
// The page talks to a "source": the local server in the app, or sample data in the browser for the
// website demo (/journal?demo=1, or <html data-demo="1"> as the website's copy has). Only the source
// differs, so the demo is the real page. No inline scripts or style attributes: the website's
// security policy blocks them.
import {
  readFills, detectBroker, mergeFills, matchTrades, riskOf, rOf, excursion, candlePlan, tradeStats, equityCurve,
  breakdown, GROUPS, BROKERS, summarise, tzOf, DEFAULT_SETTINGS,
} from "../lib/journal.js";
import { readRowsFile } from "./holdings-import.js";
import { localTime, countryOf, currencySign, plainTicker, exchangeOf } from "../lib/markets.js";

const LW = window.LightweightCharts;
const $ = (s, el = document) => el.querySelector(s);
const DEMO = document.documentElement.dataset.demo === "1" || new URLSearchParams(location.search).has("demo");
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- where the data comes from ----------
async function req(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json", "x-ow": "1" } : { "x-ow": "1" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(data?.error || data || `HTTP ${res.status}`);
  return data;
}
let source;
if (DEMO) {
  const D = await import("./journal-demo.js");
  const KEY = "ow-journal-demo-v1";
  source = {
    demo: true,
    load: async () => {
      const base = D.demoJournal();
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) || "null");
        if (saved?.fills) return { ...base, ...saved, settings: { ...DEFAULT_SETTINGS, ...saved.settings } };
      } catch { /* start from the sample */ }
      return base;
    },
    save: async (d) => {
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or off: edits last until reload */ }
      return d;
    },
    reset: async () => localStorage.removeItem(KEY),
    candles: async (sym, tf, limit) => {
      if (!D.DEMO_SYMBOLS[sym]) throw new Error("This demo only has prices for its sample symbols. In the app, your own trades chart on real prices.");
      return D.demoCandles(sym, tf, limit, D.DEMO_NOW);
    },
    now: () => D.DEMO_NOW,
    name: (sym) => D.DEMO_SYMBOLS[sym]?.name,
  };
} else {
  source = {
    load: () => req("GET", "/api/journal"),
    save: (d) => req("PUT", "/api/journal", d),
    candles: (sym, tf, limit) => req("GET", `/api/candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}&limit=${limit}`),
    now: () => Date.now() / 1000,
    name: () => null,
  };
}

// The app's header, search and theme; the demo gets a plain header that points to the download.
let onTheme = () => {};
let ask = async (text) => confirm(text);
if (DEMO) {
  document.documentElement.classList.add("jn-demo");
  $("header.h-nav").innerHTML = `<a class="h-brand" href="/"><svg viewBox="0 0 64 64" width="26" height="26"><rect x="1" y="1" width="62" height="62" rx="12" fill="#0a0a0a" stroke="#333" stroke-width="2"/><path d="M32 9 V19.5 M32 44.5 V55" stroke="#8c8c8c" stroke-width="3.5" stroke-linecap="round"/><rect x="21" y="19.5" width="22" height="25" rx="11" fill="none" stroke="#f2f2f2" stroke-width="4.5"/></svg><span>OpenWick</span></a>
    <span class="jn-demo-tag">Demo · sample data</span>
    <span class="spacer"></span>
    <button class="h-icon" id="themeBtn" title="Light / dark"><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg></button>
    <a class="h-btn" href="${esc(document.documentElement.dataset.download || "https://openwick.netlify.app/download")}">Get OpenWick</a>`;
  $("#themeBtn").onclick = () => {
    document.documentElement.dataset.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    onTheme();
  };
} else {
  const site = await import("./site.js");
  await site.mountSite("journal");
  site.onThemeChange(() => setTimeout(() => onTheme(), 0));
  const dlg = await import("./dialog.js");
  ask = (text, opts) => dlg.ask(text, opts);
}

// ---------- state ----------
let doc = await source.load();
let trades = [], rows = [], shown = [];
const ui = { period: "all", q: "", side: "", group: "setup", curve: "R", sort: { k: "entry", dir: -1 } };
try { Object.assign(ui, JSON.parse(localStorage.getItem("ow-journal-ui") || "{}")); } catch { /* defaults */ }
const remember = () => { try { localStorage.setItem("ow-journal-ui", JSON.stringify({ period: ui.period, group: ui.group, curve: ui.curve, sort: ui.sort })); } catch { /* fine */ } };

const metaOf = (id) => doc.meta[id] || {};
function setMeta(id, patch) {
  const m = { ...metaOf(id), ...patch };
  for (const k of Object.keys(m)) if (m[k] === undefined || m[k] === "" || (Array.isArray(m[k]) && !m[k].length)) delete m[k];
  if (Object.keys(m).length) doc.meta[id] = m;
  else delete doc.meta[id];
}
let saveTimer = null;
function flush() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  source.save(doc).catch((e) => msg(`Couldn't save: ${esc(e.message)}`, "bad"));
}
function saveSoon(ms = 600) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, ms);
}
// Unsaved edits go out when the tab is hidden or closed.
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
window.addEventListener("pagehide", flush);

function rebuild() {
  trades = matchTrades(doc.fills);
  rows = trades.map((trade) => ({ trade, meta: metaOf(trade.id), r: rOf(trade, metaOf(trade.id), doc.settings) }));
}

// ---------- formatting ----------
const NOW = () => source.now();
const label = (sym) => plainTicker(String(sym).split(":").pop()).replace(/USDT$/, "-USDT");
const market = (sym) => {
  const c = countryOf(sym);
  return c ? c.short || c.name : String(sym).split(":")[0];
};
const fmtPx = (v) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v), d = a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 || a === 0 ? 4 : 6;
  return v.toLocaleString("en-US", { minimumFractionDigits: Math.min(2, d), maximumFractionDigits: d });
};
const money = (v, cur, signed = true) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = `${currencySign(cur)}${Math.abs(v).toLocaleString(cur === "INR" ? "en-IN" : "en-US", { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 2 })}`;
  return signed && Math.abs(v) >= 0.005 ? `${v > 0 ? "+" : "−"}${s}` : s;
};
const fmtR = (r, d = 2) => (r == null || !Number.isFinite(r) ? "—" : `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(d)}R`);
const pct = (v) => (v == null ? "—" : `${Math.round(v * 100)}%`);
const cls = (v) => (v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "");
const qtyText = (q) => (Number.isInteger(q) ? q.toLocaleString("en-US") : String(+q.toFixed(6)));
const dateFmt = new Map();
function when(t, sym, withTime = true) {
  const tz = tzOf(sym), k = `${tz}|${withTime}`;
  if (!dateFmt.has(k)) dateFmt.set(k, new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "2-digit", ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}) }));
  return dateFmt.get(k).format(new Date(t * 1000));
}
function held(t) {
  if (t.open) return "open";
  const s = t.exitTime - t.entryTime;
  if (t.dateOnly) return `${Math.max(0, Math.round(s / 86400))} d`;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400 * 2) return `${(s / 3600).toFixed(s < 36000 ? 1 : 0)} h`;
  return `${Math.round(s / 86400)} d`;
}
const msg = (html, kind = "info") => ($("#msg").innerHTML = html ? `<div class="pf-msg ${kind}">${html}<button class="jn-x" title="Close">×</button></div>` : "");
$("#msg").addEventListener("click", (e) => e.target.closest(".jn-x") && msg(""));

// MAE / MFE as R when the trade has a risk, otherwise as % of the entry.
function excText(x, which) {
  const e = x.meta.exc;
  if (!e) return "—";
  const v = e[which], risk = riskOf(x.trade, x.meta, doc.settings);
  const t = risk ? `${(v / risk.perUnit).toFixed(2)}R` : `${((v / x.trade.avgEntry) * 100).toFixed(1)}%`;
  return `${e.approx ? "≈" : ""}${which === "mae" ? "−" : "+"}${t}`;
}

// ---------- filters ----------
const PERIODS = [["all", "All"], ["365", "1Y"], ["182", "6M"], ["91", "3M"], ["30", "1M"]];
function applyFilters() {
  const since = ui.period === "all" ? -Infinity : NOW() - Number(ui.period) * 86400;
  const q = ui.q.trim().toLowerCase();
  shown = rows.filter((x) => {
    if ((x.trade.exitTime ?? x.trade.entryTime) < since) return false;
    if (ui.side && String(x.trade.side) !== ui.side) return false;
    if (!q) return true;
    const hay = [x.trade.sym, label(x.trade.sym), x.meta.setup, ...(x.meta.mistakes || []), x.meta.note, x.trade.side > 0 ? "long" : "short"].join(" ").toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}

// ---------- drawing the page ----------
function draw() {
  rebuild();
  applyFilters();
  const any = doc.fills.length > 0;
  $("#empty").hidden = any;
  $("#content").hidden = !any;
  const last = doc.imports?.at(-1);
  $("#source").textContent = DEMO ? "Sample trades on made-up prices. Edits stay in this browser." : last ? `Last import: ${last.name} (${BROKERS[last.broker] || last.broker})` : "";
  $("#exportBtn").hidden = !any;
  if (!any) return drawHowTo();
  drawCards();
  drawCurve();
  drawBreakdown();
  drawTable();
}

function drawHowTo() {
  $("#howTo").innerHTML = `<h3>Where to get the file</h3>
    <ol>
      <li><b>Zerodha</b>: Console → Reports → Tradebook → Equity → pick dates from your first trade → Download (CSV or Excel).</li>
      <li><b>Interactive Brokers</b>: Performance &amp; Reports → Statements → Activity → CSV. Or a Flex Query with the Trades section (Executions), as CSV. IBKR writes times in your account's time zone: ${esc(doc.settings.ibkrTz || "America/New_York")}, which you can change in Settings.</li>
      <li><b>Any broker</b>: a CSV with <code>Date</code>, <code>Time</code>, <code>Symbol</code>, <code>Side</code> (Buy / Sell), <code>Quantity</code> and <code>Price</code>; <code>Fees</code>, <code>Currency</code> and <code>Exchange</code> are optional. Write symbols with their exchange: <code>NASDAQ:AAPL</code>, <code>SHEL.L</code>, <code>7203.T</code>, <code>SAP.DE</code>, <code>0700.HK</code>, <code>BINANCE:BTCUSDT</code>. Plain symbols count as NSE. Times are the exchange's local time unless they carry a zone.</li>
    </ol>
    <p class="muted">Buys and sells are matched into complete trades by themselves: a trade opens when you go from flat to a position and closes when you're flat again, with scaling in and out in between.</p>
    <p class="muted">${DEMO ? "The file is read in your browser and stays there." : "The file is read in your browser. The trades are kept in <code>data/journal.json</code> on this computer. Nothing is sent to your broker or anywhere else."}</p>`;
}

function drawCards() {
  const s = tradeStats(shown);
  const eq = equityCurve(shown);
  const tagged = shown.filter((x) => !x.trade.open && x.meta.mistakes?.length && x.r != null);
  const cost = tagged.reduce((a, x) => a + Math.min(0, x.r), 0);
  const clean = tradeStats(shown.filter((x) => !x.meta.mistakes?.length));
  const net = Object.entries(s.byCur).sort((a, b) => Math.abs(b[1].net) - Math.abs(a[1].net));
  const card = (lbl, val, sub = "", c = "") => `<div class="panel pf-card"><div class="lbl">${lbl}</div><div class="val ${c}">${val}</div><div class="sub">${sub}</div></div>`;
  $("#cards").innerHTML = [
    card("Net P&amp;L", net.length ? net.map(([cur, v]) => `<span class="${cls(v.net)}">${money(v.net, cur)}</span>`).join(" <span class='muted'>·</span> ") : "—", net.length > 1 ? "after fees, per currency" : "after fees"),
    card("Trades", s.trades, `${s.wins} won · ${s.losses} lost${s.open ? ` · ${s.open} open` : ""}`),
    card("Win rate", pct(s.winRate), s.trades ? `${s.wins} of ${s.trades}` : ""),
    card("Expectancy", fmtR(s.expectancy), `average R a trade · win ${fmtR(s.avgWinR, 1)} · loss ${fmtR(s.avgLossR, 1)}`, cls(s.expectancy)),
    card("Profit factor", s.profitFactor == null ? "—" : s.profitFactor === Infinity ? "∞" : s.profitFactor.toFixed(2), "R won ÷ R lost"),
    card("Total", fmtR(s.totalR, 1), `max drawdown ${eq.maxDrawdownR ? `−${eq.maxDrawdownR.toFixed(1)}R` : "0R"}`, cls(s.totalR)),
    card("Mistakes cost", tagged.length ? fmtR(cost, 1) : "0R", tagged.length ? `${tagged.length} tagged trade${tagged.length === 1 ? "" : "s"} · without them ${fmtR(clean.expectancy)} a trade` : "tag mistakes on a trade to see this", cost < 0 ? "down" : ""),
  ].join("");
}

// ---------- equity curve ----------
let curveChart = null, curveSeries = null;
// "#18a57b" -> "rgba(24, 165, 123, a)": the chart library draws on a canvas, which needs plain colours.
const tint = (hex, a) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};
function chartTheme() {
  return {
    layout: { background: { type: "solid", color: css("--chart-bg") }, textColor: css("--chart-text"), fontSize: 11, attributionLogo: false },
    grid: { vertLines: { color: css("--chart-grid") }, horzLines: { color: css("--chart-grid") } },
    rightPriceScale: { borderColor: css("--chart-border") },
    timeScale: { borderColor: css("--chart-border") },
  };
}
function drawCurve() {
  const s = tradeStats(shown);
  const curs = Object.keys(s.byCur);
  if (!curs.includes(ui.curve)) ui.curve = "R";
  $("#curveMode").innerHTML = ["R", ...curs].map((k) => `<button data-k="${k}" class="${ui.curve === k ? "active" : ""}" title="${k === "R" ? "Cumulative R" : `Cumulative ${k} profit`}">${k === "R" ? "R" : esc(k)}</button>`).join("");
  if (!LW) return ($("#curve").innerHTML = `<p class="muted">The chart library didn't load. An ad blocker is the usual cause.</p>`);
  if (!curveChart) {
    curveChart = LW.createChart($("#curve"), { autoSize: true, ...chartTheme(), timeScale: { borderColor: css("--chart-border"), timeVisible: false }, handleScroll: false, handleScale: false, crosshair: { mode: LW.CrosshairMode.Magnet } });
    curveSeries = curveChart.addSeries(LW.BaselineSeries, { baseValue: { type: "price", price: 0 }, lineWidth: 2, priceLineVisible: false });
  }
  curveSeries.applyOptions({
    topLineColor: css("--up"), bottomLineColor: css("--down"),
    topFillColor1: tint(css("--up"), 0.28), topFillColor2: tint(css("--up"), 0),
    bottomFillColor1: tint(css("--down"), 0), bottomFillColor2: tint(css("--down"), 0.28),
    priceFormat: ui.curve === "R" ? { type: "custom", formatter: (v) => `${v.toFixed(1)}R`, minMove: 0.01 } : { type: "custom", formatter: (v) => money(v, ui.curve), minMove: 1 },
  });
  const pts = equityCurve(ui.curve === "R" ? shown : shown.filter((x) => x.trade.cur === ui.curve)).points;
  const data = [];
  let lastT = 0;
  const start = pts.length ? pts[0].time - 86400 : 0;
  if (pts.length) data.push({ time: start, value: 0 });
  lastT = start;
  for (const p of pts) {
    const t = Math.max(p.time, lastT + 1);
    lastT = t;
    data.push({ time: t, value: ui.curve === "R" ? p.r : p.money[ui.curve] || 0 });
  }
  curveSeries.setData(data);
  curveChart.timeScale().fitContent();
}
$("#curveMode").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  ui.curve = b.dataset.k;
  remember();
  drawCurve();
};

// ---------- breakdown ----------
function drawBreakdown() {
  $("#groupBy").innerHTML = Object.entries(GROUPS).map(([k, g]) => `<button data-k="${k}" class="${ui.group === k ? "active" : ""}">${g.label}</button>`).join("");
  const groups = breakdown(shown, ui.group);
  if (!groups.length) return ($("#breakdown").innerHTML = `<p class="muted">${ui.group === "hour" ? "No times of day in these trades: the file had dates only." : "No closed trades in this view."}</p>`);
  const single = new Set(shown.map((x) => x.trade.cur)).size === 1 ? shown[0].trade.cur : null;
  const maxAbs = Math.max(...groups.map((g) => Math.abs(g.totalR)), 0.0001);
  const name = (k) => (ui.group === "symbol" ? `${esc(label(k))} <small>${esc(market(k))}</small>` : esc(k));
  $("#breakdown").innerHTML = `<table class="sc"><thead><tr><th class="l">${GROUPS[ui.group].label}</th><th>Trades</th><th>Win rate</th><th>Avg R</th><th>Total R</th>${single ? `<th>Net</th>` : ""}<th class="jn-barh"></th></tr></thead><tbody>${groups.map((g) => `<tr data-filter="${esc(ui.group === "symbol" ? label(g.key) : ui.group === "setup" || ui.group === "mistake" ? (/^No /.test(g.key) ? "" : g.key) : "")}">
      <td class="l">${name(g.key)}</td><td>${g.trades}</td><td>${pct(g.winRate)}</td><td class="${cls(g.expectancy)}">${fmtR(g.expectancy)}</td><td class="${cls(g.totalR)}">${fmtR(g.totalR, 1)}</td>${single ? `<td class="${cls(g.byCur[single]?.net)}">${money(g.byCur[single]?.net, single)}</td>` : ""}
      <td class="jn-bar"><span class="${g.totalR >= 0 ? "up" : "down"}" data-w="${Math.round((Math.abs(g.totalR) / maxAbs) * 100)}"></span></td></tr>`).join("")}</tbody></table>`;
  $("#breakdown").querySelectorAll("[data-w]").forEach((el) => (el.style.width = `${el.dataset.w}%`));
  if (ui.group === "hour" || ui.group === "weekday") $("#breakdown").insertAdjacentHTML("beforeend", `<p class="muted jn-small-note">At entry, in each exchange's own time (crypto in UTC).</p>`);
}
$("#groupBy").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  ui.group = b.dataset.k;
  remember();
  drawBreakdown();
};
$("#breakdown").onclick = (e) => {
  const tr = e.target.closest("tr[data-filter]");
  if (!tr || !tr.dataset.filter) return;
  ui.q = tr.dataset.filter;
  $("#filterQ").value = ui.q;
  draw();
};

// ---------- trade table ----------
const COLS = [
  ["entry", "Opened", "l"], ["sym", "Symbol", "l"], ["side", "Side", "l"], ["qty", "Qty"], ["in", "Entry"], ["out", "Exit"], ["held", "Held"],
  ["net", "Net P&amp;L"], ["r", "R"], ["mae", "MAE"], ["mfe", "MFE"], ["setup", "Setup", "l"], ["tags", "Mistakes", "l"],
];
const sortVal = {
  entry: (x) => x.trade.entryTime, sym: (x) => label(x.trade.sym), side: (x) => x.trade.side, qty: (x) => x.trade.qty,
  in: (x) => x.trade.avgEntry, out: (x) => x.trade.avgExit ?? -Infinity, held: (x) => (x.trade.exitTime ?? NOW()) - x.trade.entryTime,
  net: (x) => x.trade.net, r: (x) => x.r ?? -Infinity, mae: (x) => x.meta.exc?.mae ?? -Infinity, mfe: (x) => x.meta.exc?.mfe ?? -Infinity,
  setup: (x) => x.meta.setup || "", tags: (x) => (x.meta.mistakes || []).join(","),
};
function sorted() {
  const f = sortVal[ui.sort.k] || sortVal.entry, d = ui.sort.dir;
  return [...shown].sort((a, b) => {
    const x = f(a), y = f(b);
    return (typeof x === "string" ? x.localeCompare(y) : x - y) * d || (b.trade.entryTime - a.trade.entryTime);
  });
}
let order = [];
function drawTable() {
  order = sorted();
  $("#tradeCount").textContent = shown.length === rows.length ? `${rows.length}` : `${shown.length} of ${rows.length}`;
  $("#trades").innerHTML = `<thead><tr>${COLS.map(([k, t, c]) => `<th data-k="${k}" class="${c || ""} ${ui.sort.k === k ? "sorted" : ""}">${t}${ui.sort.k === k ? (ui.sort.dir > 0 ? " ▴" : " ▾") : ""}</th>`).join("")}</tr></thead>
    <tbody>${order.map((x, i) => {
      const t = x.trade;
      return `<tr data-i="${i}">
        <td class="l">${when(t.entryTime, t.sym, !t.dateOnly)}</td>
        <td class="l"><b>${esc(label(t.sym))}</b> <small class="muted">${esc(market(t.sym))}</small></td>
        <td class="l"><span class="jn-side ${t.side > 0 ? "long" : "short"}">${t.side > 0 ? "Long" : "Short"}</span></td>
        <td>${qtyText(t.qty)}</td><td>${fmtPx(t.avgEntry)}</td><td>${t.open ? `<span class="muted">open ${qtyText(t.openQty)}</span>` : fmtPx(t.avgExit)}</td><td class="muted">${held(t)}</td>
        <td class="${cls(t.net)}">${t.open && !t.exits.length ? "—" : money(t.net, t.cur)}</td>
        <td class="${cls(x.r)}">${fmtR(x.r)}${x.r != null && riskOf(t, x.meta, doc.settings)?.from === "default" ? "<sup title='From the default stop distance'>*</sup>" : ""}</td>
        <td class="muted">${excText(x, "mae")}</td><td class="muted">${excText(x, "mfe")}</td>
        <td class="l">${x.meta.setup ? esc(x.meta.setup) : "<span class='muted'>—</span>"}</td>
        <td class="l"><span class="jn-tagcell">${(x.meta.mistakes || []).map((m) => `<span class="jn-tag bad">${esc(m)}</span>`).join("")}${x.meta.note ? `<span class="jn-notedot" title="${esc(x.meta.note)}">✎</span>` : ""}</span></td>
      </tr>`;
    }).join("")}</tbody>`;
}
$("#trades").onclick = (e) => {
  const th = e.target.closest("th[data-k]");
  if (th) {
    const k = th.dataset.k;
    ui.sort = ui.sort.k === k ? { k, dir: -ui.sort.dir } : { k, dir: ["sym", "setup", "tags", "side"].includes(k) ? 1 : -1 };
    remember();
    return drawTable();
  }
  const tr = e.target.closest("tr[data-i]");
  if (tr) openTrade(Number(tr.dataset.i));
};

// ---------- tools row ----------
$("#period").innerHTML = PERIODS.map(([k, t]) => `<button data-k="${k}" class="${ui.period === k ? "active" : ""}">${t}</button>`).join("");
$("#period").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  ui.period = b.dataset.k;
  $("#period").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  remember();
  draw();
};
let qTimer;
$("#filterQ").oninput = (e) => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => { ui.q = e.target.value; draw(); }, 150);
};
$("#filterSide").onchange = (e) => { ui.side = e.target.value; draw(); };

// ---------- MAE / MFE: work them out once from the bars, then keep them ----------
const candleCache = new Map();
async function candlesFor(sym, tf, limit) {
  const k = `${sym}|${tf}`;
  const have = candleCache.get(k);
  if (have && have.limit >= limit) return have.res;
  const p = source.candles(sym, tf, limit).then((res) => res);
  candleCache.set(k, { limit, res: p });
  p.catch(() => candleCache.delete(k));
  return p;
}
const excFailed = new Set();
let excRunning = false;
async function fillExcursions() {
  if (excRunning) return;
  const need = trades.filter((t) => !t.open && !metaOf(t.id).exc && !excFailed.has(t.id));
  if (!need.length) return ($("#excStatus").textContent = "");
  excRunning = true;
  const groups = new Map();
  for (const t of need) {
    const plan = candlePlan(t, NOW());
    const k = `${t.sym}|${plan.tf}`;
    const g = groups.get(k) || { sym: t.sym, plan, list: [] };
    g.plan = g.plan.limit >= plan.limit ? g.plan : plan;
    g.list.push(t);
    groups.set(k, g);
  }
  let done = 0;
  const queue = [...groups.values()];
  const work = async () => {
    while (queue.length) {
      const g = queue.shift();
      $("#excStatus").textContent = `Working out MAE and MFE from the price history: ${done} of ${need.length} trades…`;
      try {
        const res = await candlesFor(g.sym, g.plan.tf, g.plan.limit);
        for (const t of g.list) {
          const e = excursion(t, res.candles, g.plan.sec);
          if (e) setMeta(t.id, { exc: { mae: e.mae, mfe: e.mfe, tf: g.plan.tf, approx: e.approx } });
          else excFailed.add(t.id);
        }
      } catch {
        g.list.forEach((t) => excFailed.add(t.id));
      }
      done += g.list.length;
    }
  };
  await Promise.all([work(), work()]);
  excRunning = false;
  $("#excStatus").textContent = excFailed.size ? `MAE and MFE couldn't be worked out for ${excFailed.size} trade${excFailed.size === 1 ? "" : "s"}: no price history for those dates.` : "";
  saveSoon(200);
  draw();
}

// ---------- import ----------
async function importFile(file) {
  if (!file) return;
  msg(`Reading ${esc(file.name)}…`);
  try {
    const rows0 = await readRowsFile(file);
    // IBKR writes times in the account's time zone (Settings); the others in the exchange's.
    const res = readFills(rows0, /^ibkr/.test(detectBroker(rows0) || "") ? { tz: doc.settings.ibkrTz || "America/New_York" } : {});
    const before = matchTrades(doc.fills).length;
    const m = mergeFills(doc.fills, res.fills);
    doc.fills = m.fills;
    doc.imports = [...(doc.imports || []), { name: file.name, broker: res.broker, added: m.added, at: new Date().toISOString() }];
    await source.save(doc);
    draw();
    const made = trades.length - before;
    const tzNote = res.broker === "ibkr" ? ` Times were read as ${esc(doc.settings.ibkrTz)} time (change it in Settings if your IBKR account uses another zone, then import again).` : "";
    msg(m.added
      ? `Added ${m.added} fill${m.added === 1 ? "" : "s"} from ${esc(BROKERS[res.broker])}, making ${made} new trade${made === 1 ? "" : "s"}.${m.dupes ? ` ${m.dupes} were already in the journal.` : ""} ${esc(summarise(res.skipped))}${tzNote}`
      : `Everything in ${esc(file.name)} is already in the journal.`, m.added ? "ok" : "info");
    fillExcursions();
  } catch (e) {
    msg(esc(e.message), "bad");
  }
  $("#file").value = "";
}
$("#importBtn").onclick = () => $("#file").click();
$("#pick").onclick = () => $("#file").click();
$("#file").onchange = (e) => importFile(e.target.files[0]);
// A file dropped anywhere on the page (one listener, so one drop imports once).
document.addEventListener("dragover", (e) => { e.preventDefault(); $("#drop").classList.add("over"); });
document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("#drop").classList.remove("over"); });
document.addEventListener("drop", (e) => {
  e.preventDefault();
  $("#drop").classList.remove("over");
  if (e.dataTransfer?.files?.[0]) importFile(e.dataTransfer.files[0]);
});

// ---------- export ----------
$("#exportBtn").onclick = () => {
  const q = (v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
  const head = ["Opened", "Closed", "Symbol", "Side", "Quantity", "Entry", "Exit", "Currency", "Fees", "Net", "R", "Stop", "MAE", "MFE", "Setup", "Mistakes", "Note"];
  const lines = order.map((x) => {
    const t = x.trade;
    return [new Date(t.entryTime * 1000).toISOString(), t.exitTime ? new Date(t.exitTime * 1000).toISOString() : "", t.sym, t.side > 0 ? "Long" : "Short", t.qty, t.avgEntry, t.avgExit ?? "", t.cur, t.fees.toFixed(2), t.net.toFixed(2), x.r == null ? "" : x.r.toFixed(3), x.meta.stop ?? "", x.meta.exc?.mae ?? "", x.meta.exc?.mfe ?? "", x.meta.setup || "", (x.meta.mistakes || []).join("; "), x.meta.note || ""].map(q).join(",");
  });
  const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `openwick-journal-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};

// ---------- settings ----------
const TZS = ["America/New_York", "America/Chicago", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Asia/Hong_Kong", "Asia/Singapore", "Australia/Sydney", "UTC"];
$("#settingsBtn").onclick = () => {
  const s = doc.settings;
  $("#sStop").value = s.defaultStopPct;
  $("#sSetups").value = (s.setups || []).join("\n");
  $("#sMistakes").value = (s.mistakes || []).join("\n");
  const tzs = [...new Set([s.ibkrTz || "America/New_York", ...TZS])];
  $("#sImports").innerHTML = `<label class="jn-field">Interactive Brokers time zone <small>the zone your IBKR statements use (account settings); New York unless you changed it</small>
      <select id="sTz">${tzs.map((z) => `<option ${z === s.ibkrTz ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>
    ${doc.imports?.length ? `<div class="jn-field">Imports<ul>${doc.imports.slice(-8).reverse().map((x) => `<li>${esc(x.name)} <span class="muted">· ${esc(BROKERS[x.broker] || x.broker)} · ${x.added} fills · ${esc(String(x.at).slice(0, 10))}</span></li>`).join("")}</ul></div>` : ""}`;
  $("#sClear").textContent = DEMO ? "Reset the demo" : "Delete all trades";
  $("#setDlg").showModal();
};
$("#setDlg").addEventListener("close", async () => {
  if ($("#setDlg").returnValue !== "ok") return;
  const lines = (v) => [...new Set(v.split("\n").map((x) => x.trim()).filter(Boolean))];
  doc.settings = {
    ...doc.settings,
    defaultStopPct: Math.max(0, Math.min(50, Number($("#sStop").value) || 0)),
    setups: lines($("#sSetups").value),
    mistakes: lines($("#sMistakes").value),
    ibkrTz: $("#sTz")?.value || doc.settings.ibkrTz,
  };
  await source.save(doc);
  draw();
});
$("#sClear").onclick = async () => {
  $("#setDlg").close();
  if (DEMO) {
    await source.reset();
    doc = await source.load();
    return draw();
  }
  if (!(await ask(`Delete all ${trades.length} trades, with their tags and notes? This can't be undone.`, { ok: "Delete", danger: true }))) return;
  doc = { ...doc, fills: [], meta: {}, imports: [] };
  await source.save(doc);
  msg("");
  draw();
};

// ---------- one trade: chart, replay, tags ----------
let cur = -1, tChart = null, tSeries = null, tMarkers = null, tLines = [], view = null, playTimer = null;
const shift = (t, tz) => t + localTime(tz, t * 1000).offset; // the chart shows the exchange's own clock

function openTrade(i) {
  if (i < 0 || i >= order.length) return;
  cur = i;
  const x = order[i], t = x.trade;
  const dlg = $("#tradeDlg");
  if (!dlg.open) dlg.showModal();
  const name = source.name(t.sym);
  $("#dTitle").innerHTML = `<b>${esc(label(t.sym))}</b> <span class="muted">${esc(name || market(t.sym))}</span> <span class="jn-side ${t.side > 0 ? "long" : "short"}">${t.side > 0 ? "Long" : "Short"}</span> <span class="muted">${when(t.entryTime, t.sym, !t.dateOnly)}${t.exitTime ? ` → ${when(t.exitTime, t.sym, !t.dateOnly)}` : " · still open"}</span>`;
  $("#dPrev").disabled = i === 0;
  $("#dNext").disabled = i === order.length - 1;
  const plan = candlePlan(t, NOW());
  const a = $("#dOpenChart");
  a.hidden = DEMO;
  a.href = `/chart?symbol=${encodeURIComponent(t.sym)}&tf=${chartTf(t)}&replay=${t.entryTime}`;
  drawSide();
  loadTradeChart(x, plan);
}

// The finest timeframe on which the main chart (3000 bars by default) still reaches back to the trade.
function chartTf(t) {
  const age = NOW() - t.entryTime, span = (t.exitTime ?? NOW()) - t.entryTime;
  const allDay = !exchangeOf(t.sym); // crypto and forex trade around the clock
  for (const [tf, sec] of [["5m", 300], ["15m", 900], ["1h", 3600], ["4h", 14400], ["1D", 86400]]) {
    const perDay = allDay ? 1 : sec >= 86400 ? 0.72 : 0.28; // share of calendar time with bars
    if (!t.dateOnly && span / sec <= 300 && (age / sec) * perDay <= 2600 && (sec >= 3600 || age < 55 * 86400)) return tf;
  }
  return "1D";
}

function drawSide() {
  const x = order[cur], t = x.trade, m = metaOf(t.id);
  x.meta = m;
  x.r = rOf(t, m, doc.settings);
  const risk = riskOf(t, m, doc.settings);
  const e = m.exc;
  const move = t.exitTime ? t.side * (t.avgExit - t.avgEntry) : null;
  // How much of the best price the trade saw it kept: only meaningful for a trade that made money.
  const captured = e && e.mfe > 0 && move > 0 ? Math.min(1, move / e.mfe) : null;
  const row = (k, v, c = "") => `<div><span>${k}</span><b class="${c}">${v}</b></div>`;
  $("#dNums").innerHTML = [
    row("Net P&amp;L", t.open && !t.exits.length ? "—" : money(t.net, t.cur), cls(t.net)),
    row("R", `${fmtR(x.r)}${risk?.from === "default" ? ` <small class="muted">from the ${doc.settings.defaultStopPct}% default stop</small>` : ""}`, cls(x.r)),
    row("Entry", `${fmtPx(t.avgEntry)} <small class="muted">× ${qtyText(t.qty)}</small>`),
    row("Exit", t.open ? `<span class="muted">open, ${qtyText(t.openQty)} left</span>` : fmtPx(t.avgExit)),
    row("1R", risk ? `${money(risk.risk, t.cur, false)} <small class="muted">(${fmtPx(risk.perUnit)} a unit)</small>` : "—"),
    row("MAE", e ? `${e.approx ? "≈" : ""}${fmtPx(e.mae)} <small class="muted">${excText(x, "mae")}</small>` : "—"),
    row("MFE", e ? `${e.approx ? "≈" : ""}${fmtPx(e.mfe)} <small class="muted">${excText(x, "mfe")}</small>` : "—"),
    ...(captured == null ? [] : [row("Captured", `${Math.round(captured * 100)}% <small class="muted">of the best move</small>`)]),
    row("Held", held(t)),
    row("Fees", money(t.fees, t.cur, false)),
  ].join("") + (e?.approx ? `<p class="muted jn-small-note">≈ ${t.dateOnly ? "The file has dates only, so" : `Only ${e.tf} bars are kept for these dates, so`} MAE and MFE include each whole bar.</p>` : "");
  $("#dStop").value = m.stop ?? "";
  $("#dStop").placeholder = risk?.from === "default" ? `none (default ${fmtPx(t.avgEntry - t.side * risk.perUnit)})` : "none";
  const setups = [...new Set([...(doc.settings.setups || []), ...(m.setup ? [m.setup] : [])])];
  $("#dSetups").innerHTML = setups.map((s) => `<button class="chip ${m.setup === s ? "active" : ""}" data-s="${esc(s)}">${esc(s)}</button>`).join("") + `<button class="chip jn-add" data-add="setup" title="A new setup">+</button>`;
  const mis = [...new Set([...(doc.settings.mistakes || []), ...(m.mistakes || [])])];
  $("#dMistakes").innerHTML = mis.map((s) => `<button class="chip jn-mis ${m.mistakes?.includes(s) ? "active" : ""}" data-m="${esc(s)}">${esc(s)}</button>`).join("") + `<button class="chip jn-add" data-add="mistake" title="A new mistake tag">+</button>`;
  if (document.activeElement !== $("#dNote")) $("#dNote").value = m.note || "";
  const fills = [...t.entries.map((f) => ({ ...f, in: true })), ...t.exits.map((f) => ({ ...f, in: false }))].sort((a, b) => a.t - b.t);
  $("#dFills").innerHTML = `<div class="lbl">Fills</div>${fills.map((f) => `<div><span>${when(f.t, t.sym, !t.dateOnly)}</span><span>${(f.in ? t.side : -t.side) > 0 ? "Buy" : "Sell"} ${qtyText(f.qty)} @ ${fmtPx(f.price)}</span></div>`).join("")}`;
}

function edited() {
  const x = order[cur];
  x.meta = metaOf(x.trade.id);
  x.r = rOf(x.trade, x.meta, doc.settings);
  drawSide();
  drawPriceLines();
  saveSoon();
  // The page behind updates once the dialog closes, so the open trade doesn't jump in the order.
}
$("#dStop").oninput = (e) => {
  const v = Number(e.target.value);
  setMeta(order[cur].trade.id, { stop: v > 0 ? v : undefined });
  edited();
};
$("#dNote").oninput = (e) => {
  setMeta(order[cur].trade.id, { note: e.target.value.slice(0, 4000) || undefined });
  saveSoon(800);
};
// "+" turns into a small text box: Enter adds the tag (and keeps it for other trades), Escape cancels.
function addTag(kind, btn) {
  const input = document.createElement("input");
  input.className = "jn-newtag";
  input.placeholder = kind === "setup" ? "New setup" : "New mistake";
  input.maxLength = 40;
  btn.replaceWith(input);
  input.focus();
  let done = false;
  const finish = (ok) => {
    if (done) return;
    done = true;
    const v = input.value.trim();
    if (ok && v) saveTag(kind, v);
    else drawSide();
  };
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "Enter") finish(true);
    if (e.key === "Escape") { e.preventDefault(); finish(false); }
  };
  input.onblur = () => finish(true);
}
function saveTag(kind, v) {
  const key = kind === "setup" ? "setups" : "mistakes";
  doc.settings = { ...doc.settings, [key]: [...new Set([...(doc.settings[key] || []), v])] };
  const id = order[cur].trade.id, m = metaOf(id);
  if (kind === "setup") setMeta(id, { setup: v });
  else setMeta(id, { mistakes: [...new Set([...(m.mistakes || []), v])] });
  edited();
}
$("#dSetups").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.add) return addTag("setup", b);
  const id = order[cur].trade.id;
  setMeta(id, { setup: metaOf(id).setup === b.dataset.s ? undefined : b.dataset.s });
  edited();
};
$("#dMistakes").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.add) return addTag("mistake", b);
  const id = order[cur].trade.id, set = new Set(metaOf(id).mistakes || []);
  set.has(b.dataset.m) ? set.delete(b.dataset.m) : set.add(b.dataset.m);
  setMeta(id, { mistakes: [...set] });
  edited();
};
$("#dPrev").onclick = () => openTrade(cur - 1);
$("#dNext").onclick = () => openTrade(cur + 1);
$("#dClose").onclick = () => $("#tradeDlg").close();
$("#tradeDlg").addEventListener("close", () => {
  stopPlay();
  flush();
  draw();
});
$("#tradeDlg").addEventListener("click", (e) => {
  if (e.target === $("#tradeDlg")) $("#tradeDlg").close(); // a click on the backdrop
});
document.addEventListener("keydown", (e) => {
  if (!$("#tradeDlg").open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (e.key === "ArrowLeft") openTrade(cur - 1);
  else if (e.key === "ArrowRight") openTrade(cur + 1);
  else if (e.key === ",") step(-1);
  else if (e.key === ".") step(1);
  else if (e.key === " ") { e.preventDefault(); togglePlay(); }
  else return;
  e.preventDefault();
});

// The trade's chart: bars from a little before the entry to a little after the exit, the fills as
// markers, lines at the average entry, exit, stop and the MAE / MFE extremes.
async function loadTradeChart(x, plan) {
  stopPlay();
  const t = x.trade, tz = tzOf(t.sym), el = $("#dChart");
  view = null;
  $("#dReplay").hidden = true;
  if (!LW) return (el.innerHTML = `<p class="muted jn-chartmsg">The chart library didn't load. An ad blocker is the usual cause.</p>`);
  if (!tChart) {
    tChart = LW.createChart(el, { autoSize: true, ...chartTheme(), crosshair: { mode: LW.CrosshairMode.Normal }, timeScale: { borderColor: css("--chart-border"), timeVisible: plan.sec < 86400, secondsVisible: false, rightOffset: 6 } });
    tSeries = tChart.addSeries(LW.CandlestickSeries, { upColor: css("--up"), downColor: css("--down"), borderVisible: false, wickUpColor: css("--up"), wickDownColor: css("--down"), priceLineVisible: false, lastValueVisible: false });
    tMarkers = LW.createSeriesMarkers(tSeries, []);
  }
  el.querySelector(".jn-chartmsg")?.remove();
  tSeries.setData([]);
  tMarkers.setMarkers([]);
  tLines.forEach((l) => tSeries.removePriceLine(l));
  tLines = [];
  const token = {};
  loadTradeChart.token = token;
  let res;
  try {
    res = await candlesFor(t.sym, plan.tf, plan.limit);
  } catch (e) {
    if (loadTradeChart.token === token) el.insertAdjacentHTML("beforeend", `<p class="muted jn-chartmsg">${esc(e.message)}</p>`);
    return;
  }
  if (loadTradeChart.token !== token) return;
  const all = res.candles;
  const entryIdx = all.findLastIndex((b) => b.time <= t.entryTime);
  if (entryIdx < 0) return el.insertAdjacentHTML("beforeend", `<p class="muted jn-chartmsg">The price history for ${esc(label(t.sym))} on ${plan.tf} bars doesn't go back to this trade.</p>`);
  const exitIdx = t.exitTime ? Math.max(entryIdx, all.findLastIndex((b) => b.time <= t.exitTime)) : all.length - 1;
  const from = Math.max(0, entryIdx - 60), to = Math.min(all.length - 1, exitIdx + 25);
  const bars = all.slice(from, to + 1);
  // London prices: the chart is in pence while the broker writes pounds.
  const ratio = bars[entryIdx - from].close / t.avgEntry;
  const unit = ratio > 50 && ratio < 200 ? 100 : 1;
  const data = bars.map((b) => ({ time: shift(b.time, tz), open: b.open, high: b.high, low: b.low, close: b.close }));
  const at = (time) => data[Math.max(0, bars.findLastIndex((b) => b.time <= time))]?.time;
  const markers = [];
  for (const f of t.entries) markers.push({ raw: f.t, time: at(f.t), position: t.side > 0 ? "belowBar" : "aboveBar", shape: t.side > 0 ? "arrowUp" : "arrowDown", color: css("--accent"), text: `${t.side > 0 ? "Buy" : "Short"} ${qtyText(f.qty)}` });
  for (const f of t.exits) markers.push({ raw: f.t, time: at(f.t), position: t.side > 0 ? "aboveBar" : "belowBar", shape: t.side > 0 ? "arrowDown" : "arrowUp", color: t.net >= 0 ? css("--up") : css("--down"), text: `${t.side > 0 ? "Sell" : "Cover"} ${qtyText(f.qty)}` });
  markers.sort((a, b) => a.time - b.time);
  view = { x, plan, data, markers, unit, entryAt: entryIdx - from, exitAt: exitIdx - from, n: data.length, shown: data.length, tz };
  tChart.applyOptions({ timeScale: { timeVisible: plan.sec < 86400 } });
  $("#dReplay").hidden = false;
  showUpTo(data.length);
  tChart.timeScale().setVisibleLogicalRange({ from: Math.max(-2, view.entryAt - 45), to: Math.min(data.length + 4, view.exitAt + 20) });
}

function drawPriceLines() {
  if (!view || !tSeries) return;
  tLines.forEach((l) => tSeries.removePriceLine(l));
  tLines = [];
  const t = view.x.trade, m = metaOf(t.id), u = view.unit;
  const done = view.shown > view.exitAt || t.open;
  const started = view.shown > view.entryAt;
  const line = (price, title, color, style = LW.LineStyle.Dashed) => tLines.push(tSeries.createPriceLine({ price: price * u, title, color, lineWidth: 1, lineStyle: style, axisLabelVisible: true }));
  if (!started) return;
  line(t.avgEntry, "Entry", css("--accent"));
  const risk = riskOf(t, m, doc.settings);
  if (risk) line(t.avgEntry - t.side * risk.perUnit, m.stop ? "Stop" : `${doc.settings.defaultStopPct}% stop`, css("--down"), m.stop ? LW.LineStyle.Dashed : LW.LineStyle.Dotted);
  if (done) {
    if (t.avgExit != null && !t.open) line(t.avgExit, "Exit", t.net >= 0 ? css("--up") : css("--down"));
    const e = m.exc;
    if (e) {
      line(t.avgEntry - t.side * e.mae, "MAE", css("--muted"), LW.LineStyle.Dotted);
      line(t.avgEntry + t.side * e.mfe, "MFE", css("--muted"), LW.LineStyle.Dotted);
    }
  }
}

function showUpTo(n) {
  if (!view) return;
  view.shown = Math.max(1, Math.min(view.n, n));
  const last = view.data[view.shown - 1];
  tSeries.setData(view.data.slice(0, view.shown));
  tMarkers.setMarkers(view.markers.filter((mk) => mk.time <= last.time).map(({ raw, ...mk }) => mk));
  drawPriceLines();
  const t = view.x.trade;
  const i = view.shown - 1;
  let info = "";
  if (view.shown >= view.n) info = "The whole trade. Replay it bar by bar with the buttons, or the , and . keys.";
  else if (i < view.entryAt) info = `${view.entryAt - i} bar${view.entryAt - i === 1 ? "" : "s"} before the entry`;
  else if (i <= view.exitAt || t.open) {
    const close = last.close / view.unit;
    const risk = riskOf(t, metaOf(t.id), doc.settings);
    const open = t.side * (close - t.avgEntry);
    info = `In the trade, bar ${i - view.entryAt + 1}${t.open ? "" : ` of ${view.exitAt - view.entryAt + 1}`} · open ${risk ? fmtR(open / risk.perUnit) : `${((open / t.avgEntry) * 100).toFixed(2)}%`}`;
  } else info = `${i - view.exitAt} bar${i - view.exitAt === 1 ? "" : "s"} after the exit`;
  $("#dReplayInfo").textContent = info;
  if (view.shown < view.n) {
    const r = tChart.timeScale().getVisibleLogicalRange();
    if (r && (i > r.to - 3 || i < r.from)) tChart.timeScale().setVisibleLogicalRange({ from: i - (r.to - r.from) + 8, to: i + 8 });
  }
}
function step(d) {
  if (!view) return;
  stopPlay();
  showUpTo(view.shown + d);
}
function stopPlay() {
  clearInterval(playTimer);
  playTimer = null;
  $(".jn-play").classList.remove("on");
}
function togglePlay() {
  if (!view) return;
  if (playTimer) return stopPlay();
  if (view.shown >= view.n) replayStart();
  $(".jn-play").classList.add("on");
  playTimer = setInterval(() => {
    if (view.shown >= view.n) return stopPlay();
    showUpTo(view.shown + 1);
  }, Number($("#dSpeed").value) || 400);
}
function replayStart() {
  const start = Math.max(1, view.entryAt - 15);
  showUpTo(start);
  tChart.timeScale().setVisibleLogicalRange({ from: start - 50, to: start + 25 });
}
$("#dSpeed").onchange = () => { if (playTimer) { stopPlay(); togglePlay(); } };
$("#dReplay").onclick = (e) => {
  const b = e.target.closest("button[data-r]");
  if (!b || !view) return;
  const r = b.dataset.r;
  if (r === "play") return togglePlay();
  stopPlay();
  if (r === "start") replayStart();
  if (r === "back") step(-1);
  if (r === "fwd") step(1);
  if (r === "end") {
    showUpTo(view.n);
    tChart.timeScale().setVisibleLogicalRange({ from: Math.max(-2, view.entryAt - 45), to: Math.min(view.n + 4, view.exitAt + 20) });
  }
};

onTheme = () => {
  for (const c of [curveChart, tChart]) c?.applyOptions(chartTheme());
  tSeries?.applyOptions({ upColor: css("--up"), downColor: css("--down"), wickUpColor: css("--up"), wickDownColor: css("--down") });
  if (view) showUpTo(view.shown);
  if (curveChart) drawCurve();
};

draw();
fillExcursions();
// /journal?trade=<id> opens one trade (from the chart's trade markers).
const want = new URLSearchParams(location.search).get("trade");
if (want) {
  const i = order.findIndex((x) => x.trade.id === want);
  if (i >= 0) openTrade(i);
}

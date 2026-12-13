// Journal page: import trades from a broker file, see each one on its chart with MAE/MFE, replay it
// bar by bar, tag setups and mistakes, and read win rate, R, expectancy, the equity curve, a P&L
// calendar, the spread of R and an MAE/MFE map, broken down by setup, symbol, weekday and time of day.
//
// Layout: the key numbers on top, then the trade list beside the picked trade (chart, replay, tags),
// then the performance views. The page talks to a "source": the local server in the app, or sample
// data in the browser for the website demo (/journal?demo=1, or <html data-demo="1"> as the website's
// copy has). Only the source differs, so the demo is the real page. No inline scripts or style
// attributes: the website's security policy blocks them.
import {
  readFills, detectBroker, mergeFills, matchTrades, applyCharges, riskOf, rOf, excursion, candlePlan, tradeStats, equityCurve,
  breakdown, dailyPnl, streaks, holdTimes, rHistogram, dayKey, isDerivative, GROUPS, BROKERS, summarise, tzOf, DEFAULT_SETTINGS,
} from "../lib/journal.js";
import { readRowsFile } from "./holdings-import.js";
import { localTime, countryOf, currencySign, plainTicker, exchangeOf } from "../lib/markets.js";
import { loc, locx, lang } from "./i18n.js";
// Dates in the interface language (English keeps the day-month order it has always used).
const DATE_LANG = lang === "en" ? "en-GB" : lang;
// Labels and keys that come from lib/journal.js (GROUPS, weekdays), shown in the interface language.
const LIB_TEXT = { Setup: locx("Setup"), Symbol: locx("Symbol"), Weekday: locx("Weekday"), "Time of day": locx("Time of day"), Mistake: locx("Mistake"), "Long / short": locx("Long / short"),
  "No setup": locx("No setup"), "No mistake": locx("No mistake"), Long: locx("Long"), Short: locx("Short"),
  Mon: locx("Mon"), Tue: locx("Tue"), Wed: locx("Wed"), Thu: locx("Thu"), Fri: locx("Fri"), Sat: locx("Sat"), Sun: locx("Sun") };
const libText = (s) => (LIB_TEXT[s] ? loc(LIB_TEXT[s]) : s);

const LW = window.LightweightCharts;
const $ = (s, el = document) => el.querySelector(s);
const DEMO = document.documentElement.dataset.demo === "1" || new URLSearchParams(location.search).has("demo");
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ICON = {
  up: `<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg>`,
  left: `<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg>`,
  right: `<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>`,
};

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
  const USD = { USD: 1, INR: 1 / 84, EUR: 1.08, GBP: 1.27, JPY: 1 / 150, HKD: 1 / 7.8 }; // fixed, for the demo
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
      if (!D.DEMO_SYMBOLS[sym]) throw new Error(loc("This demo only has prices for its sample symbols. In the app, your own trades chart on real prices."));
      return D.demoCandles(sym, tf, limit, D.DEMO_NOW);
    },
    fx: async (curs, base) => Object.fromEntries(curs.filter((c) => USD[c] && USD[base]).map((c) => [c, USD[c] / USD[base]])),
    now: () => D.DEMO_NOW,
    name: (sym) => D.DEMO_SYMBOLS[sym]?.name,
  };
} else {
  source = {
    load: () => req("GET", "/api/journal"),
    save: (d) => req("PUT", "/api/journal", d),
    candles: (sym, tf, limit) => req("GET", `/api/candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}&limit=${limit}`),
    // What one unit of each currency is worth in `base`, at today's rate.
    fx: async (curs, base) => {
      const need = curs.filter((c) => c !== base);
      const out = { [base]: 1 };
      if (!need.length) return out;
      const q = await req("GET", `/api/quotes?symbols=${encodeURIComponent(need.map((c) => `YAHOO:${c}${base}=X`).join(","))}`);
      for (const c of need) if (q?.[`YAHOO:${c}${base}=X`]?.price > 0) out[c] = q[`YAHOO:${c}${base}=X`].price;
      return out;
    },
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
    <span class="jn-demo-tag">${loc("Demo · sample data")}</span>
    <span class="spacer"></span>
    <button class="h-icon" id="themeBtn" title="${loc("Light / dark")}"><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg></button>
    <a class="jn-gh" href="https://github.com/openwickhq/OpenWick" rel="noopener" title="${loc("OpenWick on GitHub")}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg><span>${loc("Star on GitHub")}</span></a>
    <a class="h-btn" href="${esc(document.documentElement.dataset.download || "https://openwick.netlify.app/download")}">${loc("Get OpenWick")}</a>`;
  const theme = await import("./theme.js");
  theme.onThemeChange(() => setTimeout(() => onTheme(), 0));
  $("#themeBtn").onclick = () => theme.toggleTheme();
  $("#tryDemo").hidden = true;
} else {
  const site = await import("./site.js");
  await site.mountSite("journal");
  site.onThemeChange(() => setTimeout(() => onTheme(), 0));
  const dlg = await import("./dialog.js");
  ask = (text, opts) => dlg.ask(text, opts);
}

// ---------- state ----------
let doc = await source.load();
doc.days ||= {};
let trades = [], rows = [], shown = [], order = [];
let selId = null; // the picked trade
const ui = { period: "all", q: "", side: "", group: "setup", curve: "R", perf: "equity", month: "", sort: { k: "entry", dir: -1 } };
try { Object.assign(ui, JSON.parse(localStorage.getItem("ow-journal-ui") || "{}")); } catch { /* defaults */ }
ui.q = ""; ui.side = ""; ui.month = "";
const remember = () => { try { localStorage.setItem("ow-journal-ui", JSON.stringify({ period: ui.period, group: ui.group, curve: ui.curve, perf: ui.perf, sort: ui.sort })); } catch { /* fine */ } };

const metaOf = (id) => doc.meta[id] || {};
function setMeta(id, patch) {
  const m = { ...metaOf(id), ...patch };
  for (const k of Object.keys(m)) if (m[k] === undefined || m[k] === "" || (Array.isArray(m[k]) && !m[k].length)) delete m[k];
  if (Object.keys(m).length) doc.meta[id] = m;
  else delete doc.meta[id];
}
let saveTimer = null;
const saved = (busy) => {
  const el = $("#saveState");
  el.textContent = busy ? loc("Saving…") : DEMO ? loc("Saved in this browser") : loc("Saved");
  el.classList.toggle("busy", !!busy);
};
async function save() {
  saved(true);
  try {
    await source.save(doc);
    saved(false);
  } catch (e) {
    $("#saveState").textContent = "";
    msg(loc("Couldn't save: {error}", { error: esc(e.message) }), "bad");
  }
}
function flush() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  save();
}
function saveSoon(ms = 600) {
  clearTimeout(saveTimer);
  saved(true);
  saveTimer = setTimeout(flush, ms);
}
// Unsaved edits go out when the tab is hidden or closed.
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
window.addEventListener("pagehide", flush);

function rebuild() {
  trades = applyCharges(matchTrades(doc.fills), doc.settings);
  rows = trades.map((trade) => ({ trade, meta: metaOf(trade.id), r: rOf(trade, metaOf(trade.id), doc.settings) }));
}

// ---------- totals in one currency ----------
let fx = {}, fxBase = "";
// The currency totals are shown in: the setting, or the one most trades are in.
function baseCur() {
  if (doc.settings.base) return doc.settings.base;
  const n = {};
  for (const t of trades) n[t.cur] = (n[t.cur] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || "USD";
}
async function loadFx() {
  const base = baseCur(), curs = [...new Set(trades.map((t) => t.cur))];
  if (fxBase === base && curs.every((c) => c in fx)) return false;
  try {
    fx = { ...(await source.fx(curs, base)), [base]: 1 };
    fxBase = base;
    return true;
  } catch {
    return false;
  }
}
// { USD: 120, INR: -3000 } -> one number in the base currency, or null while a rate is missing.
function toBase(byCur) {
  let sum = 0;
  for (const [c, v] of Object.entries(byCur || {})) {
    if (!v) continue;
    if (fxBase !== baseCur() || !(c in fx)) return null;
    sum += v * fx[c];
  }
  return sum;
}

// ---------- formatting ----------
const NOW = () => source.now();
const label = (sym) => (isDerivative(sym) ? String(sym).split(":")[1] : plainTicker(String(sym).split(":").pop()).replace(/USDT$/, "-USDT"));
const market = (sym) => {
  if (isDerivative(sym)) return "F&O";
  const c = countryOf(sym);
  return c ? c.short || c.name : String(sym).split(":")[0];
};
const fmtPx = (v) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v), d = a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 || a === 0 ? 4 : 6;
  return v.toLocaleString("en-US", { minimumFractionDigits: Math.min(2, d), maximumFractionDigits: d });
};
const money = (v, cur, signed = true, short = false) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const body = short && a >= 1e5 ? `${(a / 1e3).toLocaleString("en-US", { maximumFractionDigits: 0 })}k` : short && a >= 1e4 ? `${(a / 1e3).toFixed(1)}k` : a.toLocaleString(cur === "INR" ? "en-IN" : "en-US", { maximumFractionDigits: a >= 100 ? 0 : 2 });
  const s = `${currencySign(cur)}${body}`;
  return signed && a >= 0.005 ? `${v > 0 ? "+" : "−"}${s}` : s;
};
const fmtR = (r, d = 2) => (r == null || !Number.isFinite(r) ? "—" : `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(d)}R`);
const pct = (v) => (v == null ? "—" : `${Math.round(v * 100)}%`);
const cls = (v) => (v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "");
const qtyText = (q) => (Number.isInteger(q) ? q.toLocaleString("en-US") : String(+q.toFixed(6)));
const dateFmt = new Map();
function when(t, sym, withTime = true) {
  const tz = tzOf(sym), k = `${tz}|${withTime}`;
  if (!dateFmt.has(k)) dateFmt.set(k, new Intl.DateTimeFormat(DATE_LANG, { timeZone: tz, day: "numeric", month: "short", year: "2-digit", ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}) }));
  return dateFmt.get(k).format(new Date(t * 1000));
}
function dur(s, dateOnly = false) {
  if (s == null) return "—";
  if (dateOnly) return loc("{n} d", { n: Math.max(0, Math.round(s / 86400)) });
  if (s < 3600) return loc("{n} min", { n: Math.max(1, Math.round(s / 60)) });
  if (s < 86400 * 2) return loc("{n} h", { n: (s / 3600).toFixed(s < 36000 ? 1 : 0) });
  return loc("{n} d", { n: Math.round(s / 86400) });
}
const held = (t) => (t.open ? loc("open") : dur(t.exitTime - t.entryTime, t.dateOnly));
const msg = (html, kind = "info") => ($("#msg").innerHTML = html ? `<div class="pf-msg ${kind}">${html}<button class="jn-x" title="${loc("Close")}">×</button></div>` : "");
$("#msg").addEventListener("click", (e) => e.target.closest(".jn-x") && msg(""));

// MAE / MFE as R when the trade has a risk, otherwise as % of the entry.
function excText(x, which) {
  const e = x.meta.exc;
  if (!e) return "—";
  const v = e[which], risk = riskOf(x.trade, x.meta, doc.settings);
  const t = risk ? `${(v / risk.perUnit).toFixed(2)}R` : `${((v / x.trade.avgEntry) * 100).toFixed(1)}%`;
  return `${e.approx ? "≈" : ""}${which === "mae" ? "−" : "+"}${t}`;
}
const zerodhaNoCharges = () => doc.settings.indiaCharges === false && trades.some((t) => t.src === "zerodha");

// ---------- filters ----------
const PERIODS = [["all", loc("All")], ["365", "1Y"], ["182", "6M"], ["91", "3M"], ["30", "1M"]];
function applyFilters() {
  const since = ui.period === "all" ? -Infinity : NOW() - Number(ui.period) * 86400;
  const q = ui.q.trim().toLowerCase();
  shown = rows.filter((x) => {
    if ((x.trade.exitTime ?? x.trade.entryTime) < since) return false;
    if (ui.side && String(x.trade.side) !== ui.side) return false;
    if (!q) return true;
    const hay = [x.trade.sym, label(x.trade.sym), x.meta.setup, ...(x.meta.mistakes || []), x.meta.note, x.trade.side > 0 ? `long ${loc("Long")}` : `short ${loc("Short")}`, BROKERS[x.trade.src]].join(" ").toLowerCase();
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
  $("#filters").hidden = !any;
  $("#exportBtn").hidden = !any;
  if (!any) return drawHowTo();
  drawCards();
  drawTable();
  drawPerf();
  drawBreakdown();
  // The demo opens on its best trade, a full entry-to-exit move, rather than whatever came last.
  if (DEMO && !selId) selId = order.reduce((a, x) => (!x.trade.open && Number.isFinite(x.r) && !(a && a.r >= x.r) ? x : a), null)?.trade.id;
  select(order.some((x) => x.trade.id === selId) ? selId : order[0]?.trade.id);
}
// After an edit to the picked trade: everything but its chart, a moment later.
let refreshTimer = null;
function refreshSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    rebuild();
    applyFilters();
    drawCards();
    drawTable();
    drawPerf();
    drawBreakdown();
  }, 350);
}

function drawHowTo() {
  const tz = esc(doc.settings.ibkrTz || "America/New_York");
  const b = (name, how) => `<div><b>${name}</b>${how}</div>`;
  $("#howTo").innerHTML = [
    b("Binance · Bybit · Coinbase · Kraken", loc("Binance: Orders → Trade History → Export. Bybit: Orders → Spot → Trade History → Export (CSV). Coinbase: Statements → Transaction history (CSV). Kraken: Profile → Documents → Create export → Trades (CSV).")),
    b("Interactive Brokers", loc("Statements → Activity → CSV, or a Flex Query with Trades (Executions). Times are read as {tz} (Settings).", { tz })),
    b("Robinhood · Schwab · Webull", loc("Robinhood: Reports and statements → Reports. Schwab: History → Export. Webull: Orders → Export.")),
    b("Trading 212 · Groww", loc("Trading 212: History → Export (CSV). Groww: Reports → Stocks order history.")),
    b("Zerodha", loc("Console → Reports → Tradebook → Equity, or F&amp;O. Pick dates from your first trade, then Download (CSV or Excel).")),
    b(loc("Any other broker"), loc("A CSV with {columns}; {optional} optional. Symbols like {examples}.", { columns: "<code>Date</code>, <code>Time</code>, <code>Symbol</code>, <code>Side</code>, <code>Quantity</code>, <code>Price</code>", optional: "<code>Fees</code>, <code>Currency</code>", examples: "<code>AAPL</code> (US), <code>SHEL.L</code>, <code>7203.T</code>, <code>BINANCE:BTCUSDT</code>" })),
    `<div class="full">${loc("Buys and sells become trades by themselves: one opens when you go from flat to a position and closes when you're flat again.")} ${DEMO ? loc("Files are read in your browser and stay there.") : loc("Files are read in your browser; the trades are kept in {file} on this computer and sent nowhere.", { file: "<code>data/journal.json</code>" })}</div>`,
  ].join("");
}

// ---------- key numbers ----------
function spark(values) {
  if (values.length < 2) return "";
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values), span = hi - lo || 1;
  const X = (i) => ((i / (values.length - 1)) * 100).toFixed(2), Y = (v) => (22 - ((v - lo) / span) * 22).toFixed(2);
  const d = values.map((v, i) => `${i ? "L" : "M"}${X(i)} ${Y(v)}`).join("");
  return `<svg class="spark" viewBox="0 0 100 22" preserveAspectRatio="none"><line x1="0" x2="100" y1="${Y(0)}" y2="${Y(0)}" /><path class="${values.at(-1) >= 0 ? "u" : "d"}" d="${d}" /></svg>`;
}
function drawCards() {
  const s = tradeStats(shown);
  const eq = equityCurve(shown);
  const tagged = shown.filter((x) => !x.trade.open && x.meta.mistakes?.length && x.r != null);
  const cost = tagged.reduce((a, x) => a + Math.min(0, x.r), 0);
  const clean = tradeStats(shown.filter((x) => !x.meta.mistakes?.length));
  const base = baseCur();
  const curs = Object.keys(s.byCur);
  const net = toBase(Object.fromEntries(curs.map((c) => [c, s.byCur[c].net])));
  const netText = net != null ? `<span class="${cls(net)}">${money(net, base, true, true)}</span>`
    : curs.map((c) => `<span class="${cls(s.byCur[c].net)}">${money(s.byCur[c].net, c, true, true)}</span>`).join(" <small>·</small> ") || "—";
  const charges = shown.reduce((a, x) => a + (x.trade.estCharges || 0), 0);
  const netSub = zerodhaNoCharges() ? loc("Zerodha trades before charges") : charges ? loc("after fees · {amount} est. charges", { amount: `₹${Math.round(charges).toLocaleString("en-IN")}` }) : curs.length > 1 && net != null ? loc("in {currency}, at today's rates", { currency: base }) : loc("after fees");
  const kpi = (lbl, val, sub = "", extra = "", c = "") => `<div class="jn-kpi ${c}"><div class="jn-label">${lbl}</div><div class="v">${val}</div>${extra}<div class="s" title="${esc(sub.replace(/<[^>]+>/g, ""))}">${sub}</div></div>`;
  $("#cards").innerHTML = [
    kpi(loc("Net P&amp;L"), netText, netSub),
    kpi(loc("Trades"), `${s.trades}${s.open ? ` <small>${loc("+{n} open", { n: s.open })}</small>` : ""}`, loc("{won} won · {lost} lost", { won: s.wins, lost: s.losses })),
    kpi(loc("Win rate"), pct(s.winRate), "", `<div class="meter"><i data-w="${Math.round((s.winRate || 0) * 100)}"></i></div>`),
    kpi(loc("Expectancy"), `<span class="${cls(s.expectancy)}">${fmtR(s.expectancy)}</span>`, loc("win {win} · loss {loss}", { win: fmtR(s.avgWinR, 1), loss: fmtR(s.avgLossR, 1) })),
    kpi(loc("Profit factor"), s.profitFactor == null ? "—" : s.profitFactor === Infinity ? "∞" : s.profitFactor.toFixed(2), loc("R won ÷ R lost")),
    kpi(loc("Total R"), `<span class="${cls(s.totalR)}">${fmtR(s.totalR, 1)}</span>`, loc("max drawdown {dd}", { dd: eq.maxDrawdownR ? `−${eq.maxDrawdownR.toFixed(1)}R` : "0R" }), spark(eq.points.map((p) => p.r))),
    kpi(loc("Mistakes cost"), tagged.length ? fmtR(cost, 1) : "0R", tagged.length ? loc("without them {r} a trade", { r: fmtR(clean.expectancy) }) : loc("tag mistakes to see this"), "", tagged.length ? "gold" : ""),
  ].join("");
  $("#cards").querySelectorAll("[data-w]").forEach((el) => (el.style.width = `${el.dataset.w}%`));
}

// ---------- the trade list ----------
const COLS = [["entry", loc("Trade"), "l"], ["net", loc("Net")], ["r", "R"]];
const sortVal = { entry: (x) => x.trade.entryTime, net: (x) => toBase({ [x.trade.cur]: x.trade.net }) ?? x.trade.net, r: (x) => x.r ?? -Infinity };
function sorted() {
  const f = sortVal[ui.sort.k] || sortVal.entry, d = ui.sort.dir;
  return [...shown].sort((a, b) => (f(a) - f(b)) * d || (b.trade.entryTime - a.trade.entryTime));
}
function drawTable() {
  order = sorted();
  $("#tradeCount").textContent = shown.length === rows.length ? `${rows.length}` : `${shown.length} / ${rows.length}`;
  $("#trades").innerHTML = `<thead><tr>${COLS.map(([k, t, c]) => `<th data-k="${k}" class="${c || ""} ${ui.sort.k === k ? "sorted" : ""}">${t}${ui.sort.k === k ? (ui.sort.dir > 0 ? " ↑" : " ↓") : ""}</th>`).join("")}</tr></thead>
    <tbody>${order.map((x, i) => {
      const t = x.trade, m = x.meta;
      const dots = `${m.setup ? `<i title="${esc(m.setup)}"></i>` : ""}${(m.mistakes || []).map((s) => `<i class="bad" title="${esc(s)}"></i>`).join("")}`;
      return `<tr data-i="${i}" data-id="${esc(t.id)}" class="${t.id === selId ? "sel" : ""}">
        <td class="l sym"><b>${esc(label(t.sym))}</b><span class="jn-side ${t.side > 0 ? "long" : "short"}">${t.side > 0 ? "L" : "S"}</span>${dots ? `<span class="jn-dots">${dots}</span>` : ""}
          <span class="sub">${when(t.entryTime, t.sym, !t.dateOnly)} · ${held(t)}</span></td>
        <td class="${cls(t.net)}">${t.open && !t.exits.length ? "—" : money(t.net, t.cur, true, true)}</td>
        <td class="r ${cls(x.r)}">${fmtR(x.r)}</td>
      </tr>`;
    }).join("")}</tbody>`;
}
$("#trades").onclick = (e) => {
  const th = e.target.closest("th[data-k]");
  if (th) {
    const k = th.dataset.k;
    ui.sort = ui.sort.k === k ? { k, dir: -ui.sort.dir } : { k, dir: -1 };
    remember();
    return drawTable();
  }
  const tr = e.target.closest("tr[data-id]");
  if (tr) {
    select(tr.dataset.id);
    if (matchMedia("(max-width: 1100px)").matches) $("#detail").scrollIntoView({ behavior: "smooth", block: "start" });
  }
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

// ---------- performance: equity, calendar, R spread, MAE / MFE ----------
const PERF = [["equity", loc("Equity")], ["calendar", loc("Calendar")], ["dist", loc("R spread")], ["excursion", "MAE / MFE"]];
$("#perfTabs").innerHTML = PERF.map(([k, t]) => `<button data-k="${k}">${t}</button>`).join("");
$("#perfBody").innerHTML = `<div id="pEquity"><div class="jn-curve" id="curve"></div><p class="jn-caption" id="curveNote"></p></div><div id="pCalendar" hidden></div><div id="pDist" hidden></div><div id="pExcursion" hidden></div>`;
$("#perfTabs").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  ui.perf = b.dataset.k;
  remember();
  drawPerf();
};
function drawPerf() {
  if (!PERF.some(([k]) => k === ui.perf)) ui.perf = "equity";
  $("#perfTabs").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.k === ui.perf));
  for (const [k] of PERF) $(`#p${k[0].toUpperCase()}${k.slice(1)}`).hidden = k !== ui.perf;
  if (ui.perf !== "calendar") $("#dayBox").hidden = true;
  if (ui.perf === "equity") drawCurve();
  if (ui.perf === "calendar") drawCalendar();
  if (ui.perf === "dist") drawDist();
  if (ui.perf === "excursion") drawScatter();
}

// Equity curve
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
    crosshair: crosshairTheme(),
  };
}
const crosshairTheme = () => {
  const line = { color: css("--chart-crosshair"), labelBackgroundColor: css("--chart-crosshair-label") };
  return { vertLine: line, horzLine: line };
};
function drawCurve() {
  const base = baseCur();
  const canMoney = toBase(Object.fromEntries(Object.keys(tradeStats(shown).byCur).map((c) => [c, 1]))) != null;
  if (ui.curve !== "R" && !canMoney) ui.curve = "R";
  const mode = ui.curve === "R" ? "R" : base;
  $("#curveNote").innerHTML = `<span class="seg small jn-curvemode">${["R", ...(canMoney ? [base] : [])].map((k) => `<button data-k="${k}" class="${mode === k ? "active" : ""}">${k === "R" ? loc("In R") : loc("In {currency}", { currency: esc(k) })}</button>`).join("")}</span>`;
  if (!LW) return ($("#curve").innerHTML = `<p class="jn-chartmsg">${loc("The chart library didn't load. An ad blocker is the usual cause.")}</p>`);
  if (!curveChart) {
    curveChart = LW.createChart($("#curve"), { autoSize: true, ...chartTheme(), timeScale: { borderColor: css("--chart-border"), timeVisible: false }, handleScroll: false, handleScale: false, crosshair: { ...crosshairTheme(), mode: LW.CrosshairMode.Magnet } });
    curveSeries = curveChart.addSeries(LW.BaselineSeries, { baseValue: { type: "price", price: 0 }, lineWidth: 2, priceLineVisible: false });
  }
  curveSeries.applyOptions({
    topLineColor: css("--up"), bottomLineColor: css("--down"),
    topFillColor1: tint(css("--up"), 0.28), topFillColor2: tint(css("--up"), 0),
    bottomFillColor1: tint(css("--down"), 0), bottomFillColor2: tint(css("--down"), 0.28),
    priceFormat: mode === "R" ? { type: "custom", formatter: (v) => `${v.toFixed(1)}R`, minMove: 0.01 } : { type: "custom", formatter: (v) => money(v, base, true, true), minMove: 1 },
  });
  const pts = equityCurve(shown).points;
  const data = [];
  let lastT = pts.length ? pts[0].time - 86400 : 0;
  if (pts.length) data.push({ time: lastT, value: 0 });
  for (const p of pts) {
    const t = Math.max(p.time, lastT + 1);
    lastT = t;
    data.push({ time: t, value: mode === "R" ? p.r : toBase(p.money) ?? 0 });
  }
  curveSeries.setData(data);
  curveChart.timeScale().fitContent();
}
$("#curveNote").onclick = (e) => {
  const b = e.target.closest("button[data-k]");
  if (!b) return;
  ui.curve = b.dataset.k === "R" ? "R" : "money";
  remember();
  drawCurve();
};

// Calendar of daily P&L, with a note and a mood for each day
let pickedDay = "";
function drawCalendar() {
  const days = dailyPnl(shown);
  const keys = Object.keys(days).sort();
  if (!keys.length) return ($("#pCalendar").innerHTML = `<p class="jn-caption">${loc("No closed trades in this view.")}</p>`);
  if (!ui.month || (!keys.some((k) => k.startsWith(ui.month)) && !Object.keys(doc.days).some((k) => k.startsWith(ui.month)))) ui.month = keys.at(-1).slice(0, 7);
  const [y, mo] = ui.month.split("-").map(Number);
  const first = new Date(Date.UTC(y, mo - 1, 1)), startDow = (first.getUTCDay() + 6) % 7; // weeks start on Monday
  const inMonth = keys.filter((k) => k.startsWith(ui.month));
  const val = (d) => toBase(d.net) ?? d.r;
  const useMoney = inMonth.every((k) => toBase(days[k].net) != null);
  const fmt = (v) => (useMoney ? money(v, baseCur(), true, true) : fmtR(v, 1));
  const maxAbs = Math.max(...inMonth.map((k) => Math.abs(val(days[k]))), 1e-9);
  const total = inMonth.reduce((a, k) => a + val(days[k]), 0);
  const green = inMonth.filter((k) => val(days[k]) > 0).length;
  let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="h">${libText(d)}</div>`).join("") + `<div class="h wkh">${loc("Week")}</div>`;
  let week = 0, weekN = 0;
  for (let i = 0; i < 42; i++) {
    const date = new Date(Date.UTC(y, mo - 1, 1 + i - startDow));
    const key = date.toISOString().slice(0, 10), d = days[key], out = date.getUTCMonth() !== mo - 1;
    if (!out && d) { week += val(d); weekN += d.n; }
    const note = doc.days[key]?.note || doc.days[key]?.mood;
    if (d && !out) {
      const v = val(d);
      cells += `<button class="d has ${v > 0 ? "win" : v < 0 ? "loss" : ""} ${key === pickedDay ? "sel" : ""}" data-day="${key}" data-a="${Math.round(12 + (Math.abs(v) / maxAbs) * 38)}" title="${d.n === 1 ? loc("1 trade") : loc("{n} trades", { n: d.n })} · ${fmtR(d.r, 1)}">${date.getUTCDate()}${note ? `<i class="note"></i>` : ""}<span class="n">${d.n}</span><span class="p ${cls(v)}">${fmt(v)}</span></button>`;
    } else cells += `<button class="d ${out ? "out" : "has"} ${key === pickedDay ? "sel" : ""}" ${out ? "disabled" : `data-day="${key}"`}>${date.getUTCDate()}${note && !out ? `<i class="note"></i>` : ""}</button>`;
    if (i % 7 === 6) {
      cells += `<div class="wk">${weekN ? `<span class="${cls(week)}">${fmt(week)}</span><small>${weekN === 1 ? loc("1 trade") : loc("{n} trades", { n: weekN })}</small>` : ""}</div>`;
      week = 0; weekN = 0;
      if (i >= 34 && new Date(Date.UTC(y, mo - 1, 2 + i - startDow)).getUTCMonth() !== mo - 1) break;
    }
  }
  const monthName = first.toLocaleString(DATE_LANG, { month: "long", year: "numeric", timeZone: "UTC" });
  $("#pCalendar").innerHTML = `<div class="jn-cal-nav"><button class="jn-ibtn" data-m="-1" title="${loc("Previous month")}">${ICON.left}</button><b>${monthName}</b><button class="jn-ibtn" data-m="1" title="${loc("Next month")}">${ICON.right}</button>
      <span class="sum"><span class="${cls(total)}">${fmt(total)}</span> · ${loc("{n} of {of} days green", { n: green, of: inMonth.length })}</span></div>
    <div class="jn-cal">${cells}</div>
    <p class="jn-caption">${loc("By the day each trade closed, in the exchange's own date. Click a day for its trades and a note.")}</p>`;
  $("#pCalendar").querySelectorAll("[data-a]").forEach((el) => el.style.setProperty("--a", `${el.dataset.a}%`));
  if (pickedDay) drawDay();
}
$("#perfBody").addEventListener("click", (e) => {
  const m = e.target.closest("[data-m]");
  if (m) {
    const [y, mo] = ui.month.split("-").map(Number);
    const d = new Date(Date.UTC(y, mo - 1 + Number(m.dataset.m), 1));
    ui.month = d.toISOString().slice(0, 7);
    pickedDay = "";
    $("#dayBox").hidden = true;
    return drawCalendar();
  }
  const day = e.target.closest("[data-day]");
  if (day) {
    pickedDay = pickedDay === day.dataset.day ? "" : day.dataset.day;
    $("#pCalendar").querySelectorAll(".d").forEach((el) => el.classList.toggle("sel", el.dataset.day === pickedDay));
    return drawDay();
  }
  const dot = e.target.closest("circle[data-id]");
  if (dot) select(dot.dataset.id, true);
});
function drawDay() {
  const box = $("#dayBox");
  if (!pickedDay) return (box.hidden = true);
  box.hidden = false;
  const list = shown.filter((x) => !x.trade.open && dayKey(x.trade.exitTime, x.trade.sym) === pickedDay);
  const d = doc.days[pickedDay] || {};
  const title = new Date(`${pickedDay}T00:00:00Z`).toLocaleDateString(DATE_LANG, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  box.innerHTML = `<div class="jn-day-head"><b>${title}</b><span class="jn-mood" id="mood">${[["good", loc("Good day")], ["ok", loc("OK")], ["bad", loc("Off day")]].map(([k, t]) => `<button data-mood="${k}" class="${d.mood === k ? "on" : ""}">${t}</button>`).join("")}</span></div>
    ${list.length ? `<div class="jn-day-trades">${list.map((x) => `<button data-pick="${esc(x.trade.id)}">${esc(label(x.trade.sym))}<b class="${cls(x.r ?? x.trade.net)}">${x.r != null ? fmtR(x.r, 1) : money(x.trade.net, x.trade.cur)}</b></button>`).join("")}</div>` : `<span class="jn-caption">${loc("No trades closed this day.")}</span>`}
    <textarea id="dayNote" rows="2" placeholder="${loc("Plan, market mood, how you felt…")}">${esc(d.note || "")}</textarea>`;
}
function setDay(patch) {
  const d = { ...(doc.days[pickedDay] || {}), ...patch };
  for (const k of Object.keys(d)) if (!d[k]) delete d[k];
  if (Object.keys(d).length) doc.days[pickedDay] = d;
  else delete doc.days[pickedDay];
  saveSoon(800);
}
$("#dayBox").addEventListener("click", (e) => {
  const mood = e.target.closest("[data-mood]");
  if (mood) {
    setDay({ mood: doc.days[pickedDay]?.mood === mood.dataset.mood ? undefined : mood.dataset.mood });
    drawDay();
    return drawCalendarDots();
  }
  const pick = e.target.closest("[data-pick]");
  if (pick) select(pick.dataset.pick, true);
});
$("#dayBox").addEventListener("input", (e) => {
  if (e.target.id !== "dayNote") return;
  setDay({ note: e.target.value.slice(0, 4000) });
  drawCalendarDots();
});
function drawCalendarDots() {
  $("#pCalendar").querySelectorAll(".d[data-day]").forEach((el) => {
    const d = doc.days[el.dataset.day], has = !!(d?.note || d?.mood), dot = el.querySelector(".note");
    if (has && !dot) el.insertAdjacentHTML("afterbegin", `<i class="note"></i>`);
    if (!has && dot) dot.remove();
  });
}

// The SVG charts are drawn at the panel's own width, so text and dots keep their shape.
const plotWidth = () => Math.max(260, Math.round($("#perfBody").clientWidth - 28));
let plotW = 0;
new ResizeObserver(() => {
  const w = plotWidth();
  if (Math.abs(w - plotW) < 8) return;
  plotW = w;
  if (ui.perf === "dist") drawDist();
  if (ui.perf === "excursion") drawScatter();
}).observe($("#perfBody"));

// R spread: how many trades ended in each band of R
function drawDist() {
  const bins = rHistogram(shown, 0.5);
  if (!bins.length) return ($("#pDist").innerHTML = `<p class="jn-caption">${loc("No closed trades with an R in this view.")}</p>`);
  const W = plotWidth(), H = 300, L = 30, B = 26, T = 10, max = Math.max(...bins.map((b) => b.n));
  const bw = (W - L - 6) / bins.length;
  const Y = (n) => T + (H - T - B) * (1 - n / max);
  let svg = "";
  for (let n = 0; n <= max; n += Math.max(1, Math.ceil(max / 4))) svg += `<line x1="${L}" x2="${W}" y1="${Y(n)}" y2="${Y(n)}" /><text x="${L - 6}" y="${Y(n) + 3.5}" text-anchor="end">${n}</text>`;
  bins.forEach((b, i) => {
    const x = L + i * bw;
    if (b.n) svg += `<rect class="${b.from >= 0 ? "u" : "d"}" x="${(x + 2).toFixed(1)}" y="${Y(b.n).toFixed(1)}" width="${Math.max(1, bw - 4).toFixed(1)}" height="${(H - B - Y(b.n)).toFixed(1)}" rx="2"><title>${loc("{from}R to {to}R", { from: b.from, to: b.to })}: ${b.n === 1 ? loc("1 trade") : loc("{n} trades", { n: b.n })}</title></rect>`;
    if (Number.isInteger(b.from)) svg += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle">${b.from > 0 ? "+" : ""}${b.from}R</text>`;
  });
  const zero = bins.findIndex((b) => b.from === 0);
  if (zero >= 0) svg += `<line class="zero" x1="${L + zero * bw}" x2="${L + zero * bw}" y1="${T}" y2="${H - B}" />`;
  // Do a few big winners carry the whole result?
  const rs = shown.filter((x) => !x.trade.open && x.r != null).map((x) => x.r).sort((a, b) => b - a);
  const total = rs.reduce((a, b) => a + b, 0), top = rs.slice(0, 3).reduce((a, b) => a + b, 0);
  const bigLoss = rs.filter((r) => r < -1.2).length;
  $("#pDist").innerHTML = `<svg class="jn-hist" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg}</svg>
    <p class="jn-caption">${loc(rs.length === 1 ? "Your best trade made {top}; without it the total is {rest}." : "Your best {n} trades made {top}; without them the total is {rest}.", { n: Math.min(3, rs.length), top: `<b>${fmtR(top, 1)}</b>`, rest: `<b class="${cls(total - top)}">${fmtR(total - top, 1)}</b>` })}
    ${bigLoss ? loc(bigLoss === 1 ? "{n} loss went past −1.2R: the stop wasn't kept." : "{n} losses went past −1.2R: the stop wasn't kept.", { n: `<b>${bigLoss}</b>` }) : loc("No loss went much past −1R: stops were kept.")}</p>`;
}

// MAE / MFE map: how far each trade went against you and for you, in R
function drawScatter() {
  const pts = shown.filter((x) => !x.trade.open && x.meta.exc && x.r != null).map((x) => {
    const risk = riskOf(x.trade, x.meta, doc.settings);
    return { x, mae: x.meta.exc.mae / risk.perUnit, mfe: x.meta.exc.mfe / risk.perUnit };
  });
  if (pts.length < 2) return ($("#pExcursion").innerHTML = `<p class="jn-caption">${excRunning ? loc("Working out MAE and MFE…") : loc("MAE and MFE show here once trades have them (worked out from the price history after an import).")}</p>`);
  const W = plotWidth(), H = 300, L = 34, B = 30, T = 10, R = 10;
  const mx = Math.min(4, Math.max(1.5, ...pts.map((p) => p.mae)) * 1.05), my = Math.min(8, Math.max(2, ...pts.map((p) => p.mfe)) * 1.05);
  const X = (v) => L + (Math.min(v, mx) / mx) * (W - L - R), Y = (v) => T + (1 - Math.min(v, my) / my) * (H - T - B);
  let svg = "";
  for (let v = 0; v <= mx + 1e-9; v += 0.5) svg += `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" /><text x="${X(v)}" y="${H - B + 14}" text-anchor="middle">${v}R</text>`;
  for (let v = 0; v <= my + 1e-9; v += my > 4 ? 2 : 1) svg += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" /><text x="${L - 6}" y="${Y(v) + 3.5}" text-anchor="end">${v}R</text>`;
  svg += `<line class="zero" x1="${X(1)}" x2="${X(1)}" y1="${T}" y2="${H - B}" /><text x="${X(1) + 4}" y="${T + 10}" text-anchor="start">${loc("1R stop")}</text>`;
  svg += `<text x="${W - R}" y="${H - 4}" text-anchor="end">${loc("went against you (MAE) →")}</text>`;
  for (const p of pts) svg += `<circle class="${p.x.trade.net > 0 ? "u" : "d"}" cx="${X(p.mae).toFixed(1)}" cy="${Y(p.mfe).toFixed(1)}" r="${p.x.trade.id === selId ? 7 : 5}" data-id="${esc(p.x.trade.id)}"><title>${esc(label(p.x.trade.sym))} ${when(p.x.trade.entryTime, p.x.trade.sym, false)}: MAE ${p.mae.toFixed(2)}R, MFE ${p.mfe.toFixed(2)}R, ${loc("result {r}", { r: fmtR(p.x.r) })}</title></circle>`;
  const wins = pts.filter((p) => p.x.trade.net > 0).map((p) => p.mae).sort((a, b) => a - b);
  const p80 = wins.length ? wins[Math.min(wins.length - 1, Math.floor(wins.length * 0.8))] : null;
  const gaveBack = pts.filter((p) => p.x.trade.net <= 0 && p.mfe >= 1).length;
  $("#pExcursion").innerHTML = `<svg class="jn-scatter" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg}</svg>
    <p class="jn-caption">${loc("Up: how far each trade went your way (MFE).")} ${p80 != null ? loc(p80 < 0.6 ? "4 in 5 winners never went more than {r} against you, so your stops could be tighter." : "4 in 5 winners never went more than {r} against you.", { r: `<b>${p80.toFixed(2)}R</b>` }) : ""}
    ${gaveBack ? loc(gaveBack === 1 ? "{n} losing trade was up 1R or more first: exits came too late." : "{n} losing trades were up 1R or more first: exits came too late.", { n: `<b>${gaveBack}</b>` }) : loc("No loser was up 1R first.")} ${loc("Click a dot to open the trade.")}</p>`;
}

// ---------- breakdown ----------
function drawBreakdown() {
  $("#groupBy").innerHTML = Object.entries(GROUPS).map(([k, g]) => `<button data-k="${k}" class="${ui.group === k ? "active" : ""}">${libText(g.label)}</button>`).join("");
  const groups = breakdown(shown, ui.group);
  const name = (k) => (ui.group === "symbol" ? `${esc(label(k))} <small>${esc(market(k))}</small>` : esc(libText(k)));
  const maxAbs = Math.max(...groups.map((g) => Math.abs(g.totalR)), 0.0001);
  $("#breakdown").innerHTML = !groups.length
    ? `<p class="jn-caption">&nbsp;${ui.group === "hour" ? loc("No times of day in these trades: the file had dates only.") : loc("No closed trades in this view.")}</p>`
    : `<table class="jn-table"><thead><tr><th class="l">${libText(GROUPS[ui.group].label)}</th><th>${loc("Trades")}</th><th>${loc("Win")}</th><th>${loc("Avg R")}</th><th>${loc("Total")}</th><th class="jn-hbar"></th></tr></thead><tbody>${groups.map((g) => `<tr data-filter="${esc(ui.group === "symbol" ? label(g.key) : ui.group === "setup" || ui.group === "mistake" ? (/^No /.test(g.key) ? "" : g.key) : "")}">
      <td class="l">${name(g.key)}</td><td>${g.trades}</td><td>${pct(g.winRate)}</td><td class="${cls(g.expectancy)}">${fmtR(g.expectancy)}</td><td class="${cls(g.totalR)}">${fmtR(g.totalR, 1)}</td>
      <td class="jn-hbar"><span class="${g.totalR >= 0 ? "up" : "down"}" data-w="${Math.round((Math.abs(g.totalR) / maxAbs) * 100)}"></span></td></tr>`).join("")}</tbody></table>`;
  $("#breakdown").querySelectorAll("[data-w]").forEach((el) => (el.style.width = `${el.dataset.w}%`));
  const st = streaks(shown), h = holdTimes(shown);
  const fact = (lbl, v, sub, c = "") => `<div><span class="jn-label">${lbl}</span><b class="${c}">${v}</b><small>${sub}</small></div>`;
  $("#facts").innerHTML = [
    fact(loc("Best streak"), loc("{n} won", { n: st.bestWin }), st.current > 0 ? loc("now {n} in a row", { n: st.current }) : loc("in a row"), st.bestWin ? "up" : ""),
    fact(loc("Worst streak"), loc("{n} lost", { n: st.worstLoss }), st.current < 0 ? loc("now {n} in a row", { n: -st.current }) : loc("in a row"), st.worstLoss ? "down" : ""),
    fact(loc("Winners held"), dur(h.winners), loc("on average")),
    fact(loc("Losers held"), dur(h.losers), h.winners && h.losers && h.losers > h.winners * 1.5 ? loc("longer than winners") : loc("on average")),
  ].join("");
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
  window.scrollTo({ top: 0, behavior: "smooth" });
};

// ---------- MAE / MFE: work them out once from the bars, then keep them ----------
const candleCache = new Map();
async function candlesFor(sym, tf, limit) {
  const k = `${sym}|${tf}`;
  const have = candleCache.get(k);
  if (have && have.limit >= limit) return have.res;
  const p = source.candles(sym, tf, limit);
  candleCache.set(k, { limit, res: p });
  p.catch(() => candleCache.delete(k));
  return p;
}
const excFailed = new Set();
let excRunning = false;
const status = (text) => {
  const el = $("#excStatus") || $("#saveState").insertAdjacentElement("afterend", Object.assign(document.createElement("span"), { id: "excStatus", className: "jn-status" }));
  el.textContent = text;
  el.hidden = !text;
};
async function fillExcursions() {
  if (excRunning) return;
  const need = trades.filter((t) => !t.open && !isDerivative(t.sym) && !metaOf(t.id).exc && !excFailed.has(t.id));
  if (!need.length) return;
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
      status(loc("MAE / MFE {n} of {of}", { n: done, of: need.length }));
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
  status("");
  if (excFailed.size) msg(excFailed.size === 1 ? loc("MAE and MFE couldn't be worked out for 1 trade: no price history for those dates.") : loc("MAE and MFE couldn't be worked out for {n} trades: no price history for those dates.", { n: excFailed.size }));
  saveSoon(200);
  draw();
  drawPriceLines(); // the open trade's chart was drawn before its MAE and MFE were known
}

// ---------- import ----------
async function importFile(file) {
  if (!file) return;
  msg(loc("Reading {file}…", { file: esc(file.name) }));
  try {
    const rows0 = await readRowsFile(file);
    // IBKR writes times in the account's time zone (Settings); the others in the exchange's or UTC.
    const res = readFills(rows0, /^ibkr/.test(detectBroker(rows0) || "") ? { tz: doc.settings.ibkrTz || "America/New_York" } : {});
    const imp = `i${Date.now().toString(36)}`;
    const before = matchTrades(doc.fills).length;
    const m = mergeFills(doc.fills, res.fills.map((f) => ({ ...f, imp })));
    doc.fills = m.fills;
    doc.imports = [...(doc.imports || []), { id: imp, name: file.name, broker: res.broker, added: m.added, at: new Date().toISOString() }];
    await save();
    draw();
    if (await loadFx()) draw();
    const made = trades.length - before;
    const fo = res.fills.filter((f) => f.kind).length;
    const notes = [
      m.dupes ? loc("{n} were already in the journal.", { n: m.dupes }) : "",
      summarise(res.skipped),
      res.broker === "ibkr" ? loc("Times were read as {tz} time (Settings, if your account uses another zone).", { tz: doc.settings.ibkrTz }) : "",
      res.broker === "zerodha" && doc.settings.indiaCharges !== false ? loc("Charges aren't in the tradebook, so estimated ones were added (Settings).") : "",
      fo ? loc("{n} futures and options fills count in the stats, without a chart.", { n: fo }) : "",
    ].filter(Boolean).join(" ");
    msg(m.added
      ? `${loc("Added {fills} from {broker}, making {trades}.", { fills: m.added === 1 ? loc("1 fill") : loc("{n} fills", { n: m.added }), broker: esc(BROKERS[res.broker]), trades: made === 1 ? loc("1 new trade") : loc("{n} new trades", { n: made }) })} ${esc(notes)}`
      // Nothing new: rows that couldn't be read are reported, so "everything" isn't claimed.
      : res.skipped.length ? esc(notes)
        : loc("Everything in {file} is already in the journal.", { file: esc(file.name) }), m.added ? "ok" : "info");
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
  const head = ["Opened", "Closed", "Symbol", "Side", "Quantity", "Entry", "Exit", "Currency", "Fees", "Estimated charges", "Net", "R", "Stop", "MAE", "MFE", "Setup", "Mistakes", "Note"];
  const lines = order.map((x) => {
    const t = x.trade;
    return [new Date(t.entryTime * 1000).toISOString(), t.exitTime ? new Date(t.exitTime * 1000).toISOString() : "", t.sym, t.side > 0 ? "Long" : "Short", t.qty, t.avgEntry, t.avgExit ?? "", t.cur, t.fees.toFixed(2), t.estCharges ? t.estCharges.toFixed(2) : "", t.net.toFixed(2), x.r == null ? "" : x.r.toFixed(3), x.meta.stop ?? "", x.meta.exc?.mae ?? "", x.meta.exc?.mfe ?? "", x.meta.setup || "", (x.meta.mistakes || []).join("; "), x.meta.note || ""].map(q).join(",");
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
const CURS = ["USD", "INR", "GBP", "EUR", "JPY", "HKD"];
function drawImports() {
  const list = (doc.imports || []).slice(-12).reverse();
  $("#sImports").innerHTML = list.length ? `<span class="jn-label">${loc("Imports")}</span><ul>${list.map((x) => `<li><span>${esc(x.name)} <span class="muted">· ${esc(BROKERS[x.broker] || x.broker)} · ${loc("{n} fills", { n: x.added })} · ${esc(String(x.at).slice(0, 10))}</span></span><span class="spacer"></span>${x.id && doc.fills.some((f) => f.imp === x.id) ? `<button type="button" data-imp="${esc(x.id)}" title="${loc("Take out the fills this import added")}">${loc("Remove")}</button>` : ""}</li>`).join("")}</ul>` : "";
}
$("#settingsBtn").onclick = () => {
  const s = doc.settings;
  $("#sStop").value = s.defaultStopPct;
  $("#sSetups").value = (s.setups || []).join("\n");
  $("#sMistakes").value = (s.mistakes || []).join("\n");
  $("#sTz").innerHTML = [...new Set([s.ibkrTz || "America/New_York", ...TZS])].map((z) => `<option ${z === s.ibkrTz ? "selected" : ""}>${esc(z)}</option>`).join("");
  const curs = [...new Set([...trades.map((t) => t.cur), ...CURS])];
  $("#sBase").innerHTML = `<option value="">${loc("Automatic ({currency})", { currency: esc(baseCur() && !s.base ? baseCur() : loc("most used")) })}</option>${curs.map((c) => `<option ${c === s.base ? "selected" : ""}>${esc(c)}</option>`).join("")}`;
  $("#sCharges").checked = s.indiaCharges !== false;
  drawImports();
  $("#sClear").textContent = DEMO ? loc("Reset the demo") : loc("Delete all trades");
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
    ibkrTz: $("#sTz").value || doc.settings.ibkrTz,
    base: $("#sBase").value,
    indiaCharges: $("#sCharges").checked,
  };
  await save();
  draw();
  if (await loadFx()) draw();
});
$("#sImports").onclick = async (e) => {
  const b = e.target.closest("button[data-imp]");
  if (!b) return;
  const imp = doc.imports.find((x) => x.id === b.dataset.imp);
  const n = doc.fills.filter((f) => f.imp === imp.id).length;
  $("#setDlg").close();
  if (!(await ask(loc("Take out the {fills} added from {file}? Tags and notes stay, and come back if you import the file again.", { fills: n === 1 ? loc("1 fill") : loc("{n} fills", { n }), file: imp.name }), { ok: loc("Remove"), danger: true }))) return;
  doc.fills = doc.fills.filter((f) => f.imp !== imp.id);
  doc.imports = doc.imports.filter((x) => x.id !== imp.id);
  await save();
  msg(loc("Removed {file}.", { file: esc(imp.name) }), "ok");
  draw();
};
$("#sClear").onclick = async () => {
  $("#setDlg").close();
  if (DEMO) {
    await source.reset();
    doc = await source.load();
    doc.days ||= {};
    return draw();
  }
  if (!(await ask(loc("Delete all {n} trades, with their tags and notes? This can't be undone.", { n: trades.length }), { ok: loc("Delete"), danger: true }))) return;
  doc = { ...doc, fills: [], meta: {}, imports: [], days: {} };
  await save();
  msg("");
  draw();
};

// ---------- the picked trade: chart, replay, tags ----------
let cur = -1, tChart = null, tSeries = null, tMarkers = null, tLines = [], view = null, playTimer = null, loadedId = null;
const shift = (t, tz) => t + localTime(tz, t * 1000).offset; // the chart shows the exchange's own clock

// Picks a trade: highlights its row and fills the panel. `reveal` scrolls the panel into view.
function select(id, reveal = false) {
  const i = order.findIndex((x) => x.trade.id === id);
  $("#detail").hidden = i < 0;
  if (i < 0) return;
  if (selId !== id) flush();
  selId = id;
  cur = i;
  $("#trades").querySelectorAll("tr.sel").forEach((tr) => tr.classList.remove("sel"));
  const row = $("#trades").querySelector(`tr[data-i="${i}"]`);
  if (row) {
    row.classList.add("sel");
    const box = $(".jn-scroll"), top = row.offsetTop - box.querySelector("thead").offsetHeight;
    if (top < box.scrollTop || row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 3;
  }
  if (ui.perf === "excursion") $("#pExcursion").querySelectorAll("circle").forEach((c) => c.setAttribute("r", c.dataset.id === id ? 7 : 5));
  const x = order[i], t = x.trade;
  const name = source.name(t.sym);
  const pnl = t.open && !t.exits.length ? "" : `<span class="pnl ${cls(t.net)}">${money(t.net, t.cur)}</span>`;
  $("#dTitle").innerHTML = `<b>${esc(label(t.sym))}</b><span class="jn-side big ${t.side > 0 ? "long" : "short"}">${(t.side > 0 ? loc("Long") : loc("Short")).toUpperCase()}</span>${pnl}<span class="muted">${esc(name || market(t.sym))} · ${when(t.entryTime, t.sym, !t.dateOnly)}${t.exitTime ? ` → ${when(t.exitTime, t.sym, !t.dateOnly)}` : " · still open"}</span>`;
  $("#dPrev").disabled = i === 0;
  $("#dNext").disabled = i === order.length - 1;
  const a = $("#dOpenChart");
  a.hidden = DEMO || isDerivative(t.sym);
  a.href = `/chart?symbol=${encodeURIComponent(t.sym)}&tf=${chartTf(t)}&replay=${t.entryTime}`;
  drawSide();
  if (loadedId !== id) {
    loadedId = id;
    loadTradeChart(x, candlePlan(t, NOW()));
  }
  if (reveal) $("#detail").scrollIntoView({ behavior: "smooth", block: "start" });
}
const move = (d) => cur >= 0 && order[cur + d] && select(order[cur + d].trade.id);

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
  const mv = t.exitTime ? t.side * (t.avgExit - t.avgEntry) : null;
  // How much of the best price the trade saw it kept: only meaningful for a trade that made money.
  const captured = e && e.mfe > 0 && mv > 0 ? Math.min(1, mv / e.mfe) : null;
  const cell = (k, v, c = "", wide = false) => `<div class="${wide ? "wide" : ""}"><span>${k}</span><b class="${c}">${v}</b></div>`;
  $("#dNums").innerHTML = [
    cell("R", `${fmtR(x.r)}${risk?.from === "default" ? ` <small>${loc("{pct}% stop", { pct: doc.settings.defaultStopPct })}</small>` : ""}`, cls(x.r)),
    cell(loc("Net"), t.open && !t.exits.length ? "—" : money(t.net, t.cur), cls(t.net)),
    cell(loc("Entry"), `${fmtPx(t.avgEntry)} <small>× ${qtyText(t.qty)}</small>`),
    cell(loc("Exit"), t.open ? `<small>${loc("open, {n} left", { n: qtyText(t.openQty) })}</small>` : fmtPx(t.avgExit)),
    cell("MAE", e ? `<span class="down">${excText(x, "mae")}</span>` : "—"),
    cell("MFE", e ? `<span class="up">${excText(x, "mfe")}</span>` : "—"),
    cell("1R", risk ? money(risk.risk, t.cur, false) : "—"),
    cell(loc("Held"), held(t)),
    cell(t.estCharges ? loc("Fees + charges") : loc("Fees"), `${money(t.fees, t.cur, false)}${t.estCharges ? ` <small>${loc("est.")}</small>` : ""}`),
    cell(loc("Captured"), captured == null ? "—" : `${Math.round(captured * 100)}% <small>${loc("of best")}</small>`),
  ].join("") + (e?.approx ? `<p class="jn-small-note">≈ ${t.dateOnly ? loc("The file has dates only, so MAE and MFE include each whole bar.") : loc("Only {tf} bars are kept for these dates, so MAE and MFE include each whole bar.", { tf: e.tf })}</p>` : "")
    + (t.src === "zerodha" && doc.settings.indiaCharges === false ? `<p class="jn-small-note">${loc("Before charges: the Zerodha tradebook doesn't include them.")}</p>` : "");
  $("#dStop").value = m.stop ?? "";
  $("#dStop").placeholder = risk?.from === "default" ? loc("{price} (default)", { price: fmtPx(t.avgEntry - t.side * risk.perUnit) }) : loc("none");
  const setups = [...new Set([...(doc.settings.setups || []), ...(m.setup ? [m.setup] : [])])];
  $("#dSetups").innerHTML = setups.map((s) => `<button class="chip ${m.setup === s ? "active" : ""}" data-s="${esc(s)}">${esc(s)}</button>`).join("") + `<button class="chip jn-add" data-add="setup" title="${loc("A new setup")}">+</button>`;
  const mis = [...new Set([...(doc.settings.mistakes || []), ...(m.mistakes || [])])];
  $("#dMistakes").innerHTML = mis.map((s) => `<button class="chip jn-mis ${m.mistakes?.includes(s) ? "active" : ""}" data-m="${esc(s)}">${esc(s)}</button>`).join("") + `<button class="chip jn-add" data-add="mistake" title="${loc("A new mistake tag")}">+</button>`;
  if (document.activeElement !== $("#dNote")) $("#dNote").value = m.note || "";
  const fills = [...t.entries.map((f) => ({ ...f, in: true })), ...t.exits.map((f) => ({ ...f, in: false }))].sort((a, b) => a.t - b.t);
  $("#dFills").innerHTML = `<div class="jn-fills">${fills.map((f) => `<div><span>${when(f.t, t.sym, !t.dateOnly)}</span><span>${(f.in ? t.side : -t.side) > 0 ? loc("Buy") : loc("Sell")} ${qtyText(f.qty)} @ ${fmtPx(f.price)}</span></div>`).join("")}</div>`;
  $(".jn-fillbox summary").textContent = `${loc("Fills")} · ${fills.length}`;
}

function edited() {
  const x = order[cur];
  x.meta = metaOf(x.trade.id);
  x.r = rOf(x.trade, x.meta, doc.settings);
  drawSide();
  drawPriceLines();
  saveSoon();
  refreshSoon();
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
  input.placeholder = kind === "setup" ? loc("New setup") : loc("New mistake");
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
$("#dPrev").onclick = () => move(-1);
$("#dNext").onclick = () => move(1);
document.addEventListener("keydown", (e) => {
  if ($("#content").hidden || $("#setDlg").open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "k") move(-1);
  else if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "j") move(1);
  else if (e.key === ",") step(-1);
  else if (e.key === ".") step(1);
  else if (e.key === " ") togglePlay();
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
  if (!LW) return (el.innerHTML = `<p class="jn-chartmsg">${loc("The chart library didn't load. An ad blocker is the usual cause.")}</p>`);
  if (!tChart) {
    tChart = LW.createChart(el, { autoSize: true, ...chartTheme(), crosshair: { ...crosshairTheme(), mode: LW.CrosshairMode.Normal }, timeScale: { borderColor: css("--chart-border"), timeVisible: plan.sec < 86400, secondsVisible: false, rightOffset: 6 } });
    tSeries = tChart.addSeries(LW.CandlestickSeries, { upColor: css("--candle-up"), downColor: css("--candle-down"), borderVisible: false, wickUpColor: css("--wick-up"), wickDownColor: css("--wick-down"), priceLineVisible: false, lastValueVisible: false });
    tMarkers = LW.createSeriesMarkers(tSeries, []);
  }
  el.querySelector(".jn-chartmsg")?.remove();
  tSeries.setData([]);
  tMarkers.setMarkers([]);
  tLines.forEach((l) => tSeries.removePriceLine(l));
  tLines = [];
  if (isDerivative(t.sym)) return el.insertAdjacentHTML("beforeend", `<p class="jn-chartmsg">${loc("OpenWick has no price history for futures and options contracts, so this trade has no chart. Its numbers, tags and stats work as usual.")}</p>`);
  const token = {};
  loadTradeChart.token = token;
  let res;
  try {
    res = await candlesFor(t.sym, plan.tf, plan.limit);
  } catch (e) {
    if (loadTradeChart.token === token) el.insertAdjacentHTML("beforeend", `<p class="jn-chartmsg">${esc(e.message)}</p>`);
    return;
  }
  if (loadTradeChart.token !== token) return;
  const all = res.candles;
  const entryIdx = all.findLastIndex((b) => b.time <= t.entryTime);
  if (entryIdx < 0) return el.insertAdjacentHTML("beforeend", `<p class="jn-chartmsg">${loc("The price history for {symbol} on {tf} bars doesn't go back to this trade.", { symbol: esc(label(t.sym)), tf: plan.tf })}</p>`);
  const exitIdx = t.exitTime ? Math.max(entryIdx, all.findLastIndex((b) => b.time <= t.exitTime)) : all.length - 1;
  const from = Math.max(0, entryIdx - 60), to = Math.min(all.length - 1, exitIdx + 25);
  const bars = all.slice(from, to + 1);
  // London prices: the chart is in pence while the broker writes pounds.
  const ratio = bars[entryIdx - from].close / t.avgEntry;
  const unit = ratio > 50 && ratio < 200 ? 100 : 1;
  const data = bars.map((b) => ({ time: shift(b.time, tz), open: b.open, high: b.high, low: b.low, close: b.close }));
  const at = (time) => data[Math.max(0, bars.findLastIndex((b) => b.time <= time))]?.time;
  const markers = [];
  // Labels sit outside the candles, on the side the price went: an exit below the entry goes under
  // its bar, one above it over its bar. Always putting a long's Sell above the bar made a losing
  // trade read as bought low, sold high. Each arrow points at its bar.
  const fill = (f, below) => ({ time: at(f.t), position: below ? "belowBar" : "aboveBar", shape: below ? "arrowUp" : "arrowDown" });
  for (const f of t.entries) markers.push({ ...fill(f, t.side > 0), color: css("--accent"), text: `${t.side > 0 ? loc("Buy") : loc("Short")} ${qtyText(f.qty)}` });
  for (const f of t.exits) markers.push({ ...fill(f, f.price < t.avgEntry), color: t.net >= 0 ? css("--up") : css("--down"), text: `${t.side > 0 ? loc("Sell") : loc("Cover")} ${qtyText(f.qty)}` });
  markers.sort((a, b) => a.time - b.time);
  // Fills a few bars apart (adding to a position, scaling out) would print their labels on top of
  // each other: the first one carries the total and the rest are bare arrows.
  const near = Math.max(3, Math.round(data.length / 20)), idx = (time) => data.findIndex((d) => d.time === time);
  let lead = null;
  for (const mk of markers) {
    const [word, q] = mk.text.split(" ");
    if (lead && lead.word === word && idx(mk.time) - lead.i <= near) {
      lead.qty += Number(q.replace(/,/g, ""));
      lead.mk.text = `${word} ${qtyText(lead.qty)}`;
      mk.text = "";
    } else lead = { mk, word, i: idx(mk.time), qty: Number(q.replace(/,/g, "")) };
  }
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
  line(t.avgEntry, loc("Entry"), css("--accent"));
  const risk = riskOf(t, m, doc.settings);
  if (risk) line(t.avgEntry - t.side * risk.perUnit, m.stop ? loc("Stop") : loc("{pct}% stop", { pct: doc.settings.defaultStopPct }), css("--down"), m.stop ? LW.LineStyle.Dashed : LW.LineStyle.Dotted);
  if (done) {
    if (t.avgExit != null && !t.open) line(t.avgExit, loc("Exit"), t.net >= 0 ? css("--up") : css("--down"));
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
  tMarkers.setMarkers(view.markers.filter((mk) => mk.time <= last.time));
  drawPriceLines();
  const t = view.x.trade;
  const i = view.shown - 1;
  let info = "";
  if (view.shown >= view.n) info = loc("{tf} bars · whole trade · press space to replay", { tf: view.plan.tf });
  else if (i < view.entryAt) info = view.entryAt - i === 1 ? loc("1 bar to entry") : loc("{n} bars to entry", { n: view.entryAt - i });
  else if (i <= view.exitAt || t.open) {
    const close = last.close / view.unit;
    const risk = riskOf(t, metaOf(t.id), doc.settings);
    const open = t.side * (close - t.avgEntry);
    info = loc("bar {n} in trade · open {result}", { n: `${i - view.entryAt + 1}${t.open ? "" : `/${view.exitAt - view.entryAt + 1}`}`, result: risk ? fmtR(open / risk.perUnit) : `${((open / t.avgEntry) * 100).toFixed(2)}%` });
  } else info = i - view.exitAt === 1 ? loc("1 bar after exit") : loc("{n} bars after exit", { n: i - view.exitAt });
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
  $(".jn-play").innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" /></svg>`;
}
function togglePlay() {
  if (!view) return;
  if (playTimer) return stopPlay();
  if (view.shown >= view.n) replayStart();
  $(".jn-play").classList.add("on");
  $(".jn-play").innerHTML = `<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>`;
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
  tSeries?.applyOptions({ upColor: css("--candle-up"), downColor: css("--candle-down"), wickUpColor: css("--wick-up"), wickDownColor: css("--wick-down") });
  if (view) showUpTo(view.shown);
  if (curveChart && ui.perf === "equity") drawCurve();
};

// /journal?trade=<id> picks one trade (from the chart's trade markers); otherwise the newest.
selId = new URLSearchParams(location.search).get("trade");
draw();
if (doc.fills.length) saved(false);
if (await loadFx()) draw();
fillExcursions();

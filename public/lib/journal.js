// Trade journal: broker files -> fills -> complete trades, with R, MAE/MFE and stats.
// No DOM use, so the same code runs in the app, the website demo and the Node tests.
//
//   rows (from a CSV or .xlsx)  --readFills-->  fills  --matchTrades-->  trades  --tradeStats-->  stats
//
// A fill is one execution: { sym, t (unix seconds), side (+1 buy / -1 sell), qty, price, fee, cur,
// src (broker), id (the broker's trade id, when it has one), dateOnly (no time of day in the file) }.
// A trade runs from flat to flat: it opens with the first fill, scales in and out, and closes when the
// position is back to zero. A fill that goes through zero closes one trade and opens the next.

import { fromExchangeTicker } from "../js/watchlist-io.js";
import { EXCHANGES, exchangeOf, localTime } from "./markets.js";

export const BROKERS = { zerodha: "Zerodha", ibkr: "Interactive Brokers", generic: "CSV" };
export const DEFAULT_SETTINGS = {
  defaultStopPct: 2, // trades without a stop count 1R as this far from the entry
  ibkrTz: "America/New_York", // the time zone IBKR writes times in: your account's, New York by default
  setups: ["Breakout", "Pullback", "Reversal", "Gap and go", "Range"],
  mistakes: ["Moved stop", "FOMO entry", "Early exit", "Oversized", "No plan", "Revenge trade", "Chased"],
};
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[₹$£€¥,\s]|HK\$/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const bad = (m) => new Error(m);

// ---------- time ----------
// The exchange's time zone for a symbol; crypto, forex and unknown markets use UTC.
export const tzOf = (sym) => EXCHANGES[exchangeOf(sym)]?.tz || "UTC";

// A wall-clock time in a time zone -> unix seconds.
export function zonedToUnix(y, mo, d, h = 0, mi = 0, s = 0, tz = "UTC") {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s) / 1000;
  if (tz === "UTC") return guess;
  const off = localTime(tz, guess * 1000).offset;
  let t = guess - off;
  const off2 = localTime(tz, t * 1000).offset;
  if (off2 !== off) t = guess - off2;
  return t;
}

// Which way round a file writes 03/04/2025: day first unless a date shows otherwise.
export function slashOrder(texts, tz = "UTC") {
  for (const s of texts) {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(String(s).trim());
    if (!m) continue;
    if (+m[1] > 12) return "dmy";
    if (+m[2] > 12) return "mdy";
  }
  return tz.startsWith("America/") ? "mdy" : "dmy";
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
// "2025-03-14 09:20:11", "2025-03-14T09:20:11+05:30", "2025-03-14, 09:35:12" (IBKR statement),
// "20250314;093512" (IBKR Flex), "14/03/2025 09:20", "14-Mar-2025", a unix time or an Excel date
// number -> { t, dateOnly }. A time without a zone is read in `tz`.
export function parseWhen(raw, tz = "UTC", order = "dmy") {
  let s = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (!s) return null;
  if (/^\d{9,13}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    return { t: Math.round(n > 1e11 ? n / 1000 : n), dateOnly: false };
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    // An Excel serial date (days since 1899-12-30), as .xlsx files store them.
    const n = Number(s), days = Math.floor(n), secs = Math.round((n - days) * 86400);
    const d = new Date(Date.UTC(1899, 11, 30) + days * 864e5);
    return { t: zonedToUnix(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0, secs, tz), dateOnly: secs === 0 };
  }
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) && /\d{4}-\d{2}-\d{2}[T ]\d/.test(s)) {
    const ms = Date.parse(s.replace(" ", "T"));
    if (Number.isFinite(ms)) return { t: Math.round(ms / 1000), dateOnly: false };
  }
  s = s.replace(/^(\d{8});(\d{4,6})$/, (_, d, t) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)} ${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6) || "00"}`);
  s = s.replace(/^(\d{4})(\d{2})(\d{2})(?=$|[ T;])/, "$1-$2-$3").replace(/[;,]\s*/, " ").replace("T", " ");
  let y, mo, d, rest;
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/.exec(s);
  if (m) [, y, mo, d, rest] = m;
  else if ((m = /^(\d{1,2})[-/. ]([A-Za-z]{3})[a-z]*[-/. ,]+(\d{2,4})(.*)$/.exec(s))) {
    [, d, mo, y, rest] = m;
    mo = MONTHS[mo.toLowerCase()];
  } else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(.*)$/.exec(s))) {
    [, d, mo, y, rest] = m;
    if (order === "mdy") [d, mo] = [mo, d];
  } else return null;
  y = +y < 100 ? 2000 + +y : +y;
  mo = +mo;
  d = +d;
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  const tm = /(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([AaPp][Mm])?/.exec(rest || "");
  if (!tm) return { t: zonedToUnix(y, mo, d, 0, 0, 0, tz), dateOnly: true };
  let h = +tm[1];
  if (tm[4]) h = (h % 12) + (/p/i.test(tm[4]) ? 12 : 0);
  return { t: zonedToUnix(y, mo, d, h, +tm[2], +(tm[3] || 0), tz), dateOnly: false };
}

// ---------- symbols ----------
const IB_US = ["NASDAQ", "NYSE", "ARCA", "AMEX", "BATS", "ISLAND", "NMS", "NYSENAT", "PINK", "IEX", "BEX", "CBOE", "SMART"];
const IB_SUFFIX = { LSE: "L", LSEETF: "L", IBIS: "DE", IBIS2: "DE", XETRA: "DE", FWB: "DE", FWB2: "DE", GETTEX: "DE", TGATE: "DE", TSEJ: "T", SEHK: "HK", NSE: "NS" };
const CUR_SUFFIX = { USD: null, GBP: "L", GBX: "L", EUR: "DE", JPY: "T", HKD: "HK", INR: "NS" };
const CRYPTO_EX = ["BINANCE", "COINBASE", "KRAKEN", "BYBIT", "BLOFIN"];

function stockId(code, suffix) {
  const c = String(code).trim().toUpperCase().replace(/\s+/g, "-");
  if (!c) return null;
  if (!suffix) return `US:${c.replace(/\./g, "-")}`;
  return `YAHOO:${suffix === "HK" && /^\d+$/.test(c) ? c.padStart(4, "0") : c}.${suffix}`;
}

// One symbol as a file writes it -> the app's symbol id, or null for a market OpenWick doesn't chart.
//   NASDAQ:AAPL, LSE:SHEL, SHEL.L, 7203.T, BINANCE:BTCUSDT, plain RELIANCE (NSE), AAPL with currency USD…
export function symbolId(raw, { exchange = "", currency = "" } = {}) {
  let t = String(raw ?? "").trim().toUpperCase().replace(/-(EQ|BE|BZ|SM|ST)$/, "");
  if (!t) return null;
  if (/^(US|YAHOO|FX):/.test(t)) return t;
  if (/^[A-Z0-9&\-]+\.(NS|BO|L|T|DE|HK)$/.test(t)) {
    const [c, suf] = t.split(/\.(?=[A-Z]+$)/);
    return stockId(c, suf);
  }
  if (t.includes(":")) return fromExchangeTicker(t);
  const ex = String(exchange).trim().toUpperCase();
  if (CRYPTO_EX.includes(ex)) return `${ex}:${t.replace(/[-/]/g, "")}`;
  if (ex) {
    if (IB_US.includes(ex)) return stockId(t, null);
    if (IB_SUFFIX[ex]) return stockId(t, IB_SUFFIX[ex]);
    if (ex === "BSE") return stockId(t, "BO");
    const via = fromExchangeTicker(`${ex}:${t}`);
    if (via) return via;
  }
  if (/^[A-Z0-9]{2,10}[-/]?(USDT|USDC|FDUSD)$/.test(t)) return `BINANCE:${t.replace(/[-/]/g, "")}`;
  const cur = String(currency).trim().toUpperCase();
  if (cur in CUR_SUFFIX) return stockId(t, CUR_SUFFIX[cur]);
  return fromExchangeTicker(t); // a plain symbol is an NSE share, as on the portfolio page
}

// ---------- reading broker files ----------
function headerAt(rows, test) {
  for (let i = 0; i < Math.min(rows.length, 40); i++) if (test(rows[i].map(norm))) return i;
  return -1;
}
const colOf = (h, ...names) => {
  for (const n of names) {
    const i = h.indexOf(n);
    if (i >= 0) return i;
  }
  return -1;
};
const sideOf = (v) => {
  const s = norm(v);
  if (/^(b|buy|bot|bought|long|buytoopen|buytocover|cover)/.test(s)) return 1;
  if (/^(s|sell|sld|sold|short|selltoclose|sellshort)/.test(s)) return -1;
  return 0;
};

// Which broker wrote these rows: "zerodha", "ibkr", "ibkr-statement", "generic" or null.
export function detectBroker(rows) {
  if (rows.some((r) => r[0] === "Trades" && r[1] === "Header")) return "ibkr-statement";
  const i = headerAt(rows, (h) => h.includes("symbol") || h.includes("instrument") || h.includes("ticker"));
  if (i < 0) return null;
  const h = rows[i].map(norm);
  if (h.includes("tradeprice") && (h.includes("buysell") || h.includes("quantity")) && (h.includes("ibcommission") || h.includes("currencyprimary") || h.includes("assetclass"))) return "ibkr";
  if (h.includes("tradetype") && (h.includes("orderexecutiontime") || h.includes("tradedate")) && h.includes("tradeid")) return "zerodha";
  return "generic";
}

// rows -> { broker, fills, skipped: [reason, …] }. `opts.tz` overrides the file's time zone.
export function readFills(rows, opts = {}) {
  const broker = detectBroker(rows);
  if (!broker) throw bad("Couldn't find a header row with a Symbol column. See the formats listed next to the import button.");
  const out = broker === "ibkr-statement" ? ibStatement(rows, opts) : broker === "ibkr" ? ibFlex(rows, opts) : broker === "zerodha" ? zerodha(rows, opts) : generic(rows, opts);
  if (!out.fills.length) throw bad(`No trades found in this ${BROKERS[broker.replace("-statement", "")]} file.${out.skipped.length ? ` ${summarise(out.skipped)}` : ""}`);
  return { broker: broker.replace("-statement", ""), ...out };
}

// "3 options rows and 1 forex conversion were left out."
export function summarise(skipped) {
  const n = {};
  for (const s of skipped) n[s] = (n[s] || 0) + 1;
  const parts = Object.entries(n).map(([k, v]) => `${v} ${k}`);
  return parts.length ? `Left out: ${parts.join(", ")}.` : "";
}

// Zerodha Console → Reports → Tradebook (CSV or .xlsx). Times are Indian time.
function zerodha(rows, { tz } = {}) {
  const i = headerAt(rows, (h) => h.includes("tradetype"));
  const h = rows[i].map(norm);
  const c = {
    sym: colOf(h, "symbol", "tradingsymbol"), ex: colOf(h, "exchange"), seg: colOf(h, "segment"), side: colOf(h, "tradetype"),
    qty: colOf(h, "quantity"), px: colOf(h, "price"), date: colOf(h, "tradedate"), time: colOf(h, "orderexecutiontime"), id: colOf(h, "tradeid"),
  };
  const fills = [], skipped = [];
  for (const r of rows.slice(i + 1)) {
    if (!r[c.sym]) continue;
    if (c.seg >= 0 && r[c.seg] && !/^eq$/i.test(String(r[c.seg]).trim())) { skipped.push("futures and options rows"); continue; }
    const ex = String(r[c.ex] || "NSE").trim().toUpperCase();
    const sym = symbolId(String(r[c.sym]).trim(), { exchange: ex === "BSE" ? "BSE" : "NSE" });
    const when = parseWhen((c.time >= 0 && r[c.time]) || r[c.date], tz || "Asia/Kolkata", "dmy");
    const qty = Math.abs(num(r[c.qty])), price = num(r[c.px]), side = sideOf(r[c.side]);
    if (!sym || !when || !(qty > 0) || !(price > 0) || !side) { skipped.push("unreadable rows"); continue; }
    fills.push({ sym, t: when.t, dateOnly: when.dateOnly, side, qty, price, fee: 0, cur: "INR", src: "zerodha", id: r[c.id] ? String(r[c.id]).trim() : undefined });
  }
  return { fills, skipped };
}

function ibSymbol(code, asset, exchange, currency) {
  const a = norm(asset);
  if (/crypto/.test(a)) return `BINANCE:${String(code).toUpperCase().replace(/[.\-/ ]?USD$/, "")}USDT`;
  if (a && !/^(stk|stocks?|etf|etfs)$/.test(a)) return null;
  return symbolId(String(code).trim(), { exchange, currency });
}
const ibSkip = (asset) => {
  const a = norm(asset);
  return /^(cash|forex)/.test(a) ? "forex conversions" : /opt|option/.test(a) ? "options rows" : /fut|future/.test(a) ? "futures rows" : "rows in other asset classes";
};

// Interactive Brokers Flex Query (Trades section as CSV). IBKR writes times in your account's time
// zone, New York unless you changed it.
function ibFlex(rows, { tz } = {}) {
  const i = headerAt(rows, (h) => h.includes("tradeprice"));
  const h = rows[i].map(norm);
  const c = {
    sym: colOf(h, "symbol"), asset: colOf(h, "assetclass"), cur: colOf(h, "currencyprimary", "currency"), ex: colOf(h, "listingexchange", "exchange"),
    when: colOf(h, "datetime", "date/time"), date: colOf(h, "tradedate"), time: colOf(h, "tradetime"), qty: colOf(h, "quantity"),
    px: colOf(h, "tradeprice"), side: colOf(h, "buysell"), fee: colOf(h, "ibcommission", "commission"), id: colOf(h, "tradeid", "transactionid"),
    level: colOf(h, "levelofdetail"),
  };
  const fills = [], skipped = [];
  const zone = tz || "America/New_York";
  for (const r of rows.slice(i + 1)) {
    if (!r[c.sym] || norm(r[c.sym]) === "symbol") continue;
    if (c.level >= 0 && r[c.level] && !/execution/i.test(r[c.level])) continue; // order summaries repeat the executions
    const sym = ibSymbol(r[c.sym], c.asset >= 0 ? r[c.asset] : "STK", r[c.ex], r[c.cur]);
    if (!sym) { skipped.push(ibSkip(r[c.asset])); continue; }
    const when = parseWhen(c.when >= 0 && r[c.when] ? r[c.when] : `${r[c.date] || ""} ${c.time >= 0 ? r[c.time] || "" : ""}`, zone, "mdy");
    const q = num(r[c.qty]), price = num(r[c.px]);
    const side = c.side >= 0 && sideOf(r[c.side]) ? sideOf(r[c.side]) : Math.sign(q);
    if (!when || !q || !(price > 0) || !side) { skipped.push("unreadable rows"); continue; }
    fills.push({ sym, t: when.t, dateOnly: when.dateOnly, side, qty: Math.abs(q), price, fee: Math.abs(num(r[c.fee]) || 0), cur: String(r[c.cur] || "USD").toUpperCase(), src: "ibkr", id: c.id >= 0 && r[c.id] ? String(r[c.id]) : undefined });
  }
  return { fills, skipped };
}

// Interactive Brokers Activity Statement (CSV): many sections in one file; trades are the
// "Trades,Data,Order,…" rows under the "Trades,Header,…" row.
function ibStatement(rows, { tz } = {}) {
  const fills = [], skipped = [];
  const zone = tz || "America/New_York";
  let h = null;
  for (const r of rows) {
    if (r[0] !== "Trades") continue;
    if (r[1] === "Header") { h = r.map(norm); continue; }
    if (!h || r[1] !== "Data") continue;
    const at = (...n) => r[colOf(h, ...n)];
    if (norm(at("datadiscriminator")) !== "order") continue; // "Trade" rows repeat the order's executions
    const asset = at("assetcategory");
    const sym = ibSymbol(at("symbol"), asset, at("exchange"), at("currency"));
    if (!sym) { skipped.push(ibSkip(asset)); continue; }
    const when = parseWhen(at("datetime"), zone, "mdy");
    const q = num(at("quantity")), price = num(at("tprice", "tradeprice", "price"));
    if (!when || !q || !(price > 0)) { skipped.push("unreadable rows"); continue; }
    fills.push({ sym, t: when.t, dateOnly: when.dateOnly, side: Math.sign(q), qty: Math.abs(q), price, fee: Math.abs(num(at("commfee", "commission")) || 0), cur: String(at("currency") || "USD").toUpperCase(), src: "ibkr" });
  }
  return { fills, skipped };
}

// Any broker: Date (and Time), Symbol, Side (Buy/Sell; or a signed Quantity), Quantity, Price, and
// optionally Fees, Currency, Exchange, ID. Times are the exchange's local time unless they carry a zone.
function generic(rows, { tz } = {}) {
  const i = headerAt(rows, (h) => h.includes("symbol") || h.includes("instrument") || h.includes("ticker"));
  const h = rows[i].map(norm);
  const c = {
    sym: colOf(h, "symbol", "ticker", "instrument", "tradingsymbol"), side: colOf(h, "side", "action", "buysell", "type", "tradetype", "direction"),
    qty: colOf(h, "quantity", "qty", "shares", "units", "size", "amount"), px: colOf(h, "price", "fillprice", "tradeprice", "avgprice", "executionprice"),
    fee: colOf(h, "fees", "fee", "commission", "commissions", "charges", "brokerage"), cur: colOf(h, "currency", "ccy"), ex: colOf(h, "exchange", "market"),
    when: colOf(h, "datetime", "timestamp", "executiontime", "time", "filledat", "date"), date: colOf(h, "date", "tradedate"), id: colOf(h, "id", "tradeid", "executionid", "orderid"),
  };
  if (c.qty < 0 || c.px < 0) throw bad("This file needs Quantity and Price columns, next to Symbol, Date and Side.");
  if (c.when < 0) throw bad("This file needs a Date (or Date/Time) column.");
  const body = rows.slice(i + 1).filter((r) => r[c.sym]);
  const sepTime = h[c.when] === "time" && c.date >= 0 && c.date !== c.when;
  const whenText = (r) => (sepTime ? `${r[c.date]} ${r[c.when]}` : r[c.when]);
  const order = slashOrder(body.map(whenText), tz || "UTC");
  const fills = [], skipped = [];
  for (const r of body) {
    const sym = symbolId(r[c.sym], { exchange: c.ex >= 0 ? r[c.ex] : "", currency: c.cur >= 0 ? r[c.cur] : "" });
    if (!sym) { skipped.push("symbols on markets OpenWick doesn't chart"); continue; }
    const when = parseWhen(whenText(r), tz || tzOf(sym), order);
    const q = num(r[c.qty]), price = num(r[c.px]);
    const side = c.side >= 0 && sideOf(r[c.side]) ? sideOf(r[c.side]) : Math.sign(q);
    if (!when || !q || !(price > 0) || !side) { skipped.push("unreadable rows"); continue; }
    const cur = (c.cur >= 0 && String(r[c.cur] || "").trim().toUpperCase()) || EXCHANGES[exchangeOf(sym)]?.cur || "USD";
    fills.push({ sym, t: when.t, dateOnly: when.dateOnly, side, qty: Math.abs(q), price, fee: Math.abs(num(r[c.fee]) || 0), cur, src: "generic", id: c.id >= 0 && r[c.id] ? String(r[c.id]).trim() : undefined });
  }
  return { fills, skipped };
}

// ---------- merging an import into what's saved ----------
const fillKey = (f) => (f.id ? `${f.src}|${f.id}` : `${f.sym}|${f.t}|${f.side}|${f.qty}|${f.price}`);
// New fills not already saved. Identical fills without a broker id count as a multiset, so a file
// with two equal executions keeps both, and importing the same file twice adds nothing.
export function mergeFills(saved, incoming) {
  const have = new Map();
  for (const f of saved) have.set(fillKey(f), (have.get(fillKey(f)) || 0) + 1);
  const added = [];
  for (const f of incoming) {
    const k = fillKey(f), n = have.get(k) || 0;
    if (n > 0) have.set(k, n - 1);
    else added.push(f);
  }
  return { fills: [...saved, ...added], added: added.length, dupes: incoming.length - added.length };
}

// ---------- fills -> trades ----------
export function matchTrades(fills) {
  const bySym = new Map();
  fills.forEach((f, k) => {
    if (!bySym.has(f.sym)) bySym.set(f.sym, []);
    bySym.get(f.sym).push({ ...f, k });
  });
  const trades = [];
  for (const [sym, list] of bySym) {
    list.sort((a, b) => a.t - b.t || a.k - b.k);
    let pos = 0, cur = null;
    const open = (f, qty) => {
      cur = { sym, side: f.side, cur: f.cur, entries: [], exits: [], dateOnly: false };
      add(f, qty, "entries");
    };
    const add = (f, qty, kind) => {
      cur[kind].push({ t: f.t, qty, price: f.price, fee: (f.fee || 0) * (qty / f.qty) });
      if (f.dateOnly) cur.dateOnly = true;
    };
    for (const f of list) {
      const signed = f.side * f.qty;
      if (!pos) {
        open(f, f.qty);
        pos = signed;
        continue;
      }
      if (Math.sign(signed) === Math.sign(pos)) {
        add(f, f.qty, "entries");
        pos += signed;
        continue;
      }
      const closing = Math.min(f.qty, Math.abs(pos));
      add(f, closing, "exits");
      pos += f.side * closing;
      if (Math.abs(pos) < 1e-9) {
        pos = 0;
        trades.push(finish(cur));
        cur = null;
        const rest = f.qty - closing;
        if (rest > 1e-9) {
          open(f, rest);
          pos = f.side * rest;
        }
      }
    }
    if (cur) trades.push(finish(cur, true));
  }
  // Stable ids: the same fills always give the same id, so notes and tags stay on their trade.
  const seen = new Map();
  for (const t of trades) {
    const base = `${t.sym}@${t.entryTime}@${t.side > 0 ? "L" : "S"}`;
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    t.id = n ? `${base}#${n}` : base;
  }
  return trades.sort((a, b) => a.entryTime - b.entryTime);
}

const sumQ = (xs) => xs.reduce((a, x) => a + x.qty, 0);
const vwap = (xs) => (sumQ(xs) ? xs.reduce((a, x) => a + x.qty * x.price, 0) / sumQ(xs) : null);
function finish(t, isOpen = false) {
  const inQty = sumQ(t.entries), outQty = sumQ(t.exits);
  const avgEntry = vwap(t.entries), avgExit = vwap(t.exits);
  const fees = [...t.entries, ...t.exits].reduce((a, x) => a + x.fee, 0);
  // Profit on what's been closed so far, against the average entry.
  const gross = outQty ? t.side * (avgExit - avgEntry) * outQty : 0;
  return {
    ...t,
    open: isOpen,
    qty: inQty,
    openQty: isOpen ? inQty - outQty : 0,
    avgEntry,
    avgExit,
    entryTime: t.entries[0].t,
    exitTime: isOpen ? null : t.exits.at(-1).t,
    gross,
    fees,
    net: gross - fees,
  };
}

// ---------- risk and R ----------
// 1R in money: from the stop when you've set one, otherwise the default stop distance (% of entry).
export function riskOf(trade, meta = {}, settings = DEFAULT_SETTINGS) {
  const stop = Number(meta.stop);
  if (stop > 0) {
    const per = trade.side * (trade.avgEntry - stop);
    if (per > 0) return { risk: per * trade.qty, perUnit: per, from: "stop" };
  }
  const pct = Number(settings.defaultStopPct);
  if (!(pct > 0)) return null;
  const per = (trade.avgEntry * pct) / 100;
  return { risk: per * trade.qty, perUnit: per, from: "default" };
}
export function rOf(trade, meta, settings) {
  if (trade.open) return null;
  const r = riskOf(trade, meta, settings);
  return r ? trade.net / r.risk : null;
}

// ---------- MAE / MFE ----------
// How far price went against the trade (MAE) and in its favour (MFE) while it was open, from the bars
// that overlap it. With bars coarser than the trade (a day trade on daily bars) the numbers include
// the whole bar, so they're marked approximate. London prices: Yahoo charts pence while brokers
// write pounds, so the fills are scaled when the bars are about 100 times bigger.
export function excursion(trade, bars, tfSec) {
  const end = trade.exitTime ?? Infinity;
  const inside = bars.filter((b) => b.time <= end && b.time + tfSec > trade.entryTime);
  if (!inside.length) return null;
  const ratio = inside[0].close / trade.avgEntry;
  const unit = ratio > 50 && ratio < 200 ? 100 : 1;
  const entry = trade.avgEntry * unit;
  const hi = Math.max(...inside.map((b) => b.high)), lo = Math.min(...inside.map((b) => b.low));
  const against = trade.side > 0 ? entry - lo : hi - entry;
  const favour = trade.side > 0 ? hi - entry : entry - lo;
  const span = (trade.exitTime ?? inside.at(-1).time + tfSec) - trade.entryTime;
  return {
    mae: Math.max(0, against) / unit,
    mfe: Math.max(0, favour) / unit,
    approx: !!trade.dateOnly || tfSec * 2 > span,
    bars: inside.length,
  };
}

// The finest bars the data sources keep for a trade's dates, and how many to ask for so the chart
// starts a little before the entry. Yahoo keeps 5-minute bars for 60 days and hourly for 730.
export function candlePlan(trade, nowSec = Date.now() / 1000) {
  const age = nowSec - trade.entryTime;
  const span = (trade.exitTime ?? nowSec) - trade.entryTime;
  const ladder = [["5m", 300, 55 * 86400], ["15m", 900, 55 * 86400], ["1h", 3600, 700 * 86400], ["4h", 14400, 700 * 86400], ["1D", 86400, Infinity]];
  let pick = ladder.at(-1);
  if (!trade.dateOnly) for (const l of ladder) if (age < l[2] && span / l[1] <= 300) { pick = l; break; }
  const [tf, sec] = pick;
  const before = 80; // bars of context before the entry, for replay
  return { tf, sec, limit: Math.min(20000, Math.ceil(age / sec) + before + 10) };
}

// ---------- stats ----------
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
// Closed trades -> the headline numbers. `rows` are { trade, r, meta }.
export function tradeStats(rows) {
  const closed = rows.filter((x) => !x.trade.open);
  const wins = closed.filter((x) => x.trade.net > 0), losses = closed.filter((x) => x.trade.net <= 0);
  const rs = closed.map((x) => x.r).filter((r) => r != null);
  const winR = rs.filter((r) => r > 0), lossR = rs.filter((r) => r <= 0);
  const byCur = {};
  for (const x of closed) {
    const c = (byCur[x.trade.cur] ||= { net: 0, won: 0, lost: 0 });
    c.net += x.trade.net;
    if (x.trade.net > 0) c.won += x.trade.net;
    else c.lost -= x.trade.net;
  }
  const grossWinR = winR.reduce((a, b) => a + b, 0), grossLossR = -lossR.reduce((a, b) => a + b, 0);
  return {
    trades: closed.length,
    open: rows.length - closed.length,
    wins: wins.length,
    losses: losses.length,
    winRate: closed.length ? wins.length / closed.length : null,
    expectancy: mean(rs), // average R per trade
    avgWinR: mean(winR),
    avgLossR: mean(lossR),
    totalR: rs.reduce((a, b) => a + b, 0),
    profitFactor: grossLossR > 0 ? grossWinR / grossLossR : grossWinR > 0 ? Infinity : null,
    byCur,
  };
}

// Cumulative R (and money, per currency) after each closed trade, in exit order.
export function equityCurve(rows) {
  const closed = rows.filter((x) => !x.trade.open).sort((a, b) => a.trade.exitTime - b.trade.exitTime);
  let r = 0, peak = 0, maxDd = 0;
  const money = {};
  const points = closed.map((x) => {
    if (x.r != null) r += x.r;
    peak = Math.max(peak, r);
    maxDd = Math.max(maxDd, peak - r);
    money[x.trade.cur] = (money[x.trade.cur] || 0) + x.trade.net;
    return { time: x.trade.exitTime, r, money: { ...money }, id: x.trade.id };
  });
  return { points, maxDrawdownR: maxDd };
}

// Group key for each breakdown. Weekday and hour are the exchange's local time at entry.
export const GROUPS = {
  setup: { label: "Setup", key: (x) => x.meta.setup || "No setup" },
  symbol: { label: "Symbol", key: (x) => x.trade.sym },
  weekday: { label: "Weekday", key: (x) => WEEKDAYS[localTime(tzOf(x.trade.sym), x.trade.entryTime * 1000).day], order: (k) => (WEEKDAYS.indexOf(k) + 6) % 7 },
  hour: {
    label: "Time of day",
    key: (x) => {
      if (x.trade.dateOnly) return null;
      const h = Math.floor(localTime(tzOf(x.trade.sym), x.trade.entryTime * 1000).mins / 60);
      return `${String(h).padStart(2, "0")}:00`;
    },
    order: (k) => Number(k.slice(0, 2)),
  },
  mistake: { label: "Mistake", key: (x) => (x.meta.mistakes?.length ? x.meta.mistakes : ["No mistake"]) },
  side: { label: "Long / short", key: (x) => (x.trade.side > 0 ? "Long" : "Short") },
};
export function breakdown(rows, by) {
  const g = GROUPS[by];
  const groups = new Map();
  for (const x of rows.filter((y) => !y.trade.open)) {
    let k = g.key(x);
    if (k == null) continue;
    for (const key of [].concat(k)) {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(x);
    }
  }
  const out = [...groups].map(([key, xs]) => ({ key, ...tradeStats(xs) }));
  return g.order ? out.sort((a, b) => g.order(a.key) - g.order(b.key)) : out.sort((a, b) => b.trades - a.trades || String(a.key).localeCompare(String(b.key)));
}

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

export const BROKERS = {
  zerodha: "Zerodha", ibkr: "Interactive Brokers", binance: "Binance", bybit: "Bybit", coinbase: "Coinbase", kraken: "Kraken", robinhood: "Robinhood",
  schwab: "Charles Schwab", webull: "Webull", trading212: "Trading 212", groww: "Groww", generic: "CSV",
};
export const DEFAULT_SETTINGS = {
  defaultStopPct: 2, // trades without a stop count 1R as this far from the entry
  indiaCharges: true, // add estimated Indian charges (brokerage, STT, stamp duty, GST…) to Zerodha trades
  ibkrTz: "America/New_York", // the time zone IBKR writes times in: your account's, New York by default
  base: "", // the currency totals are shown in; empty = the one most of your trades are in
  setups: ["Breakout", "Pullback", "Reversal", "Gap and go", "Range"],
  mistakes: ["Moved stop", "FOMO entry", "Early exit", "Oversized", "No plan", "Revenge trade", "Chased"],
};
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const num = (v) => {
  const t = String(v ?? "").trim();
  const n = parseFloat(t.replace(/[₹$£€¥,\s()]|HK\$/g, ""));
  return Number.isFinite(n) ? (/^\(.*\)$/.test(t) ? -n : n) : NaN;
};
const bad = (m) => new Error(m);

// ---------- time ----------
// The exchange's time zone for a symbol; crypto, forex and unknown markets use UTC.
export const tzOf = (sym) => (/^(NFO|BFO):/.test(sym) ? "Asia/Kolkata" : EXCHANGES[exchangeOf(sym)]?.tz || "UTC");
// Futures and options (Zerodha's NFO/BFO rows): counted in the stats, but no price history to chart.
export const isDerivative = (sym) => /^(NFO|BFO):/.test(String(sym));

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
    const order = +m[1] > 12 ? "dmy" : +m[2] > 12 ? "mdy" : null;
    if (order && parseWhen(s, "UTC", order)) return order; // invalid rows must not set the file's date order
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
  s = s.replace(/^(\d{8})[; ](\d{4}(?:\d{2})?)$/, (_, d, t) => `${d} ${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4) || "00"}`);
  s = s.replace(/^(\d{4})(\d{2})(\d{2})(?=$|[ T;])/i, "$1-$2-$3").replace(/[;,]\s*/, " ").replace(/(\d)T(?=\d)/i, "$1 ");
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
  if (y.length === 3 || (y.length === 4 && +y < 100)) return null;
  y = y.length === 2 ? 2000 + +y : +y;
  mo = +mo;
  d = +d;
  // Date.UTC and Date.parse can silently roll an impossible day into the next month.
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate())) return null;
  if (!rest) return { t: zonedToUnix(y, mo, d, 0, 0, 0, tz), dateOnly: true };
  const tm = /^ (\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?\s*([AP]M)?\s*(Z|UTC|GMT|EST|EDT|[+-]\d{2}:?\d{2})?$/i.exec(rest);
  if (!tm) return null;
  let h = +tm[1];
  const mi = +tm[2], sec = +(tm[3] || 0), zone = tm[6]?.toUpperCase();
  if (mi > 59 || sec > 59 || (tm[5] ? h < 1 || h > 12 : h > 23)) return null;
  if (tm[5]) h = (h % 12) + (/p/i.test(tm[5]) ? 12 : 0);
  if (!zone) return { t: zonedToUnix(y, mo, d, h, mi, sec, tz), dateOnly: false };
  // An explicit zone overrides the import default. Never retry a bad offset as local time.
  let offset = { Z: 0, UTC: 0, GMT: 0, EST: -300, EDT: -240 }[zone];
  if (offset == null) {
    const hours = +zone.slice(1, 3), minutes = +zone.slice(-2);
    if (hours > 23 || minutes > 59) return null;
    offset = (hours * 60 + minutes) * (zone[0] === "-" ? -1 : 1);
  }
  const t = Date.UTC(y, mo - 1, d, h, mi, sec) / 1000 - offset * 60;
  return { t: t + Math.round(+(tm[4] || 0)), dateOnly: false };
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
// "Buy", "BOT", "Market buy", "Advanced Trade Sell", "Sell Short", "Buy to Cover" -> +1 / -1; 0 for
// anything else (dividends, deposits, transfers).
const sideOf = (v) => {
  const s = norm(v);
  if (/^(b|bot|bought|long)$/.test(s) || /buy|cover/.test(s)) return 1;
  if (/^(s|sld|sold)$/.test(s) || /sell|short/.test(s)) return -1;
  return 0;
};

// Which broker wrote these rows: "zerodha", "ibkr", "ibkr-statement", one of FILES, "generic" or null.
export function detectBroker(rows) {
  if (rows.some((r) => r[0] === "Trades" && r[1] === "Header")) return "ibkr-statement";
  for (const [id, f] of Object.entries(FILES)) if (headerAt(rows, f.test) >= 0) return id;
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
  const out = broker === "ibkr-statement" ? ibStatement(rows, opts) : broker === "ibkr" ? ibFlex(rows, opts) : broker === "zerodha" ? zerodha(rows, opts)
    : FILES[broker] ? tabular(rows, FILES[broker].test, FILES[broker].row, opts) : generic(rows, opts);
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
    const seg = String(c.seg >= 0 ? r[c.seg] || "EQ" : "EQ").trim().toUpperCase();
    const ex = String(r[c.ex] || "NSE").trim().toUpperCase();
    const code = String(r[c.sym]).trim().toUpperCase();
    let sym, kind;
    if (seg === "EQ") sym = symbolId(code, { exchange: ex === "BSE" ? "BSE" : "NSE" });
    else if (/^(FO|F&O|NFO|BFO)$/.test(seg) || ["NFO", "BFO"].includes(ex)) {
      sym = `${ex === "BFO" ? "BFO" : "NFO"}:${code}`;
      kind = /FUT$/.test(code) ? "fut" : "opt";
    } else { skipped.push("currency and commodity rows"); continue; }
    const when = parseWhen((c.time >= 0 && r[c.time]) || r[c.date], tz || "Asia/Kolkata", "dmy");
    const qty = Math.abs(num(r[c.qty])), price = num(r[c.px]), side = sideOf(r[c.side]);
    if (!sym || !when || !(qty > 0) || !(price > 0) || !side) { skipped.push("unreadable rows"); continue; }
    fills.push({ sym, t: when.t, dateOnly: when.dateOnly, side, qty, price, fee: 0, cur: "INR", src: "zerodha", id: r[c.id] ? String(r[c.id]).trim() : undefined, ...(kind ? { kind } : {}) });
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
  const whenText = (r) => (sepTime ? `${r[c.date] ?? ""} ${r[c.when] ?? ""}` : r[c.when]);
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

// ---------- other brokers' files ----------
// Each reads one row through `at(...column names)` and returns a fill, a reason to leave the row out,
// or nothing (a row that isn't a trade at all). Written from each broker's documented export.
function tabular(rows, test, readRow, opts = {}) {
  const i = headerAt(rows, test);
  const h = rows[i].map(norm);
  const fills = [], skipped = [];
  for (const r of rows.slice(i + 1)) {
    if (!r.some((x) => String(x ?? "").trim())) continue;
    const at = (...n) => { const k = colOf(h, ...n); return k >= 0 ? r[k] : undefined; };
    const f = readRow(at, opts);
    if (!f) continue;
    if (typeof f === "string") { skipped.push(f); continue; }
    if (!f.sym || !f.when || !(f.qty > 0) || !(f.price > 0) || !f.side) { skipped.push("unreadable rows"); continue; }
    fills.push({ sym: f.sym, t: f.when.t, dateOnly: f.when.dateOnly, side: f.side, qty: f.qty, price: f.price, fee: Math.abs(f.fee || 0), cur: f.cur, src: f.src, ...(f.id ? { id: String(f.id).trim() } : {}) });
  }
  return { fills, skipped };
}
const usStock = (code) => {
  const c = String(code || "").trim().toUpperCase();
  if (!c) return null;
  if (/\s/.test(c.trim()) || /\d{6}[CP]\d/.test(c)) return "options rows";
  return `US:${c.replace(/\./g, "-")}`;
};
const QUOTES = ["USDT", "USDC", "FDUSD", "BUSD", "TUSD", "USD", "EUR", "BTC", "ETH", "BNB"];
// Kraken writes pairs three ways: BASE/QUOTE (XRP/USD), run together (XRPUSD), or the older
// four-letter codes (XXBTZUSD, XETHXXBT). Only the older codes carry an extra X or Z to drop,
// and Kraken calls bitcoin XBT and dogecoin XDG.
const KRAKEN_QUOTES = ["USDT", "USDC", "USD", "EUR", "GBP", "JPY", "CAD", "AUD", "CHF", "XBT", "BTC", "ETH"];
const KRAKEN_NAMES = { XBT: "BTC", XDG: "DOGE" };
function krakenPair(pair) {
  const code = String(pair || "").trim().toUpperCase().replace(/[\s\-_]/g, "");
  const old = /^[XZ]([A-Z0-9]{3})[XZ]([A-Z]{3})$/.exec(code);
  let base, quote;
  if (code.includes("/")) [base, quote] = code.split("/");
  else if (old) [, base, quote] = old;
  else {
    quote = KRAKEN_QUOTES.find((q) => code.endsWith(q) && code.length > q.length);
    base = quote && code.slice(0, -quote.length);
  }
  base = KRAKEN_NAMES[base] || base;
  quote = KRAKEN_NAMES[quote] || quote;
  if (!base || !quote) return null;
  return { symbol: `KRAKEN:${base}${quote}`, currency: /^USD/.test(quote) ? "USD" : quote };
}
export const FILES = {
  // Binance → Orders → Trade History → Export (spot). Times are UTC; the fee is in the coin it names.
  binance: {
    test: (h) => h.includes("pair") && h.includes("executed") && h.some((x) => x.startsWith("date")),
    row: (at) => {
      const pair = String(at("pair") || "").toUpperCase().replace(/[-/_]/g, "");
      const quote = QUOTES.find((q) => pair.endsWith(q) && pair.length > q.length);
      const price = num(at("price")), qty = num(at("executed"));
      const feeText = String(at("fee") || ""), feeUnit = feeText.replace(/[\d.,\s-]/g, "").toUpperCase();
      const fee = num(feeText) * (feeUnit === quote ? 1 : quote && feeUnit === pair.slice(0, -quote.length) ? price : 0);
      return { sym: `BINANCE:${pair}`, when: parseWhen(at("dateutc", "date", "time"), "UTC"), side: sideOf(at("side")), qty, price, fee: fee || 0, cur: /^USD/.test(quote || "") ? "USD" : quote || "USD", src: "binance" };
    },
  },
  // Bybit → Orders → Spot → Trade History → Export (CSV). Times are UTC; fee coin is in Fee Coin or inline in Fees.
  bybit: {
    test: (h) => h.includes("spotpairs") && h.includes("filledprice") && h.includes("filledquantity"),
    row: (at) => {
      const pair = String(at("spotpairs") || "").toUpperCase().replace(/[-/_]/g, "");
      const quote = QUOTES.find((q) => pair.endsWith(q) && pair.length > q.length);
      const price = num(at("filledprice")), qty = Math.abs(num(at("filledquantity")));
      const feeText = String(at("fees", "fee", "execfeev2") || "");
      const feeUnit = String(at("feecoin") || feeText.replace(/[\d.,\s-]/g, "")).trim().toUpperCase();
      const feeRaw = Math.abs(num(feeText)) || 0;
      const fee = feeRaw * (!feeUnit || feeUnit === quote ? 1 : quote && feeUnit === pair.slice(0, -quote.length) ? price : 0);
      return {
        sym: `BYBIT:${pair}`, when: parseWhen(at("timestamputc", "tradetimeutc", "timeutc", "timestamp", "time"), "UTC"),
        side: sideOf(at("direction", "side")), qty, price, fee: fee || 0, cur: /^USD/.test(quote || "") ? "USD" : quote || "USD",
        src: "bybit", id: at("transactionid", "execid", "tradeid"),
      };
    },
  },
  // Coinbase → Statements → Transaction history (CSV). Only buys and sells; sends, receives and converts are left out.
  coinbase: {
    test: (h) => h.includes("transactiontype") && h.includes("asset") && h.includes("quantitytransacted"),
    row: (at) => {
      const side = sideOf(at("transactiontype"));
      if (!side) return "transfers and other rows";
      const cur = String(at("spotpricecurrency", "pricecurrency") || "USD").toUpperCase();
      return { sym: `COINBASE:${String(at("asset")).toUpperCase()}-${cur}`, when: parseWhen(at("timestamp"), "UTC"), side, qty: Math.abs(num(at("quantitytransacted"))), price: num(at("spotpriceattransaction", "priceattransaction")), fee: num(at("feesandorspread", "fees")) || 0, cur, src: "coinbase", id: at("id") };
    },
  },
  // Kraken → History → Export → Trades (CSV). Times and fees are in UTC and the quote currency.
  kraken: {
    test: (h) => ["txid", "ordertxid", "pair", "time", "type", "ordertype", "price", "fee", "vol"].every((name) => h.includes(name)),
    row: (at) => {
      const side = sideOf(at("type"));
      if (!side) return "rows that aren't trades";
      const pair = krakenPair(at("pair"));
      if (!pair) return "pairs it doesn't recognise";
      return {
        sym: pair.symbol, when: parseWhen(at("time"), "UTC"), side,
        qty: Math.abs(num(at("vol"))), price: num(at("price")), fee: Math.abs(num(at("fee"))) || 0,
        cur: pair.currency, src: "kraken", id: at("txid"),
      };
    },
  },
  // Robinhood → Account → Reports and statements → Reports (CSV). Dates only, no times.
  robinhood: {
    test: (h) => h.includes("activitydate") && h.includes("transcode") && h.includes("instrument"),
    row: (at) => {
      const code = String(at("transcode") || "").trim().toUpperCase();
      if (!["BUY", "SELL"].includes(code)) return code ? "dividends, transfers and other rows" : null;
      const sym = usStock(at("instrument"));
      if (sym === "options rows") return sym;
      return { sym, when: parseWhen(at("activitydate"), "America/New_York", "mdy"), side: code === "BUY" ? 1 : -1, qty: Math.abs(num(at("quantity"))), price: num(at("price")), fee: 0, cur: "USD", src: "robinhood" };
    },
  },
  // Charles Schwab → Accounts → History → Export (CSV). Dates only.
  schwab: {
    test: (h) => h.includes("action") && h.includes("feescomm") && h.includes("symbol"),
    row: (at) => {
      const side = sideOf(at("action"));
      if (!side || /reinvest|dividend|interest|journal/i.test(at("action"))) return "dividends, transfers and other rows";
      const sym = usStock(at("symbol"));
      if (sym === "options rows" || /option|call|put/i.test(at("action"))) return "options rows";
      return { sym, when: parseWhen(String(at("date") || "").split(" as of ")[0], "America/New_York", "mdy"), side, qty: Math.abs(num(at("quantity"))), price: num(at("price")), fee: num(at("feescomm")) || 0, cur: "USD", src: "schwab" };
    },
  },
  // Webull → Orders → Export (CSV): filled orders, New York time.
  webull: {
    test: (h) => h.includes("filledtime") && h.includes("side") && (h.includes("avgprice") || h.includes("price")),
    row: (at) => {
      if (at("status") && !/^filled/i.test(at("status"))) return null;
      const sym = usStock(at("symbol"));
      if (sym === "options rows") return sym;
      return { sym, when: parseWhen(at("filledtime"), "America/New_York", "mdy"), side: sideOf(at("side")), qty: Math.abs(num(at("filled", "filledqty", "totalqty"))), price: num(at("avgprice", "price")), fee: 0, cur: "USD", src: "webull" };
    },
  },
  // Trading 212 → History → Export (CSV). Times are UTC; London prices in pence become pounds.
  trading212: {
    test: (h) => h.includes("action") && h.includes("noofshares") && h.includes("priceshare"),
    row: (at) => {
      const side = /buy|sell/i.test(at("action")) ? sideOf(at("action")) : 0;
      if (!side) return "dividends, deposits and other rows";
      let cur = String(at("currencypriceshare") || "USD").toUpperCase(), price = num(at("priceshare"));
      if (cur === "GBX") { cur = "GBP"; price /= 100; }
      const sym = symbolId(at("ticker"), { currency: cur === "GBP" ? "GBP" : cur });
      const fee = ["currencyconversionfee", "transactionfee", "stampdutyreservetax", "frenchtransactiontax", "finrafee"].reduce((a, k) => a + (Math.abs(num(at(k))) || 0), 0);
      return { sym, when: parseWhen(at("time"), "UTC"), side, qty: num(at("noofshares")), price, fee, cur, src: "trading212", id: at("id") };
    },
  },
  // Groww → Reports → Stocks order history. Indian time; the price is the order's value over its quantity.
  groww: {
    test: (h) => h.includes("executiondateandtime") && h.includes("symbol") && h.includes("value"),
    row: (at) => {
      if (at("orderstatus") && !/execut|complete/i.test(at("orderstatus"))) return null;
      const qty = num(at("quantity"));
      const ex = String(at("exchange") || "NSE").toUpperCase();
      return { sym: symbolId(at("symbol"), { exchange: ex === "BSE" ? "BSE" : "NSE" }), when: parseWhen(at("executiondateandtime"), "Asia/Kolkata", "dmy"), side: sideOf(at("type")), qty, price: num(at("value")) / qty, fee: 0, cur: "INR", src: "groww", id: at("exchangeorderid") };
    },
  },
};

// ---------- merging an import into what's saved ----------
// Match and deduplicate within the same broker, symbol and currency. Source identifies
// the importer, not an account: generic CSVs all share one source.
const bookKey = (f) => JSON.stringify([f.src || "generic", f.sym, f.cur || "USD"]);
const fillKey = (f) => bookKey(f) + (f.id ? `#${f.id}` : `|${f.t}|${f.side}|${f.qty}|${f.price}`);
// New fills not already saved. Identical fills without a broker id count as a multiset, so a file
// with two equal executions keeps both, and importing the same file twice adds nothing.
export function mergeFills(saved, incoming) {
  const have = new Map();
  for (const f of saved) {
    const k = fillKey(f);
    have.set(k, (have.get(k) || 0) + 1);
  }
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
  const books = new Map();
  fills.forEach((f, k) => {
    const key = bookKey(f);
    if (!books.has(key)) books.set(key, []);
    books.get(key).push({ ...f, k });
  });
  const trades = [];
  for (const list of books.values()) {
    list.sort((a, b) => a.t - b.t || a.k - b.k);
    let pos = 0, cur = null;
    const open = (f, qty) => {
      cur = { sym: f.sym, side: f.side, cur: f.cur, src: f.src, ...(f.kind ? { kind: f.kind } : {}), entries: [], exits: [], dateOnly: false };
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

// ---------- Indian charges (an estimate) ----------
// Zerodha's tradebook has no charges in it, so P&L would look better than it was. This adds what the
// published rates come to (late 2024 onwards): brokerage, STT, exchange and SEBI fees, stamp duty,
// GST and the DP charge on delivery sales. As the exchange does, shares bought and sold on the same
// Indian day count as intraday and the rest as delivery. Fills on the same side in the same second
// are one order (brokerage is per order). The contract note is exact; this is usually close to it.
const istDay = (t) => Math.floor((t + 19800) / 86400);
export function indiaCharges(t) {
  const fills = [...t.entries.map((f) => ({ ...f, s: t.side })), ...t.exits.map((f) => ({ ...f, s: -t.side }))];
  const orders = new Map();
  for (const f of fills) {
    const k = `${f.s}|${f.t}`;
    const o = orders.get(k) || { s: f.s, t: f.t, v: 0 };
    o.v += f.qty * f.price;
    orders.set(k, o);
  }
  const B = fills.filter((f) => f.s > 0).reduce((a, f) => a + f.qty * f.price, 0);
  const S = fills.filter((f) => f.s < 0).reduce((a, f) => a + f.qty * f.price, 0);
  const T = B + S, sebi = T * 1e-6;
  const bse = /\.BO$|^BFO:/.test(t.sym);
  let brokerage, stt, txn, stamp, dp = 0;
  if (t.kind === "opt") [brokerage, stt, txn, stamp] = [20 * orders.size, 0.001 * S, 0.0003503 * T, 0.00003 * B];
  else if (t.kind === "fut") [brokerage, stt, txn, stamp] = [[...orders.values()].reduce((a, o) => a + Math.min(20, 0.0003 * o.v), 0), 0.0002 * S, 0.0000173 * T, 0.00002 * B];
  else {
    // Per day: the quantity both bought and sold is intraday, the rest delivery.
    const days = new Map();
    for (const f of fills) {
      const d = days.get(istDay(f.t)) || { bq: 0, bv: 0, sq: 0, sv: 0 };
      if (f.s > 0) { d.bq += f.qty; d.bv += f.qty * f.price; } else { d.sq += f.qty; d.sv += f.qty * f.price; }
      days.set(istDay(f.t), d);
    }
    let iB = 0, iS = 0;
    for (const d of days.values()) {
      const q = Math.min(d.bq, d.sq);
      d.fb = d.bq ? q / d.bq : 0; // intraday share of the day's buys
      d.fs = d.sq ? q / d.sq : 0; // and of its sells
      iB += d.bv * d.fb;
      iS += d.sv * d.fs;
      if (d.sq > q) dp += 15.34; // delivery shares left the demat account that day
    }
    const dB = B - iB, dS = S - iS;
    brokerage = [...orders.values()].reduce((a, o) => {
      const d = days.get(istDay(o.t));
      return a + Math.min(20, 0.0003 * o.v * (o.s > 0 ? d.fb : d.fs)); // delivery is free
    }, 0);
    stt = 0.00025 * iS + 0.001 * (dB + dS);
    stamp = 0.00003 * iB + 0.00015 * dB;
    txn = (bse ? 0.0000375 : 0.0000297) * T;
  }
  return brokerage + stt + txn + stamp + sebi + 0.18 * (brokerage + txn + sebi) + dp;
}
// Adds the estimate to Zerodha trades (in place) when the setting is on.
export function applyCharges(trades, settings = DEFAULT_SETTINGS) {
  if (settings.indiaCharges === false) return trades;
  for (const t of trades) {
    if (t.src !== "zerodha" || t.cur !== "INR") continue;
    t.estCharges = indiaCharges(t);
    t.fees += t.estCharges;
    t.net -= t.estCharges;
  }
  return trades;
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

// The exchange's calendar date of a moment, "2026-11-18".
export function dayKey(t, sym) {
  return new Date((t + localTime(tzOf(sym), t * 1000).offset) * 1000).toISOString().slice(0, 10);
}
// Closed trades by the day they closed: { "2026-11-18": { n, wins, r, net: { USD: … } } }.
export function dailyPnl(rows) {
  const days = {};
  for (const x of rows) {
    if (x.trade.open) continue;
    const d = (days[dayKey(x.trade.exitTime, x.trade.sym)] ||= { n: 0, wins: 0, r: 0, net: {} });
    d.n++;
    if (x.trade.net > 0) d.wins++;
    if (x.r != null) d.r += x.r;
    d.net[x.trade.cur] = (d.net[x.trade.cur] || 0) + x.trade.net;
  }
  return days;
}
// Longest and current runs of winning and losing trades, in the order they closed.
export function streaks(rows) {
  const closed = rows.filter((x) => !x.trade.open).sort((a, b) => a.trade.exitTime - b.trade.exitTime);
  let win = 0, loss = 0, bestWin = 0, worstLoss = 0;
  for (const x of closed) {
    if (x.trade.net > 0) { win++; loss = 0; } else { loss++; win = 0; }
    bestWin = Math.max(bestWin, win);
    worstLoss = Math.max(worstLoss, loss);
  }
  return { bestWin, worstLoss, current: win ? win : -loss };
}
// Average time in a trade for winners and for losers, in seconds.
export function holdTimes(rows) {
  const avg = (xs) => (xs.length ? xs.reduce((a, x) => a + (x.trade.exitTime - x.trade.entryTime), 0) / xs.length : null);
  const closed = rows.filter((x) => !x.trade.open);
  return { winners: avg(closed.filter((x) => x.trade.net > 0)), losers: avg(closed.filter((x) => x.trade.net <= 0)) };
}
// How many trades ended in each band of R: [{ from: -1.5, to: -1, n }, …], `step` R wide.
export function rHistogram(rows, step = 0.5) {
  const rs = rows.filter((x) => !x.trade.open && x.r != null).map((x) => x.r);
  if (!rs.length) return [];
  const lo = Math.max(-5, Math.floor(Math.min(...rs) / step) * step), hi = Math.min(10, Math.ceil(Math.max(...rs) / step) * step);
  const bins = [];
  for (let a = lo; a < hi || bins.length === 0; a += step) bins.push({ from: +a.toFixed(4), to: +(a + step).toFixed(4), n: 0 });
  for (const r of rs) {
    const k = Math.min(bins.length - 1, Math.max(0, Math.floor((Math.min(Math.max(r, lo), hi - 1e-9) - lo) / step)));
    bins[k].n++;
  }
  return bins;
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

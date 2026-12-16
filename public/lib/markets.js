// Countries, exchanges and trading hours, shared by the server and the browser.
//
// A country is what the top bar's picker selects: its home page, Markets, Screener, Heatmap, news
// and calendar. An exchange is where a symbol trades: its time zone, sessions (local minutes after
// midnight, Monday to Friday) and currency. Charts read the exchange from the symbol itself, so a
// Japanese stock shows Tokyo hours whatever country is selected.
//
// Exchanges with an entry in exchange-calendars.js also skip their published holidays and add their
// special sessions; the others keep their regular weekday hours.
import { CALENDARS } from "./exchange-calendars.js";

export const EXCHANGES = {
  NSE: { name: "NSE", tz: "Asia/Kolkata", tzLabel: "IST", sessions: [[555, 930]], cur: "INR" },
  BSE: { name: "BSE", tz: "Asia/Kolkata", tzLabel: "IST", sessions: [[555, 930]], cur: "INR" },
  US: { name: "NYSE / Nasdaq", tz: "America/New_York", tzLabel: "New York", sessions: [[570, 960]], cur: "USD" },
  // The London Stock Exchange: Yahoo quotes its shares in pence (GBp), indices in points.
  LSE: { name: "London Stock Exchange", tz: "Europe/London", tzLabel: "London", sessions: [[480, 990]], cur: "GBP", pence: true },
  TSE: { name: "Tokyo Stock Exchange", tz: "Asia/Tokyo", tzLabel: "Tokyo", sessions: [[540, 690], [750, 930]], cur: "JPY" },
  XETRA: { name: "Xetra (Frankfurt)", tz: "Europe/Berlin", tzLabel: "Frankfurt", sessions: [[540, 1050]], cur: "EUR" },
  HKEX: { name: "Hong Kong Exchange", tz: "Asia/Hong_Kong", tzLabel: "Hong Kong", sessions: [[570, 720], [780, 960]], cur: "HKD" },
};

// Indices outside India, by Yahoo code. Any other "^" code is an Indian index.
const INDEX_EXCHANGE = {
  "^BSESN": "BSE",
  "^GSPC": "US", "^IXIC": "US", "^NDX": "US", "^DJI": "US", "^RUT": "US", "^VIX": "US",
  "^FTSE": "LSE", "^FTMC": "LSE", "^FTAS": "LSE",
  "^N225": "TSE",
  "^GDAXI": "XETRA", "^MDAXI": "XETRA", "^SDAXI": "XETRA", "^TECDAX": "XETRA",
  "^HSI": "HKEX", "^HSCE": "HKEX", "HSTECH.HK": "HKEX",
};
const SUFFIX_EXCHANGE = { NS: "NSE", BO: "BSE", L: "LSE", IL: "LSE", T: "TSE", DE: "XETRA", F: "XETRA", HK: "HKEX" };

// The countries the picker offers. `list` is the main stock list behind Markets, Screener and
// Heatmap; `id(s)` turns a list symbol into the app's symbol id.
export const COUNTRIES = [
  { code: "IN", name: "India", flag: "🇮🇳", ex: "NSE", cur: "INR", list: "NIFTY 500", gl: "IN", hl: "en-IN" },
  { code: "US", name: "United States", short: "USA", flag: "🇺🇸", ex: "US", cur: "USD", list: "S&P 500 + Nasdaq-100", gl: "US", hl: "en-US" },
  { code: "GB", name: "United Kingdom", short: "UK", flag: "🇬🇧", ex: "LSE", cur: "GBP", list: "FTSE 350", gl: "GB", hl: "en-GB" },
  { code: "JP", name: "Japan", flag: "🇯🇵", ex: "TSE", cur: "JPY", list: "Nikkei 225", gl: "US", hl: "en-US" },
  { code: "DE", name: "Germany", flag: "🇩🇪", ex: "XETRA", cur: "EUR", list: "DAX and MDAX", gl: "US", hl: "en-US" },
  { code: "HK", name: "Hong Kong", flag: "🇭🇰", ex: "HKEX", cur: "HKD", list: "Hang Seng Index", gl: "HK", hl: "en-HK" },
  { code: "CRYPTO", name: "Crypto", flag: "🪙", ex: null, cur: "USD", list: "Top 500 coins" },
];
export const countryByCode = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
export const STOCK_COUNTRIES = COUNTRIES.filter((c) => c.ex);
export const shortName = (c) => c.short || c.name;

// The symbol id for a stock on a country's list: US:AAPL, YAHOO:RELIANCE.NS, YAHOO:SHEL.L.
export const stockId = (code, s) => (code === "US" ? `US:${s}` : code === "IN" ? `YAHOO:${s}.NS` : `YAHOO:${s}`);
// The ticker people know, without the exchange suffix: SHEL.L -> SHEL, 7203.T -> 7203.
export const plainTicker = (s) => String(s).replace(/\.(NS|BO|L|IL|T|DE|F|HK)$/, "");

// Which exchange a symbol id trades on, or null for 24-hour markets (crypto, forex) and your own data.
export function exchangeOf(id) {
  const [ex, t = ""] = String(id).split(":");
  if (ex === "US") return "US";
  if (ex !== "YAHOO") return null;
  if (INDEX_EXCHANGE[t]) return INDEX_EXCHANGE[t];
  const suf = /\.([A-Z]{1,2})$/.exec(t)?.[1];
  if (suf && SUFFIX_EXCHANGE[suf]) return SUFFIX_EXCHANGE[suf];
  if (/=X$|=F$/.test(t)) return null; // Yahoo forex and futures
  if (t.startsWith("^")) return "NSE";
  if (/^[A-Z][A-Z-]{0,5}$/.test(t)) return "US"; // a bare US ticker from Yahoo search
  return null;
}
// The country a symbol belongs to (for its page, news and currency), or null.
export function countryOf(id) {
  const ex = exchangeOf(id);
  if (ex === "BSE") return countryByCode.IN;
  if (ex) return COUNTRIES.find((c) => c.ex === ex) || null;
  const e = String(id).split(":")[0];
  return ["BINANCE", "COINBASE", "KRAKEN", "BYBIT", "BLOFIN"].includes(e) ? countryByCode.CRYPTO : null;
}

// ---------- local time on an exchange ----------
const fmts = new Map();
// { day: 0 (Sun) - 6, mins: minutes after local midnight, offset: seconds ahead of UTC }
export function localTime(tz, ms = Date.now()) {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", weekday: "short" });
    fmts.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month.padStart(2, "0")}-${p.day.padStart(2, "0")}`;
  const h = Number(p.hour) % 24, m = Number(p.minute), s = Number(p.second);
  const wall = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), h, m, s);
  const offset = Math.round((wall - Math.floor(ms / 1000) * 1000) / 1000);
  return { date, day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), mins: h * 60 + m, secs: h * 3600 + m * 60 + s, offset };
}
export const hhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
export const hoursText = (key) => {
  const e = EXCHANGES[key];
  return e ? `${hhmm(e.sessions[0][0])}–${hhmm(e.sessions.at(-1)[1])} ${e.tzLabel === "IST" ? "IST" : `${e.tzLabel} time`}` : "";
};

// ---------- extended hours ----------
// US stocks also trade before and after the regular session: pre-market 04:00–09:30 and after hours
// 16:00–20:00 New York time. With extended hours on, an intraday chart's day is three sessions, and
// its bars line up with each one's start (04:00, 05:00 … 09:00, then 09:30, 10:30 …, then 16:00),
// as Yahoo's own extended bars do. Other exchanges have no extended sessions here.
export const EXTENDED = { US: { sessions: [[240, 570], [570, 960], [960, 1200]], regular: [570, 960] } };
export const sessionsOf = (key, ext = false) => (ext && EXTENDED[key]?.sessions) || EXCHANGES[key]?.sessions || null;

// The sessions an exchange trades on one local date ("YYYY-MM-DD", `day` 0 = Sunday): its
// calendar's special session or closure first, then the regular weekday hours.
function sessionsOn(key, { date, day }, ext = false) {
  const cal = CALENDARS[key];
  if (cal?.special[date]) return (ext && cal.extended?.[date]) || cal.special[date];
  if (cal?.holidays[date]) return [];
  return day >= 1 && day <= 5 ? sessionsOf(key, ext) : [];
}
const dayMs = 86400e3;
// A year past the exchange's published calendar: holidays aren't known, so regular hours apply.
const unknownYear = (key, date) => {
  const y = Number(date.slice(0, 4));
  return CALENDARS[key] && !CALENDARS[key].years.includes(y) ? { unverifiedYear: y } : {};
};
// Whether a symbol can show extended hours: US stocks and funds, not indices (they have none).
export function extendedOk(id) {
  if (exchangeOf(id) !== "US") return false;
  return !String(id).split(":")[1]?.startsWith("^");
}
// Indicators that start again each day (VWAP, pivots, session volume profile) read the day from
// the bar's time plus this shift. Five hours back puts every US bar from 04:00 to 20:00 New York
// time on its New York date, summer and winter; other markets' days are already their UTC dates.
export const dayShift = (id, intraday) => (intraday && exchangeOf(id) === "US" ? -5 * 3600 : 0);

// An exchange's UTC offset (seconds ahead) for the UTC day `t` falls on, worked out once per day.
// Clocks change on Sundays at night, when none of these exchanges trade.
const offsets = new Map();
function offsetOn(tz, t) {
  const day = Math.floor(t / 86400), k = `${tz}|${day}`;
  let o = offsets.get(k);
  if (o == null) {
    o = localTime(tz, (day * 86400 + 43200) * 1000).offset;
    if (offsets.size > 4000) offsets.clear();
    offsets.set(k, o);
  }
  return o;
}
// Seconds after local midnight for UTC time t.
const localSecs = (tz, t) => {
  const v = (t + offsetOn(tz, t)) % 86400;
  return v < 0 ? v + 86400 : v;
};

// UTC starts of the trading day and the current regular session. The two differ after lunch.
// Use the exchange's calendar (including special opens), never the chart display time zone.
export function regularSessionAt(key, t) {
  const e = EXCHANGES[key];
  if (!e) return null;
  const local = t + offsetOn(e.tz, t);
  const date = new Date(local * 1000);
  const sessions = sessionsOn(key, { date: date.toISOString().slice(0, 10), day: date.getUTCDay() });
  const secs = local - Math.floor(local / 86400) * 86400;
  const seg = sessions.find(([a, b]) => secs >= a * 60 && secs < b * 60);
  return seg ? { open: t - secs + sessions[0][0] * 60, start: t - secs + seg[0] * 60 } : null;
}

// Which part of the day a US bar falls in: "pre", "regular", "post", or null outside them.
export function sessionPhase(key, t) {
  let x = EXTENDED[key];
  if (!x) return null;
  const tz = EXCHANGES[key].tz, cal = CALENDARS[key];
  const m = localSecs(tz, t) / 60;
  // An early-close day has a shorter regular session and its own extended hours.
  if (cal) {
    const date = new Date((t + offsetOn(tz, t)) * 1000).toISOString().slice(0, 10);
    const special = cal.special[date], ext = cal.extended?.[date];
    if (special && ext) x = { sessions: ext, regular: [special[0][0], special.at(-1)[1]] };
  }
  if (m >= x.regular[0] && m < x.regular[1]) return "regular";
  if (m >= x.sessions[0][0] && m < x.regular[0]) return "pre";
  if (m >= x.regular[1] && m < x.sessions.at(-1)[1]) return "post";
  return null;
}
// Start of the intraday bar of `tfSec` seconds that time t belongs to, lined up with the start of
// its session (a time after the last session, such as the closing print at 16:00 on a
// regular-hours chart, goes in the bar before it).
export function sessionBucket(key, t, tfSec, ext = false) {
  const e = EXCHANGES[key];
  if (!e) return Math.floor(t / tfSec) * tfSec;
  const local = CALENDARS[key] ? new Date((t + offsetOn(e.tz, t)) * 1000) : null;
  const segs = local ? sessionsOn(key, { date: local.toISOString().slice(0, 10), day: local.getUTCDay() }, ext) : sessionsOf(key, ext);
  const secs = localSecs(e.tz, t);
  let seg = null;
  for (const sg of segs) if (secs >= sg[0] * 60) seg = sg;
  if (!seg) return Math.floor(t / tfSec) * tfSec;
  const into = secs - seg[0] * 60;
  // Past the session's end (the 16:00 closing print): still the session's last bar.
  const last = Math.max(0, (seg[1] - seg[0]) * 60 - 1);
  return t - into + Math.floor(Math.min(into, last) / tfSec) * tfSec;
}

// Whether the exchange is trading now, with when the current session ends and, when closed, when
// it opens next: local "HH:MM" and date, `opensDay` "Monday" when only a weekend lies between,
// and `afterClosure` when a weekday closure does. With `ext`, the extended sessions count as open.
export function sessionNow(key, ms = Date.now(), ext = false) {
  const e = EXCHANGES[key];
  if (!e) return { open: true };
  const t = localTime(e.tz, ms);
  const sessions = sessionsOn(key, t, ext);
  const context = unknownYear(key, t.date);
  for (const [a, b] of sessions) if (t.mins >= a && t.mins < b) return { open: true, closes: hhmm(sessions.at(-1)[1]), closesIn: (b * 60 - t.secs), tzLabel: e.tzLabel, ...context };
  const later = sessions.find(([a]) => t.mins < a);
  if (later) return { open: false, opens: hhmm(later[0]), opensDay: null, tzLabel: e.tzLabel, lunch: later !== sessions[0], ...context };
  const holiday = CALENDARS[key]?.holidays[t.date];
  // Walk calendar dates (not durations, which depend on the caller's time zone) to the next session.
  let afterClosure = false;
  for (let next = Date.parse(t.date) + dayMs; ; next += dayMs) {
    const d = new Date(next), date = d.toISOString().slice(0, 10), day = d.getUTCDay();
    const nextSessions = sessionsOn(key, { date, day }, ext);
    if (nextSessions.length) {
      const nextDay = !afterClosure && day === 1 && next - Date.parse(t.date) > dayMs ? "Monday" : null;
      return {
        open: false, opens: hhmm(nextSessions[0][0]), opensDate: date, opensDay: nextDay, tzLabel: e.tzLabel, lunch: false,
        ...(afterClosure ? { afterClosure } : {}), ...(holiday ? { holiday } : {}), ...unknownYear(key, date),
      };
    }
    if (day >= 1 && day <= 5) afterClosure = true;
  }
}

// Seconds until the current bar closes, or null when the market is shut (or the bar is longer than
// a day). Intraday bars line up with each session's start, as the exchanges' own data does.
export function barCloseIn(key, tfSec, nowSec = Date.now() / 1000, ext = false) {
  const e = EXCHANGES[key];
  if (!e || !tfSec || tfSec > 86400) return null;
  const t = localTime(e.tz, nowSec * 1000);
  // A daily bar keeps to the regular session; intraday bars count the extended ones when shown.
  const sessions = sessionsOn(key, t, tfSec < 86400 && ext);
  const seg = sessions.find(([a, b]) => t.mins >= a && t.mins < b);
  if (!seg) return null;
  const now = t.secs + (nowSec % 1);
  const dayEnd = sessions.at(-1)[1] * 60;
  if (tfSec >= 86400) return dayEnd - now;
  const start = seg[0] * 60, end = seg[1] * 60;
  return Math.min(end, start + (Math.floor((now - start) / tfSec) + 1) * tfSec) - now;
}

// ---------- money ----------
const SIGN = { INR: "₹", USD: "$", GBP: "£", JPY: "¥", EUR: "€", HKD: "HK$" };
export const currencySign = (cur) => SIGN[cur] ?? (cur ? `${cur} ` : "");
// A big amount the way that country writes it: ₹18.29 L Cr / ₹9,450 Cr for India, $3.21T / $845.2B /
// $12.4M elsewhere.
export function bigMoney(v, cur = "INR") {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = v < 0 ? "-" : "", a = Math.abs(v), sign = currencySign(cur);
  if (cur === "INR") {
    if (a >= 1e12) return `${s}₹${(a / 1e12).toFixed(2)} L Cr`;
    if (a >= 1e9) return `${s}₹${Math.round(a / 1e7).toLocaleString("en-IN")} Cr`;
    return `${s}₹${(a / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 1 })} Cr`;
  }
  if (a >= 1e12) return `${s}${sign}${(a / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `${s}${sign}${(a / 1e9).toFixed(a >= 1e11 ? 0 : 1)}B`;
  if (a >= 1e6) return `${s}${sign}${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  return `${s}${sign}${Math.round(a).toLocaleString("en-US")}`;
}
// The screener's unit for big amounts in a country: crore for India, millions elsewhere.
export const bigUnit = (cur) => (cur === "INR" ? { label: "₹ Cr", scale: 1e7 } : { label: `${currencySign(cur).trim() || cur} M`, scale: 1e6 });

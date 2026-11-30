// Sample data for the journal demo (the website's "try it" page, and /journal?demo=1 in the app).
// Made-up prices under made-up tickers (DEMOA, DEMOB, DEMOI, DEMO-USDT), generated the same way every
// time, with sample trades placed on them. Nothing here is real market data.
import { zonedToUnix, DEFAULT_SETTINGS } from "../lib/journal.js";
import { resample } from "../lib/series.js";

export const DEMO_NOW = Date.UTC(2026, 10, 27, 22, 0) / 1000; // a Friday evening, after every close
const DAYS = 150;
export const DEMO_SYMBOLS = {
  "US:DEMOA": { name: "Demo Alpha", start: 182, vol: 0.0016, tz: "America/New_York", open: [9, 30], close: [16, 0], cur: "USD", seed: 11, size: 12000 },
  "US:DEMOB": { name: "Demo Beta", start: 64, vol: 0.0024, tz: "America/New_York", open: [9, 30], close: [16, 0], cur: "USD", seed: 23, size: 9000 },
  "YAHOO:DEMOI.NS": { name: "Demo India", start: 1420, vol: 0.0014, tz: "Asia/Kolkata", open: [9, 15], close: [15, 30], cur: "INR", seed: 37, size: 350000 },
  "BINANCE:DEMOUSDT": { name: "Demo Coin", start: 3120, vol: 0.0019, crypto: true, cur: "USD", seed: 41, size: 8000 },
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gaussOf = (rnd) => () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const r2 = (x) => Math.round(x * 100) / 100;

// 5-minute bars for one demo symbol, in its market's trading hours.
const cache = new Map();
function bars5m(sym) {
  if (cache.has(sym)) return cache.get(sym);
  const s = DEMO_SYMBOLS[sym];
  if (!s) throw new Error(`No sample data for ${sym}`);
  const rnd = rng(s.seed), gauss = gaussOf(rnd);
  const day0 = Math.floor((DEMO_NOW - DAYS * 86400) / 86400) * 86400;
  const out = [];
  let p = s.start, drift = 0;
  for (let d = 0; d <= DAYS; d++) {
    const date = new Date((day0 + d * 86400) * 1000);
    let open, close;
    if (s.crypto) {
      open = day0 + d * 86400;
      close = open + 86400;
    } else {
      if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
      const ymd = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
      open = zonedToUnix(...ymd, ...s.open, 0, s.tz);
      close = zonedToUnix(...ymd, ...s.close, 0, s.tz);
      p *= 1 + gauss() * s.vol * 4; // the overnight gap
    }
    for (let t = open; t < close && t < DEMO_NOW; t += 300) {
      if (rnd() < 0.012) drift = gauss() * s.vol * 0.22;
      const pull = Math.log(s.start / p) * 0.0004; // drifts back towards where it started
      const o = p;
      let hi = o, lo = o;
      for (let k = 0; k < 5; k++) {
        p *= 1 + (drift + pull) / 5 + gauss() * s.vol * 0.45;
        hi = Math.max(hi, p);
        lo = Math.min(lo, p);
      }
      hi *= 1 + Math.abs(gauss()) * s.vol * 0.3;
      lo *= 1 - Math.abs(gauss()) * s.vol * 0.3;
      const bo = r2(o), bc = r2(p);
      out.push({ time: t, open: bo, high: Math.max(r2(hi), bo, bc), low: Math.min(r2(lo), bo, bc), close: bc, volume: Math.round((s.size / s.start) * 40 * (0.4 + rnd() * 1.4)) });
    }
  }
  cache.set(sym, out);
  return out;
}

// Same shape as the app's /api/candles answer.
export function demoCandles(sym, tf = "1D", limit = 1500, now = DEMO_NOW) {
  const b = bars5m(sym).filter((x) => x.time <= now);
  const candles = tf === "5m" ? b : resample(b, tf);
  return { symbol: sym, tf, provider: "sample data", candles: candles.slice(-limit), notes: [] };
}

const NOTES = [
  "Waited for the retest instead of buying the first push. Good patience.",
  "Entered before the candle closed. Should have waited.",
  "Took half off at 2R and trailed the rest under the 20 EMA.",
  "Volume dried up on the pullback, which is what I wanted to see.",
  "Market was choppy all morning; this was the only clean setup.",
  "Stop was too tight for the day's range.",
];

// The sample journal: about 30 trades over five months across the four demo symbols.
export function demoJournal() {
  const rnd = rng(2026);
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const syms = Object.keys(DEMO_SYMBOLS);
  const busy = Object.fromEntries(syms.map((s) => [s, []]));
  const fills = [], meta = {};
  const at = (b) => b.time + Math.floor(rnd() * 299);
  const px = (b) => r2(b.low + rnd() * (b.high - b.low));
  let made = 0;
  for (let tries = 0; made < 30 && tries < 2000; tries++) {
    const sym = syms[made % syms.length];
    const s = DEMO_SYMBOLS[sym], bars = bars5m(sym);
    const i = Math.floor(bars.length * 0.04 + rnd() * bars.length * 0.94);
    const swing = rnd() < 0.4;
    let j;
    if (swing) {
      const until = bars[i].time + (1 + Math.floor(rnd() * 9)) * 86400;
      j = bars.findIndex((b) => b.time >= until);
    } else {
      j = i + 6 + Math.floor(rnd() * 45);
      // A day trade ends the same session.
      if (!s.crypto && bars[j] && new Date(bars[j].time * 1000).getUTCDate() !== new Date(bars[i].time * 1000).getUTCDate()) continue;
    }
    if (j < 0 || j >= bars.length - 1 || j <= i + 2) continue;
    const t0 = bars[i].time, t1 = bars[j].time + 300;
    if (busy[sym].some(([a, b]) => t0 < b + 3600 && t1 > a - 3600)) continue;
    busy[sym].push([t0, t1]);
    // A little better than a coin flip on direction; the edge comes from cutting losers at the stop
    // and letting winners run to the planned exit. A few trades ignore the stop ("Moved stop").
    const up = bars[j].close > bars[i].close;
    const side = rnd() < 0.56 ? (up ? 1 : -1) : up ? -1 : 1;
    const q0 = (price) => (s.crypto ? Math.round((s.size / price) * 1000) / 1000 : Math.max(1, Math.round(s.size / price)));
    const fee = (q, price) => (s.crypto ? r2(q * price * 0.001) : s.cur === "INR" ? 20 : 1);
    const add = (b, sd, q, price = px(b)) => {
      const t = at(b);
      fills.push({ sym, t, side: sd, qty: q, price, fee: fee(q, price), cur: s.cur, src: "generic" });
      return { t, price };
    };
    const entryPx = px(bars[i]);
    const dist = entryPx * (swing ? 0.012 + rnd() * 0.02 : 0.003 + rnd() * 0.006);
    const stopPx = entryPx - side * dist;
    const honour = rnd() > 0.2;
    let exit = j, stopped = false, ignored = false;
    for (let k = i + 1; k <= j; k++) {
      if (side > 0 ? bars[k].low <= stopPx : bars[k].high >= stopPx) {
        if (honour) { exit = k; stopped = true; }
        else ignored = true;
        break;
      }
    }
    if (exit <= i) continue;
    const e1 = add(bars[i], side, q0(bars[i].close), entryPx);
    let qty = q0(bars[i].close);
    if (!stopped && rnd() < 0.25 && exit > i + 4) {
      const k = i + 1 + Math.floor(rnd() * Math.min(10, exit - i - 2));
      const q = s.crypto ? Math.round(qty * 500) / 1000 : Math.max(1, Math.round(qty / 2));
      add(bars[k], side, q);
      qty = s.crypto ? Math.round((qty + q) * 1000) / 1000 : qty + q;
    }
    if (!stopped && rnd() < 0.2 && exit > i + 3) {
      const k = exit - 1 - Math.floor(rnd() * Math.min(5, exit - i - 3));
      const q = s.crypto ? Math.round(qty * 400) / 1000 : Math.max(1, Math.floor(qty / 2));
      add(bars[k], -side, q);
      qty = s.crypto ? Math.round((qty - q) * 1000) / 1000 : qty - q;
    }
    const xb = bars[exit];
    // A stop fills at the stop, or a little worse when the bar gapped through it.
    const exitPx = stopped ? r2(Math.min(xb.high, Math.max(xb.low, stopPx - side * dist * rnd() * 0.15))) : undefined;
    const x = add(xb, -side, qty, exitPx);
    const id = `${sym}@${e1.t}@${side > 0 ? "L" : "S"}`;
    const m = {};
    if (rnd() < 0.85) m.setup = pick(DEFAULT_SETTINGS.setups);
    if (rnd() < 0.7 || ignored) m.stop = r2(stopPx);
    const won = side * (x.price - e1.price) > 0;
    if (ignored) m.mistakes = ["Moved stop"];
    else if (!won && rnd() < 0.45) m.mistakes = [pick(["FOMO entry", "Chased", "Oversized", "No plan"])];
    else if (won && rnd() < 0.15) m.mistakes = ["Early exit"];
    if (rnd() < 0.3) m.note = pick(NOTES);
    if (Object.keys(m).length) meta[id] = m;
    made++;
  }
  fills.sort((a, b) => a.t - b.t);
  return {
    fills,
    meta,
    settings: { ...DEFAULT_SETTINGS },
    imports: [{ name: "sample-trades.csv", broker: "generic", added: fills.length, at: new Date(DEMO_NOW * 1000).toISOString() }],
    now: DEMO_NOW,
  };
}

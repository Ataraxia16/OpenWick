// Is a symbol's market open right now? Used by the chart's top-bar dot (green open, red closed),
// its markets menu and the watchlist's details card. Stocks and indices follow their exchange's
// hours (Tokyo's and Hong Kong's lunch breaks included); crypto never closes; forex trades from
// Sunday 22:00 to Friday 22:00 UTC. Public holidays aren't known, so a holiday shows as open.
import { exchange } from "./api.js";
import { loc, locx } from "./i18n.js";
import { EXCHANGES, exchangeOf, sessionNow } from "../lib/markets.js";

const CRYPTO_EX = ["BINANCE", "COINBASE", "KRAKEN", "BYBIT", "BLOFIN"];
export const isCrypto = (s) => CRYPTO_EX.includes(exchange(s));

export function forexOpen(ms = Date.now()) {
  const d = new Date(ms), day = d.getUTCDay(), h = d.getUTCHours();
  return !(day === 6 || (day === 5 && h >= 22) || (day === 0 && h < 22));
}

// The cities exchange hours are given in (EXCHANGES[…].tzLabel), and the exchanges' names, for
// translation where they're shown.
export const PLACE_TEXT = [locx("New York"), locx("London"), locx("Tokyo"), locx("Frankfurt"), locx("Hong Kong"),
  locx("NYSE / Nasdaq"), locx("London Stock Exchange"), locx("Tokyo Stock Exchange"), locx("Xetra (Frankfurt)"), locx("Hong Kong Exchange")];
export const tzText = (label) => (label === "IST" ? "IST" : loc("{city} time", { city: loc(label) }));

// One exchange (a key of EXCHANGES): { open, text }.
export function exchangeStatus(ex) {
  const st = sessionNow(ex);
  const tz = tzText(st.tzLabel);
  if (st.open) return { open: true, text: loc("Open · closes {time} {tz}", { time: st.closes, tz }) };
  if (st.lunch) return { open: false, text: loc("Lunch break · reopens {time} {tz}", { time: st.opens, tz }) };
  return { open: false, text: loc(st.opensDay ? "Closed · opens {time} {tz} Monday" : "Closed · opens {time} {tz}", { time: st.opens, tz }) };
}

// A symbol's market: { open (true, false, or null when unknown), market, text }.
export function marketStatus(s, kind = null) {
  if (kind === "crypto" || isCrypto(s)) return { open: true, market: loc("Crypto"), text: loc("Open 24/7") };
  if (kind === "forex" || exchange(s) === "FX") {
    const open = forexOpen();
    return { open, market: loc("Forex"), text: open ? loc("Open · closes Friday 22:00 UTC") : loc("Closed for the weekend · opens Sunday 22:00 UTC") };
  }
  const ex = exchangeOf(s);
  if (!ex || !EXCHANGES[ex]) return { open: null, market: "", text: "" };
  return { market: loc(EXCHANGES[ex].name), ex, ...exchangeStatus(ex) };
}

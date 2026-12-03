// Your journal's trades on the main chart: an entry and an exit marker for every trade you made in
// the symbol on screen. The journal is read once and kept for half a minute, so switching symbols
// doesn't refetch it.
import { api } from "./api.js";
import { matchTrades } from "../lib/journal.js";

let cache = null, at = 0;
async function trades() {
  if (cache && Date.now() - at < 30000) return cache;
  try {
    const d = await api.get("/api/journal");
    cache = matchTrades(d.fills || []);
  } catch {
    cache = [];
  }
  at = Date.now();
  return cache;
}

const qty = (q) => (Number.isInteger(q) ? q.toLocaleString("en-US") : String(+q.toFixed(4)));

// Markers in raw unix time (the chart snaps them onto its bars).
export async function journalMarkers(sym, colors) {
  const out = [];
  for (const t of (await trades()).filter((x) => x.sym === sym)) {
    const long = t.side > 0;
    out.push({ time: t.entryTime, position: long ? "belowBar" : "aboveBar", shape: long ? "arrowUp" : "arrowDown", color: colors.accent, text: `${long ? "Long" : "Short"} ${qty(t.qty)}`, journal: t.id });
    if (!t.open) {
      const pct = ((t.side * (t.avgExit - t.avgEntry)) / t.avgEntry) * 100;
      // Exit on the side the price went (a losing long's exit under the bar), so it never reads backwards.
      out.push({ time: t.exitTime, position: t.avgExit < t.avgEntry ? "belowBar" : "aboveBar", shape: "circle", color: t.net >= 0 ? colors.up : colors.down, text: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`, journal: t.id });
    }
  }
  return out;
}

export function forgetJournal() {
  cache = null;
}

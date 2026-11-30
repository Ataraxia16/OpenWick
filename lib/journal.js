// Your trade journal, saved in data/journal.json: the fills you imported, your notes on each trade
// (stop, setup, mistakes, note) and the journal's settings. Trades themselves are worked out from
// the fills in the browser (public/lib/journal.js), so they never go out of step with them.

import * as store from "./store.js";
import { DEFAULT_SETTINGS } from "../public/lib/journal.js";

const EMPTY = { fills: [], meta: {}, settings: DEFAULT_SETTINGS, imports: [], days: {} };
const str = (v, n) => String(v ?? "").slice(0, n);
const fin = (v) => (Number.isFinite(Number(v)) ? Number(v) : undefined);
const tags = (xs, n = 40) => (Array.isArray(xs) ? [...new Set(xs.map((x) => str(x, 40).trim()).filter(Boolean))].slice(0, n) : []);

export function load() {
  const d = store.read("journal", null);
  if (!d) return { ...EMPTY, settings: { ...DEFAULT_SETTINGS } };
  return { ...EMPTY, ...d, settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) } };
}

// Keeps only the fields the journal uses, with sane types and sizes.
export function clean(doc) {
  if (!doc || !Array.isArray(doc.fills)) throw Object.assign(new Error("Send { fills: [...], meta, settings }"), { status: 400 });
  const fills = doc.fills.slice(0, 200000).map((f) => {
    const out = {
      sym: str(f.sym, 40).toUpperCase(),
      t: Math.round(Number(f.t)),
      side: Number(f.side) > 0 ? 1 : -1,
      qty: Math.abs(Number(f.qty)),
      price: Number(f.price),
      fee: Math.abs(Number(f.fee) || 0),
      cur: str(f.cur || "USD", 5).toUpperCase(),
      src: str(f.src || "generic", 12),
    };
    if (f.id) out.id = str(f.id, 60);
    if (f.dateOnly) out.dateOnly = true;
    if (f.kind === "fut" || f.kind === "opt") out.kind = f.kind;
    if (f.imp) out.imp = str(f.imp, 24);
    return out;
  }).filter((f) => f.sym && f.t > 0 && f.qty > 0 && f.price > 0);
  const meta = {};
  for (const [id, m] of Object.entries(doc.meta || {}).slice(0, 50000)) {
    if (!m || typeof m !== "object") continue;
    const o = {};
    if (fin(m.stop) > 0) o.stop = fin(m.stop);
    if (m.setup) o.setup = str(m.setup, 40).trim();
    const mis = tags(m.mistakes, 12);
    if (mis.length) o.mistakes = mis;
    if (m.note) o.note = str(m.note, 4000);
    if (m.exc && typeof m.exc === "object" && fin(m.exc.mae) >= 0 && fin(m.exc.mfe) >= 0)
      o.exc = { mae: fin(m.exc.mae), mfe: fin(m.exc.mfe), tf: str(m.exc.tf, 6), approx: !!m.exc.approx };
    if (Object.keys(o).length) meta[str(id, 120)] = o;
  }
  const s = doc.settings || {};
  const settings = {
    defaultStopPct: fin(s.defaultStopPct) >= 0 ? Math.min(50, fin(s.defaultStopPct)) : DEFAULT_SETTINGS.defaultStopPct,
    setups: s.setups ? tags(s.setups) : DEFAULT_SETTINGS.setups,
    mistakes: s.mistakes ? tags(s.mistakes) : DEFAULT_SETTINGS.mistakes,
    indiaCharges: s.indiaCharges !== false,
    base: /^[A-Z]{3}$/.test(String(s.base || "")) ? s.base : "",
    ibkrTz: /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(String(s.ibkrTz || "")) ? String(s.ibkrTz).slice(0, 40) : DEFAULT_SETTINGS.ibkrTz,
  };
  const imports = (Array.isArray(doc.imports) ? doc.imports : []).slice(-100).map((x) => ({
    ...(x.id ? { id: str(x.id, 24) } : {}), name: str(x.name, 120), broker: str(x.broker, 12), added: Number(x.added) || 0, at: str(x.at, 30),
  }));
  // A note and mood for each trading day, keyed "2026-11-18".
  const days = {};
  for (const [k, d] of Object.entries(doc.days || {}).slice(0, 20000)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !d || typeof d !== "object") continue;
    const o = {};
    if (d.note) o.note = str(d.note, 4000);
    if (["good", "ok", "bad"].includes(d.mood)) o.mood = d.mood;
    if (Object.keys(o).length) days[k] = o;
  }
  return { fills, meta, settings, imports, days, updated: new Date().toISOString() };
}

export function save(doc) {
  const out = clean(doc);
  store.write("journal", out);
  return out;
}

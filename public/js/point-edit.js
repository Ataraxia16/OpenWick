// Typing exact points for a drawing (double-click it on the chart; app.js editDrawingPoints). Which
// fields each tool has, and turning dates and prices into text for the inputs and back. A drawing's
// times are real (UTC) seconds; the inputs show them as the chart's time axis does: a date on daily
// and longer charts, local time on intraday charts, or UTC when the UTC setting is on.
import { locx } from "./i18n.js";

// What can be typed for each point: hline has only a price and vline only a time; the brush isn't
// edited point by point. Labels are English keys for loc().
export function pointFields(d) {
  if (!d || d.type === "brush" || !Array.isArray(d.points) || !d.points.length) return null;
  const time = d.type !== "hline", price = d.type !== "vline";
  const names = d.type === "long" || d.type === "short" ? [locx("Entry"), locx("Stop loss")] : null;
  return d.points.map((_, i) => ({ i, time, price, label: names?.[i] || locx("Point {n}"), n: i + 1 }));
}

// How times are shown: "date" (daily and longer), "local" or "utc" (intraday).
export const timeMode = (intraday, utc) => (!intraday ? "date" : utc ? "utc" : "local");

const pad = (n) => String(n).padStart(2, "0");
export function timeToInput(t, mode, seconds = false) {
  const d = new Date(t * 1000);
  if (mode === "date" || mode === "utc") {
    const iso = d.toISOString();
    return mode === "date" ? iso.slice(0, 10) : iso.slice(0, seconds ? 19 : 16);
  }
  const s = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return seconds ? `${s}:${pad(d.getSeconds())}` : s;
}

// The value of a date or datetime-local input back to UTC seconds, or null when it can't be read.
export function inputToTime(text, mode) {
  const v = String(text ?? "").trim();
  const m = mode === "date" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(v);
  if (!m) return null;
  const parts = [+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)];
  const local = mode === "local";
  const ms = local ? new Date(...parts).getTime() : Date.UTC(...parts);
  if (!Number.isFinite(ms)) return null;
  // A date that rolls over (31 February, month 13) reads back as another day or month.
  const back = new Date(ms);
  const [mo, day] = local ? [back.getMonth(), back.getDate()] : [back.getUTCMonth(), back.getUTCDate()];
  if (mo !== parts[1] || day !== parts[2] || parts[3] > 23 || parts[4] > 59 || parts[5] > 59) return null;
  return Math.round(ms / 1000);
}

// Prices show as many decimals as the chart's scale does for that size of price.
export const priceDigits = (ref) => {
  const a = Math.abs(ref);
  return a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 8;
};
export const priceToInput = (p, ref = p) => String(Number(p.toFixed(priceDigits(ref))));
export function inputToPrice(text) {
  const v = String(text ?? "").trim();
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// New points from what was typed. A field left as it was keeps the exact value it had (the inputs
// round), so only what changed moves. Returns { points } or { error: index of the bad field }.
export function applyInputs(d, rows, mode, ref) {
  const fields = pointFields(d) || [];
  const points = d.points.map((p) => ({ ...p }));
  for (const f of fields) {
    const row = rows[f.i] || {};
    const p = points[f.i];
    if (f.time && row.time != null && row.time !== timeToInput(p.time, mode, row.seconds)) {
      const t = inputToTime(row.time, mode);
      if (t == null) return { error: { i: f.i, field: "time" } };
      p.time = t;
    }
    if (f.price && row.price != null && row.price !== priceToInput(p.price, ref)) {
      const v = inputToPrice(row.price);
      if (v == null) return { error: { i: f.i, field: "price" } };
      p.price = v;
    }
  }
  return { points };
}

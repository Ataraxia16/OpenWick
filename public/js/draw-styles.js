// Style templates for drawings. A style is a drawing's look without its place on the chart: colour,
// line thickness, line style and, for the Fibonacci tools, the levels. Each tool keeps its own named
// styles and, if you pick one, a default that new drawings of that tool start with. Kept in
// state.drawStyles (data/state.json) as { [tool]: { templates: { name: style }, default: style } };
// undo leaves it alone, as it does chart templates.
import { LEVEL_TOOLS, levelsOf, standardLevels, cleanLevelColors } from "./drawings.js";

export { LEVEL_TOOLS, levelsOf, standardLevels };
export const STYLE_KEYS = ["color", "width", "dash", "levels", "levelColors"];

// The look of drawing `d`, as a plain object holding only what differs from the standard look.
export function styleOf(d) {
  const s = {};
  if (d.color) s.color = d.color;
  if (d.width) s.width = d.width;
  if (d.dash && d.dash !== "solid") s.dash = d.dash;
  if (LEVEL_TOOLS.has(d.type) && Array.isArray(d.levels) && d.levels.length) s.levels = [...d.levels];
  const colors = LEVEL_TOOLS.has(d.type) ? cleanLevelColors(d.levelColors) : {};
  if (Object.keys(colors).length) s.levelColors = colors;
  return s;
}

// Gives drawing `d` exactly the look `style` (anything the style doesn't set goes back to standard).
export function applyStyle(d, style = {}) {
  for (const k of STYLE_KEYS) delete d[k];
  const s = clean(style, d.type);
  Object.assign(d, s, s.levels ? { levels: [...s.levels] } : {});
  return d;
}
export const resetStyle = (d) => applyStyle(d, {});
export const sameStyle = (a, b) => JSON.stringify(sortKeys(a || {})) === JSON.stringify(sortKeys(b || {}));
const sortKeys = (o) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) =>
  [k, v && typeof v === "object" && !Array.isArray(v) ? sortKeys(v) : v]));

// Only the keys and values a style may hold (saved files are read back through this).
function clean(style, type) {
  const s = {};
  if (typeof style?.color === "string" && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(style.color)) s.color = style.color;
  const w = Number(style?.width);
  if (w >= 0.5 && w <= 10) s.width = w;
  if (["dashed", "dotted"].includes(style?.dash)) s.dash = style.dash;
  if (LEVEL_TOOLS.has(type) && Array.isArray(style?.levels)) {
    const lv = normaliseLevels(style.levels);
    if (lv) s.levels = lv;
  }
  const colors = LEVEL_TOOLS.has(type) ? cleanLevelColors(style?.levelColors) : {};
  if (Object.keys(colors).length) s.levelColors = colors;
  return s;
}

// Fibonacci levels typed as "0, 0.382, 0.618, 1" (commas, spaces or semicolons; "61.8%" works too).
// Returns a sorted list without repeats, or null when it can't be read.
export function parseLevels(text) {
  const parts = String(text ?? "").split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) return null;
  const nums = parts.map((p) => {
    const pct = p.endsWith("%");
    const n = Number(p.replace(/%$/, ""));
    return pct ? n / 100 : n;
  });
  return normaliseLevels(nums);
}
function normaliseLevels(list) {
  if (!Array.isArray(list) || !list.length || list.length > 24) return null;
  if (!list.every((n) => typeof n === "number" && Number.isFinite(n) && n >= -10 && n <= 10)) return null;
  return [...new Set(list.map((n) => Math.round(n * 1e6) / 1e6))].sort((a, b) => a - b);
}
export const levelsText = (levels) => levels.join(", ");

// ---------- the saved styles, per tool ----------
const entry = (book, type) => (book[type] ||= { templates: {} });
const tidy = (book, type) => {
  const e = book[type];
  if (e && !Object.keys(e.templates || {}).length && !e.default) delete book[type];
};

export const templatesFor = (book, type) => Object.entries(book?.[type]?.templates || {}).sort(([a], [b]) => a.localeCompare(b));
export function saveTemplate(book, type, name, style) {
  const n = String(name || "").trim().slice(0, 60);
  if (!n) return null;
  entry(book, type).templates[n] = clean(style, type);
  return n;
}
export function deleteTemplate(book, type, name) {
  if (book?.[type]?.templates) delete book[type].templates[name];
  tidy(book, type);
}
// The style new drawings of `type` start with ({} when none was picked).
export const defaultFor = (book, type) => clean(book?.[type]?.default || {}, type);
export function setDefault(book, type, style) {
  const s = style ? clean(style, type) : null;
  if (s && Object.keys(s).length) entry(book, type).default = s;
  else if (book?.[type]) delete book[type].default;
  tidy(book, type);
}

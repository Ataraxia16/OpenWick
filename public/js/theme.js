// Themes. Light and Dark, plus named presets with their own palettes. Each theme is 12 colours that
// Settings → Appearance can change one by one; the change is kept per preset until "Reset to
// preset". Kept on this computer (localStorage), like the interface language, and applied as CSS
// variables on <html>, so every page, dialog and menu follows it. theme-boot.js puts the last look
// on the page before it paints; with nothing saved it follows the system's light or dark setting.
import { locx } from "./i18n.js";

export const KEY = "ow.theme"; // { preset, edits: { [preset]: { token: colour } }, light, dark }
export const CSS_KEY = "ow.theme.css"; // { base, vars } for theme-boot.js

// The colours a theme is made of, in the order Settings shows them.
export const TOKENS = ["accent", "bg", "panel", "text", "chartBg", "grid", "crosshair", "line", "upBody", "downBody", "upWick", "downWick"];
export const TOKEN_GROUPS = [
  [locx("Interface"), [["accent", locx("Accent")], ["bg", locx("Background")], ["panel", locx("Panels")], ["text", locx("Text")]]],
  [locx("Chart"), [["chartBg", locx("Chart background")], ["grid", locx("Grid")], ["crosshair", locx("Crosshair")], ["line", locx("Line charts")]]],
  [locx("Candles"), [["upBody", locx("Up candle body")], ["downBody", locx("Down candle body")], ["upWick", locx("Up wick")], ["downWick", locx("Down wick")]]],
];

// `up` and `down` colour price changes in lists and panels; the candle colours are separate, so a
// white candle body doesn't turn every rising number white. Light and Dark match app.css exactly.
export const PRESETS = [
  { id: "dark", name: locx("Dark"), base: "dark", up: "#18a57b", down: "#ef4f5e",
    colors: { accent: "#e8e8e8", bg: "#050505", panel: "#0b0b0b", text: "#dbdbdb", chartBg: "#111111", grid: "rgba(255, 255, 255, 0.05)", crosshair: "#8a8a8a", line: "#e8e8e8", upBody: "#18a57b", downBody: "#ef4f5e", upWick: "#18a57b", downWick: "#ef4f5e" } },
  { id: "light", name: locx("Light"), base: "light", up: "#0f9d6f", down: "#e5414f",
    colors: { accent: "#161616", bg: "#ffffff", panel: "#f8f9fb", text: "#131722", chartBg: "#f6f6f6", grid: "rgba(0, 0, 0, 0.06)", crosshair: "#8a8a8a", line: "#161616", upBody: "#0f9d6f", downBody: "#e5414f", upWick: "#0f9d6f", downWick: "#e5414f" } },
  { id: "graphite", name: locx("Graphite"), base: "dark", up: "#3fae7c", down: "#e2574c",
    colors: { accent: "#e0a43a", bg: "#0d0d0c", panel: "#141413", text: "#e4e1da", chartBg: "#181816", grid: "rgba(255, 244, 220, 0.06)", crosshair: "#8f897c", line: "#e0a43a", upBody: "#3fae7c", downBody: "#e2574c", upWick: "#3fae7c", downWick: "#e2574c" } },
  { id: "ember", name: locx("Ember"), base: "dark", up: "#2fb39a", down: "#e5484d",
    colors: { accent: "#f07b3f", bg: "#110b08", panel: "#18110d", text: "#eadbd0", chartBg: "#1c1410", grid: "rgba(255, 200, 160, 0.06)", crosshair: "#a0806c", line: "#f07b3f", upBody: "#2fb39a", downBody: "#e5484d", upWick: "#2fb39a", downWick: "#e5484d" } },
  { id: "moss", name: locx("Moss"), base: "dark", up: "#58c48a", down: "#e0625a",
    colors: { accent: "#9ccc7a", bg: "#090e0b", panel: "#0f1612", text: "#d7e3d9", chartBg: "#111a15", grid: "rgba(180, 230, 190, 0.06)", crosshair: "#7c9a84", line: "#9ccc7a", upBody: "#58c48a", downBody: "#e0625a", upWick: "#58c48a", downWick: "#e0625a" } },
  { id: "paper", name: locx("Paper"), base: "light", up: "#2e8b57", down: "#c0392b",
    colors: { accent: "#8a5a2b", bg: "#fbf7ef", panel: "#f3ecdf", text: "#2b241b", chartBg: "#fdfaf3", grid: "rgba(90, 60, 20, 0.08)", crosshair: "#9c8a72", line: "#8a5a2b", upBody: "#2e8b57", downBody: "#c0392b", upWick: "#2e8b57", downWick: "#c0392b" } },
  { id: "chalk", name: locx("Chalk"), base: "light", up: "#00796b", down: "#c62828",
    colors: { accent: "#0c0c0c", bg: "#ffffff", panel: "#f4f4f3", text: "#0c0c0c", chartBg: "#ffffff", grid: "rgba(0, 0, 0, 0.08)", crosshair: "#5f5f5f", line: "#0c0c0c", upBody: "#00796b", downBody: "#c62828", upWick: "#00796b", downWick: "#c62828" } },
];
export const PRESET_BY_ID = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

// ---------- colour arithmetic ----------
// "#rgb", "#rrggbb" or "rgb(a)(…)" to [r, g, b, a], or null.
export function parseColor(c) {
  const s = String(c || "").trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) {
    const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(s);
  if (m && [m[1], m[2], m[3]].every((v) => Number(v) <= 255)) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : Math.min(1, +m[4])];
  return null;
}
const hex2 = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
export const toHex = ([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
// `a` mixed toward `b` by t (0 = a, 1 = b), as #rrggbb. A see-through colour is first laid on `over`.
export function mix(a, b, t, over = "#000000") {
  const A = flat(a, over), B = flat(b, over);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
}
function flat(c, over) {
  const p = parseColor(c) || [128, 128, 128, 1], o = parseColor(over) || [0, 0, 0, 1];
  return [0, 1, 2].map((i) => p[i] * p[3] + o[i] * (1 - p[3]));
}
// What a colour looks like as a solid swatch (a grid's see-through colour, laid on the chart).
export const solid = (c, over) => toHex(flat(c, over));
export const alpha = (c, a) => {
  const [r, g, b] = parseColor(c) || [128, 128, 128];
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};
const luminance = (c) => {
  const [r, g, b] = (parseColor(c) || [0, 0, 0]).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// Black or white, whichever reads better on `c`.
export const onColor = (c) => (luminance(c) > 0.36 ? "#0f0f0f" : "#ffffff");
// Hue in degrees (0–360), or null for greys.
export function hueOf(c) {
  const [r, g, b] = (parseColor(c) || [0, 0, 0]).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.06) return null;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

// ---------- palette to CSS variables ----------
// Each variable, the colours it comes from, and how. Light and Dark untouched set none of these, so
// app.css applies as written; a change sets the variables that depend on what changed.
const VARS = {
  "--accent": [["accent"], (c) => c.accent],
  "--accent-soft": [["accent"], (c, dark) => alpha(c.accent, dark ? 0.12 : 0.08)],
  "--accent-fg": [["accent"], (c) => onColor(c.accent)],
  "--sel-border": [["accent"], (c) => alpha(c.accent, 0.7)],
  "--btn-primary-bg": [["accent"], (c) => c.accent],
  "--btn-primary-fg": [["accent"], (c) => onColor(c.accent)],
  "--bg": [["bg"], (c) => c.bg],
  "--input": [["bg"], (c) => c.bg],
  "--gutter": [["bg"], (c, dark) => mix(c.bg, dark ? "#ffffff" : "#000000", dark ? 0.06 : 0.1)],
  "--panel": [["panel"], (c) => c.panel],
  "--panel-2": [["panel", "text"], (c) => mix(c.panel, c.text, 0.05)],
  "--hover": [["panel", "text"], (c) => mix(c.panel, c.text, 0.07)],
  "--border": [["panel", "text"], (c) => mix(c.panel, c.text, 0.12)],
  "--dialog": [["panel", "text"], (c, dark) => (dark ? mix(c.panel, c.text, 0.07) : mix(c.panel, "#ffffff", 0.7))],
  "--control": [["panel", "text"], (c) => mix(c.panel, c.text, 0.17)],
  "--control-hover": [["panel", "text"], (c) => mix(c.panel, c.text, 0.1)],
  "--scroll": [["panel", "text"], (c) => mix(c.panel, c.text, 0.22)],
  "--text": [["text"], (c) => c.text],
  "--muted": [["text", "bg"], (c) => mix(c.text, c.bg, 0.42)],
  "--chart-text": [["text"], (c) => c.text],
  "--chart-bg": [["chartBg"], (c) => c.chartBg],
  "--chart-border": [["chartBg", "text"], (c) => mix(c.chartBg, c.text, 0.1)],
  "--chart-pane-sep": [["chartBg", "text"], (c) => mix(c.chartBg, c.text, 0.24)],
  "--chart-grid": [["grid"], (c) => c.grid],
  "--grid": [["grid"], (c) => c.grid],
  "--chart-crosshair": [["crosshair"], (c) => c.crosshair],
  "--chart-crosshair-label": [["crosshair"], (c) => mix(c.crosshair, "#000000", 0.35)],
  "--chart-line": [["line"], (c) => c.line],
  "--chart-hilo": [["accent"], (c) => c.accent],
  "--chart-hilo-fg": [["accent"], (c) => onColor(c.accent)],
  "--candle-up": [["upBody"], (c) => c.upBody],
  "--candle-down": [["downBody"], (c) => c.downBody],
  "--wick-up": [["upWick"], (c) => c.upWick],
  "--wick-down": [["downWick"], (c) => c.downWick],
};

// The full palette of preset `id` with `edits` laid over it (bad colours in edits are ignored).
export function paletteOf(id, edits = {}) {
  const p = PRESET_BY_ID[id] || PRESET_BY_ID.dark;
  const out = { ...p.colors };
  for (const k of TOKENS) if (edits && parseColor(edits[k])) out[k] = edits[k];
  return out;
}

// The look of preset `id` with `edits`: { base: "dark" | "light", vars: { "--name": value } }.
export function themeCss(id, edits = {}) {
  const p = PRESET_BY_ID[id] || PRESET_BY_ID.dark;
  const base = PRESET_BY_ID[p.base];
  const c = paletteOf(p.id, edits), dark = p.base === "dark";
  const vars = {};
  for (const [name, [from, fn]] of Object.entries(VARS)) if (from.some((k) => c[k] !== base.colors[k])) vars[name] = fn(c, dark);
  if (p.up !== base.up) vars["--up"] = p.up;
  if (p.down !== base.down) vars["--down"] = p.down;
  return { base: p.base, vars };
}

// ---------- the saved choice ----------
// Reads what's stored, keeping only what makes sense. `preset` is null when nothing was ever picked
// (the system's light or dark setting decides).
export function readChoice(raw) {
  let s = null;
  try {
    s = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    /* unreadable: start again */
  }
  const ok = (id, base) => (PRESET_BY_ID[id] && (!base || PRESET_BY_ID[id].base === base) ? id : null);
  const edits = {};
  for (const [id, e] of Object.entries(s?.edits || {})) {
    if (!PRESET_BY_ID[id] || !e || typeof e !== "object") continue;
    const clean = Object.fromEntries(TOKENS.filter((k) => parseColor(e[k])).map((k) => [k, e[k]]));
    if (Object.keys(clean).length) edits[id] = clean;
  }
  return { preset: ok(s?.preset), edits, light: ok(s?.light, "light") || "light", dark: ok(s?.dark, "dark") || "dark" };
}
export const systemPreset = (prefersLight) => (prefersLight ? "light" : "dark");
// Which preset shows: the one picked, or else the system's light or dark.
export const presetIn = (choice, prefersLight) => choice.preset || systemPreset(prefersLight);

// Picking a preset also makes it the one the light/dark button returns to for its kind.
export function pick(choice, id) {
  const p = PRESET_BY_ID[id];
  if (!p) return choice;
  return { ...choice, preset: id, [p.base]: id };
}
// The light/dark button: the last light preset used, or the last dark one.
export function toggled(choice, prefersLight) {
  const now = PRESET_BY_ID[presetIn(choice, prefersLight)];
  return pick(choice, now.base === "dark" ? choice.light : choice.dark);
}
export function setEdit(choice, id, token, colour) {
  const edits = { ...choice.edits, [id]: { ...(choice.edits[id] || {}) } };
  if (colour == null || colour === PRESET_BY_ID[id]?.colors[token]) delete edits[id][token];
  else edits[id][token] = colour;
  if (!Object.keys(edits[id]).length) delete edits[id];
  return { ...choice, edits };
}
export function resetEdits(choice, id) {
  const edits = { ...choice.edits };
  delete edits[id];
  return { ...choice, edits };
}

// ---------- in the browser ----------
const browser = typeof window !== "undefined" && typeof document !== "undefined";
const prefersLight = () => browser && !!window.matchMedia?.("(prefers-color-scheme: light)").matches;
const listeners = new Set();
let applied = "";

export function loadChoice() {
  try {
    return readChoice(localStorage.getItem(KEY));
  } catch {
    return readChoice(null);
  }
}
export const currentPreset = (choice = loadChoice()) => presetIn(choice, prefersLight());

// Puts `choice` on the page (and tells the charts), without saving it: Settings previews this way.
export function applyChoice(choice = loadChoice()) {
  if (!browser) return;
  const id = currentPreset(choice);
  const look = themeCss(id, choice.edits[id]);
  const root = document.documentElement;
  for (const name of [...root.style].filter((n) => n.startsWith("--"))) root.style.removeProperty(name);
  for (const [name, value] of Object.entries(look.vars)) root.style.setProperty(name, value);
  root.dataset.theme = look.base;
  root.dataset.themePreset = id; // data-theme-preset, for CSS that needs one theme
  const sig = JSON.stringify([id, look]);
  if (sig === applied) return look;
  applied = sig;
  for (const fn of listeners) {
    try {
      fn(look.base, id);
    } catch {
      /* one page's chart failing doesn't stop the others */
    }
  }
  return look;
}
export function saveChoice(choice) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
    // Nothing picked: theme-boot.js asks the system on every start instead.
    if (!choice.preset) localStorage.removeItem(CSS_KEY);
    else localStorage.setItem(CSS_KEY, JSON.stringify(themeCss(choice.preset, choice.edits[choice.preset])));
  } catch {
    /* private mode or full: it still applies to this page */
  }
  return applyChoice(choice);
}
// Called with (base, preset id) whenever the look changes: here, in another window, or with the system.
export const onThemeChange = (fn) => listeners.add(fn);
export const isPicked = () => loadChoice().preset != null;

// Before this version the light or dark choice was kept with the charts (state.settings.theme). It's
// taken over once, when nothing is saved on this computer yet, so nobody's look changes on update.
export function adoptOld(theme) {
  if (!browser || isPicked() || (theme !== "light" && theme !== "dark")) return;
  saveChoice(pick(loadChoice(), theme));
}
export const toggleTheme = () => saveChoice(toggled(loadChoice(), prefersLight()));

if (browser) {
  applyChoice();
  // Another OpenWick window or page changed it.
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) applyChoice();
  });
  // Nothing picked yet: follow the system as it switches between light and dark.
  window.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change", () => {
    if (!isPicked()) applyChoice();
  });
}

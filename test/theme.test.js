// Themes (public/js/theme.js and theme-boot.js): presets, colours to CSS variables, the saved choice,
// the light/dark button, and the script that applies the theme before a page paints.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { PRESETS, PRESET_BY_ID, TOKENS, TOKEN_GROUPS, parseColor, mix, solid, onColor, hueOf, paletteOf, themeCss, readChoice, presetIn, pick, toggled, setEdit, resetEdits } from "../public/js/theme.js";

const css = fs.readFileSync(new URL("../public/css/app.css", import.meta.url), "utf8");
// The value app.css finally gives `name` for a theme (later blocks win, as in the browser).
function cssValue(theme, name) {
  let value = null;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].replace(/\/\*[\s\S]*?\*\//g, "");
    const forTheme = sel.includes(`[data-theme="${theme}"]`) || (theme === "dark" && /(^|,)\s*:root\s*(,|$)/.test(sel.trim()));
    if (!forTheme) continue;
    const d = new RegExp(`(?:^|[;\\s])${name}\\s*:\\s*([^;]+);`).exec(m[2].replace(/\/\*[\s\S]*?\*\//g, ""));
    if (d) value = d[1].trim();
  }
  return value;
}

test("every preset has all twelve colours, a light or dark base and its own name", () => {
  assert.ok(PRESETS.length >= 6, "Light, Dark and at least four more");
  assert.equal(new Set(PRESETS.map((p) => p.id)).size, PRESETS.length);
  assert.equal(new Set(PRESETS.map((p) => p.name)).size, PRESETS.length);
  assert.deepEqual(TOKEN_GROUPS.flatMap(([, list]) => list.map(([k]) => k)).sort(), [...TOKENS].sort());
  for (const p of PRESETS) {
    assert.ok(["light", "dark"].includes(p.base), p.id);
    for (const k of TOKENS) assert.ok(parseColor(p.colors[k]), `${p.id}.${k}`);
    assert.ok(parseColor(p.up) && parseColor(p.down), p.id);
  }
});

test("no preset uses blue or violet for its accent or line charts", () => {
  for (const p of PRESETS)
    for (const k of ["accent", "line"]) {
      const h = hueOf(p.colors[k]);
      assert.ok(h == null || h < 190 || h > 300, `${p.id}.${k} ${p.colors[k]} has hue ${h}`);
    }
});

test("Light and Dark are exactly the app's own colours, so untouched they add nothing", () => {
  const map = { accent: "--accent", bg: "--bg", panel: "--panel", text: "--text", chartBg: "--chart-bg", grid: "--chart-grid", crosshair: "--chart-crosshair", line: "--chart-line", upBody: "--candle-up", downBody: "--candle-down", upWick: "--wick-up", downWick: "--wick-down" };
  for (const id of ["dark", "light"]) {
    for (const [k, name] of Object.entries(map)) assert.equal(cssValue(id, name), PRESET_BY_ID[id].colors[k], `${id} ${name}`);
    assert.equal(cssValue(id, "--up"), PRESET_BY_ID[id].up);
    assert.equal(cssValue(id, "--down"), PRESET_BY_ID[id].down);
    assert.deepEqual(themeCss(id), { base: id, vars: {} });
  }
});

test("a change sets only the variables that come from it", () => {
  const look = themeCss("dark", { accent: "#e0a43a" });
  assert.deepEqual(Object.keys(look.vars).sort(), ["--accent", "--accent-fg", "--accent-soft", "--btn-primary-bg", "--btn-primary-fg", "--chart-hilo", "--chart-hilo-fg", "--sel-border"]);
  assert.equal(look.vars["--accent-fg"], "#0f0f0f", "dark text on a light accent");
  assert.equal(themeCss("light", { accent: "#3d2a14" }).vars["--btn-primary-fg"], "#ffffff");
  const text = themeCss("light", { text: "#2b241b" }).vars;
  assert.ok(text["--text"] && text["--muted"] && text["--chart-text"] && text["--border"]);
  assert.equal(text["--bg"], undefined);
  // A named preset sets its own colours over its base, price-change colours included.
  const ember = themeCss("ember");
  assert.equal(ember.base, "dark");
  assert.equal(ember.vars["--bg"], PRESET_BY_ID.ember.colors.bg);
  assert.equal(ember.vars["--up"], PRESET_BY_ID.ember.up);
  assert.equal(ember.vars["--candle-up"], PRESET_BY_ID.ember.colors.upBody);
  // Bad colours in a saved file are ignored; an unknown preset falls back to Dark.
  assert.deepEqual(paletteOf("dark", { bg: "red; x" }), PRESET_BY_ID.dark.colors);
  assert.equal(themeCss("nope").base, "dark");
});

test("colour arithmetic", () => {
  assert.deepEqual(parseColor("#abc"), [170, 187, 204, 1]);
  assert.deepEqual(parseColor("rgba(10, 20, 30, 0.5)"), [10, 20, 30, 0.5]);
  for (const bad of ["", "red", "#12345", "rgb(300, 0, 0)", "url(x)"]) assert.equal(parseColor(bad), null, bad);
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(solid("rgba(255, 255, 255, 0.1)", "#000000"), "#1a1a1a");
  assert.equal(onColor("#ffffff"), "#0f0f0f");
  assert.equal(onColor("#111111"), "#ffffff");
  assert.equal(hueOf("#808080"), null);
  assert.equal(Math.round(hueOf("#ff0000")), 0);
  assert.equal(Math.round(hueOf("#0000ff")), 240);
});

test("the saved choice: nothing picked follows the system; the button swaps light and dark", () => {
  const none = readChoice(null);
  assert.deepEqual(none, { preset: null, edits: {}, light: "light", dark: "dark" });
  assert.equal(presetIn(none, true), "light");
  assert.equal(presetIn(none, false), "dark");
  let c = pick(none, "ember");
  assert.equal(c.dark, "ember");
  c = pick(c, "paper");
  assert.deepEqual([c.preset, c.light, c.dark], ["paper", "paper", "ember"]);
  c = toggled(c, false);
  assert.equal(c.preset, "ember", "back to the last dark theme used");
  assert.equal(toggled(c, false).preset, "paper");
  // From the system's look, the button picks the other kind.
  assert.equal(toggled(none, true).preset, "dark");
  // Saved files are read carefully.
  const odd = readChoice(JSON.stringify({ preset: "nope", light: "ember", dark: "moss", edits: { ember: { accent: "#ffaa00", bg: "javascript:x", foo: "#fff" }, nope: { bg: "#000" } } }));
  assert.deepEqual(odd, { preset: null, edits: { ember: { accent: "#ffaa00" } }, light: "light", dark: "moss" });
  assert.deepEqual(readChoice("{not json").preset, null);
});

test("edits are kept per preset; setting a preset's own colour or Reset to preset removes them", () => {
  let c = pick(readChoice(null), "moss");
  c = setEdit(c, "moss", "accent", "#ffcc00");
  c = setEdit(c, "moss", "grid", "#222222");
  assert.deepEqual(c.edits, { moss: { accent: "#ffcc00", grid: "#222222" } });
  c = setEdit(c, "moss", "accent", PRESET_BY_ID.moss.colors.accent);
  assert.deepEqual(c.edits, { moss: { grid: "#222222" } });
  c = setEdit(c, "dark", "text", "#ffffff");
  c = resetEdits(c, "moss");
  assert.deepEqual(c.edits, { dark: { text: "#ffffff" } });
  assert.equal(paletteOf("dark", c.edits.dark).text, "#ffffff");
});

test("theme-boot.js applies the saved look before paint, or the system's light or dark", () => {
  const code = fs.readFileSync(new URL("../public/js/theme-boot.js", import.meta.url), "utf8");
  const run = (stored, prefersLight) => {
    const attrs = {}, style = {};
    const ctx = {
      localStorage: { getItem: (k) => (k === "ow.theme.css" ? stored : null) },
      window: { matchMedia: () => ({ matches: prefersLight }) },
      document: { documentElement: { setAttribute: (k, v) => (attrs[k] = v), style: { setProperty: (k, v) => (style[k] = v) } } },
    };
    vm.runInNewContext(code, ctx);
    return { theme: attrs["data-theme"], style };
  };
  assert.deepEqual(run(null, true), { theme: "light", style: {} });
  assert.deepEqual(run(null, false), { theme: "dark", style: {} });
  assert.deepEqual(run("{broken", true).theme, "light");
  const saved = JSON.stringify({ base: "dark", vars: { "--bg": "#110b08", "bad name": "x", "--n": 5 } });
  assert.deepEqual(run(saved, true), { theme: "dark", style: { "--bg": "#110b08" } });
  // What theme.js saves for a preset is what the boot script puts on the page.
  const ember = themeCss("ember");
  assert.deepEqual(run(JSON.stringify(ember), true).style, ember.vars);
});

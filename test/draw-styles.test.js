// Drawing style templates (public/js/draw-styles.js): what a style holds, saving, defaults, reset,
// and Fibonacci levels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { styleOf, applyStyle, resetStyle, sameStyle, parseLevels, levelsOf, levelsText, templatesFor, saveTemplate, deleteTemplate, defaultFor, setDefault } from "../public/js/draw-styles.js";
import { DrawingLayer, FIB_LEVELS, FIBEXT_LEVELS } from "../public/js/drawings.js";

test("a style is the look without the place: colour, thickness, line style and fib levels", () => {
  const d = { id: "a", type: "fib", points: [{ time: 1, price: 2 }], color: "#ff9800", width: 3, dash: "dashed", levels: [0, 0.5, 1], locked: true, text: "x" };
  assert.deepEqual(styleOf(d), { color: "#ff9800", width: 3, dash: "dashed", levels: [0, 0.5, 1] });
  assert.deepEqual(styleOf({ type: "trend", dash: "solid" }), {});
  // Levels belong to the Fibonacci tools only.
  assert.deepEqual(styleOf({ type: "trend", levels: [1] }), {});
});

test("applying a style replaces the whole look and leaves the points, text and lock alone", () => {
  const d = { id: "b", type: "trend", points: [{ time: 1, price: 2 }], color: "#000000", width: 4, dash: "dotted", locked: true };
  applyStyle(d, { color: "#4caf50" });
  assert.deepEqual(d, { id: "b", type: "trend", points: [{ time: 1, price: 2 }], locked: true, color: "#4caf50" });
  // Saved files are read back carefully: unknown keys and bad values are dropped.
  applyStyle(d, { color: "url(javascript:x)", width: 99, dash: "wavy", points: [], hidden: true });
  assert.deepEqual(Object.keys(d).sort(), ["id", "locked", "points", "type"]);
  const f = { type: "fibext", points: [], levels: [0, 1] };
  applyStyle(f, { levels: [2, 0, 1, 1] });
  assert.deepEqual(f.levels, [0, 1, 2]);
  resetStyle(f);
  assert.equal(f.levels, undefined);
  assert.deepEqual(levelsOf(f), FIBEXT_LEVELS);
  assert.deepEqual(levelsOf({ type: "fib" }), FIB_LEVELS);
  assert.ok(sameStyle({ width: 2, color: "#fff" }, { color: "#fff", width: 2 }));
  assert.ok(!sameStyle({ width: 2 }, { width: 3 }));
});

test("fib levels are typed as a list of numbers", () => {
  assert.deepEqual(parseLevels("0, 0.382, 0.618, 1"), [0, 0.382, 0.618, 1]);
  assert.deepEqual(parseLevels("1;0  0.5 0.5"), [0, 0.5, 1]);
  assert.deepEqual(parseLevels("0% 61.8% 100% 161.8%"), [0, 0.618, 1, 1.618]);
  assert.deepEqual(parseLevels("-0.272, 1.272"), [-0.272, 1.272]);
  for (const bad of ["", "  ", "a, 1", "0, 1e9", Array(25).fill(1).map((_, i) => i / 10).join(",")]) assert.equal(parseLevels(bad), null, bad);
  assert.equal(levelsText([0, 0.5, 1]), "0, 0.5, 1");
});

test("styles are kept per tool, and one can be the default for new drawings", () => {
  const book = {};
  assert.equal(saveTemplate(book, "trend", "  Support  ", { color: "#4caf50", width: 2 }), "Support");
  saveTemplate(book, "trend", "Resistance", { color: "#f23645", dash: "dashed" });
  saveTemplate(book, "fib", "Short fib", { levels: [0, 0.5, 1] });
  assert.equal(saveTemplate(book, "trend", "   ", {}), null);
  assert.deepEqual(templatesFor(book, "trend").map(([n]) => n), ["Resistance", "Support"]);
  assert.deepEqual(templatesFor(book, "rect"), []);
  assert.deepEqual(defaultFor(book, "trend"), {});
  setDefault(book, "trend", { width: 3 });
  assert.deepEqual(defaultFor(book, "trend"), { width: 3 });
  setDefault(book, "trend", null);
  assert.deepEqual(defaultFor(book, "trend"), {});
  deleteTemplate(book, "trend", "Support");
  deleteTemplate(book, "trend", "Resistance");
  assert.equal(book.trend, undefined, "an empty tool entry is tidied away");
  assert.deepEqual(book.fib.templates["Short fib"], { levels: [0, 0.5, 1] });
  // An empty style as the default means the standard look.
  setDefault(book, "rect", {});
  assert.equal(book.rect, undefined);
});

test("a fib extension with its own levels is drawn and picked at those levels", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const d = { type: "fibext", points: [{ time: 10, price: 100 }, { time: 50, price: 200 }, { time: 60, price: 150 }] };
  layer.setItems([d]);
  // Standard levels reach 2.618 of the move from c: y = 150 + 100 * 2.618 = 411.8.
  assert.equal(layer.hitTest(70, 400), d);
  d.levels = [0, 0.5];
  assert.equal(layer.hitTest(70, 400), null);
  assert.equal(layer.hitTest(70, 190), d);
});

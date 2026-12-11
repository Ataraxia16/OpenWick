// Favorite drawing tools (public/js/fav-tools.js): the starred list and where its bar sits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { favList, toggleFav, placeBar } from "../public/js/fav-tools.js";
import { TOOL_BY_ID } from "../public/js/drawings.js";

const known = new Set(Object.keys(TOOL_BY_ID));

test("the starred list keeps real tools, in the order starred, once each", () => {
  assert.deepEqual(favList(["trend", "fib", "trend", "cursor", "nonsense", 7], known), ["trend", "fib"]);
  assert.deepEqual(favList(undefined, known), []);
  assert.deepEqual(favList("trend", known), []);
  let list = toggleFav([], "hline");
  list = toggleFav(list, "rect");
  assert.deepEqual(list, ["hline", "rect"]);
  assert.deepEqual(toggleFav(list, "hline"), ["rect"]);
});

test("the bar stays inside the charts, and starts at the top in the middle", () => {
  assert.deepEqual(placeBar(null, 100, 30, 800, 600), { x: 350, y: 6 });
  assert.deepEqual(placeBar({ x: 200, y: 300 }, 100, 30, 800, 600), { x: 200, y: 300 });
  assert.deepEqual(placeBar({ x: -50, y: -9 }, 100, 30, 800, 600), { x: 6, y: 6 });
  assert.deepEqual(placeBar({ x: 5000, y: 5000 }, 100, 30, 800, 600), { x: 694, y: 564 });
  // Charts narrower than the bar: it keeps to the left edge.
  assert.deepEqual(placeBar({ x: 40, y: 10 }, 300, 30, 200, 100), { x: 6, y: 10 });
});

test("starred intervals keep their order, are written one way and must be ones the chart can draw", async () => {
  const { favTfList, toggleFav } = await import("../public/js/fav-tools.js");
  const { parseIntervalInput } = await import("../public/js/keys.js");
  const { parseTf } = await import("../public/lib/series.js");
  const norm = (t) => parseIntervalInput(t) || t;
  const valid = (t) => {
    try {
      parseTf(t);
      return true;
    } catch {
      return false;
    }
  };
  assert.deepEqual(favTfList(["4h", "45m", "1D", "60m", "1h", "nope", 5, "4h"], norm, valid), ["4h", "45m", "1D", "1h"]);
  assert.deepEqual(favTfList(null, norm, valid), []);
  // A custom interval stars like any other and goes on the end; starring again removes it.
  let favs = toggleFav(["1h", "4h"], norm("45"));
  assert.deepEqual(favs, ["1h", "4h", "45m"]);
  favs = toggleFav(favs, "1h");
  assert.deepEqual(favs, ["4h", "45m"]);
  assert.deepEqual(favTfList(["1M", "1m", "2W", "3s"], norm, valid), ["1M", "1m", "2W", "3s"], "months and minutes stay apart");
});

test("recently used indicators: newest first, no repeats, at most twelve", async () => {
  const { recentList, RECENT_MAX } = await import("../public/js/fav-tools.js");
  assert.deepEqual(recentList(undefined, "rsi"), ["rsi"]);
  assert.deepEqual(recentList(["ema", "rsi", "macd"], "rsi"), ["rsi", "ema", "macd"], "used again: back to the top");
  assert.deepEqual(recentList(["ema", "ema", 5, "", null], "vwap"), ["vwap", "ema"], "a damaged saved list is tidied");
  const full = Array.from({ length: RECENT_MAX }, (_, i) => `i${i}`);
  const next = recentList(full, "strat:ex:EMA cross");
  assert.equal(next.length, RECENT_MAX);
  assert.equal(next[0], "strat:ex:EMA cross");
  assert.ok(!next.includes(`i${RECENT_MAX - 1}`), "the oldest drops off");
});

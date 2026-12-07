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

// Typing exact points for a drawing (public/js/point-edit.js). Local times are checked in a fixed
// time zone so the test means the same everywhere.
process.env.TZ = "Asia/Tokyo";
import { test } from "node:test";
import assert from "node:assert/strict";
import { pointFields, timeMode, timeToInput, inputToTime, priceToInput, inputToPrice, priceDigits, applyInputs } from "../public/js/point-edit.js";

test("each tool gets the fields that mean something for it", () => {
  const two = [{ time: 1, price: 1 }, { time: 2, price: 2 }];
  assert.deepEqual(pointFields({ type: "trend", points: two }).map((f) => [f.label, f.n, f.time, f.price]), [["Point {n}", 1, true, true], ["Point {n}", 2, true, true]]);
  assert.deepEqual(pointFields({ type: "long", points: two }).map((f) => f.label), ["Entry", "Stop loss"]);
  assert.deepEqual(pointFields({ type: "hline", points: [two[0]] }).map((f) => [f.time, f.price]), [[false, true]]);
  assert.deepEqual(pointFields({ type: "vline", points: [two[0]] }).map((f) => [f.time, f.price]), [[true, false]]);
  assert.equal(pointFields({ type: "brush", points: two }), null);
  assert.equal(pointFields({ type: "trend", points: [] }), null);
});

test("times show as the chart's axis does and read back to the same moment", () => {
  const t = Date.UTC(2026, 11, 4, 3, 45, 30) / 1000;
  assert.equal(timeMode(false, false), "date");
  assert.equal(timeMode(true, true), "utc");
  assert.equal(timeMode(true, false), "local");
  assert.equal(timeToInput(t, "date"), "2026-12-04");
  assert.equal(timeToInput(t, "utc"), "2026-12-04T03:45");
  assert.equal(timeToInput(t, "utc", true), "2026-12-04T03:45:30");
  assert.equal(timeToInput(t, "local"), "2026-12-04T12:45"); // Tokyo is UTC+9
  assert.equal(inputToTime("2026-12-04T12:45:30", "local"), t);
  assert.equal(inputToTime("2026-12-04T03:45:30", "utc"), t);
  assert.equal(inputToTime("2026-12-04", "date"), Date.UTC(2026, 11, 4) / 1000);
  for (const bad of ["", "2026-02-31", "2026-13-01", "4 Dec 2026"]) assert.equal(inputToTime(bad, "date"), null, bad);
  for (const bad of ["2026-12-04", "2026-12-04T25:00", "2026-02-30T10:00"]) assert.equal(inputToTime(bad, "utc"), null, bad);
});

test("prices show with the chart's decimals and read back as numbers", () => {
  assert.deepEqual([priceDigits(25000), priceDigits(12.3), priceDigits(0.05), priceDigits(0.0004)], [2, 4, 6, 8]);
  assert.equal(priceToInput(25337.599609375), "25337.6");
  assert.equal(priceToInput(0.123456789), "0.123457");
  assert.equal(priceToInput(1.5, 30000), "1.5");
  assert.equal(inputToPrice(" 1234.5 "), 1234.5);
  assert.equal(inputToPrice("-3"), -3);
  for (const bad of ["", "abc", "1,234.5"]) assert.equal(inputToPrice(bad), null, bad);
});

test("only the fields that were changed move; an unreadable one is pointed out", () => {
  const a = { time: Date.UTC(2026, 10, 2) / 1000 + 37, price: 25337.599609375 };
  const b = { time: Date.UTC(2026, 11, 1) / 1000, price: 26150.55 };
  const d = { type: "trend", points: [a, b] };
  const same = [{ time: "2026-11-02", price: "25337.6" }, { time: "2026-12-01", price: "26150.55" }];
  // Nothing typed: the points keep their exact values, seconds and long decimals included.
  assert.deepEqual(applyInputs(d, same, "date", 26000).points, [a, b]);
  const r = applyInputs(d, [same[0], { time: "2026-12-03", price: "26200" }], "date", 26000);
  assert.deepEqual(r.points, [a, { time: Date.UTC(2026, 11, 3) / 1000, price: 26200 }]);
  assert.notEqual(r.points[0], a, "a copy, so cancelling changes nothing");
  assert.deepEqual(applyInputs(d, [same[0], { time: "2026-12-03", price: "x" }], "date", 26000), { error: { i: 1, field: "price" } });
  assert.deepEqual(applyInputs(d, [{ time: "2026-02-31", price: "1" }, same[1]], "date", 26000), { error: { i: 0, field: "time" } });
  // A horizontal line has no time field, so a time typed for it is ignored.
  const h = { type: "hline", points: [{ time: 5, price: 100 }] };
  assert.deepEqual(applyInputs(h, [{ time: "2026-01-01", price: "101" }], "date", 100).points, [{ time: 5, price: 101 }]);
});

// Quick measure (public/js/quick-measure.js): Shift + click on the chart measures price change,
// percent, bars and time between two points. The numbers and the label text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { measureStats, elapsedParts, formatElapsed, measureLines } from "../public/js/quick-measure.js";

// Hourly bars with an overnight gap: bar positions 0..6 at these times.
const T0 = Date.UTC(2026, 11, 4, 14, 30) / 1000;
const times = [0, 1, 2, 3, 4, 5, 6].map((i) => T0 + (i < 4 ? i : i + 15) * 3600);
const logicalOf = (t) => {
  const i = times.findIndex((x) => x >= t);
  return i < 0 ? times.length - 1 + (t - times.at(-1)) / 3600 : i;
};

test("price change, percent, bars and time between two points", () => {
  const st = measureStats({ time: times[1], price: 200 }, { time: times[5], price: 210 }, logicalOf);
  assert.equal(st.diff, 10);
  assert.equal(st.pct, 5);
  assert.equal(st.bars, 4, "bars as the chart shows them, the overnight gap not counted");
  assert.equal(st.secs, 19 * 3600, "time as the clock counts it");
  const back = measureStats({ time: times[5], price: 210 }, { time: times[1], price: 200 }, logicalOf);
  assert.equal(back.bars, -4);
  assert.ok(Math.abs(back.pct - -4.7619) < 1e-3);
  assert.equal(measureStats({ time: times[0], price: 0 }, { time: times[1], price: 5 }, logicalOf).pct, null, "no percent from zero");
});

test("elapsed time shows at most two units, largest first", () => {
  assert.deepEqual(elapsedParts(45 * 60), { minutes: 45 });
  assert.deepEqual(elapsedParts(5.5 * 3600), { hours: 5, minutes: 30 });
  assert.deepEqual(elapsedParts(3 * 86400 + 4 * 3600 + 59 * 60), { days: 3, hours: 4 });
  assert.deepEqual(elapsedParts(2 * 86400), { days: 2 });
  assert.deepEqual(elapsedParts(400 * 86400), { years: 1, days: 35 });
  assert.deepEqual(elapsedParts(0), { minutes: 0 });
  assert.deepEqual(elapsedParts(-3600), { hours: 1 });
  const en = formatElapsed(3 * 86400 + 4 * 3600, "en");
  assert.match(en, /^3\s?d\s4\s?h$/, en);
  assert.match(formatElapsed(-2 * 3600, "en"), /^−2\s?h$/);
  if (typeof Intl.DurationFormat === "function") {
    assert.match(formatElapsed(86400 + 13 * 3600, "ja"), /日.*時間/);
    assert.match(formatElapsed(5 * 3600, "zh-CN"), /小时/);
  }
});

test("the label's two lines", () => {
  const fmt = (v) => v.toFixed(2);
  const [a, b] = measureLines({ diff: 3.25, pct: 1.4213, bars: 12, secs: 5 * 3600 }, fmt);
  assert.equal(a, "+3.25 (+1.42%)");
  assert.match(b, /^12 bars, 5\s?h$/);
  assert.equal(measureLines({ diff: -2, pct: -1, bars: 1, secs: 3600 }, fmt)[0], "−2.00 (−1.00%)");
  assert.match(measureLines({ diff: -2, pct: -1, bars: -1, secs: -3600 }, fmt)[1], /^−1 bar, −1\s?h$/);
  assert.equal(measureLines({ diff: 0, pct: 0, bars: 0, secs: 0 }, fmt)[0], "0.00 (0.00%)");
  assert.match(measureLines({ diff: 1, pct: 1, bars: -4, secs: -4 * 3600 }, fmt)[1], /^−4 bars, −4\s?h$/);
});

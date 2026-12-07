// US extended hours: pre-market (04:00–09:30) and after-hours (16:00–20:00) bars on intraday charts
// of US stocks. Session-aligned bars, the countdown, Yahoo's bars, the day indicators that start
// again each day, and that other markets read as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXCHANGES, sessionBucket, sessionPhase, sessionNow, barCloseIn, extendedOk, dayShift, sessionsOf } from "../public/lib/markets.js";
import { resample } from "../public/lib/series.js";
import { compute, periodKey } from "../public/lib/indicators.js";
import { inUsSession } from "../lib/feeds.js";
import { parseYahoo } from "../lib/providers.js";

// New York wall time to UTC seconds: summer (EDT, UTC−4) on 2026-07-06, winter (EST, UTC−5) on 2026-12-07.
const NY = { summer: [2026, 6, 6, 4], winter: [2026, 11, 7, 5] };
const ny = (season, h, m = 0, dayPlus = 0) => {
  const [y, mo, d, off] = NY[season];
  return Date.UTC(y, mo, d + dayPlus, h + off, m) / 1000;
};
const hm = (season, t) => {
  const off = NY[season][3];
  const d = new Date((t - off * 3600) * 1000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

test("which part of the day a US bar falls in, summer and winter", () => {
  for (const s of ["summer", "winter"]) {
    assert.equal(sessionPhase("US", ny(s, 3, 59)), null, s);
    assert.equal(sessionPhase("US", ny(s, 4)), "pre", s);
    assert.equal(sessionPhase("US", ny(s, 9, 29)), "pre", s);
    assert.equal(sessionPhase("US", ny(s, 9, 30)), "regular", s);
    assert.equal(sessionPhase("US", ny(s, 15, 59)), "regular", s);
    assert.equal(sessionPhase("US", ny(s, 16)), "post", s);
    assert.equal(sessionPhase("US", ny(s, 19, 59)), "post", s);
    assert.equal(sessionPhase("US", ny(s, 20)), null, s);
  }
  assert.equal(sessionPhase("NSE", ny("winter", 5)), null, "other markets have no extended sessions");
});

test("bars line up with each session's start: 04:00, 09:30 and 16:00", () => {
  const hour = (s, h, m) => hm(s, sessionBucket("US", ny(s, h, m), 3600, true));
  for (const s of ["summer", "winter"]) {
    assert.equal(hour(s, 4, 10), "04:00");
    assert.equal(hour(s, 9, 15), "09:00", "the half bar before the open");
    assert.equal(hour(s, 9, 30), "09:30");
    assert.equal(hour(s, 10, 29), "09:30");
    assert.equal(hour(s, 15, 45), "15:30", "the half bar before the close");
    assert.equal(hour(s, 16, 5), "16:00");
    assert.equal(hour(s, 19, 59), "19:00");
    assert.equal(hm(s, sessionBucket("US", ny(s, 12, 0), 4 * 3600, true)), "09:30");
    assert.equal(hm(s, sessionBucket("US", ny(s, 9, 0), 4 * 3600, true)), "08:00");
    // Regular hours only: the 16:00 closing print stays in the last bar.
    assert.equal(hm(s, sessionBucket("US", ny(s, 16, 0), 300, false)), "15:55");
    assert.equal(hm(s, sessionBucket("US", ny(s, 16, 0), 3600, false)), "15:30");
    assert.equal(hm(s, sessionBucket("US", ny(s, 11, 0), 2 * 3600, false)), "09:30", "2h bars start at the open");
  }
});

test("resampling extended 5m bars into hours gives the extended day's bars", () => {
  const bars = [];
  for (let t = ny("winter", 4); t < ny("winter", 20); t += 300) bars.push({ time: t, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 });
  const hours = resample(bars, "1h", (t) => sessionBucket("US", t, 3600, true));
  assert.deepEqual(hours.map((b) => hm("winter", b.time)), ["04:00", "05:00", "06:00", "07:00", "08:00", "09:00", "09:30", "10:30", "11:30", "12:30", "13:30", "14:30", "15:30", "16:00", "17:00", "18:00", "19:00"]);
  assert.equal(hours[5].volume, 60, "09:00 holds six 5m bars");
  assert.equal(hours[12].volume, 60, "15:30 holds six 5m bars");
  assert.equal(hours.reduce((a, b) => a + b.volume, 0), bars.length * 10);
  // Without a bucket function, resampling is unchanged (UTC hours).
  assert.deepEqual(resample(bars, "1h").map((b) => b.time % 3600), resample(bars, "1h").map(() => 0));
});

test("the countdown and the open/closed state count extended sessions only when asked", () => {
  for (const s of ["summer", "winter"]) {
    assert.equal(barCloseIn("US", 3600, ny(s, 5, 20)), null, "regular hours: closed at 05:20");
    assert.equal(barCloseIn("US", 3600, ny(s, 5, 20), true), 40 * 60);
    assert.equal(barCloseIn("US", 3600, ny(s, 9, 10), true), 20 * 60, "the 09:00 bar ends at 09:30");
    assert.equal(barCloseIn("US", 3600, ny(s, 9, 40), true), 50 * 60);
    assert.equal(barCloseIn("US", 900, ny(s, 17, 5), true), 10 * 60);
    assert.equal(barCloseIn("US", 900, ny(s, 17, 5)), null);
    // A daily bar keeps to the regular session.
    assert.equal(barCloseIn("US", 86400, ny(s, 5, 0), true), null);
    assert.equal(barCloseIn("US", 86400, ny(s, 15, 0), true), 3600);
    assert.equal(sessionNow("US", ny(s, 5) * 1000).open, false);
    assert.equal(sessionNow("US", ny(s, 5) * 1000, true).open, true);
    assert.equal(sessionNow("US", ny(s, 20, 30) * 1000, true).open, false);
  }
  assert.equal(sessionNow("US", ny("winter", 5, 0, 5) * 1000, true).open, false, "Saturday");
  // Other markets ignore ext.
  for (const k of Object.keys(EXCHANGES)) if (k !== "US") assert.deepEqual(sessionsOf(k, true), EXCHANGES[k].sessions, k);
  const t = Date.UTC(2026, 11, 7, 10, 2) / 1000;
  assert.equal(barCloseIn("LSE", 300, t, true), barCloseIn("LSE", 300, t));
});

test("which symbols can show extended hours, and the day shift", () => {
  for (const id of ["US:AAPL", "YAHOO:AAPL", "US:SPY"]) assert.equal(extendedOk(id), true, id);
  for (const id of ["YAHOO:^GSPC", "YAHOO:RELIANCE.NS", "NSE:NIFTY", "BINANCE:BTCUSDT", "YAHOO:SHEL.L", "FX:EURUSD"]) assert.equal(extendedOk(id), false, id);
  assert.equal(dayShift("US:AAPL", true), -5 * 3600);
  assert.equal(dayShift("US:AAPL", false), 0, "daily bars are dated already");
  assert.equal(dayShift("YAHOO:RELIANCE.NS", true), 0);
  assert.equal(inUsSession(ny("winter", 5)), false);
  assert.equal(inUsSession(ny("winter", 5), true), true);
  assert.equal(inUsSession(ny("summer", 19, 59), true), true);
  assert.equal(inUsSession(ny("summer", 20), true), false);
});

test("a winter after-hours bar stays in its New York day for VWAP and pivots", () => {
  const late = ny("winter", 19, 30); // 00:30 UTC the next day
  assert.notEqual(periodKey(late, "day"), periodKey(ny("winter", 4), "day"), "UTC dates split the day");
  assert.equal(periodKey(late, "day", -5 * 3600), periodKey(ny("winter", 4), "day", -5 * 3600));
  assert.notEqual(periodKey(ny("winter", 4, 0, 1), "day", -5 * 3600), periodKey(late, "day", -5 * 3600));
  // VWAP over two extended days resets once, at 04:00 on the second.
  const bars = [];
  for (const d of [0, 1])
    for (let t = ny("winter", 4, 0, d); t < ny("winter", 20, 0, d); t += 3600)
      bars.push({ time: t, open: 10 + d * 10, high: 10 + d * 10, low: 10 + d * 10, close: 10 + d * 10, volume: 100 });
  const resets = (r) => r.value.filter((v, i) => i && v !== r.value[i - 1]).length;
  const shifted = compute("vwap", bars, { _dayShift: -5 * 3600 });
  assert.equal(resets(shifted), 1);
  assert.equal(shifted.value[bars.findIndex((b) => b.time === ny("winter", 4, 0, 1))], 20);
  const tagged = bars.slice();
  tagged.dayShift = -5 * 3600;
  assert.deepEqual(compute("vwap", tagged).value, shifted.value, "the shift can ride on the bars (alerts, tester)");
  // Without a shift the day follows UTC, as before: the winter 19:00 bar (00:00 UTC) opens a day that
  // the next morning's bars then join.
  assert.equal(compute("vwap", bars).value[bars.findIndex((b) => b.time === ny("winter", 4, 0, 1))], 15);
  assert.equal(periodKey(late, "day"), periodKey(late, "day", 0), "the shift doesn't stick after compute");
});

test("Yahoo's extended bars: 09:00 and 09:30 stay apart, and the latest trade joins its bar", () => {
  const chart = (timestamp, rows) => ({ chart: { result: [{ meta: { gmtoffset: -18000 }, timestamp,
    indicators: { quote: [{ open: rows.map((r) => r?.[0] ?? null), high: rows.map((r) => r?.[1] ?? null),
      low: rows.map((r) => r?.[2] ?? null), close: rows.map((r) => r?.[3] ?? null), volume: rows.map((r) => r?.[4] ?? null) }] } }] } });
  const ts = [ny("winter", 8), ny("winter", 9), ny("winter", 9, 30), ny("winter", 10, 30), ny("winter", 10, 41, 0)];
  const rows = [[1, 2, 1, 2, 5], [2, 3, 2, 3, 6], [3, 4, 3, 4, 7], [4, 5, 4, 5, 8], [5.5, 5.5, 5.5, 5.5, 0]];
  const bucket = (t) => sessionBucket("US", t, 3600, true);
  const bars = parseYahoo(chart(ts, rows), "1h", bucket);
  assert.deepEqual(bars.map((b) => hm("winter", b.time)), ["08:00", "09:00", "09:30", "10:30"]);
  assert.deepEqual([bars[3].open, bars[3].high, bars[3].close], [4, 5.5, 5.5]);
  // The point at 09:41 while the 09:30 bar is still empty opens it as a forming bar.
  const early = parseYahoo(chart([ny("winter", 9), ny("winter", 9, 30), ny("winter", 9, 41)], [[2, 3, 2, 3, 6], null, [3.2, 3.2, 3.2, 3.2, 0]]), "1h", bucket);
  assert.deepEqual(early.map((b) => hm("winter", b.time)), ["09:00", "09:30"]);
  assert.equal(early[1].forming, true);
  assert.equal(early[1].open, 3);
  // Without session buckets, the old rule folds 09:30 into the 09:00 bar: why US bars use them.
  assert.deepEqual(parseYahoo(chart(ts, rows), "1h").map((b) => hm("winter", b.time)), ["08:00", "09:00", "10:00"]);
});

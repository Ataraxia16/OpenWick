import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "ow-alert-freshness-"));
process.env.OW_DATA_DIR = dir;
const alerts = await import("../lib/alerts.js");
const store = await import("../lib/store.js");
after(() => rmSync(dir, { recursive: true, force: true }));

const now = Date.parse("2026-12-17T07:00:00Z"); // 12:30 IST while NSE is open
const symbol = "YAHOO:RELIANCE.NS";
const time = now / 1000 - 120;
const candles = [time - 120, time - 60, time].map((t) => ({ time: t, close: 101 }));
const payload = { symbol, left: "close", op: ">", right: 100 };
const response = (fields) => ({ symbol, provider: "Yahoo", candles, ...fields });
const lookup = (a) => alerts.history().find((event) => event.alertId === a.id);
const run = (fields, when = now) => alerts.evaluate({ load: () => response(fields), now: () => when });

test("stale fallback is labeled and doesn't consume an opted-in one-shot alert", async () => {
  const ordinary = alerts.add(payload);
  const guarded = alerts.add({ ...payload, skipStale: true });
  try {
    await run({ stale: true });
    assert.deepEqual(lookup(ordinary).marketData, { provider: "Yahoo", status: "stale" });
    assert.equal(lookup(guarded), undefined);
    assert.equal(guarded.lastBar, null);
    assert.equal(guarded.fired, 0);
    assert.equal(guarded.active, true);

    // The same candle can still trigger after the provider recovers.
    await run({ quote: { mode: "delayed", time: time + 13, delayMinutes: 20 } });
    await run({ quote: { mode: "delayed", time: time + 13, delayMinutes: 20 } });
    const hits = alerts.history().filter((e) => e.alertId === guarded.id);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].barTime, time);
    assert.deepEqual(hits[0].marketData, { provider: "Yahoo", status: "delayed", quoteTime: time + 13, ageSeconds: 107 });
  } finally {
    for (const a of [ordinary, guarded]) alerts.remove(a.id);
  }
});

test("a watchlist can skip one stale symbol without consuming it", async () => {
  const other = "YAHOO:TCS.NS";
  store.write("state", { watchlists: { Stocks: [symbol, other] } });
  const a = alerts.add({ ...payload, watchlist: "Stocks", skipStale: true });
  try {
    await alerts.evaluate({ load: (id) => response({ symbol: id, stale: id === symbol }), now: () => now });
    assert.equal(a.fired, 1);
    assert.equal(a.lastBars[symbol], undefined);
    assert.equal(lookup(a).symbol, other);
    assert.equal(lookup(a).marketData.status, "unknown");
    await run({});
    assert.equal(a.fired, 2);
    assert.equal(lookup(a).symbol, symbol);
  } finally {
    alerts.remove(a.id);
  }
});

test("provider age marks data stale during the session but not simply because the market closed", async () => {
  const open = alerts.add(payload);
  const quote = { mode: "delayed", time: time - 3600, delayMinutes: 20 };
  try {
    await run({ quote });
    assert.equal(lookup(open).marketData.status, "stale");
  } finally {
    alerts.remove(open.id);
  }
  const closed = alerts.add(payload);
  try {
    await run({ quote }, now + 5 * 3600 * 1000);
    assert.equal(lookup(closed).marketData.status, "delayed");
  } finally {
    alerts.remove(closed.id);
  }
});

test("invalid future quote times don't appear in notifications, and skipStale validates on change", async () => {
  assert.throws(() => alerts.add({ ...payload, skipStale: "true" }), /skipStale/);
  const a = alerts.add({ ...payload, skipStale: true });
  try {
    assert.throws(() => alerts.update(a.id, { skipStale: 1 }), /skipStale/);
    assert.equal(alerts.update(a.id, { skipStale: false }).skipStale, false);
    await run({ quote: { mode: "live", time: now / 1000 + 60 } });
    assert.deepEqual(lookup(a).marketData, { provider: "Yahoo", status: "unknown" });
  } finally {
    alerts.remove(a.id);
  }
});

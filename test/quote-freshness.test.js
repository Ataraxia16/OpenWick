import { test } from "node:test";
import assert from "node:assert/strict";
import { quoteFreshness, quoteTime, yahooQuote } from "../public/lib/quote-freshness.js";

const now = 1796666400;
test("Yahoo uses the upstream regular quote time, not the poll or candle time", () => {
  assert.deepEqual(yahooQuote({ regularMarketTime: now - 300, exchangeDataDelayedBy: 15 }), {
    time: now - 300, mode: "delayed", delayMinutes: 15,
  });
  assert.deepEqual(yahooQuote({ regularMarketTime: now }, { extended: true }), { time: null, mode: "unknown" });
  assert.equal(quoteTime("1796666400"), null);
  assert.deepEqual(yahooQuote({}), { time: null, mode: "unknown" });
});

test("recent verified live stream updates are live; interrupted or old ones are stale", () => {
  assert.equal(quoteFreshness({ time: now - 1, mode: "live" }, { now, trading: true }), "live");
  assert.equal(quoteFreshness({ time: now - 61, mode: "live" }, { now, trading: true }), "stale");
  assert.equal(quoteFreshness({ time: now, mode: "live", stale: true }, { now, trading: true }), "stale");
  assert.equal(quoteFreshness({ time: now + 300, mode: "live" }, { now, trading: true }), "unknown");
});

test("classify delayed, stale, and unknown conservatively, including market close", () => {
  const quote = { time: now - 900, mode: "delayed", delayMinutes: 15 };
  assert.equal(quoteFreshness(quote, { now, trading: true }), "delayed");
  assert.equal(quoteFreshness(quote, { now: now + 301, trading: true }), "stale");
  assert.equal(quoteFreshness(quote, { now: now + 86400, trading: false }), "delayed");
  assert.equal(quoteFreshness({ time: null, mode: "delayed" }, { now }), "delayed");
  assert.equal(quoteFreshness({ time: now - 1, mode: "unknown" }, { now, trading: true }), "unknown");
  assert.equal(quoteFreshness({ time: null, mode: "unknown" }, { now, trading: true }), "unknown");
});

test("candle provider carries Yahoo quote time through caching and marks its fallback stale", async () => {
  const oldFetch = globalThis.fetch;
  const oldDateNow = Date.now;
  const noResponseAfter = now * 1000 + 2000;
  let clock = now * 1000;
  try {
    Date.now = () => clock;
    globalThis.fetch = async (url) => {
      const u = new URL(url);
      if (!u.hostname.endsWith(".finance.yahoo.com") || clock >= noResponseAfter)
        return new Response("unavailable", { status: 503 });
      return Response.json({ chart: { result: [{
        meta: { regularMarketTime: now - 905, gmtoffset: 19800, exchangeDataDelayedBy: 15 },
        timestamp: [now - 86400, now - 1000],
        indicators: { quote: [{ open: [100, 103], high: [104, 109], low: [99, 102], close: [103, 106] }] },
      }] } });
    };
    const { getCandles } = await import("../lib/providers.js");
    const live = await getCandles("NSE:TCS", "1D", 10);
    assert.equal(live.provider, "Yahoo");
    assert.deepEqual(live.quote, { time: now - 905, mode: "delayed", delayMinutes: 15 });
    assert.notEqual(live.candles.at(-1).time, live.quote.time);
    clock = noResponseAfter;
    const stale = await getCandles("NSE:TCS", "1D", 10);
    assert.equal(stale.stale, true);
    assert.deepEqual(stale.quote, live.quote);
  } finally {
    globalThis.fetch = oldFetch;
    Date.now = oldDateNow;
  }
});

// The Markets page's Crypto view: shaping CoinGecko's and Binance's answers (lib/crypto-market.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGlobal, parseCategories, parseFunding, coinBreadth, SECTORS } from "../lib/crypto-market.js";

test("market totals from CoinGecko's /global", () => {
  const g = parseGlobal({
    data: {
      total_market_cap: { usd: 1.73e12, btc: 3.7e7 },
      total_volume: { usd: 6.5e10 },
      market_cap_percentage: { btc: 54.1, eth: 10.2 },
      market_cap_change_percentage_24h_usd: -4.29,
      active_cryptocurrencies: 20920,
      fear_and_greed_index: { value: 16, sentiment: "extreme_fear" },
      updated_at: 1797019355,
    },
  });
  assert.equal(g.marketCap, 1.73e12);
  assert.equal(g.btcDominance, 54.1);
  assert.equal(g.ethDominance, 10.2);
  assert.deepEqual(g.fearGreed, { value: 16, label: "extreme fear" });
  assert.equal(parseGlobal({ data: { total_market_cap: { usd: 1 } } }).fearGreed, null, "no index: none shown");
  assert.throws(() => parseGlobal({}), /no market totals/);
});

test("crypto sectors: only the chosen categories, biggest first, with their coins on OpenWick", () => {
  const coins = { bitcoin: { b: "BTC", id: "BINANCE:BTCUSDT" }, ethereum: { b: "ETH", id: "BINANCE:ETHUSDT" } };
  const list = [
    { id: "made-in-usa", name: "Made in USA", market_cap: 9e12 },
    { id: "meme-token", name: "Meme", market_cap: 1.7e10, market_cap_change_24h: -1.3, volume_24h: 1.1e9, top_3_coins_id: ["dogecoin"] },
    { id: "layer-1", name: "Layer 1 (L1)", market_cap: 1.36e12, market_cap_change_24h: -1.9, volume_24h: 4.5e10, top_3_coins_id: ["bitcoin", "ethereum", "not-listed"] },
    { id: "gaming", name: "Gaming", market_cap: null },
  ];
  const s = parseCategories(list, (id) => coins[id]);
  assert.deepEqual(s.map((x) => x.id), ["layer-1", "meme-token"], "trivia and empty categories left out");
  assert.equal(s[0].name, "Layer 1");
  assert.deepEqual(s[0].top, [{ ticker: "BTC", symbol: "BINANCE:BTCUSDT" }, { ticker: "ETH", symbol: "BINANCE:ETHUSDT" }]);
  assert.deepEqual(s[1].top, []);
  assert.equal(new Set(SECTORS.map(([id]) => id)).size, SECTORS.length, "no sector twice");
});

test("funding rates: top-500 coins only, yearly from each contract's own interval, one row per coin", () => {
  const coins = { BTC: { b: "BTC", n: "Bitcoin", id: "BINANCE:BTCUSDT", r: 1 }, PEPE: { b: "PEPE", n: "Pepe", id: "BINANCE:PEPEUSDT", r: 40 }, HYPE: { b: "HYPE", n: "Hyperliquid", id: "X:HYPE", r: 10 } };
  const rows = parseFunding(
    [
      { symbol: "BTCUSDT", markPrice: "46582.8", lastFundingRate: "0.0001", nextFundingTime: 1797033600000 },
      { symbol: "1000PEPEUSDT", markPrice: "0.0071", lastFundingRate: "-0.0002", nextFundingTime: 1797033600000 },
      { symbol: "HYPEUSDT", markPrice: "58.8", lastFundingRate: "0.00005", nextFundingTime: 1797033600000 },
      { symbol: "UNKNOWNUSDT", markPrice: "1", lastFundingRate: "0.01" },
      { symbol: "BTCUSDC", markPrice: "46580", lastFundingRate: "0.0001" },
      { symbol: "BTCUSDT_261225", markPrice: "47000", lastFundingRate: "" },
    ],
    [{ symbol: "HYPEUSDT", fundingIntervalHours: 4 }],
    (b) => coins[b],
  );
  const by = Object.fromEntries(rows.map((r) => [r.ticker, r]));
  assert.deepEqual(Object.keys(by).sort(), ["BTC", "HYPE", "PEPE"]);
  assert.equal(by.BTC.symbol, "BINANCE:BTCUSDT.P");
  assert.ok(Math.abs(by.BTC.ratePct - 0.01) < 1e-12);
  assert.ok(Math.abs(by.BTC.yearPct - 0.01 * 3 * 365) < 1e-9, "8-hour contract: three times a day");
  assert.equal(by.HYPE.hours, 4);
  assert.ok(Math.abs(by.HYPE.yearPct - 0.005 * 6 * 365) < 1e-9, "4-hour contract: six times a day");
  assert.equal(by.PEPE.lot, 1000);
  assert.equal(by.PEPE.symbol, "BINANCE:1000PEPEUSDT.P");
  assert.equal(by.BTC.next, 1797033600);
});

test("coins up and down over 24 hours, 7 days and 30 days", () => {
  const b = coinBreadth([
    { changePct: 1, perfW: -2, perfM: 5 },
    { changePct: -1, perfW: -1, perfM: null },
    { changePct: 0, perfW: 3, perfM: -4 },
  ]);
  assert.deepEqual(b.day, { up: 1, down: 1, of: 3 });
  assert.deepEqual(b.week, { up: 1, down: 2, of: 3 });
  assert.deepEqual(b.month, { up: 1, down: 1, of: 2 });
});

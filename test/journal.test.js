// Trade journal: broker files -> fills -> trades, R, MAE/MFE and stats.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseCsv, readRowsFile } from "../public/js/holdings-import.js";
import { loc } from "../public/js/i18n.js";
import {
  indiaCharges, applyCharges, dailyPnl, streaks, holdTimes, rHistogram, dayKey, tzOf,
  readFills, detectBroker, parseWhen, zonedToUnix, symbolId, mergeFills, matchTrades, riskOf, rOf,
  excursion, candlePlan, tradeStats, equityCurve, breakdown, BROKERS, summarise,
} from "../public/lib/journal.js";
import { demoJournal, demoCandles } from "../public/js/journal-demo.js";

const csv = (s) => parseCsv(s.trim().split("\n").map((l) => l.trim()).join("\n"));

test("Journal import shows success, duplicate-only, and skipped-row messages", async () => {
  const page = readFileSync(new URL("../public/js/journal-page.js", import.meta.url), "utf8");
  const elements = { "#file": {}, "#msg": {} };
  const doc = { fills: [], settings: {} };
  const context = {
    $: (selector) => elements[selector],
    doc, loc, readRowsFile, detectBroker, readFills, matchTrades, mergeFills, BROKERS, summarise,
    save: async () => {},
    draw: () => { context.trades = matchTrades(doc.fills); },
    loadFx: async () => false,
    fillExcursions: () => {},
  };
  // Run the page's import handler and message renderer with a minimal DOM and in-memory journal.
  const importFile = runInNewContext([
    page.match(/^const esc = .+$/m)[0],
    page.match(/^const msg = .+$/m)[0],
    page.match(/^async function importFile\(file\) \{[\s\S]+?^\}/m)[0],
    "importFile",
  ].join("\n"), context);
  const header = "Date,Time,Symbol,Side,Quantity,Price\n";
  const valid = "2025-03-14,09:20,NASDAQ:TEST,Buy,10,100\n";
  const invalid = "2025-03-14,09:21,NASDAQ:TEST,Buy,0,101\n";
  const importCsv = async (name, rows) => {
    await importFile(Object.assign(new Blob([header, rows]), { name }));
    const [, kind, message] = elements["#msg"].innerHTML.match(/^<div class="pf-msg (\w+)">(.*?)<button/);
    return [kind, message.trimEnd()];
  };

  assert.deepEqual(await importCsv("valid.csv", valid),
    ["ok", "Added 1 fill from CSV, making 1 new trade."]);
  assert.deepEqual(await importCsv("valid.csv", valid),
    ["info", "Everything in valid.csv is already in the journal."]);
  assert.deepEqual(await importCsv("mixed.csv", valid + invalid),
    ["info", "1 were already in the journal. Left out: 1 unreadable rows."]);
  assert.deepEqual(await importCsv("invalid.csv", invalid),
    ["bad", "No trades found in this CSV file. Left out: 1 unreadable rows."]);
  assert.deepEqual(await importCsv("bad-time.csv", valid.replace("09:20", "27:81")),
    ["bad", "No trades found in this CSV file. Left out: 1 unreadable rows."]);
  assert.equal(doc.fills.length, 1);
});

// Zerodha Console → Reports → Tradebook → Equity, as downloaded.
const ZERODHA = `symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time
  RELIANCE,INE002A01018,2025-03-14,NSE,EQ,EQ,buy,false,10.000000,1250.50,55001,1100001,2025-03-14T09:20:11
  RELIANCE,INE002A01018,2025-03-14,NSE,EQ,EQ,buy,false,5.000000,1248.00,55002,1100002,2025-03-14T09:41:03
  RELIANCE,INE002A01018,2025-03-14,NSE,EQ,EQ,sell,false,15.000000,1262.00,55003,1100003,2025-03-14T14:05:40
  TCS,INE467B01029,2025-03-17,BSE,EQ,A,buy,false,4.000000,3500.00,55004,1100004,2025-03-17T10:00:00
  NIFTY25MARFUT,,2025-03-17,NFO,FO,,buy,false,75,22500,55005,1100005,2025-03-17T10:01:00`;

test("Zerodha tradebook: equity and F&O trades in Indian time", () => {
  const rows = csv(ZERODHA);
  assert.equal(detectBroker(rows), "zerodha");
  const r = readFills(rows);
  assert.equal(r.broker, "zerodha");
  assert.equal(r.fills.length, 5);
  assert.deepEqual(r.skipped, []);
  assert.equal(r.fills[4].sym, "NFO:NIFTY25MARFUT");
  assert.equal(r.fills[4].kind, "fut");
  const f = r.fills[0];
  assert.equal(f.sym, "YAHOO:RELIANCE.NS");
  assert.equal(f.t, Date.UTC(2025, 2, 14, 3, 50, 11) / 1000); // 09:20:11 IST
  assert.equal(f.side, 1);
  assert.equal(f.cur, "INR");
  assert.equal(r.fills[3].sym, "YAHOO:TCS.BO");
});

// IBKR Flex Query, Trades section, executions plus an order summary row.
const FLEX = `"ClientAccountID","CurrencyPrimary","AssetClass","Symbol","ListingExchange","DateTime","Quantity","TradePrice","IBCommission","Buy/Sell","TradeID","LevelOfDetail"
  "U123","USD","STK","AAPL","NASDAQ","20250314;093512","100","212.50","-1.00","BUY","9001","EXECUTION"
  "U123","USD","STK","AAPL","NASDAQ","20250314;093512","100","212.50","-1.00","BUY","","ORDER"
  "U123","USD","STK","AAPL","NASDAQ","20250314;153001","-100","215.10","-1.02","SELL","9002","EXECUTION"
  "U123","GBP","STK","SHEL","LSE","20250317;090000","50","26.10","-3.00","BUY","9003","EXECUTION"
  "U123","EUR","STK","SAP","IBIS","20250317;100000","-10","250","-1.25","SELL","9004","EXECUTION"
  "U123","JPY","STK","7203","TSEJ","20250318;010000","100","2800","-80","BUY","9005","EXECUTION"
  "U123","HKD","STK","700","SEHK","20250318;010000","100","480","-20","BUY","9006","EXECUTION"
  "U123","USD","OPT","AAPL  250321C00220000","CBOE","20250314;100000","1","2.5","-0.65","BUY","9007","EXECUTION"
  "U123","USD","CASH","EUR.USD","IDEALFX","20250314;100000","1000","1.08","-2","BUY","9008","EXECUTION"`;

test("IBKR Flex Query: six markets mapped, summaries and non-stocks left out", () => {
  const rows = csv(FLEX);
  assert.equal(detectBroker(rows), "ibkr");
  const r = readFills(rows);
  assert.deepEqual(r.fills.map((f) => f.sym), ["US:AAPL", "US:AAPL", "YAHOO:SHEL.L", "YAHOO:SAP.DE", "YAHOO:7203.T", "YAHOO:0700.HK"]);
  assert.equal(r.fills[0].t, Date.UTC(2025, 2, 14, 13, 35, 12) / 1000); // New York, daylight time
  assert.equal(r.fills[1].side, -1);
  assert.equal(r.fills[1].fee, 1.02);
  assert.equal(r.fills[3].side, -1); // a short sale
  assert.deepEqual(r.skipped.sort(), ["forex conversions", "options rows"]);
});

// IBKR Activity Statement: many sections; the date has a comma inside quotes.
const STATEMENT = `Statement,Header,Field Name,Field Value
  Statement,Data,Title,Activity Statement
  Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code
  Trades,Data,Order,Stocks,USD,NVDA,"2025-01-06, 10:15:00",50,140.2,141,-7010,-1,7011,0,40,O
  Trades,Data,Order,Stocks,USD,NVDA,"2025-01-08, 11:00:00",-50,138.0,138,6900,-1,-7011,-112,0,C
  Trades,SubTotal,,Stocks,USD,NVDA,,0,,,-110,-2,0,-112,40,
  Trades,Data,Order,Crypto,USD,BTC.USD,"2025-01-06, 12:00:00",0.1,98000,98500,-9800,-18,9818,0,50,O`;

test("IBKR Activity Statement: Trades section only, crypto on Binance", () => {
  const rows = csv(STATEMENT);
  assert.equal(detectBroker(rows), "ibkr-statement");
  const r = readFills(rows);
  assert.equal(r.broker, "ibkr");
  assert.deepEqual(r.fills.map((f) => [f.sym, f.side, f.qty]), [["US:NVDA", 1, 50], ["US:NVDA", -1, 50], ["BINANCE:BTCUSDT", 1, 0.1]]);
  assert.equal(r.fills[0].t, Date.UTC(2025, 0, 6, 15, 15) / 1000); // New York, standard time
});

const GENERIC = `Date,Time,Symbol,Side,Quantity,Price,Fees,Currency
  14/03/2025,09:20,NASDAQ:MSFT,Buy,10,380,1,USD
  14/03/2025,15:50,NASDAQ:MSFT,Sell,10,384.5,1,USD
  17/03/2025,10:00,BINANCE:ETHUSDT,Sell,2,1900,0.5,USD
  18/03/2025,08:00,BINANCE:ETHUSDT,Buy,2,1850,0.5,USD
  18/03/2025,09:00,HDFCBANK,BUY,20,1700,0,`;

test("Generic CSV: day-first dates, exchange-local time, shorts", () => {
  const rows = csv(GENERIC);
  assert.equal(detectBroker(rows), "generic");
  const r = readFills(rows);
  assert.equal(r.fills.length, 5);
  assert.equal(r.fills[0].t, Date.UTC(2025, 2, 14, 13, 20) / 1000); // 09:20 New York
  assert.equal(r.fills[2].t, Date.UTC(2025, 2, 17, 10, 0) / 1000); // crypto: UTC
  assert.equal(r.fills[4].sym, "YAHOO:HDFCBANK.NS");
  assert.equal(r.fills[4].cur, "INR");
});

test("invalid CSV dates and times are skipped, never rolled over or treated as midnight", () => {
  const r = readFills(csv(`Date,Time,Symbol,Side,Quantity,Price
    2026-02-30,10:00,NASDAQ:AAPL,Buy,1,100
    2026-12-02,27:81,NASDAQ:AAPL,Buy,1,100
    2026-12-02,bogus,NASDAQ:AAPL,Buy,1,100
    2026-12-02,09:45,NASDAQ:AAPL,Buy,1,110`));
  assert.deepEqual(r.skipped, Array(3).fill("unreadable rows"));
  assert.deepEqual(r.fills.map((f) => f.t), [Date.UTC(2026, 11, 2, 14, 45) / 1000]);
  const mixed = readFills(csv(`Date,Symbol,Side,Quantity,Price
    02/30/2026,NASDAQ:AAPL,Buy,1,100
    04/06/2026,NASDAQ:AAPL,Buy,1,110`), { tz: "UTC" });
  assert.equal(mixed.fills[0].t, Date.UTC(2026, 5, 4) / 1000); // invalid month-first row cannot change date order
  assert.throws(() => readFills(csv(`Date,Symbol,Side,Quantity,Price
    2025-02-29,NASDAQ:AAPL,Buy,1,100`)), /No trades found.*1 unreadable/);
});

test("validate the whole timestamp before timezone conversion", () => {
  for (const raw of [
    "31/04/2026", "29-Feb-2100", "20260230;093512", "2026-02-30T12:00Z", "2026-02-29T10:00:00+05:30",
    "2026-12-02 24:00", "2026-12-02T24:00Z", "2026-12-02 10:60", "2026-12-02 10:15:60",
    "2026-12-02 0:30 PM", "2026-12-02 13:30 AM", "2026-12-02 10:00 trailing", "2026-12-02 09:3",
    "2026-12-02T10:00+05:60", "2026-12-02T10:00+25:00", "2026-12-02T10:00-08:",
  ]) assert.equal(parseWhen(raw), null, raw);
  const midnight = Date.UTC(2024, 1, 29) / 1000;
  assert.deepEqual(parseWhen("29-Feb-2024"), { t: midnight, dateOnly: true });
  assert.deepEqual(parseWhen("29/02/24 12:00 AM"), { t: midnight, dateOnly: false });
  assert.equal(parseWhen("2024-02-29 12:00 PM").t, midnight + 43200);
  assert.equal(parseWhen("2024-02-29T00:15:00+05:30", "America/New_York").t, midnight - 18900);
  assert.equal(parseWhen("2024-02-29T00:00:00.750-0400").t, midnight + 14401);
  assert.equal(parseWhen("2024-02-29T00:00Z", "Asia/Kolkata").t, midnight);
  assert.equal(parseWhen("2024-02-29 00:00 UTC", "America/New_York").t, midnight);
  assert.equal(parseWhen("20240229;000000").t, midnight);
  assert.equal(parseWhen("45351.5").t, midnight + 43200);
});

test("dates and symbols in the forms files use", () => {
  assert.equal(parseWhen("2025-03-14T09:20:11+05:30").t, Date.UTC(2025, 2, 14, 3, 50, 11) / 1000);
  assert.equal(parseWhen("03/14/2025 3:30 PM", "America/New_York", "mdy").t, Date.UTC(2025, 2, 14, 19, 30) / 1000);
  assert.equal(parseWhen("14-Mar-2025", "Asia/Kolkata").dateOnly, true);
  assert.equal(parseWhen("1741944011").t, 1741944011);
  assert.equal(parseWhen("nonsense"), null);
  assert.equal(zonedToUnix(2025, 3, 30, 1, 30, 0, "Europe/London"), Date.UTC(2025, 2, 30, 1, 30) / 1000); // the DST gap
  assert.equal(symbolId("AAPL", { currency: "USD" }), "US:AAPL");
  assert.equal(symbolId("BRK B", { exchange: "NYSE" }), "US:BRK-B");
  assert.equal(symbolId("SHEL.L"), "YAHOO:SHEL.L");
  assert.equal(symbolId("XETR:SAP"), "YAHOO:SAP.DE");
  assert.equal(symbolId("BTCUSDT"), "BINANCE:BTCUSDT");
  assert.equal(symbolId("RELIANCE-EQ"), "YAHOO:RELIANCE.NS");
});

test("importing the same file twice adds nothing; equal fills without ids both count", () => {
  const a = readFills(csv(ZERODHA)).fills;
  const once = mergeFills([], a);
  const twice = mergeFills(once.fills, a);
  assert.equal(twice.added, 0);
  assert.equal(twice.dupes, a.length);
  const f = { sym: "US:X", t: 1, side: 1, qty: 1, price: 10, src: "generic" };
  assert.equal(mergeFills([], [f, { ...f }]).added, 2);
  assert.equal(mergeFills([f], [f, { ...f }]).added, 1);
});

const fill = (sym, t, side, qty, price, fee = 0) => ({ sym, t, side, qty, price, fee, cur: "USD", src: "generic" });

test("a sale at another broker cannot close a position in the same symbol", () => {
  const buy = readFills(csv(`Activity Date,Trans Code,Instrument,Quantity,Price
    12/01/2026,Buy,AAPL,1,100`)).fills;
  const sell = readFills(csv(`Name,Symbol,Side,Status,Filled,Avg Price,Filled Time
    Apple,AAPL,Sell,Filled,1,120,12/02/2026 10:00:00`)).fills;
  const both = mergeFills(buy, sell).fills;
  const trades = matchTrades(both);
  assert.deepEqual(trades.map((t) => [t.src, t.side, t.open, t.net]), [
    ["robinhood", 1, true, 0], ["webull", -1, true, 0],
  ]);
  assert.equal(trades[0].id, matchTrades(buy)[0].id); // a saved note still belongs to the first buy
  const closed = matchTrades([...both, { ...buy[0], t: sell[0].t + 1, side: -1, price: 104 }]);
  assert.deepEqual(closed.map((t) => [t.src, t.open, t.net]), [["robinhood", false, 4], ["webull", true, 0]]);
});

test("matching and deduplication separate brokers and currencies, with or without execution IDs", () => {
  for (const id of [undefined, "123"]) {
    const a = { ...fill("US:A", 100, 1, 1, 50), src: "ibkr", id };
    const b = { ...a, src: "generic" }, c = { ...a, cur: "EUR" };
    const merged = mergeFills([a], [a, b, c]);
    assert.equal(merged.added, 2);
    assert.equal(mergeFills(merged.fills, [c, b, a]).added, 0);
    const trades = matchTrades(merged.fills);
    assert.equal(new Set(trades.map((t) => t.id)).size, 3);
    assert.equal(trades[0].id, "US:A@100@L");
    assert.ok(matchTrades([a, { ...c, t: 200, side: -1 }]).every((t) => t.open));
  }
});

test("fills match into flat-to-flat trades: scale in, scale out, flip, still open", () => {
  const trades = matchTrades([
    fill("US:A", 100, 1, 10, 50, 1),
    fill("US:A", 200, 1, 10, 52, 1),
    fill("US:A", 300, -1, 5, 55, 0.5),
    fill("US:A", 400, -1, 25, 56, 2.5), // closes 15 and opens a 10 short
    fill("US:A", 500, 1, 10, 54, 1),
    fill("US:B", 150, 1, 3, 10),
  ]);
  assert.equal(trades.length, 3);
  const [long, open, short] = [trades[0], trades.find((t) => t.sym === "US:B"), trades[2]];
  assert.equal(long.side, 1);
  assert.equal(long.qty, 20);
  assert.equal(long.avgEntry, 51);
  assert.equal(long.avgExit, (5 * 55 + 15 * 56) / 20);
  assert.equal(long.exitTime, 400);
  assert.ok(Math.abs(long.gross - (5 * 4 + 15 * 5)) < 1e-9);
  assert.ok(Math.abs(long.fees - (1 + 1 + 0.5 + 2.5 * 15 / 25)) < 1e-9);
  assert.equal(short.side, -1);
  assert.equal(short.entryTime, 400);
  assert.ok(Math.abs(short.gross - 20) < 1e-9);
  assert.ok(Math.abs(short.net - (20 - 1 - 1)) < 1e-9);
  assert.equal(open.open, true);
  assert.equal(open.openQty, 3);
  assert.equal(rOf(open, {}, { defaultStopPct: 2 }), null);
  assert.equal(new Set(trades.map((t) => t.id)).size, 3);
  // The same fills always give the same ids.
  assert.deepEqual(matchTrades([fill("US:B", 150, 1, 3, 10), fill("US:A", 100, 1, 1, 1)]).map((t) => t.id), ["US:A@100@L", "US:B@150@L"]);
});

test("R from a stop, or from the default stop distance", () => {
  const [t] = matchTrades([fill("US:A", 1, 1, 100, 50), fill("US:A", 2, -1, 100, 53)]);
  assert.deepEqual(riskOf(t, { stop: 48 }), { risk: 200, perUnit: 2, from: "stop" });
  assert.equal(rOf(t, { stop: 48 }, { defaultStopPct: 2 }), 1.5);
  assert.equal(rOf(t, {}, { defaultStopPct: 2 }), 3); // 1R = $1 a share
  assert.equal(riskOf(t, { stop: 55 }, { defaultStopPct: 0 }), null); // a stop on the wrong side
});

test("MAE and MFE from the bars the trade was open in", () => {
  const [long] = matchTrades([fill("US:A", 1000, 1, 1, 100), fill("US:A", 1600, -1, 1, 104)]);
  const bars = [
    { time: 700, open: 99, high: 101, low: 90, close: 100 }, // closed before the entry
    { time: 1000, open: 100, high: 102, low: 97, close: 101 },
    { time: 1300, open: 101, high: 106, low: 99, close: 104 },
    { time: 1600, open: 104, high: 105, low: 103, close: 104 },
    { time: 1900, open: 104, high: 120, low: 80, close: 110 }, // after the exit
  ];
  const e = excursion(long, bars, 300);
  assert.equal(e.mae, 3);
  assert.equal(e.mfe, 6);
  assert.equal(e.approx, false);
  // London: bars in pence, fills in pounds.
  const [gb] = matchTrades([{ ...fill("YAHOO:SHEL.L", 1000, 1, 1, 26), cur: "GBP" }, { ...fill("YAHOO:SHEL.L", 1600, -1, 1, 26.5), cur: "GBP" }]);
  const pence = excursion(gb, [{ time: 1000, open: 2600, high: 2680, low: 2550, close: 2610 }], 86400);
  assert.equal(pence.mae, 0.5);
  assert.equal(pence.mfe, 0.8);
  assert.equal(pence.approx, true);
});

test("candle plan: finest bars still kept for the trade's dates", () => {
  const now = 1_800_000_000;
  assert.equal(candlePlan({ entryTime: now - 5 * 86400, exitTime: now - 5 * 86400 + 3600 }, now).tf, "5m");
  assert.equal(candlePlan({ entryTime: now - 200 * 86400, exitTime: now - 199 * 86400 }, now).tf, "1h");
  assert.equal(candlePlan({ entryTime: now - 900 * 86400, exitTime: now - 899 * 86400 }, now).tf, "1D");
  assert.equal(candlePlan({ entryTime: now - 5 * 86400, exitTime: now - 4 * 86400, dateOnly: true }, now).tf, "1D");
  assert.ok(candlePlan({ entryTime: now - 5 * 86400, exitTime: now }, now).limit <= 20000);
});

test("stats, equity curve and breakdowns", () => {
  const mk = (sym, t, side, pIn, pOut) => [fill(sym, t, side, 10, pIn), fill(sym, t + 600, -side, 10, pOut)];
  const trades = matchTrades([
    ...mk("US:A", Date.UTC(2025, 2, 10, 14) / 1000, 1, 100, 104), // +2R (Mon 10:00 New York)
    ...mk("US:A", Date.UTC(2025, 2, 11, 14) / 1000, 1, 100, 99), // -0.5R
    ...mk("US:B", Date.UTC(2025, 2, 12, 18) / 1000, -1, 50, 49), // +1R
  ]);
  const meta = { [trades[0].id]: { setup: "Breakout" }, [trades[1].id]: { setup: "Breakout", mistakes: ["FOMO entry"] } };
  const rows = trades.map((trade) => ({ trade, meta: meta[trade.id] || {}, r: rOf(trade, meta[trade.id], { defaultStopPct: 2 }) }));
  const s = tradeStats(rows);
  assert.equal(s.trades, 3);
  assert.equal(s.winRate, 2 / 3);
  assert.ok(Math.abs(s.expectancy - 2.5 / 3) < 1e-9);
  assert.equal(s.avgLossR, -0.5);
  assert.equal(s.profitFactor, 6);
  assert.equal(s.byCur.USD.net, 40 - 10 + 10);
  const eq = equityCurve(rows);
  assert.deepEqual(eq.points.map((p) => +p.r.toFixed(2)), [2, 1.5, 2.5]);
  assert.equal(eq.maxDrawdownR, 0.5);
  assert.deepEqual(breakdown(rows, "setup").map((g) => [g.key, g.trades]), [["Breakout", 2], ["No setup", 1]]);
  assert.deepEqual(breakdown(rows, "weekday").map((g) => g.key), ["Mon", "Tue", "Wed"]);
  assert.deepEqual(breakdown(rows, "hour").map((g) => g.key), ["10:00", "14:00"]);
  assert.deepEqual(breakdown(rows, "mistake").map((g) => g.key), ["No mistake", "FOMO entry"]);
});

test("the website demo: sample trades on its made-up prices", () => {
  const doc = demoJournal();
  const trades = matchTrades(doc.fills);
  assert.ok(trades.length >= 20);
  assert.ok(trades.every((t) => !t.open));
  assert.ok(Object.keys(doc.meta).length > 0);
  for (const t of trades.slice(0, 6)) {
    const plan = candlePlan(t, doc.now);
    const { candles } = demoCandles(t.sym, plan.tf, plan.limit, doc.now);
    assert.ok(candles.length > 20, `${t.sym} ${plan.tf}`);
    const e = excursion(t, candles, plan.sec);
    assert.ok(e, `bars cover ${t.id}`);
    // Every fill sits inside the bar it happened in.
    for (const x of [...t.entries, ...t.exits]) {
      const b = candles.findLast((c) => c.time <= x.t);
      assert.ok(b && x.price >= b.low - 1e-9 && x.price <= b.high + 1e-9, `${t.id} fill at ${x.t}`);
    }
  }
  // The same every time.
  assert.deepEqual(demoJournal().fills, doc.fills);
});

test("the server keeps only clean journal data", async () => {
  const os = await import("node:os"), fs = await import("node:fs"), path = await import("node:path");
  process.env.OW_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "ow-journal-"));
  const { clean } = await import("../lib/journal.js");
  const out = clean({
    fills: [
      { sym: "us:aapl", t: 1700000000.4, side: 5, qty: -10, price: 190, fee: -1, cur: "usd", src: "ibkr", id: "9", extra: "dropped" },
      { sym: "", t: 1, side: 1, qty: 1, price: 1 },
      { sym: "US:X", t: 1, side: 1, qty: 1, price: 0 },
    ],
    meta: { "US:AAPL@1700000000@L": { stop: "185", setup: "Breakout", mistakes: ["FOMO entry", "FOMO entry", ""], note: "x".repeat(5000), exc: { mae: 1, mfe: 2, tf: "5m" }, junk: 1 }, empty: {} },
    settings: { defaultStopPct: 99, setups: ["A"], ibkrTz: "Europe/London; rm -rf" },
  });
  assert.deepEqual(out.fills, [{ sym: "US:AAPL", t: 1700000000, side: 1, qty: 10, price: 190, fee: 1, cur: "USD", src: "ibkr", id: "9" }]);
  const m = out.meta["US:AAPL@1700000000@L"];
  assert.equal(m.stop, 185);
  assert.deepEqual(m.mistakes, ["FOMO entry"]);
  assert.equal(m.note.length, 4000);
  assert.deepEqual(m.exc, { mae: 1, mfe: 2, tf: "5m", approx: false });
  assert.equal(m.junk, undefined);
  assert.equal(out.meta.empty, undefined);
  assert.equal(out.settings.defaultStopPct, 50);
  assert.deepEqual(out.settings.setups, ["A"]);
  assert.equal(out.settings.ibkrTz, "America/New_York");
  assert.throws(() => clean({}), /fills/);
});

const brokerFile = (name, text) => {
  const rows = csv(text);
  const r = readFills(rows);
  assert.equal(r.broker, name, `${name} detected`);
  return r;
};

test("Binance trade history: pairs, UTC times, fees in the quote or the coin", () => {
  const r = brokerFile("binance", `Date(UTC),Pair,Side,Price,Executed,Amount,Fee
    2026-11-18 10:15:00,BTCUSDT,BUY,90000,0.0100BTC,900USDT,0.00001BTC
    2026-11-18 14:00:00,BTCUSDT,SELL,91000,0.0100BTC,910USDT,0.91USDT`);
  assert.deepEqual(r.fills.map((f) => [f.sym, f.side, f.qty, f.price]), [["BINANCE:BTCUSDT", 1, 0.01, 90000], ["BINANCE:BTCUSDT", -1, 0.01, 91000]]);
  assert.equal(r.fills[0].t, Date.UTC(2026, 10, 18, 10, 15) / 1000);
  assert.ok(Math.abs(r.fills[0].fee - 0.9) < 1e-9);
  assert.equal(r.fills[1].fee, 0.91);
});

test("Bybit spot trade history: pairs, UTC times, fees in base or quote coin", () => {
  const r = brokerFile("bybit", `Spot Pairs,Order Type,Direction,feeCoin,Filled Value,Filled Price,Filled Quantity,Fees,Transaction ID,Order No.,Timestamp (UTC)
    BTCUSDT,Limit,BUY,BTC,900,90000,0.01,0.00001,tx-bybit-1,ord-1,2026-11-18 10:15:00
    BTCUSDT,Market,SELL,USDT,910,91000,0.01,0.91,tx-bybit-2,ord-2,2026-11-18 14:00:00
    ETH/USDC,Limit,BUY,USDC,600,3000,0.2,0.6,tx-bybit-3,ord-3,2026-11-19 08:30:00`);
  assert.deepEqual(r.fills.map((f) => [f.sym, f.side, f.qty, f.price, f.cur, f.id]), [
    ["BYBIT:BTCUSDT", 1, 0.01, 90000, "USD", "tx-bybit-1"],
    ["BYBIT:BTCUSDT", -1, 0.01, 91000, "USD", "tx-bybit-2"],
    ["BYBIT:ETHUSDC", 1, 0.2, 3000, "USD", "tx-bybit-3"],
  ]);
  assert.equal(r.fills[0].t, Date.UTC(2026, 10, 18, 10, 15) / 1000);
  assert.ok(Math.abs(r.fills[0].fee - 0.9) < 1e-9);
  assert.equal(r.fills[1].fee, 0.91);
  assert.equal(r.fills[2].fee, 0.6);
});

test("Coinbase transaction history: buys and sells only", () => {
  const r = brokerFile("coinbase", `You can use this transaction report to inform your likely tax obligations.
    ID,Timestamp,Transaction Type,Asset,Quantity Transacted,Price Currency,Price at Transaction,Subtotal,Total (inclusive of fees and/or spread),Fees and/or Spread,Notes
    a1,2026-11-18 10:15:00 UTC,Buy,ETH,0.5,USD,$3000.00,$1500.00,$1510.00,$10.00,
    a2,2026-11-19 10:15:00 UTC,Send,ETH,0.1,USD,$3100.00,,,,
    a3,2026-11-20 10:15:00 UTC,Advanced Trade Sell,ETH,0.5,USD,$3200.00,$1600.00,$1595.00,$5.00,`);
  assert.deepEqual(r.fills.map((f) => [f.sym, f.side, f.price, f.fee]), [["COINBASE:ETH-USD", 1, 3000, 10], ["COINBASE:ETH-USD", -1, 3200, 5]]);
  assert.deepEqual(r.skipped, ["transfers and other rows"]);
});

test("Kraken trade history: legacy pairs, UTC times, fees and transaction IDs", () => {
  const r = brokerFile("kraken", `txid,ordertxid,pair,time,type,ordertype,price,cost,fee,vol,margin,misc,ledgers
    TX-KRAKEN-1,ORDER-1,XXBTZUSD,2026-11-18 10:15:00,buy,market,90000,900,0.9,0.01,,,
    TX-KRAKEN-2,ORDER-2,XETHZEUR,2026-11-19 08:30:00,sell,limit,3000,1500,1.5,0.5,,,`);
  assert.deepEqual(r.fills.map((f) => [f.sym, f.side, f.qty, f.price, f.fee, f.cur, f.src, f.id]), [
    ["KRAKEN:BTCUSD", 1, 0.01, 90000, 0.9, "USD", "kraken", "TX-KRAKEN-1"],
    ["KRAKEN:ETHEUR", -1, 0.5, 3000, 1.5, "EUR", "kraken", "TX-KRAKEN-2"],
  ]);
  assert.equal(r.fills[0].t, Date.UTC(2026, 10, 18, 10, 15) / 1000);
  assert.equal(r.fills[1].t, Date.UTC(2026, 10, 19, 8, 30) / 1000);
  assert.deepEqual(r.skipped, []);
});

test("Kraken trade history: pair names written with a slash or run together keep every letter", () => {
  const r = brokerFile("kraken", `txid,ordertxid,pair,time,type,ordertype,price,cost,fee,vol,margin,misc,ledgers
    TX-1,O-1,XRP/USD,2026-11-18 10:15:00.1234,buy,market,2,20,0.05,10,,,
    TX-2,O-2,XMRUSD,2026-11-18 11:00:00,sell,limit,300,300,0.6,1,,,
    TX-3,O-3,XTZUSD,2026-11-18 12:00:00,buy,limit,1,10,0.02,10,,,
    TX-4,O-4,XETHXXBT,2026-11-18 13:00:00,buy,limit,0.03,0.03,0.0001,1,,,
    TX-5,O-5,XDG/USD,2026-11-18 14:00:00,buy,limit,0.4,40,0.1,100,,,`);
  assert.deepEqual(r.fills.map((f) => [f.sym, f.cur]), [
    ["KRAKEN:XRPUSD", "USD"], ["KRAKEN:XMRUSD", "USD"], ["KRAKEN:XTZUSD", "USD"], ["KRAKEN:ETHBTC", "BTC"], ["KRAKEN:DOGEUSD", "USD"],
  ]);
  assert.equal(r.fills[0].t, Date.UTC(2026, 10, 18, 10, 15) / 1000);
});

test("Robinhood, Schwab and Webull: US shares, options and dividends left out", () => {
  const rh = brokerFile("robinhood", `"Activity Date","Process Date","Settle Date","Instrument","Description","Trans Code","Quantity","Price","Amount"
    "11/18/2026","11/18/2026","11/19/2026","AAPL","Apple","Buy","10","$230.00","($2,300.00)"
    "11/19/2026","11/19/2026","11/20/2026","AAPL","Apple","Sell","10","$233.50","$2,335.00"
    "11/20/2026","11/20/2026","11/20/2026","AAPL","Cash Div","CDIV","","","$2.50"`);
  assert.deepEqual(rh.fills.map((f) => [f.sym, f.side, f.price, f.dateOnly]), [["US:AAPL", 1, 230, true], ["US:AAPL", -1, 233.5, true]]);
  const sw = brokerFile("schwab", `"Date","Action","Symbol","Description","Quantity","Price","Fees & Comm","Amount"
    "11/18/2026","Buy","MSFT","MICROSOFT","5","$410.00","","-$2,050.00"
    "11/19/2026 as of 11/18/2026","Sell Short","TSLA","TESLA","3","$350.00","$0.02","$1,049.98"
    "11/20/2026","Buy to Open","MSFT 12/18/2026 420.00 C","CALL","1","$5.00","$0.65","-$500.65"
    "11/20/2026","Qualified Dividend","MSFT","MICROSOFT","","","","$4.00"`);
  assert.deepEqual(sw.fills.map((f) => [f.sym, f.side, f.qty]), [["US:MSFT", 1, 5], ["US:TSLA", -1, 3]]);
  assert.equal(sw.skipped.length, 2);
  const wb = brokerFile("webull", `Name,Symbol,Side,Status,Filled,Total Qty,Price,Avg Price,Time-in-Force,Placed Time,Filled Time
    NVIDIA,NVDA,Buy,Filled,20,20,@MKT,140.25,DAY,11/18/2026 09:31:00 EST,11/18/2026 09:31:02 EST
    NVIDIA,NVDA,Sell,Cancelled,0,20,150,,GTC,11/18/2026 10:00:00 EST,`);
  assert.equal(wb.fills.length, 1);
  assert.equal(wb.fills[0].t, Date.UTC(2026, 10, 18, 14, 31, 2) / 1000);
});

test("Trading 212 and Groww", () => {
  const t2 = brokerFile("trading212", `Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Total,Currency (Total),Stamp duty reserve tax,ID
    Deposit,2026-11-17 09:00:00,,,,,,,,1000,GBP,,d1
    Market buy,2026-11-18 09:15:00,GB00BP6MXD84,SHEL,Shell,10,2650,GBX,1,265.00,GBP,1.33,EOF1
    Limit sell,2026-11-19 14:00:00,US0378331005,AAPL,Apple,2.5,233.5,USD,0.79,461.20,GBP,,EOF2`);
  assert.deepEqual(t2.fills.map((f) => [f.sym, f.side, f.qty, f.price, f.cur]), [["YAHOO:SHEL.L", 1, 10, 26.5, "GBP"], ["US:AAPL", -1, 2.5, 233.5, "USD"]]);
  assert.equal(t2.fills[0].fee, 1.33);
  const gw = brokerFile("groww", `Stock name,Symbol,ISIN,Type,Quantity,Value,Exchange,Exchange Order Id,Execution date and time,Order status
    Infosys,INFY,INE009A01021,BUY,4,6400,NSE,1100000001,18-11-2026 10:15 AM,Executed
    Infosys,INFY,INE009A01021,SELL,4,6480,NSE,1100000002,18-11-2026 02:30 PM,Executed
    Infosys,INFY,INE009A01021,SELL,4,6480,NSE,1100000003,18-11-2026 02:31 PM,Rejected`);
  assert.deepEqual(gw.fills.map((f) => [f.sym, f.side, f.price]), [["YAHOO:INFY.NS", 1, 1600], ["YAHOO:INFY.NS", -1, 1620]]);
  assert.equal(gw.fills[1].t, Date.UTC(2026, 10, 18, 9, 0) / 1000);
});

test("estimated Indian charges: intraday, delivery and F&O", () => {
  const z = (sym, t, side, qty, price, kind) => ({ sym, t, side, qty, price, fee: 0, cur: "INR", src: "zerodha", ...(kind ? { kind } : {}) });
  const day = Date.UTC(2026, 10, 18, 4) / 1000;
  const [intra] = matchTrades([z("YAHOO:INFY.NS", day, 1, 100, 1600), z("YAHOO:INFY.NS", day + 3600, -1, 100, 1620)]);
  // Brokerage 2 x 20, STT 40.5, exchange 9.57, SEBI 0.32, stamp 4.8, GST 9.0 -> about 104.
  assert.ok(Math.abs(indiaCharges(intra) - 104.2) < 1, String(indiaCharges(intra)));
  const [deliv] = matchTrades([z("YAHOO:INFY.NS", day, 1, 100, 1600), z("YAHOO:INFY.NS", day + 5 * 86400, -1, 100, 1620)]);
  // No brokerage; STT 0.1% both sides 322, stamp 24, DP 15.34 -> about 372.
  assert.ok(Math.abs(indiaCharges(deliv) - 372.0) < 2, String(indiaCharges(deliv)));
  // One order filled in pieces pays brokerage once; a same-day round trip inside a longer holding is intraday.
  const split = matchTrades([z("YAHOO:INFY.NS", day, 1, 50, 1600), z("YAHOO:INFY.NS", day, 1, 50, 1600), z("YAHOO:INFY.NS", day + 3600, -1, 100, 1620)]);
  assert.ok(Math.abs(indiaCharges(split[0]) - indiaCharges(intra)) < 1e-9);
  const mixed = matchTrades([z("YAHOO:INFY.NS", day - 5 * 86400, 1, 2, 1500), z("YAHOO:INFY.NS", day, 1, 100, 1600), z("YAHOO:INFY.NS", day + 3600, -1, 100, 1620)]);
  assert.ok(mixed[0].open && indiaCharges(mixed[0]) < 110, String(indiaCharges(mixed[0]))); // not 0.1% STT on the round trip
  const [opt] = matchTrades([z("NFO:NIFTY26DEC24000CE", day, 1, 75, 100, "opt"), z("NFO:NIFTY26DEC24000CE", day + 600, -1, 75, 120, "opt")]);
  assert.ok(Math.abs(indiaCharges(opt) - 63.26) < 0.05, String(indiaCharges(opt))); // 40 brokerage, 9 STT, 5.78 exchange, 8.24 GST
  assert.equal(tzOf("NFO:NIFTY26DEC24000CE"), "Asia/Kolkata");
  const trades = applyCharges(matchTrades([z("YAHOO:INFY.NS", day, 1, 100, 1600), z("YAHOO:INFY.NS", day + 3600, -1, 100, 1620)]));
  assert.ok(trades[0].estCharges > 100 && Math.abs(trades[0].net - (2000 - trades[0].estCharges)) < 1e-9);
  assert.equal(applyCharges(matchTrades([z("YAHOO:INFY.NS", day, 1, 1, 1), z("YAHOO:INFY.NS", day + 1, -1, 1, 2)]), { indiaCharges: false })[0].net, 1);
});

test("daily P&L, streaks, hold times and the R distribution", () => {
  const mk = (t, pOut, hold) => [fill("US:A", t, 1, 10, 100), fill("US:A", t + hold, -1, 10, pOut)];
  const d = (n) => Date.UTC(2026, 10, n, 15) / 1000;
  const trades = matchTrades([...mk(d(16), 104, 3600), ...mk(d(16) + 7200, 102, 600), ...mk(d(17), 99, 1800), ...mk(d(18), 98, 1800), ...mk(d(19), 103, 7200)]);
  const rows = trades.map((trade) => ({ trade, meta: {}, r: rOf(trade, {}, { defaultStopPct: 2 }) }));
  const days = dailyPnl(rows);
  assert.deepEqual(Object.keys(days), ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"]);
  assert.equal(days["2026-11-16"].n, 2);
  assert.equal(days["2026-11-16"].net.USD, 60);
  assert.equal(dayKey(Date.UTC(2026, 10, 19, 3) / 1000, "US:A"), "2026-11-18"); // still the 18th in New York
  assert.deepEqual(streaks(rows), { bestWin: 2, worstLoss: 2, current: 1 });
  const h = holdTimes(rows);
  assert.equal(h.winners, (3600 + 600 + 7200) / 3);
  assert.equal(h.losers, 1800);
  const bins = rHistogram(rows, 0.5);
  assert.equal(bins.reduce((a, b) => a + b.n, 0), 5);
  assert.equal(bins[0].from, -1);
});

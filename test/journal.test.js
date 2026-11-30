// Trade journal: broker files -> fills -> trades, R, MAE/MFE and stats.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../public/js/holdings-import.js";
import {
  readFills, detectBroker, parseWhen, zonedToUnix, symbolId, mergeFills, matchTrades, riskOf, rOf,
  excursion, candlePlan, tradeStats, equityCurve, breakdown,
} from "../public/lib/journal.js";
import { demoJournal, demoCandles } from "../public/js/journal-demo.js";

const csv = (s) => parseCsv(s.trim().split("\n").map((l) => l.trim()).join("\n"));

// Zerodha Console → Reports → Tradebook → Equity, as downloaded.
const ZERODHA = `symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time
  RELIANCE,INE002A01018,2025-03-14,NSE,EQ,EQ,buy,false,10.000000,1250.50,55001,1100001,2025-03-14T09:20:11
  RELIANCE,INE002A01018,2025-03-14,NSE,EQ,EQ,buy,false,5.000000,1248.00,55002,1100002,2025-03-14T09:41:03
  RELIANCE,INE002A01018,2025-03-14,NSE,EQ,EQ,sell,false,15.000000,1262.00,55003,1100003,2025-03-14T14:05:40
  TCS,INE467B01029,2025-03-17,BSE,EQ,A,buy,false,4.000000,3500.00,55004,1100004,2025-03-17T10:00:00
  NIFTY25MARFUT,,2025-03-17,NFO,FO,,buy,false,75,22500,55005,1100005,2025-03-17T10:01:00`;

test("Zerodha tradebook: equity trades in Indian time, F&O left out", () => {
  const rows = csv(ZERODHA);
  assert.equal(detectBroker(rows), "zerodha");
  const r = readFills(rows);
  assert.equal(r.broker, "zerodha");
  assert.equal(r.fills.length, 4);
  assert.deepEqual(r.skipped, ["futures and options rows"]);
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

// Which companies and coins a headline names (lib/news-tickers.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { tagNews, shortName } from "../lib/news-tickers.js";

const tag = (titles, code) => tagNews(titles.map((title) => ({ title })), code).map((n) => n.symbols || []);

test("company names lose their legal endings", () => {
  assert.equal(shortName("Meta Platforms, Inc."), "Meta Platforms");
  assert.equal(shortName("Amazon.com, Inc."), "Amazon");
  assert.equal(shortName("The Home Depot, Inc."), "Home Depot");
  assert.equal(shortName("Eli Lilly and Company"), "Eli Lilly");
  assert.equal(shortName("ABB India Ltd."), "ABB India");
});

test("US headlines name companies by name, brand and ticker", () => {
  assert.deepEqual(
    tag(
      [
        "Netflix outbids Amazon for World Cup rights",
        "Meta soars in a tough week",
        "Nvidia and AMD lead chip rally; Bitcoin slips",
        "Apple (NASDAQ: AAPL) gains weight in growth funds",
        "Alphabet's Google wins cloud deal",
        "Shares of $TSLA rise",
        "One, two, three, four companies: Apple, Microsoft, Netflix, Oracle",
      ],
      "US",
    ),
    [
      ["US:NFLX", "US:AMZN"],
      ["US:META"],
      ["US:NVDA", "US:AMD", "BINANCE:BTCUSDT"],
      ["US:AAPL"],
      ["US:GOOGL"],
      ["US:TSLA"],
      ["US:AAPL", "US:MSFT", "US:NFLX"],
    ],
  );
});

test("ordinary words, people and index names are not tagged", () => {
  assert.deepEqual(
    tag(
      [
        "U.S. naval blockade could trigger escalation",
        "Target cuts its outlook",
        "Finfluencer Tyler Gardner shares the key to rebalancing",
        "Co-founder Tom Brown to donate shares",
        "Dow falls 300 points as Nasdaq slips",
        "The CEO says the next quarter will be strong",
        "a visa for every worker",
      ],
      "US",
    ),
    [[], [], [], [], [], [], []],
  );
});

test("each market's feed is matched against its own companies, and crypto against coins", () => {
  assert.deepEqual(tag(["Toyota raises its forecast", "Sony to spin off its bank"], "JP"), [["YAHOO:7203.T"], ["YAHOO:6758.T"]]);
  assert.deepEqual(tag(["Adidas and Volkswagen shares fall"], "DE"), [["YAHOO:ADS.DE", "YAHOO:VOW3.DE"]]);
  assert.deepEqual(tag(["Reliance Industries and Infosys drag the index lower"], "IN"), [["YAHOO:RELIANCE.NS", "YAHOO:INFY.NS"]]);
  assert.deepEqual(tag(["XRP and ETH lead gains as USDT supply grows", "Solana ETF filings pile up"], "CRYPTO"), [["BINANCE:XRPUSDT", "BINANCE:ETHUSDT"], ["BINANCE:SOLUSDT"]]);
  // A headline with nothing to tag comes back unchanged.
  const plain = { title: "Oil falls 6%" };
  assert.equal(tagNews([plain], "US")[0], plain);
});

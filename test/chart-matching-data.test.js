import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (file) => readFileSync(new URL(`../public/js/${file}.js`, import.meta.url), "utf8");
const chart = read("chart"), app = read("app");
// Run the actual browser methods with a small fake DOM and controllable network responses.
const method = (source, name) => source.match(new RegExp(`^  (?:get |async )?${name}\\([\\s\\S]*?^  }`, "m"))[0];
const harness = () => {
  const dom = { title: "" }, csv = {}, png = {}, downloads = [], requests = [];
  const ticker = (s) => s.split(":").at(-1);
  const ctx = {
    document: dom, $: (id) => id === "#csvBtn" ? csv : png,
    api: { candles(symbol, tf) {
      return new Promise((resolve, reject) => requests.push({ symbol, tf, resolve, reject }));
    } },
    loc: (s) => s, ticker, esc: (s) => s, fmtPrice: (n) => n.toFixed(2),
    parseTf: (tf) => ({ seconds: tf === "1D" ? 86400 : 300 }),
    exchange: () => "YAHOO", isIntraday: (tf) => tf !== "1D", BY_ID: {},
    toCsv: (bars) => bars.map(({ close }) => close).join(","),
    download: (name, data) => downloads.push([name, data]),
  };
  const a = runInNewContext(`({${["setSymbol", "syncChartDataActions", "updateTitle", "exportCsv"].map((n) => method(app, n)).join(",")}})`, ctx);
  a.settings = { bars: 240 };
  a.persist = () => {};
  a.getDrawings = () => [];
  a.onPaneLoaded = a.syncToolbar = () => a.syncChartDataActions(a.active);
  const p = runInNewContext(`({${["chartDataReady", "load"].map((n) => method(chart, n)).join(",")}})`, ctx);
  const aBars = [{ time: 86400, close: 100 }, { time: 172800, close: 120 }];
  Object.assign(p, {
    app: a, cfg: { symbol: "YAHOO:OLD.NS", tf: "1D", compare: [], indicators: [] },
    loadedChart: { symbol: "YAHOO:OLD.NS", tf: "1D" },
    bars: aBars, shown: aBars, indResults: {},
    chartEl: { style: {} }, legendEl: { style: {} },
    el: { querySelector: () => null }, drawings: { setItems() {} },
    stopLive() {}, startLive() {}, refreshQuoteBadge() {}, clearMeasure() {}, showMsg() {},
    extOn() { return false; }, loadCompare() {}, loadFx() {}, loadJournalMarkers() {},
    render() { this.shown = this.bars; },
  });
  a.active = p;
  a.syncToolbar();
  return { a, p, dom, csv, downloads, requests };
};

const reply = (symbol, close) => ({ symbol, candles: [{ time: 172800, close }] });

test("a pending symbol change never titles or exports the previous symbol's candles", async () => {
  const { a, p, dom, csv, downloads, requests } = harness();
  let finishCompare;
  p.loadCompare = () => new Promise((resolve) => { finishCompare = resolve; });
  assert.equal(dom.title, "OLD 120.00 ▲ +20.00%");
  a.setSymbol("YAHOO:NEW.NS");
  assert.equal(dom.title, "NEW · OpenWick");
  assert.equal(csv.disabled, true);
  assert.equal(p.chartEl.style.visibility, "hidden");
  a.exportCsv();
  assert.deepEqual(downloads, []);
  requests[0].resolve(reply("YAHOO:NEW.NS", 42));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(p.chartDataReady, false, "candles still waiting for companion data");
  finishCompare();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(dom.title, "NEW 42.00");
  assert.equal(csv.disabled, false);
  assert.equal(p.chartEl.style.visibility, "");
  a.exportCsv();
  assert.deepEqual(downloads, [["NEW.NS-1D.csv", "42"]]);
});

test("a timeframe switch blocks stale export before loading starts and after failure", async () => {
  const { a, p, dom, csv, downloads, requests } = harness();
  p.cfg.tf = "5m";
  a.syncToolbar(); // Range buttons sync the toolbar before calling load().
  a.exportCsv();
  assert.equal(dom.title, "OLD · OpenWick");
  assert.equal(csv.disabled, true);
  assert.deepEqual(downloads, []);
  const load = p.load();
  requests[0].reject(new Error("Provider timeout"));
  await load;
  a.exportCsv();
  assert.equal(dom.title, "OLD · OpenWick");
  assert.deepEqual(downloads, []);
});

test("a late response from an abandoned symbol cannot overwrite the latest title or export", async () => {
  const { a, dom, downloads, requests } = harness();
  a.setSymbol("YAHOO:LATE.NS");
  a.setSymbol("YAHOO:RIGHT.NS");
  requests[1].resolve(reply("YAHOO:RIGHT.NS", 76));
  await new Promise((resolve) => setImmediate(resolve));
  requests[0].resolve(reply("YAHOO:LATE.NS", 123));
  await new Promise((resolve) => setImmediate(resolve));
  a.exportCsv();
  assert.equal(dom.title, "RIGHT 76.00");
  assert.deepEqual(downloads, [["RIGHT.NS-1D.csv", "76"]]);
});

test("a ready replay still exports only shown bars and hides the price in the title", () => {
  const { a, p, dom, downloads } = harness();
  p.shown = p.bars.slice(0, 1);
  p.replay = { index: 0 };
  a.syncToolbar();
  a.exportCsv();
  assert.equal(dom.title, "OLD · OpenWick");
  assert.deepEqual(downloads, [["OLD.NS-1D.csv", "100"]]);
});

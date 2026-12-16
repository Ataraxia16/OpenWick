import { test } from "node:test";
import assert from "node:assert/strict";
import { DrawingLayer, constrain45, snapToOHLC } from "../public/js/drawings.js";
import { colorOf, DASHES, TOOL_BY_ID as toolbarTools, LEVEL_TOOLS } from "../public/js/drawings.js";
import { readFileSync } from "node:fs";

// Browser-only api.js imports server-generated assets. Exercise the actual toolbar with just
// its text/formatting dependencies supplied, without starting the app in these offline tests.
const toolbarSource = readFileSync(new URL("../public/js/draw-toolbar.js", import.meta.url), "utf8");
const DrawToolbar = Function("colorOf", "DASHES", "TOOL_BY_ID", "LEVEL_TOOLS", "loc", "locx", "esc",
  toolbarSource.replace(/^import .*;$/gm, "").replace("export class DrawToolbar", "class DrawToolbar") + "; return DrawToolbar;")(
  colorOf, DASHES, toolbarTools, LEVEL_TOOLS, (s) => s, (s) => s, (s) => s,
);

function rectangleFixture() {
  const view = { width: 500, offset: 0, scale: 1 };
  const pane = { timeToX: (t) => t * view.scale + view.offset, chart: { timeScale: () => ({ width: () => view.width }) } };
  const layer = new DrawingLayer(pane);
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const calls = { fills: [], lines: [], handles: [] };
  let start;
  const ctx = { setLineDash() {}, beginPath() {}, stroke() {}, fill() {},
    moveTo: (...p) => { start = p; }, lineTo: (...p) => calls.lines.push([...start, ...p]),
    fillRect: (...p) => calls.fills.push(p), arc: (...p) => calls.handles.push(p.slice(0, 2)) };
  const draw = (d, active = false) => {
    calls.fills = []; calls.lines = []; calls.handles = [];
    layer.drawOne(ctx, { width: view.width, height: 400 }, d, active);
    return calls;
  };
  return { view, layer, draw };
}

for (const extendLeft of [false, true]) for (const extendRight of [false, true]) {
  for (const reversed of [false, true]) test(`Rectangle mode ${extendLeft}/${extendRight}, reversed=${reversed}: fill, borders, picking and original handles`, () => {
    const { layer, draw } = rectangleFixture();
    const points = [{ time: 100, price: 80 }, { time: 200, price: 180 }];
    if (reversed) points.reverse();
    const d = { type: "rect", points, extendLeft, extendRight };
    const before = structuredClone(d);
    layer.setItems([d]);
    const left = extendLeft ? 0 : 100, right = extendRight ? 500 : 200;
    const calls = draw(d, true);
    assert.deepEqual(calls.fills, [[left, 80, right - left, 100]]);
    const borders = [[left, 80, right, 80], [left, 180, right, 180]];
    if (!extendLeft) borders.push([100, 80, 100, 180]);
    if (!extendRight) borders.push([200, 80, 200, 180]);
    assert.deepEqual(calls.lines, borders);
    assert.deepEqual(calls.handles, points.map((p) => [p.time, p.price]));
    points.forEach((p, i) => assert.equal(layer.handleAt(d, p.time, p.price), i));
    for (const y of [80, 130, 180]) {
      assert.equal(layer.hitTest(20, y), extendLeft ? d : null);
      assert.equal(layer.hitTest(150, y), d);
      assert.equal(layer.hitTest(450, y), extendRight ? d : null);
    }
    assert.equal(layer.hitTest(150, 200), null);
    assert.equal(layer.hitTest(-10, 130), null);
    assert.deepEqual(layer.boxOf(d), { left, right, top: 80, bottom: 180 });
    assert.deepEqual(d, before);
  });

  test(`Rectangle mode ${extendLeft}/${extendRight}: off-screen, pan, zoom, incoming bars and resize`, () => {
    const { view, layer, draw } = rectangleFixture();
    const d = { type: "rect", extendLeft, extendRight, points: [{ time: 100, price: 80 }, { time: 200, price: 180 }] };
    const before = structuredClone(d);
    layer.setItems([d]);
    // Pan both anchors left, then right; only extensions towards the viewport remain visible.
    view.offset = -300;
    assert.deepEqual(draw(d).fills, extendRight ? [[0, 80, 500, 100]] : []);
    assert.equal(layer.hitTest(250, 130), extendRight ? d : null);
    view.offset = 600;
    assert.deepEqual(draw(d).fills, extendLeft ? [[0, 80, 500, 100]] : []);
    assert.equal(layer.hitTest(250, 130), extendLeft ? d : null);
    // Zoom until the anchors straddle the plot: no artificial vertical clipping borders.
    view.scale = 8; view.offset = -900;
    assert.deepEqual(draw(d).fills, [[0, 80, 500, 100]]);
    assert.equal(draw(d).lines.length, 2);
    // An incoming bar shifts the live viewport; resize changes its right edge.
    view.scale = 1; view.offset = -20; view.width = 640;
    const left = extendLeft ? 0 : 80, right = extendRight ? 640 : 180;
    assert.deepEqual(draw(d).fills, [[left, 80, right - left, 100]]);
    assert.deepEqual(d, before, "repainting never rewrites prices or times");
  });
}

test("Rectangle toggles are independent, per drawing, accessible and save through the toolbar", async () => {
  const d = { type: "rect", points: [] }, other = { type: "rect", points: [] };
  let saves = 0;
  const toolbar = Object.create(DrawToolbar.prototype);
  Object.assign(toolbar, { item: d, bar: {}, closePop() {}, pane: {
    cfg: { symbol: "TEST" }, drawings: { items: [d, other], update() {} },
    app: { saveDrawings: () => saves++ },
  } });
  const click = (act) => toolbar.onClick({ target: { closest: (q) => q === "[data-act],[data-set]" ? { dataset: { act } } : null } });
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /aria-label="Extend left" aria-pressed="false"/);
  await click("extendLeft");
  assert.equal(d.extendLeft, true); assert.equal(d.extendRight, undefined);
  await click("extendRight");
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /aria-label="Extend right" aria-pressed="true"/);
  await click("extendLeft");
  assert.equal(d.extendLeft, false); assert.equal(d.extendRight, true);
  assert.deepEqual(other, { type: "rect", points: [] });
  assert.equal(saves, 3);
  toolbar.item = { type: "ellipse", points: [] };
  toolbar.render(toolbar.item);
  assert.doesNotMatch(toolbar.bar.innerHTML, /data-act="extend/);
  await click("extendLeft");
  assert.equal(saves, 3);
});

test("Rectangle flags survive the actual App save/get whitelist and JSON reload; old drawings default off", () => {
  // Load the real methods without booting the browser app and its network/UI side effects.
  const source = readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
  const methods = source.slice(source.indexOf("  getDrawings(symbol) {"), source.indexOf("  // ---------- custom indicators"));
  const app = new (Function(`return class { ${methods} }`)())();
  app.state = { drawings: {} }; app.panes = [];
  let saved;
  app.persist = () => { saved = JSON.stringify(app.state); };
  const drawings = [false, true].flatMap((extendLeft) => [false, true].map((extendRight) => ({
    type: "rect", extendLeft, extendRight, points: [{ time: 100, price: 80 }, { time: 200, price: 180 }],
  })));
  drawings.push({ type: "rect", points: drawings[0].points });
  drawings.push({ type: "ellipse", extendLeft: true, extendRight: true, points: drawings[0].points });
  let synced;
  app.panes = [{ cfg: { symbol: "TEST" }, drawings: { items: [], setItems: (items) => { synced = items; } } }];
  app.saveDrawings("TEST", drawings);
  app.state = JSON.parse(saved);
  const loaded = app.getDrawings("TEST");
  assert.deepEqual(loaded, JSON.parse(JSON.stringify(synced)));
  loaded.slice(0, 4).forEach((d, i) => {
    assert.equal(d.extendLeft, drawings[i].extendLeft);
    assert.equal(d.extendRight, drawings[i].extendRight);
    assert.deepEqual(d.points, drawings[i].points);
    const { layer, draw } = rectangleFixture(); layer.setItems([d]);
    assert.deepEqual(draw(d).fills, draw(drawings[i]).fills);
  });
  assert.equal(loaded[4].extendLeft, false); assert.equal(loaded[4].extendRight, false);
  assert.equal(loaded[5].extendLeft, undefined); assert.equal(loaded[5].extendRight, undefined);
  const { draw } = rectangleFixture();
  assert.deepEqual(draw(drawings[4]).fills, [[100, 80, 100, 100]]);
});

const close = (a, b) => Math.abs(a - b) < 1e-9;

test("Shift locks a line to the nearest 45° step and keeps its length", () => {
  const a = { x: 100, y: 100 };
  const flat = constrain45(a, { x: 200, y: 108 });
  assert.equal(flat.axis, "h");
  assert.ok(close(flat.y, 100));
  const up = constrain45(a, { x: 104, y: 20 });
  assert.equal(up.axis, "v");
  assert.ok(close(up.x, 100));
  const diag = constrain45(a, { x: 160, y: 50 });
  assert.equal(diag.axis, null);
  assert.ok(close(diag.x - 100, 100 - diag.y));
  assert.ok(close(Math.hypot(diag.x - 100, diag.y - 100), Math.hypot(60, 50)));
  assert.equal(constrain45(a, { x: 20, y: 103 }).axis, "h");
  assert.deepEqual(constrain45(a, a), { x: 100, y: 100, axis: null });
});

test("Ctrl snaps to the bar's nearest open, high, low or close", () => {
  const bar = { open: 10, high: 15, low: 8, close: 12 };
  assert.equal(snapToOHLC(bar, 14.2), 15);
  assert.equal(snapToOHLC(bar, 8.9), 8);
  assert.equal(snapToOHLC(bar, 11.3), 12);
  assert.equal(snapToOHLC(bar, 9.9), 10);
});

test("A drawing's points can be grabbed by their handles", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const d = { type: "trend", points: [{ time: 10, price: 10 }, { time: 50, price: 90 }] };
  layer.setItems([d]);
  assert.equal(layer.handleAt(d, 12, 13), 0);
  assert.equal(layer.handleAt(d, 48, 88), 1);
  assert.equal(layer.handleAt(d, 30, 50), -1);
  assert.equal(layer.hitTest(30, 50), d);
});

import { fibExtPrice, pitchforkLines, inTriangle, fmtSpan, TOOLS, TOOL_GROUPS, TOOL_BY_ID } from "../public/js/drawings.js";

test("fib extension repeats the a→b move from c", () => {
  assert.equal(fibExtPrice(100, 150, 120, 0), 120);
  assert.equal(fibExtPrice(100, 150, 120, 1), 170);
  assert.ok(close(fibExtPrice(100, 150, 120, 1.618), 200.9));
  assert.equal(fibExtPrice(200, 150, 180, 1), 130);
});

test("pitchfork lines run parallel to the median from a through the middle of b–c", () => {
  const f = pitchforkLines({ x: 0, y: 0 }, { x: 10, y: -10 }, { x: 10, y: 10 }, 100);
  assert.deepEqual(f.mid, { x: 10, y: 0 });
  assert.ok(close(f.median[1].x, 100) && close(f.median[1].y, 0));
  assert.ok(close(f.upper[1].y, -10) && close(f.lower[1].y, 10));
});

test("inTriangle and fmtSpan", () => {
  const a = { x: 0, y: 0 }, b = { x: 10, y: 0 }, c = { x: 0, y: 10 };
  assert.equal(inTriangle(2, 2, a, b, c), true);
  assert.equal(inTriangle(9, 9, a, b, c), false);
  assert.equal(fmtSpan(45 * 60), "45m");
  assert.equal(fmtSpan(6.5 * 3600), "6h 30m");
  assert.equal(fmtSpan(3 * 86400 + 4 * 3600), "3d 4h");
  assert.equal(fmtSpan(-12 * 86400), "12d");
});

test("every tool is in exactly one toolbar group", () => {
  const grouped = TOOL_GROUPS.flatMap((g) => g.tools);
  assert.equal(new Set(grouped).size, grouped.length);
  assert.deepEqual([...grouped].sort(), TOOLS.map((t) => t.id).sort());
  for (const id of grouped) assert.ok(TOOL_BY_ID[id].icon);
});

import { parseIntervalInput, shortcutSections } from "../public/js/keys.js";

test("typing an interval: numbers are minutes, whole hours become hours, letters pick the unit", () => {
  const cases = { 15: "15m", 1: "1m", 60: "1h", 240: "4h", 90: "90m", "4h": "4h", "4H": "4h", "1D": "1D", "1d": "1D", D: "1D", W: "1W", "2w": "2W", M: "1M", "3M": "3M", "5m": "5m", "30s": "30s", " 1 D ": "1D" };
  for (const [k, v] of Object.entries(cases)) assert.equal(parseIntervalInput(k), v, k);
  for (const bad of ["", "abc", "0", "1x", "h4", "-5", "1.5h"]) assert.equal(parseIntervalInput(bad), null, bad);
});

test("shortcuts list includes every drawing shortcut", () => {
  const secs = shortcutSections({ KeyT: "trend", KeyH: "hline" }, (id) => ({ trend: "Trend line", hline: "Horizontal line" })[id]);
  const draw = secs.find((s) => s.title === "Drawing").rows;
  assert.deepEqual(draw.slice(0, 2), [["Alt + T", "Trend line"], ["Alt + H", "Horizontal line"]]);
});

import { currencyOf } from "../public/js/currency.js";

test("currency at the top of the price scale", () => {
  const cases = {
    "YAHOO:RELIANCE.NS": "INR", "YAHOO:500325.BO": "INR", "YAHOO:^NSEI": "INR", "YAHOO:^INDIAVIX": null,
    "BINANCE:BTCUSDT": "USDT", "BINANCE:ETHBTC": "BTC", "BYBIT:BTCUSDT.P": "USDT", "BINANCE:BTCFDUSD": "FDUSD",
    "COINBASE:BTC-USD": "USD", "FX:USDINR": "INR", "FX:EURUSD": "USD", "CSV:MYDATA": null,
  };
  for (const [s, c] of Object.entries(cases)) assert.equal(currencyOf(s), c, s);
});

import { rateAt, convertBars, fiatOf, canConvert } from "../public/js/fx.js";

test("currency conversion uses each bar's daily rate through USD", () => {
  const usdInr = { times: [100, 200], closes: [80, 90] };
  const usdEur = { times: [100, 200], closes: [0.9, 1] };
  assert.equal(rateAt(usdInr, 50), 80);
  assert.equal(rateAt(usdInr, 150), 80);
  assert.equal(rateAt(usdInr, 250), 90);
  assert.equal(rateAt(null, 150), 1);
  const bars = [{ time: 150, open: 800, high: 1600, low: 400, close: 800, volume: 5 }, { time: 210, open: 900, high: 900, low: 900, close: 900, volume: 7 }];
  const usd = convertBars(bars, usdInr, null);
  assert.deepEqual(usd.map((b) => b.close), [10, 10]);
  assert.equal(usd[0].high, 20);
  assert.equal(usd[1].volume, 7);
  const eur = convertBars(bars, usdInr, usdEur);
  assert.ok(close(eur[0].close, 9) && close(eur[1].close, 10));
  assert.equal(fiatOf("USDT"), "USD");
  assert.equal(canConvert("USDT"), true);
  assert.equal(canConvert("BTC"), false);
});

import { sweepPoints } from "../public/js/drawings.js";

test("the middle button removes the drawing under it, or every drawing a sweep crosses, but never a locked one", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const h1 = { type: "hline", points: [{ time: 0, price: 100 }] };
  const h2 = { type: "hline", points: [{ time: 0, price: 102 }] };
  const locked = { type: "hline", points: [{ time: 0, price: 200 }], locked: true };
  const v = { type: "vline", points: [{ time: 300, price: 0 }] };
  layer.setItems([h1, h2, locked, v]);
  // A click takes the nearest drawing only.
  let marked = new Set();
  assert.equal(layer.collect(50, 101.4, marked), false);
  assert.deepEqual([...marked], [h2]);
  // A sweep takes every drawing it passes, two close lines included, and reports the locked one.
  marked = new Set();
  let locks = false;
  for (const p of sweepPoints({ x: 50, y: 90 }, { x: 320, y: 210 })) locks = layer.collect(p.x, p.y, marked, true) || locks;
  assert.deepEqual(new Set(marked), new Set([h1, h2, v]));
  assert.equal(locks, true);
  assert.ok(!marked.has(locked));
});

test("a sweep is checked every few pixels, so a fast move doesn't jump a line", () => {
  const pts = sweepPoints({ x: 0, y: 0 }, { x: 40, y: 0 }, 4);
  assert.equal(pts.length, 10);
  assert.deepEqual(pts.at(-1), { x: 40, y: 0 });
  assert.deepEqual(pts[0], { x: 4, y: 0 });
  assert.equal(sweepPoints({ x: 5, y: 5 }, { x: 5, y: 5 }).length, 1);
});

import { magnetPrice, MAGNET_MODES } from "../public/js/drawings.js";

test("the magnet: off leaves the point, weak snaps only when close on screen, strong always snaps", () => {
  const bar = { open: 100, high: 110, low: 95, close: 105 };
  const toY = (p) => 1000 - p * 4; // 4 pixels per unit of price
  assert.deepEqual(MAGNET_MODES, ["off", "weak", "strong"]);
  assert.equal(magnetPrice(bar, 108, "off", toY), null);
  assert.equal(magnetPrice(bar, 108, undefined, toY), null);
  assert.equal(magnetPrice(null, 108, "strong", toY), null);
  // Strong: 108 is nearest the high, 8 pixels away or 80.
  assert.equal(magnetPrice(bar, 108, "strong", toY), 110);
  assert.equal(magnetPrice(bar, 130, "strong", toY), 110);
  assert.equal(magnetPrice(bar, 96, "strong", toY), 95);
  // Weak: within 12 pixels (3 units) only.
  assert.equal(magnetPrice(bar, 108, "weak", toY), 110);
  assert.equal(magnetPrice(bar, 114, "weak", toY), null);
  assert.equal(magnetPrice(bar, 103.5, "weak", toY), 105);
  // Zoomed out, the same gap is fewer pixels, so weak catches it.
  assert.equal(magnetPrice(bar, 114, "weak", (p) => 1000 - p), 110);
  // A price off the screen can't be measured, so weak leaves it.
  assert.equal(magnetPrice(bar, 108, "weak", () => null), null);
});

test("Rectangle bell saves a fixed price snapshot on its own pane, not on cancel or replay", async () => {
  const source = readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
  const methods = source.slice(source.indexOf("  async alertOnRectangle("), source.indexOf("  // ---------- replay across charts"));
  const posts = [], dialogs = [];
  let confirm = true;
  const App = Function("ask", "api", "loc", `return class { ${methods} }`)(
    (note, options) => { dialogs.push({ note, ...options }); return confirm; },
    { post(url, body) { posts.push({ url, body }); } },
    (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]),
  );
  const d = { type: "rect", points: [{ price: 110, time: 50 }, { price: 100, time: 10 }], extendLeft: true };
  const app = Object.assign(new App(), { toast() {}, panels: { showSide() {} } });
  const pane = { app, drawings: { selected: d }, cfg: { symbol: "TEST", tf: "15m" }, extOn: () => true };
  const toolbar = Object.assign(Object.create(DrawToolbar.prototype), { item: d, pane, bar: {}, closePop() {} });
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /data-act="alert".*Add price zone alert/);
  const click = () => toolbar.onClick({ target: { closest: (q) => q === "[data-act],[data-set]" ? { dataset: { act: "alert" } } : null } });
  pane.replay = { index: 5 };
  await click();
  pane.replay = null;
  d.points[0].price = 100;
  await click();
  assert.equal(dialogs.length, 0);
  d.points[0].price = 110;
  confirm = false;
  await click();
  assert.equal(posts.length, 0);
  confirm = true;
  await click();
  assert.match(dialogs.at(-1).title, /TEST · 15m · Close enters fixed zone 100–110/);
  assert.match(dialogs.at(-1).note, /Moving or deleting the rectangle won’t change the alert/);
  d.points[1].price = 90;
  assert.deepEqual(posts, [{ url: "/api/alerts", body: { symbol: "TEST", tf: "15m", ext: true,
    left: "close", op: "entersZone", right: { low: 100, high: 110 }, trigger: "oncePerBarClose" } }]);
});

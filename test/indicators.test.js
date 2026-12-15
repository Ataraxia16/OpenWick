import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as I from '../public/lib/indicators.js';

const bars = JSON.parse(readFileSync(new URL('./fixtures/btc-1d.json', import.meta.url), 'utf8'));
const close = bars.map((b) => b.close);
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Independent, deliberately naive versions of the textbook formulas.
function naiveEma(src, n) {
  const out = []; let prev;
  for (let i = 0; i < src.length; i++) {
    if (i < n - 1) { out.push(NaN); continue; }
    if (i === n - 1) { prev = src.slice(0, n).reduce((a, b) => a + b) / n; out.push(prev); continue; }
    prev = (src[i] - prev) * (2 / (n + 1)) + prev; out.push(prev);
  }
  return out;
}
function naiveRsi(src, n) {
  // Wilder's original method: seed with simple averages, then smooth.
  const out = new Array(src.length).fill(NaN);
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = src[i] - src[i - 1]; g += Math.max(d, 0); l += Math.max(-d, 0); }
  g /= n; l /= n; out[n] = 100 - 100 / (1 + g / l);
  for (let i = n + 1; i < src.length; i++) {
    const d = src[i] - src[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = 100 - 100 / (1 + g / l);
  }
  return out;
}
function naiveAtr(b, n) {
  const trs = b.map((x, i) => (i ? Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close)) : x.high - x.low));
  const out = new Array(b.length).fill(NaN);
  let a = trs.slice(0, n).reduce((s, v) => s + v) / n; out[n - 1] = a;
  for (let i = n; i < b.length; i++) { a = (a * (n - 1) + trs[i]) / n; out[i] = a; }
  return out;
}

test('SMA matches a plain average', () => {
  const s = I.sma(close, 20);
  for (const i of [19, 100, 999]) assert.ok(near(s[i], close.slice(i - 19, i + 1).reduce((a, b) => a + b) / 20));
  assert.ok(Number.isNaN(s[18]));
});

test('EMA is seeded with the SMA and matches the textbook recursion', () => {
  const a = I.ema(close, 21), b = naiveEma(close, 21);
  for (const i of [20, 21, 500, 999]) assert.ok(near(a[i], b[i]), `i=${i}`);
});

test("RSI matches Wilder's method", () => {
  const a = I.compute('rsi', bars, { length: 14 }).value, b = naiveRsi(close, 14);
  assert.ok(Number.isNaN(a[13]));
  for (const i of [14, 15, 200, 999]) assert.ok(near(a[i], b[i]), `i=${i} ${a[i]} vs ${b[i]}`);
  assert.ok(a.slice(14).every((v) => v >= 0 && v <= 100));
});

test('ATR uses Wilder smoothing', () => {
  const a = I.atr(bars, 14), b = naiveAtr(bars, 14);
  for (const i of [13, 14, 500, 999]) assert.ok(near(a[i], b[i]), `i=${i}`);
});

test('MACD line is fast EMA minus slow EMA, histogram is MACD minus signal', () => {
  const m = I.compute('macd', bars);
  const f = naiveEma(close, 12), s = naiveEma(close, 26);
  assert.ok(near(m.macd[999], f[999] - s[999]));
  assert.ok(near(m.hist[999], m.macd[999] - m.signal[999]));
});

test('Bollinger bands use population standard deviation', () => {
  const r = I.compute('bb', bars, { length: 20, mult: 2 });
  const w = close.slice(980, 1000), mean = w.reduce((a, b) => a + b) / 20;
  const sd = Math.sqrt(w.reduce((a, v) => a + (v - mean) ** 2, 0) / 20);
  assert.ok(near(r.basis[999], mean));
  assert.ok(near(r.upper[999], mean + 2 * sd, 1e-5));
});

test('every built-in indicator runs on real data and returns full-length series', () => {
  for (const def of I.INDICATORS) {
    const out = I.compute(def.id, bars);
    for (const o of def.outputs) {
      assert.ok(Array.isArray(out[o.key]), `${def.id}.${o.key} missing`);
      assert.ok(out[o.key].length >= bars.length, `${def.id}.${o.key} too short`);
      const last = out[o.key].slice(0, bars.length).filter((v) => Number.isFinite(v));
      // Optional outputs (divergences, extra bands) are empty until their setting is on; a
      // trendline needs a pair of pivots no close crossed, which a test series may not have.
      if (!o.optional && !o.hidden && def.id !== "autotrend") assert.ok(last.length > 0, `${def.id}.${o.key} has no values`);
    }
  }
  assert.ok(I.INDICATORS.length >= 50, `only ${I.INDICATORS.length} indicators`);
});

test('supertrend flips direction and stays on the right side of price', () => {
  const r = I.compute('supertrend', bars);
  const flips = r.direction.filter((d, i) => i && d !== r.direction[i - 1] && Number.isFinite(r.direction[i - 1])).length;
  assert.ok(flips > 3);
  bars.forEach((b, i) => { if (Number.isFinite(r.up[i])) assert.ok(r.up[i] <= b.high * 1.0001); });
});

test('custom indicators can be registered and computed', () => {
  I.registerIndicator({ id: 'custom:test', name: 'Test', calc: (b, p, ta) => ({ value: ta.sma(ta.source(b), 3) }) });
  const v = I.compute('custom:test', bars).value;
  assert.ok(near(v[2], (close[0] + close[1] + close[2]) / 3));
});

// ---------- custom indicator format (docs/custom-indicators.md) ----------
test('the template and the bundled example follow the custom indicator format', async () => {
  const tpl = (await import('../docs/examples/indicator-template.js')).default;
  assert.deepEqual(I.indicatorProblems(tpl), []);
  const ex = (await import('../docs/examples/ema-ribbon-squeeze.js')).default;
  assert.deepEqual(I.indicatorProblems(ex), []);
});

test('the Williams Vix Fix example follows the format and computes its formula', async () => {
  const wvf = (await import('../docs/examples/williams-vix-fix.js')).default;
  assert.deepEqual(I.indicatorProblems(wvf), []);
  I.registerIndicator({ ...wvf, id: 'custom:williams-vix-fix' });
  const out = I.compute('custom:williams-vix-fix', bars);
  for (const k of ['wvf', 'upper', 'basis', 'colors']) assert.equal(out[k].length, bars.length, k);
  // Bar 21 is the first full 22-bar window (bars 0..21).
  const hc21 = Math.max(...bars.slice(0, 22).map((b) => b.close));
  const expected21 = (100 * (hc21 - bars[21].low)) / hc21;
  assert.ok(near(out.wvf[21], expected21), `expected ${expected21}, got ${out.wvf[21]}`);
  assert.ok(Number.isNaN(out.wvf[20]));
  assert.ok(Number.isFinite(out.upper[50]) && out.upper[50] >= out.basis[50]);
});

test('the alert example indicator follows the format and an alert on its output fires on its signal bars', async () => {
  const { conditionFn } = await import('../public/lib/backtest.js');
  const ex = (await import('../docs/examples/alert-example.js')).default;
  assert.deepEqual(I.indicatorProblems(ex), []);
  I.registerIndicator({ ...ex, id: 'custom:alert-example' });
  const out = I.compute('custom:alert-example', bars);
  const fired = conditionFn(bars, { sig: { id: 'custom:alert-example', params: {} } })({ left: 'sig.buy', op: '>', right: 0 });
  const signalBars = out.buy.flatMap((v, i) => (v === 1 ? [i] : []));
  assert.ok(signalBars.length > 0, 'the fixture has at least one buy signal');
  assert.deepEqual(bars.flatMap((_, i) => (fired(i) ? [i] : [])), signalBars);
});

test('a malformed custom indicator is refused, with each problem named', () => {
  const good = {
    name: 'Ok',
    inputs: [{ key: 'length', type: 'int', default: 14 }],
    outputs: [{ key: 'value', kind: 'line', color: '#2962ff' }],
    calc: (bars, p, ta) => ({ value: ta.sma(ta.source(bars), p.length) }),
  };
  assert.deepEqual(I.indicatorProblems(good), []);
  const cases = [
    [{ ...good, calc: undefined }, /needs a `calc\(bars, p, ta\)` function/],
    [{ ...good, name: '' }, /needs a `name`/],
    [{ ...good, inputs: [{ key: 'length', type: 'int', default: 2.5 }] }, /input "length": an int input needs a whole-number default/],
    [{ ...good, inputs: [{ key: 'ma', type: 'select', options: ['SMA'], default: 'EMA' }] }, /input "ma": its default must be one of its options/],
    [{ ...good, inputs: [{ key: 'src', type: 'source', default: 'close' }] }, /a source input's key must be "source"/],
    [{ ...good, inputs: [{ key: 'on', type: 'switch', default: true }] }, /`type` must be one of int, float, select, source, time, bool/],
    [{ ...good, outputs: [{ key: 'value', kind: 'area' }] }, /`kind` must be "line" or "histogram"/],
    [{ ...good, outputs: [{ key: 'a' }, { key: 'a' }], calc: (b) => ({ a: b.map(() => 1) }) }, /output "a": the key is used twice/],
    [{ ...good, calc: (bars) => ({ value: bars.slice(1).map((b) => b.close) }) }, /output "value": calc\(\) returned 299 values, but there are 300 bars/],
    [{ ...good, calc: () => ({}) }, /output "value": calc\(\) returned no list for it/],
    [{ ...good, calc: () => { throw new Error('boom'); } }, /calc\(\) stopped with an error on test bars: boom/],
    [{ ...good, calc: (bars) => ({ value: bars.map((b) => b.close), markers: [{ time: bars[0].time, position: 'top', shape: 'arrowUp' }] }) }, /markers: each needs/],
    [{ ...good, levels: ['70'] }, /`levels` must be a list of numbers/],
    [{ ...good, calc: (bars) => ({ value: bars.map((b) => b.close), barColors: bars.slice(1).map(() => '#fff') }) }, /barColors: return one colour per bar/],
  ];
  for (const [def, re] of cases) assert.match(I.indicatorProblems(def).join('\n'), re);
  assert.throws(
    () => I.registerIndicator({ ...good, id: 'custom:test-broken', calc: () => ({}) }),
    /doesn't follow the format \(docs\/custom-indicators\.md\):\n- output "value"/,
  );
  assert.equal(I.BY_ID['custom:test-broken'], undefined, 'a refused indicator is not registered');
  assert.equal(I.registerIndicator({ ...good, id: 'custom:test-ok' }).id, 'custom:test-ok');
});

test('RSI Candle Colours: each candle takes the colour of the RSI zone it closed in', () => {
  const { barColors } = I.compute('rsibars', bars);
  const rsi = I.compute('rsi', bars, { maLength: 0 }).value;
  const zones = ['#5d606b', '#9598a1', '#ef9a9a', '#a5d6a7', '#ff9800', '#d4a514'];
  assert.equal(barColors.length, bars.length);
  assert.equal(barColors[0], null);
  rsi.forEach((v, i) => {
    if (!Number.isFinite(v)) return assert.equal(barColors[i], null);
    const z = v < 20 ? 0 : v < 30 ? 1 : v < 50 ? 2 : v < 70 ? 3 : v < 80 ? 4 : 5;
    assert.equal(barColors[i], zones[z], `bar ${i} rsi ${v}`);
  });
  assert.ok(new Set(barColors.filter(Boolean)).size >= 4, 'fixture should cross several zones');
  // custom indicators can colour candles the same way
  const ok = { name: 'Up red', outputs: [{ key: 'value' }], calc: (b) => ({ value: b.map((x) => x.close), barColors: b.map((x) => (x.close > x.open ? '#f00' : null)) }) };
  assert.deepEqual(I.indicatorProblems(ok), []);
});

test('Ulcer Index matches the hand-worked drawdown RMS and stays 0 on a rising series', () => {
  const mk = (cs) => cs.map((c, i) => ({ time: 1700000000 + i * 86400, open: c, high: c, low: c, close: c, volume: 1 }));
  const def = I.BY_ID.ui;
  assert.equal(def.name, 'Ulcer Index');
  assert.equal(def.overlay, false);
  assert.deepEqual(def.inputs.map((inp) => [inp.key, inp.default]), [['length', 14]]);
  assert.equal(def.outputs.length, 1);

  // Hand-worked series with length = 3:
  //   closes:     [100, 90, 80, 100, 95, 100]
  //   3-bar high: [NaN, NaN, 100, 100, 100, 100]
  //   drawdown %: [NaN, NaN, -20, 0, -5, 0]
  //   dd^2:       [NaN, NaN, 400, 0, 25, 0]
  //   UI(3):      [NaN, NaN, NaN, NaN, sqrt(425/3), sqrt(25/3)]
  const sample = mk([100, 90, 80, 100, 95, 100]);
  const ui = I.compute('ui', sample, { length: 3 }).value;
  for (let i = 0; i < 4; i++) assert.ok(Number.isNaN(ui[i]), `bar ${i} should be NaN`);
  assert.ok(near(ui[4], Math.sqrt(425 / 3)), `bar 4: ${ui[4]}`);
  assert.ok(near(ui[5], Math.sqrt(25 / 3)), `bar 5: ${ui[5]}`);

  const rising = mk([10, 12, 15, 18, 20, 25]);
  const risingUi = I.compute('ui', rising, { length: 3 }).value;
  assert.equal(risingUi[4], 0);
  assert.equal(risingUi[5], 0);
});

test('KAMA seeds after n moves and adapts to efficient and choppy windows', () => {
  const prices = [1, 2, 3, 4, 3, 3];
  const result = I.compute('kama', prices.map(close => ({ close })), { length: 2, fast: 2, slow: 3 }).value;
  assert.deepEqual(result.slice(0, 2), [NaN, NaN]);
  assert.equal(result[2], 3);
  assert.ok(near(result[3], 31 / 9)); // ER=1, smoothing=4/9.
  assert.ok(near(result[4], 10 / 3)); // ER=0, smoothing=1/4.
  assert.ok(near(result[5], 86 / 27));
  assert.deepEqual(I.kama([5, 5, 5, 5], 2), [NaN, NaN, 5, 5]);
  assert.deepEqual(I.kama([1, 2, 3, NaN, 5, 6, 7], 2), [NaN, NaN, 3, NaN, NaN, NaN, 7]);
});

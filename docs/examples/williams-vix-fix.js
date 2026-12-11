// Williams Vix Fix (Larry Williams' synthetic VIX bottom-finder) with Bollinger Bands.
// Plots WVF = 100 * (highest(close, length) - low) / highest(close, length) in its own pane
// alongside an SMA midline and upper Bollinger Band to highlight volatility spikes. Columns turn green
// on a spike at or above the band, which tends to come near a low.
// To use it, copy this file into your custom folder and turn it on under Indicators > My scripts.
export default {
  name: 'Williams Vix Fix',
  overlay: false,
  inputs: [
    { key: 'length', label: 'Lookback', type: 'int', default: 22, min: 1 },
    { key: 'bbLength', label: 'BB length', type: 'int', default: 20, min: 1 },
    { key: 'bbMult', label: 'BB multiplier', type: 'float', default: 2.0, min: 0.1 },
  ],
  outputs: [
    { key: 'wvf', label: 'WVF', kind: 'histogram', color: '#787b86' },
    { key: 'upper', label: 'Upper band', kind: 'line', color: '#d4a514', lineWidth: 2 },
    { key: 'basis', label: 'Midline', kind: 'line', color: '#b2b5be', lineWidth: 1 },
  ],
  calc(bars, p, ta) {
    const close = ta.source(bars, 'close');
    const low = ta.source(bars, 'low');
    const hiClose = ta.highest(close, p.length);
    const wvf = bars.map((_, i) => {
      const hc = hiClose[i];
      if (!Number.isFinite(hc) || hc === 0) return NaN;
      return (100 * (hc - low[i])) / hc;
    });
    const basis = ta.sma(wvf, p.bbLength);
    const sd = ta.stdev(wvf, p.bbLength);
    const upper = basis.map((m, i) => (Number.isFinite(m) && Number.isFinite(sd[i]) ? m + p.bbMult * sd[i] : NaN));
    const colors = wvf.map((v, i) => (Number.isFinite(v) && Number.isFinite(upper[i]) && v >= upper[i] ? '#26a69a' : '#787b86'));
    return { wvf, upper, basis, colors };
  },
};

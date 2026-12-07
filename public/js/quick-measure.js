// Quick measure: with the cursor tool, Shift + click on the price pane starts a measurement from that
// point. Moving the mouse shows the price change, the percent change, the number of bars and the time
// between the two points; a click fixes the end, and Escape or the next click clears it. It isn't a
// drawing: nothing is saved, and it goes when the chart reloads. chart.js handles the mouse
// (measureDown, measureMove); this file has the numbers and the layer that paints them.
import { loc } from "./i18n.js";
import { alpha, onColor } from "./theme.js";

// The numbers between start `a` and end `b` ({ time, price }). `logicalOf(time)` is the bar position
// of a time on the chart, so bars are counted as the chart shows them (gaps don't count).
export function measureStats(a, b, logicalOf) {
  const diff = b.price - a.price;
  const la = logicalOf(a.time), lb = logicalOf(b.time);
  return {
    diff,
    pct: a.price ? (diff / Math.abs(a.price)) * 100 : null,
    bars: la == null || lb == null ? null : Math.round(lb) - Math.round(la),
    secs: b.time - a.time,
  };
}

// Time between the points as at most two units, largest first: 2y 40d, 3d 4h, 5h 30m, 45m.
export function elapsedParts(secs) {
  let s = Math.round(Math.abs(secs) / 60) * 60;
  const units = [["years", 365 * 86400], ["days", 86400], ["hours", 3600], ["minutes", 60]];
  const parts = {};
  for (const [k, n] of units) {
    const v = Math.floor(s / n);
    if (v) parts[k] = v;
    s -= v * n;
  }
  const keys = units.map(([k]) => k).filter((k) => parts[k]);
  const out = {};
  for (const k of keys.slice(0, 2)) out[k] = parts[k];
  return keys.length ? out : { minutes: 0 };
}

// The elapsed time in the interface's language ("3d 4h", "3日4時間"…), with a minus sign when the end
// is before the start.
export function formatElapsed(secs, lang = "en") {
  const parts = elapsedParts(secs);
  let text = null;
  try {
    // The narrow style is compact in most languages; Japanese and Traditional Chinese get real words
    // only in the short one ("1 日 13 時間", not "1d13h").
    const style = ["ja", "zh-TW"].includes(lang) ? "short" : "narrow";
    if (typeof Intl.DurationFormat === "function") text = new Intl.DurationFormat(lang, { style }).format(parts);
  } catch {
    text = null;
  }
  if (!text) {
    const short = { years: "y", days: "d", hours: "h", minutes: "m" };
    text = Object.entries(parts).map(([k, v]) => `${v}${short[k]}`).join(" ");
  }
  return secs < 0 ? `−${text}` : text;
}

const signed = (v, fmt) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v))}`;

// The two lines of the label: "+3.25 (+1.42%)" and "12 bars, 2d 4h".
export function measureLines(st, fmtPrice, lang = "en") {
  const pct = st.pct == null ? "" : ` (${signed(st.pct, (v) => v.toFixed(2))}%)`;
  const minus = st.bars < 0 ? "−" : "";
  const bars = st.bars == null ? "" : Math.abs(st.bars) === 1 ? minus + loc("1 bar") : loc("{n} bars", { n: minus + Math.abs(st.bars) });
  return [`${signed(st.diff, fmtPrice)}${pct}`, [bars, formatElapsed(st.secs, lang)].filter(Boolean).join(", ")];
}

export class MeasureLayer {
  constructor(pane) {
    this.pane = pane;
    this.state = null; // { a, b, fixed }
    this._view = {
      zOrder: () => "top",
      renderer: () => ({
        draw: (target) => target.useMediaCoordinateSpace(({ context, mediaSize }) => this.draw(context, mediaSize)),
      }),
    };
  }
  attached({ series, requestUpdate }) {
    this.series = series;
    this.requestUpdate = requestUpdate;
  }
  detached() {
    this.series = null;
  }
  updateAllViews() {}
  paneViews() {
    return [this._view];
  }
  update() {
    this.requestUpdate?.();
  }
  set(state) {
    this.state = state;
    this.update();
  }

  draw(ctx, size) {
    const m = this.state, p = this.pane;
    if (!m || !this.series) return;
    const x1 = p.timeToX(m.a.time), x2 = p.timeToX(m.b.time);
    const y1 = this.series.priceToCoordinate(m.a.price), y2 = this.series.priceToCoordinate(m.b.price);
    if ([x1, x2, y1, y2].some((v) => v == null)) return;
    const st = measureStats(m.a, m.b, (t) => p.logicalOf(t));
    const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const color = (st.diff >= 0 ? css("--up") : css("--down")) || (st.diff >= 0 ? "#089981" : "#f23645");
    ctx.save();
    ctx.fillStyle = alpha(color, 0.12);
    ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    // The label sits beside the end point, kept inside the pane.
    ctx.font = "600 12px -apple-system, Segoe UI, Roboto, sans-serif";
    const lines = measureLines(st, (v) => p.formatPrice(v), document.documentElement.lang || "en");
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16, h = 40;
    let lx = x2 + 12, ly = y2 + (st.diff >= 0 ? -h - 8 : 8);
    if (lx + w > size.width - 4) lx = x2 - w - 12;
    lx = Math.max(4, lx);
    ly = Math.max(4, Math.min(size.height - h - 4, ly));
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(lx, ly, w, h, 5) : ctx.rect(lx, ly, w, h);
    ctx.fill();
    ctx.fillStyle = onColor(color);
    ctx.textBaseline = "middle";
    ctx.fillText(lines[0], lx + 8, ly + 12);
    ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.fillText(lines[1], lx + 8, ly + 28);
    ctx.restore();
  }
}

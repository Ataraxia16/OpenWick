// The Technicals page for one symbol: an interval bar, three rating meters (Oscillators, Summary,
// Moving averages) and the votes behind them. Used by the chart's Technicals view and the stock page.
import { api, esc, ticker, fmtPrice } from "./api.js";
import { technicals, gauge } from "../lib/tech-rating.js";
import { loc, locx } from "./i18n.js";

// The rating words from lib/tech-rating.js, translated where shown.
export const RATING_TEXT = [locx("Strong buy"), locx("Buy"), locx("Neutral"), locx("Sell"), locx("Strong sell")];

export const TECH_TFS = ["1m", "5m", "15m", "30m", "1h", "2h", "4h", "1D", "1W", "1M"];

// opts: tf (starting interval), onTf(tf) when the interval changes, stale() true once the result
// is no longer wanted, title (false to leave out the heading).
export async function drawTechnicals(el, sym, opts = {}) {
  const tf = opts.tf || "1D";
  const head = opts.title === false ? "" : `<h2>${loc("Technicals")} <span class="muted">· ${esc(ticker(sym))}</span></h2>`;
  el.innerHTML = `<div class="tech ${opts.title === false ? "bare" : ""}">
    <div class="tech-head">${head}
      <div class="tech-tfs">${TECH_TFS.map((t) => `<button data-tf="${t}" class="${t === tf ? "on" : ""}">${t}</button>`).join("")}</div></div>
    <div class="tech-body"><div class="hint-text pad">${loc("Working out the ratings…")}</div></div></div>`;
  el.querySelector(".tech-tfs").onclick = (e) => {
    const t = e.target.closest("[data-tf]")?.dataset.tf;
    if (!t) return;
    opts.onTf?.(t);
    drawTechnicals(el, sym, { ...opts, tf: t });
  };
  const bodyEl = el.querySelector(".tech-body");
  let bars;
  try {
    bars = ((await api.candles(sym, tf, 600)).candles || []).filter((b) => Number.isFinite(b.close));
  } catch (e) {
    bodyEl.innerHTML = `<div class="hint-text pad">${esc(e.message)}</div>`;
    return;
  }
  if (!bodyEl.isConnected || opts.stale?.()) return;
  if (bars.length < 30) {
    bodyEl.innerHTML = `<div class="hint-text pad">${loc("Not enough price history at this interval for a rating.")}</div>`;
    return;
  }
  const t = technicals(bars);
  const table = (title, rows) => `<div class="tech-table"><h3>${title}</h3><table class="t"><thead><tr><th class="l">${loc("Name")}</th><th>${loc("Value")}</th><th>${loc("Action")}</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td class="l">${esc(r.name)}</td><td>${r.value == null ? "—" : fmtPrice(r.value)}</td><td class="act ${r.action.toLowerCase()}">${loc(r.action)}</td></tr>`)
    .join("")}</tbody></table></div>`;
  bodyEl.innerHTML = `
    <div class="tech-gauges">
      ${gauge(loc("Oscillators"), t.osc, false, loc)}
      ${gauge(loc("Summary"), t.summary, true, loc)}
      ${gauge(loc("Moving averages"), t.ma, false, loc)}
    </div>
    <div class="tech-tables">${table(loc("Oscillators"), t.oscillators)}${table(loc("Moving averages"), t.mas)}</div>
    <p class="hint-text tech-note">${loc("Each of 11 oscillators and 15 moving averages votes Buy, Sell or Neutral on the latest {tf} bar ({n} bars used). A meter's rating is (buys − sells) ÷ votes; the summary averages the two groups. Not advice.", { tf: esc(tf), n: bars.length })}</p>`;
}

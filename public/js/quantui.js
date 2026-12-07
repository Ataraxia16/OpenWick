// The gold "Bonus: quant checks" box under a strategy tester result.
import { esc, fmtPct } from "./api.js";
import { quantChecks } from "../lib/quant.js";
import { loc, locx } from "./i18n.js";

// The gates' names and result lines from lib/quant.js, translated here.
locx("Walk-forward"); locx("Overfitting (PBO)"); locx("Deflated Sharpe"); locx("Cost stress"); locx("Nearby settings");
locx("{sharpe} Sharpe on data the settings were never picked on (needs above 0)");
locx("{pct}% chance the best-looking settings are below average on unseen data (needs under 50%)");
locx("{p} probability the edge is real after 1 version tried (needs above 0.95)");
locx("{p} probability the edge is real after {n} versions tried (needs above 0.95)");
locx("{ret}% with double fees and {slip}% slippage a side and double the spread (needs above 0)");
locx("{ret}% with double fees and {slip}% slippage a side (needs above 0)");
locx("{pct}% of nearby settings keep at least half the Sharpe (needs 60%+)");

export function mountQuantChecks(el, result) {
  el.innerHTML = `<div class="gold-box">
    <div class="gold-head"><span class="gold-badge">${loc("Bonus")}</span><b>${loc("Quant checks")}</b></div>
    <p class="hint-text">${loc("The checks quant desks run before they trust a backtest: walk-forward, overfitting (PBO), deflated Sharpe, cost stress, nearby settings, and a Monte Carlo of these trades. It re-runs this strategy about 25 times with nearby settings, here on your computer.")}</p>
    <div class="row-flex"><button class="btn gold" data-run>${loc("Run quant checks")}</button></div>
    <div data-out></div>
  </div>`;
  el.querySelector("[data-run]").onclick = (e) => {
    const btn = e.currentTarget,
      out = el.querySelector("[data-out]");
    btn.disabled = true;
    btn.textContent = loc("Checking…");
    setTimeout(() => {
      try {
        out.innerHTML = render(quantChecks(result.bars, result.strat, { subBars: result.subBars }));
      } catch (err) {
        out.innerHTML = `<p class="down">${esc(err.message)}</p>`;
      }
      btn.disabled = false;
      btn.textContent = loc("Run again");
    }, 30);
  };
}

function render(q) {
  const total = q.gates.length;
  const cls =
    q.passed === total ? "up" : q.passed >= total / 2 ? "warn" : "down";
  const verdict =
    q.passed === total
      ? loc("It holds up on every check here. Paper trade it next before any real money.")
      : q.passed === 0
        ? loc("It failed every check. The backtest result is most likely luck or tuned to the past.")
        : loc("Some checks failed. Part of this result may be luck or tuned to the past.");
  let html = `<div class="qc-verdict ${cls}">${loc("Passed {n} of {of} checks", { n: q.passed, of: total })}</div><p>${verdict}</p>`;
  html += `<table class="t"><tbody>${q.gates.map((g) => `<tr><td class="l"><b>${esc(loc(g.label))}</b></td><td class="l muted">${esc(g.text ? loc(g.text, g.vars) : g.value)}</td><td class="${g.pass ? "up" : "down"}">${g.pass ? loc("Pass") : loc("Fail")}</td></tr>`).join("")}</tbody></table>`;

  if (q.walkForward) {
    const wf = q.walkForward;
    const day = (t) =>
      t
        ? new Date(t * 1000).toLocaleDateString(undefined, {
            month: "short",
            year: "numeric",
          })
        : "";
    html += `<h4>${loc("Walk-forward")}</h4><p class="hint-text">${loc("For each stretch, the settings that had done best up to then, then how they did on the stretch itself. {n} of {of} stretches made money.", { n: wf.positiveFolds, of: wf.folds.length })}</p>
      <table class="t"><thead><tr><th class="l">${loc("Stretch")}</th><th>${loc("Settings picked")}</th><th>${loc("Return")}</th><th>Sharpe</th></tr></thead><tbody>${wf.folds.map((f) => `<tr><td class="l">${loc("{from} to {to}", { from: day(f.from), to: day(f.to) })}</td><td>${f.chosen.join(" / ") || loc("as set")}</td><td class="${f.testReturnPct >= 0 ? "up" : "down"}">${fmtPct(f.testReturnPct)}</td><td>${f.testSharpe.toFixed(2)}</td></tr>`).join("")}</tbody></table>`;
  }

  if (q.tunables.length === 2) {
    const [a, b] = q.tunables;
    const cell = (v) =>
      q.variants.find((x) => x.values[0] === v[0] && x.values[1] === v[1]);
    html += `<h4>${loc("Nearby settings")}</h4><p class="hint-text">${loc("Net return for each pair of settings. A real edge is a broad patch of green, not one lucky square. Outlined: yours.")}</p>
      <table class="t heat"><thead><tr><th class="l">${esc(a.label)} \\ ${esc(b.label)}</th>${b.values.map((v) => `<th>${v}</th>`).join("")}</tr></thead><tbody>${a.values
        .map(
          (va) =>
            `<tr><td class="l"><b>${va}</b></td>${b.values
              .map((vb) => {
                const v = cell([va, vb]);
                const n = v?.netPct ?? 0,
                  k = Math.min(1, Math.abs(n) / 100);
                const bg =
                  n >= 0
                    ? `rgba(8,153,129,${0.12 + 0.55 * k})`
                    : `rgba(242,54,69,${0.12 + 0.55 * k})`;
                return `<td style="background:${bg}" class="${v?.isBase ? "base" : ""}">${fmtPct(n)}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("")}</tbody></table>`;
  } else if (q.tunables.length === 1) {
    const [a] = q.tunables;
    html += `<h4>${loc("Nearby settings")}</h4><table class="t"><thead><tr><th class="l">${esc(a.label)}</th>${q.variants.map((v) => `<th>${v.values[0]}${v.isBase ? ` ${loc("(yours)")}` : ""}</th>`).join("")}</tr></thead><tbody><tr><td class="l">${loc("Net return")}</td>${q.variants.map((v) => `<td class="${v.netPct >= 0 ? "up" : "down"}">${fmtPct(v.netPct)}</td>`).join("")}</tr></tbody></table>`;
  }

  const mc = q.monteCarlo;
  if (mc) {
    html += `<h4>Monte Carlo</h4><p>${loc("Reshuffling these {n} trades {runs} times: the worst 5% of runs ended at {p5}, the middle at {p50}, the best 5% at {p95}. The usual worst drop was {dd50}%, and 1 run in 20 fell {dd95}% or more. {loss}% of runs ended down.", { n: q.base.trades, runs: mc.runs.toLocaleString(), p5: fmtPct(mc.p5), p50: fmtPct(mc.p50), p95: fmtPct(mc.p95), dd50: mc.ddP50.toFixed(1), dd95: mc.ddP95.toFixed(1), loss: mc.lossProb.toFixed(0) })}</p>`;
  }
  if (!q.tunables.length)
    html += `<p class="hint-text">${loc("Walk-forward, overfitting and nearby settings need a whole-number setting to vary, like an indicator's length, so they don't run on fixed rules or an imported signal.")}</p>`;
  html += `<p class="hint-text">${loc("Probabilistic Sharpe {psr}; the best Sharpe {n} random versions would be expected to show is {sr0}. These checks use past prices only: passing them doesn't mean a strategy will make money.", { psr: q.psr == null ? "n/a" : q.psr.toFixed(3), n: q.trials, sr0: q.sr0.toFixed(2) })}</p>`;
  return html;
}

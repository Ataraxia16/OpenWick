// Markets → Crypto: the whole crypto market at a glance (its size, Bitcoin's and Ether's share,
// fear and greed, how many coins rose), then the 500 biggest coins, the day's gainers and losers,
// crypto sectors and futures funding rates. Data: CoinGecko and Binance (lib/crypto-market.js).
import { api, esc, fmtPrice, fmtPct } from "./api.js";
import { $, cls, mountSite, pageUrl, badge, starButton, fmtCap } from "./site.js";
import { loc, locx } from "./i18n.js";

await mountSite("markets");

const TABS = [
  ["biggest", locx("Biggest coins")],
  ["gainers", locx("Gainers")],
  ["losers", locx("Losers")],
  ["sectors", locx("Sectors")],
  ["funding", locx("Funding rates")],
];
// Sector names (lib/crypto-market.js SECTORS), listed here so they're translated.
locx("Layer 1"); locx("Layer 2"); locx("Proof of work"); locx("Stablecoins"); locx("DeFi"); locx("Decentralized exchanges");
locx("Lending"); locx("Perpetuals"); locx("Derivatives"); locx("Liquid staking"); locx("Exchange tokens"); locx("Real-world assets");
locx("Tokenized gold"); locx("Tokenized stocks"); locx("Memecoins"); locx("AI"); locx("AI agents"); locx("Gaming"); locx("NFTs");
locx("Oracles"); locx("DePIN"); locx("Privacy"); locx("Zero knowledge"); locx("Data availability"); locx("Storage");
locx("Prediction markets"); locx("Payments");

const params = new URLSearchParams(location.search);
const st = { tab: TABS.some(([t]) => t === params.get("tab")) ? params.get("tab") : "biggest", sort: null, dir: -1 };
let coins = null, overview = null, sectors = null, funding = null;
const failed = {};
// Coins that trade at least this much in 24 hours count as gainers and losers (as on the home
// page), so a thinly traded token's jump doesn't top the list.
const LIQUID = 2e6;

function save() {
  history.replaceState(null, "", st.tab === "biggest" ? "/crypto" : `/crypto?tab=${st.tab}`);
}

// ---------- the market at a glance ----------
function drawSummary() {
  const o = overview;
  if (!o) {
    $("#summary").innerHTML = failed.overview ? `<div class="empty">${loc("The crypto market totals aren't loading right now ({error}).", { error: esc(failed.overview) })}</div>` : '<div class="skeleton"></div>';
    return;
  }
  const stat = (lbl, val, sub, c = "") => `<div class="b-stat"><div class="lbl">${lbl}</div><div class="val ${c}">${val}</div><div class="sub">${sub}</div></div>`;
  const meter = (lbl, v, sub) => `<div class="b-meter"><div class="lbl"><span>${lbl}</span><b>${v == null ? "—" : `${v.toFixed(1)}%`}</b></div><div class="bar"><span style="width:${Math.max(0, Math.min(100, v || 0))}%"></span></div><div class="sub">${sub}</div></div>`;
  const ad = (lbl, x) =>
    x?.of
      ? `<div class="cx-ad"><div class="lbl"><span>${lbl}</span><span><span class="up">${loc("{n} up", { n: x.up })}</span> · <span class="down">${loc("{n} down", { n: x.down })}</span></span></div><div class="b-ad-bar"><span class="u" style="flex:${x.up}"></span><span class="f" style="flex:${x.of - x.up - x.down}"></span><span class="d" style="flex:${x.down}"></span></div></div>`
      : "";
  const fg = o.fearGreed;
  const b = o.breadth;
  $("#summary").innerHTML = `
    <div class="cx-top">
      ${o.marketCap ? stat(loc("Crypto market cap"), fmtCap(o.marketCap), `<span class="${cls(o.marketCapChangePct)}">${fmtPct(o.marketCapChangePct)}</span> ${loc("in 24 hours")}`) : ""}
      ${o.volume ? stat(loc("24h volume"), fmtCap(o.volume), loc("traded on every exchange")) : ""}
      ${o.btcDominance != null ? meter(loc("Bitcoin dominance"), o.btcDominance, loc("Bitcoin's share of all crypto")) : ""}
      ${o.ethDominance != null ? meter(loc("Ethereum dominance"), o.ethDominance, loc("Ethereum's share of all crypto")) : ""}
      ${fg ? `<div class="b-meter cx-fg"><div class="lbl"><span>${loc("Fear and greed")}</span><b>${fg.value}</b></div><div class="bar"><span style="width:${fg.value}%"></span></div><div class="sub">${esc(loc(fgLabel(fg.value)))} · ${loc("0 is fear, 100 greed")}</div></div>` : ""}
    </div>
    ${b ? `<h3>${loc("Coins up and down")} <small>${loc("the top 500 coins, stablecoins left out")}</small></h3><div class="cx-ads">${ad(loc("24 hours"), b.day)}${ad(loc("7 days"), b.week)}${ad(loc("30 days"), b.month)}</div>` : ""}`;
}
// CoinGecko's own five bands.
const fgLabel = (v) => (v < 25 ? "Extreme fear" : v < 45 ? "Fear" : v <= 55 ? "Neutral" : v <= 75 ? "Greed" : "Extreme greed");
locx("Extreme fear"); locx("Fear"); locx("Neutral"); locx("Greed"); locx("Extreme greed");

// ---------- tables ----------
const th = (k, l, c = "") => `<th data-k="${k}" class="${c} ${st.sort === k ? "sorted" : ""}">${esc(l)}${st.sort === k ? (st.dir < 0 ? " ↓" : " ↑") : ""}</th>`;
function sortRows(rows, getters) {
  const get = getters[st.sort];
  if (!get) return rows;
  return [...rows].sort((a, b) => {
    const x = get(a), y = get(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === "string" ? x.localeCompare(y) : x - y) * st.dir;
  });
}
const coinCell = (r) => `<div class="sym-cell">${starButton(r.symbol)}<a class="sym" href="${esc(pageUrl(r.symbol))}">${badge(r.symbol, r.ticker)}<span><b>${esc(r.ticker)}</b><small title="${esc(r.name || "")}">${esc(r.name || "")}</small></span></a></div>`;
const pctCell = (v, c = "") => `<td class="${cls(v)} ${c}">${fmtPct(v)}</td>`;
const waiting = (key, cols) => `<tbody><tr><td class="l muted" colspan="${cols}">${failed[key] ? loc("This isn't loading right now ({error}).", { error: esc(failed[key]) }) : '<div class="skeleton"></div>'}</td></tr></tbody>`;

function drawCoins() {
  if (!coins) return ($("#table").innerHTML = waiting("coins", 10));
  const priced = coins.filter((r) => r.price != null);
  const biggest = st.tab === "biggest", gain = st.tab === "gainers";
  const liquid = priced.filter((r) => r.changePct != null && (r.volume || 0) >= LIQUID);
  const list = biggest ? priced : liquid.filter((r) => (gain ? r.changePct > 0 : r.changePct < 0));
  if (!st.sort) (st.sort = biggest ? "rank" : "changePct"), (st.dir = biggest || !gain ? 1 : -1);
  const getters = { rank: (r) => r.rank, ticker: (r) => r.ticker, price: (r) => r.price, changePct: (r) => r.changePct, perfW: (r) => r.perfW, perfM: (r) => r.perfM, fromAth: (r) => r.fromAth, volume: (r) => r.volume, marketCap: (r) => r.marketCap };
  const rows = sortRows(list, getters);
  $("#table").innerHTML = `<thead><tr><th class="l">#</th>${th("ticker", loc("Coin"), "l")}${th("rank", loc("Rank"), "opt2")}${th("price", loc("Price (USD)"))}${th("changePct", loc("24h change"))}${th("perfW", loc("7 days"), "opt1")}${th("perfM", loc("30 days"), "opt1")}${th("fromAth", loc("From all-time high"), "opt2")}${th("volume", loc("24h volume"), "opt1")}${th("marketCap", loc("Market cap"))}</tr></thead><tbody>${rows.map((r, i) => `<tr data-href="${esc(pageUrl(r.symbol))}">
    <td class="l muted">${i + 1}</td>
    <td class="l">${coinCell(r)}</td>
    <td class="muted opt2" title="${loc("Rank by market cap among all coins")}">${r.rank ?? "—"}</td>
    <td>${fmtPrice(r.price)}</td>
    <td class="${cls(r.changePct)}"><b>${fmtPct(r.changePct)}</b></td>
    ${pctCell(r.perfW, "opt1")}${pctCell(r.perfM, "opt1")}
    <td class="muted opt2">${r.fromAth == null ? "—" : fmtPct(r.fromAth)}</td>
    <td class="opt1">${fmtCap(r.volume)}</td>
    <td>${fmtCap(r.marketCap)}</td>
  </tr>`).join("") || `<tr><td class="l muted" colspan="10">${priced.length ? (gain ? loc("No coin is up in the last 24 hours.") : loc("No coin is down in the last 24 hours.")) : loc("No prices yet.")}</td></tr>`}</tbody>`;
  $("#count").textContent = biggest ? loc("{n} coins by market cap", { n: priced.length }) : gain ? loc("{n} of {of} coins up in 24 hours", { n: list.length, of: liquid.length }) : loc("{n} of {of} coins down in 24 hours", { n: list.length, of: liquid.length });
  $("#note").textContent = biggest
    ? loc("The 500 biggest coins by market cap (Rank counts every coin, stablecoins too; they aren't listed). Prices in US dollars from Binance, Coinbase, Kraken and CoinGecko.")
    : loc("Coins trading at least $2M in the last 24 hours, so thinly traded tokens don't crowd the list. 24-hour change, in US dollars.");
}

function drawSectors() {
  if (!sectors) return ($("#table").innerHTML = waiting("sectors", 6));
  if (!st.sort) (st.sort = "marketCap"), (st.dir = -1);
  const getters = { name: (r) => loc(r.name), marketCap: (r) => r.marketCap, changePct: (r) => r.changePct, volume: (r) => r.volume };
  const rows = sortRows(sectors, getters);
  $("#table").innerHTML = `<thead><tr><th class="l">#</th>${th("name", loc("Sector"), "l")}${th("marketCap", loc("Market cap"))}${th("changePct", loc("24h change"))}${th("volume", loc("24h volume"), "opt1")}<th class="l opt2">${loc("Biggest coins")}</th></tr></thead><tbody>${rows.map((r, i) => `<tr>
    <td class="l muted">${i + 1}</td>
    <td class="l"><b>${esc(loc(r.name))}</b></td>
    <td>${fmtCap(r.marketCap)}</td>
    <td class="${cls(r.changePct)}"><b>${fmtPct(r.changePct)}</b></td>
    <td class="opt1">${fmtCap(r.volume)}</td>
    <td class="l opt2 cx-top3">${r.top.map((c) => `<a href="${esc(pageUrl(c.symbol))}">${esc(c.ticker)}</a>`).join(" ") || '<span class="muted">—</span>'}</td>
  </tr>`).join("")}</tbody>`;
  $("#count").textContent = loc("{n} sectors", { n: sectors.length });
  $("#note").textContent = loc("Crypto sectors from CoinGecko's categories, each with the total market cap of its coins and that total's change over 24 hours. A coin can be in several sectors.");
}

function drawFunding() {
  if (!funding) return ($("#table").innerHTML = waiting("funding", 8));
  if (!st.sort) (st.sort = "rank"), (st.dir = 1);
  const getters = { rank: (r) => r.rank, ticker: (r) => r.ticker, price: (r) => r.price, ratePct: (r) => r.ratePct, hours: (r) => r.hours, yearPct: (r) => r.yearPct };
  const rows = sortRows(funding, getters);
  const time = (t) => (t ? new Date(t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
  const rate = (v, d) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}%`);
  $("#table").innerHTML = `<thead><tr><th class="l">#</th>${th("ticker", loc("Coin"), "l")}${th("rank", loc("Rank"), "opt2")}${th("price", loc("Mark price"))}${th("ratePct", loc("Funding rate"))}${th("hours", loc("Every"), "opt1")}${th("yearPct", loc("Yearly at this rate"))}<th class="opt2">${loc("Next funding")}</th></tr></thead><tbody>${rows.map((r, i) => `<tr data-href="${esc(pageUrl(r.symbol))}">
    <td class="l muted">${i + 1}</td>
    <td class="l"><div class="sym-cell">${starButton(r.symbol)}<a class="sym" href="${esc(pageUrl(r.symbol))}">${badge(r.coin, r.ticker)}<span><b>${esc(r.ticker)}</b><small>${esc(r.lot > 1 ? loc("{n} per contract", { n: r.lot.toLocaleString() }) : r.name || "")}</small></span></a></div></td>
    <td class="muted opt2">${r.rank ?? "—"}</td>
    <td>${fmtPrice(r.price)}</td>
    <td><b>${rate(r.ratePct, 4)}</b></td>
    <td class="muted opt1">${loc("{n} h", { n: r.hours })}</td>
    <td>${rate(r.yearPct, 1)}</td>
    <td class="muted opt2">${time(r.next)}</td>
  </tr>`).join("")}</tbody>`;
  $("#count").textContent = loc("{n} perpetual futures on Binance", { n: funding.length });
  $("#note").textContent = loc("Binance's perpetual futures for the top 500 coins. A positive rate means traders who are long pay those who are short at each funding time; a negative rate, the other way round. Yearly at this rate repeats today's rate for a year; the rate changes every period. Not investment advice.");
}

function drawTabs() {
  $("#tabs").innerHTML = TABS.map(([t, l]) => `<button data-t="${t}" class="${t === st.tab ? "active" : ""}">${loc(l)}</button>`).join("");
}
function draw() {
  drawTabs();
  if (st.tab === "sectors") drawSectors();
  else if (st.tab === "funding") drawFunding();
  else drawCoins();
}

// ---------- loading ----------
const get = async (key, url) => {
  try {
    const v = await api.get(url);
    delete failed[key];
    return v;
  } catch (e) {
    failed[key] = e.message;
    return null;
  }
};
async function load() {
  const jobs = [get("overview", "/api/crypto/overview").then((v) => v && (overview = v)).then(drawSummary)];
  if (st.tab === "sectors") jobs.push(get("sectors", "/api/crypto/sectors").then((v) => v && (sectors = v)));
  else if (st.tab === "funding") jobs.push(get("funding", "/api/crypto/funding").then((v) => v && (funding = v)));
  else jobs.push(get("coins", "/api/screener?universe=crypto500").then((v) => v && (coins = v)));
  await Promise.all(jobs);
  draw();
}

$("#tabs").onclick = (e) => {
  const t = e.target.closest("[data-t]")?.dataset.t;
  if (!t || t === st.tab) return;
  st.tab = t;
  st.sort = null;
  save();
  draw();
  load();
};
$("#table").onclick = (e) => {
  const k = e.target.closest("th")?.dataset.k;
  if (k) {
    st.dir = st.sort === k ? -st.dir : ["ticker", "name", "rank"].includes(k) ? 1 : -1;
    st.sort = k;
    return draw();
  }
  if (e.target.closest("a, button")) return;
  const href = e.target.closest("tr")?.dataset.href;
  if (href) location.href = href;
};

drawSummary();
draw();
save();
await load();
// Fresh figures every minute while the page is in view.
setInterval(() => !document.hidden && load(), 60e3);

// Movers for the country picked in the top bar: every gainer and loser of the day in its main list
// (NIFTY 500, S&P 500…) or any index whose members we know, every sector and index sorted by
// today's move, and for crypto the 500 biggest
// coins and every 24-hour gainer and loser. The home page's short lists open here with "See all".
import { api, esc, fmtPrice, fmtPct } from "./api.js";
import { $, cls, mountSite, pageUrl, badge, starButton, fmtCap } from "./site.js";
import { indexMembers, rowsOf, slugOf, breadthStats, groupOf, indexOptions, sectorRows } from "./breadth.js";
import { country, home } from "./country.js";
import { loc, locx } from "./i18n.js";
import { sectorName, capName } from "./sector-names.js";

await mountSite("markets");
const C = country(), H = home(), INDIA = C.code === "IN";
// The main list's slug in the "In" picker: NIFTY 500 is an index of its own; elsewhere "ALL".
const MAIN = INDIA ? "NIFTY-500" : "ALL";
$("#markets").querySelector('[data-m="india"]').textContent = loc(H.stocksHead);
if (!INDIA) {
  // Other countries: their indices (and US sector funds) and sectors worked out from the main list.
  $("#groups").querySelector('[data-g="sector"]').textContent = loc("Sectors");
  $("#groups").querySelector('[data-g="broad"]').textContent = loc("Indices");
  $("#groups").querySelector('[data-g="strategy"]').remove();
}

const params = new URLSearchParams(location.search);
const TABS = {
  india: [["gainers", locx("Gainers")], ["losers", locx("Losers")], ["sectors", locx("Sectors")]],
  crypto: [["biggest", locx("Biggest coins")], ["gainers", locx("Gainers")], ["losers", locx("Losers")]],
};
const market = params.get("market") === "crypto" ? "crypto" : "india";
const st = {
  market,
  tab: TABS[market].some(([t]) => t === params.get("tab")) ? params.get("tab") : TABS[market][0][0],
  index: params.get("index") || MAIN,
  sector: params.get("sector") || "",
  group: (INDIA ? ["sector", "broad", "strategy"] : ["sector", "broad"]).includes(params.get("group")) ? params.get("group") : "sector",
  sort: null,
  dir: -1,
};
let stocks = [], indices = [], members = [], coins = null;
// Coins that trade at least this much in 24 hours count as gainers and losers (as on the home
// page), so a thinly traded token's jump doesn't top the list.
const LIQUID = 2e6;

const absChange = (r) => (r.price != null && r.changePct != null ? r.price - r.price / (1 + r.changePct / 100) : null);
const fmtAbs = (v) => (v == null ? "—" : `${v >= 0 ? "+" : "−"}${fmtPrice(Math.abs(v))}`);

function save() {
  const q = new URLSearchParams(st.market === "crypto" ? { market: "crypto", tab: st.tab } : { tab: st.tab });
  if (st.market === "india") {
    if (st.tab === "sectors") q.set("group", st.group);
    else if (st.sector) q.set("sector", st.sector);
    else if (st.index !== MAIN) q.set("index", st.index);
  }
  history.replaceState(null, "", `/movers?${q}`);
}

function drawControls() {
  for (const b of $("#markets").children) b.classList.toggle("active", b.dataset.m === st.market);
  $("#tabs").innerHTML = TABS[st.market].map(([t, l]) => `<button data-t="${t}" class="${t === st.tab ? "active" : ""}">${loc(l)}</button>`).join("");
  for (const b of $("#groups").children) b.classList.toggle("active", b.dataset.g === st.group);
  $("#indexBox").classList.toggle("hidden", st.market === "crypto" || st.tab === "sectors");
  $("#groups").classList.toggle("hidden", st.market === "crypto" || st.tab !== "sectors");
  if (members.length && !$("#index").options.length) {
    const all = members.find((m) => m.all);
    $("#index").innerHTML = (all ? `<option value="ALL">${esc(all.name)}</option>` : "") + indexOptions(members.filter((m) => !m.all));
    if (st.sector) $("#index").insertAdjacentHTML("afterbegin", `<option value="SECTOR">${esc(sectorName(st.sector))}</option>`);
  }
  if (st.sector) st.index = "SECTOR";
  if ($("#index").options.length) $("#index").value = st.index;
}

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

function drawStocks() {
  const index = st.sector ? null : members.find((m) => !m.all && slugOf(m.name) === st.index);
  const label = st.sector ? `${C.list} ${sectorName(st.sector)}` : index?.name || C.list;
  const base = st.sector ? stocks.filter((r) => r.sector === st.sector) : rowsOf(stocks, st.index === MAIN ? null : index);
  const inIndex = base.filter((r) => r.changePct != null && r.price != null);
  const gain = st.tab === "gainers";
  const list = inIndex.filter((r) => (gain ? r.changePct > 0.0001 : r.changePct < -0.0001));
  if (!st.sort) (st.sort = "changePct"), (st.dir = gain ? -1 : 1);
  const getters = { ticker: (r) => r.ticker, sector: (r) => r.sector || "", price: (r) => r.price, abs: absChange, changePct: (r) => r.changePct, marketCap: (r) => r.marketCap, fromHigh: (r) => r.fromHigh, vsSma200: (r) => r.vsSma200 };
  const rows = sortRows(list, getters);
  $("#table").innerHTML = `<thead><tr><th class="l">#</th>${th("ticker", loc("Stock"), "l")}${th("sector", loc("Sector"), "l opt2")}${th("price", loc("Price"))}${th("abs", loc("Change"), "opt1")}${th("changePct", loc("Change %"))}${th("marketCap", loc("Market cap"))}${th("fromHigh", loc("From 52W high"))}${th("vsSma200", loc("vs 200-day avg"))}</tr></thead><tbody>${rows.map((r, i) => `<tr data-href="${esc(pageUrl(r.symbol))}">
    <td class="l muted">${i + 1}</td>
    <td class="l"><div class="sym-cell">${starButton(r.symbol)}<a class="sym" href="${esc(pageUrl(r.symbol))}">${badge(r.symbol, r.ticker)}<span><b>${esc(r.ticker)}</b><small title="${esc(r.name || "")}">${esc([r.name, capName(r.capClass)].filter(Boolean).join(" · "))}</small></span></a></div></td>
    <td class="l muted wrap opt2">${esc(sectorName(r.sector) || "")}</td>
    <td>${fmtPrice(r.price)}</td>
    <td class="${cls(r.changePct)} opt1">${fmtAbs(absChange(r))}</td>
    <td class="${cls(r.changePct)}"><b>${fmtPct(r.changePct)}</b></td>
    <td>${fmtCap(r.marketCap, C.cur)}</td>
    <td class="${cls(r.fromHigh)}">${fmtPct(r.fromHigh)}</td>
    <td class="${cls(r.vsSma200)}">${fmtPct(r.vsSma200)}</td>
  </tr>`).join("") || `<tr><td class="l muted" colspan="9">${stocks.length ? (gain ? loc("No {list} stock is up today.", { list: esc(label) }) : loc("No {list} stock is down today.", { list: esc(label) })) : loc("No prices yet.")}</td></tr>`}</tbody>`;
  $("#count").textContent = !inIndex.length ? "" : gain
    ? loc("{n} of {of} {list} stocks up today", { n: list.length, of: inIndex.length, list: label })
    : loc("{n} of {of} {list} stocks down today", { n: list.length, of: inIndex.length, list: label });
  $("#note").textContent = [
    C.code === "US" ? loc("Today's move from the previous close. Prices from Yahoo Finance.") : loc("Today's move from the previous close. Prices from Yahoo Finance; they can be delayed up to 15–20 minutes."),
    C.cur === "GBP" ? loc("London prices are in pence.") : "",
    index && index.members.length > inIndex.length ? loc("{n} of its {of} stocks aren't in {list}, so they aren't shown.", { n: index.members.length - inIndex.length, of: index.members.length, list: C.list }) : "",
  ].filter(Boolean).join(" ");
}

function drawIndices() {
  const bySlug = new Map(members.map((m) => [slugOf(m.name), m]));
  // Other countries' sectors come from the main list; their "Indices" group is every index and fund.
  const list = !INDIA && st.group === "sector"
    ? sectorRows(stocks).filter((r) => r.changePct != null)
    : indices.filter((r) => !/VIX/.test(r.ticker) && (INDIA ? groupOf(r.ticker) === st.group : true) && r.changePct != null);
  if (!st.sort) (st.sort = "changePct"), (st.dir = -1);
  const breadth = new Map(list.map((r) => {
    if (r.rows) return [r.symbol, breadthStats(r.rows)];
    const m = bySlug.get(slugOf(r.ticker));
    return [r.symbol, m ? breadthStats(rowsOf(stocks, m)) : null];
  }));
  const share = (r) => {
    const b = breadth.get(r.symbol);
    return b?.moved.length ? b.up / b.moved.length : null;
  };
  const getters = { ticker: (r) => r.ticker, price: (r) => r.price, changePct: (r) => r.changePct, perfW: (r) => r.perfW, perfM: (r) => r.perfM, perfY: (r) => r.perfY, up: share };
  const rows = sortRows(list, getters);
  const max = Math.max(0.5, ...rows.map((r) => Math.abs(r.changePct)));
  $("#table").innerHTML = `<thead><tr><th class="l">#</th>${th("ticker", !INDIA && st.group === "sector" ? loc("Sector") : loc("Index"), "l")}${th("price", loc("Price"))}${th("changePct", loc("Change %"))}<th class="mv-barh opt1" title="${loc("Today's move, from the zero line in the middle: right is up, left is down")}">${loc("Today")}</th>${th("up", loc("Stocks up"))}${th("perfW", loc("1 week"), "opt2")}${th("perfM", loc("1 month"))}${th("perfY", loc("1 year"))}</tr></thead><tbody>${rows.map((r, i) => {
    const w = (Math.abs(r.changePct) / max) * 50;
    const pos = r.changePct >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
    const b = breadth.get(r.symbol);
    // A sector worked out from the list opens its gainers; an index opens its page.
    const href = r.sectorOf ? `/movers?tab=gainers&sector=${encodeURIComponent(r.sectorOf)}` : pageUrl(r.symbol);
    return `<tr data-href="${esc(href)}">
    <td class="l muted">${i + 1}</td>
    <td class="l"><div class="sym-cell">${r.sectorOf ? "" : starButton(r.symbol)}<a class="sym" href="${esc(href)}">${badge(r.symbol, r.ticker.replace(/^(NIFTY|BSE) /, ""))}<span><b>${esc(r.sectorOf ? sectorName(r.ticker) : r.ticker)}</b><small>${esc([r.sectorOf ? loc("{list} sector", { list: C.list }) : sectorName(r.sector), r.members ? loc("{n} stocks", { n: r.members }) : ""].filter(Boolean).join(" · "))}</small></span></a></div></td>
    <td>${fmtPrice(r.price)}</td>
    <td class="${cls(r.changePct)}"><b>${fmtPct(r.changePct)}</b></td>
    <td class="l mv-bar opt1"><span class="track"><span class="fill ${cls(r.changePct)}" style="${pos}"></span></span></td>
    <td>${b?.moved.length ? (r.sectorOf ? `<span class="mv-up">${b.up}/${b.moved.length}</span>` : `<a class="mv-up" href="/breadth?index=${slugOf(r.ticker)}" title="${loc("Breadth of {index}", { index: esc(r.ticker) })}">${b.up}/${b.moved.length}</a>`) : '<span class="muted">—</span>'}</td>
    <td class="${cls(r.perfW)} opt2">${fmtPct(r.perfW)}</td>
    <td class="${cls(r.perfM)}">${fmtPct(r.perfM)}</td>
    <td class="${cls(r.perfY)}">${fmtPct(r.perfY)}</td>
  </tr>`;
  }).join("") || `<tr><td class="l muted" colspan="9">${loc("No index prices yet.")}</td></tr>`}</tbody>`;
  $("#count").textContent = list.length ? loc("{n} of {of} up today", { n: list.filter((r) => r.changePct > 0).length, of: list.length }) : "";
  $("#note").textContent = !INDIA && st.group === "sector"
    ? loc("Each sector of {list}, its moves weighted by market cap. Stocks up: how many of the sector's stocks rose today. Click a sector for its gainers.", { list: C.list })
    : loc("Stocks up: how many of the index's stocks rose today (for the indices whose members OpenWick knows); click it for the index's breadth.");
}

function drawCoins() {
  if (!coins) {
    $("#table").innerHTML = `<tbody><tr><td><div class="skeleton"></div></td></tr></tbody>`;
    return;
  }
  const priced = coins.filter((r) => r.price != null);
  const biggest = st.tab === "biggest", gain = st.tab === "gainers";
  const liquid = priced.filter((r) => r.changePct != null && (r.volume || 0) >= LIQUID);
  const list = biggest ? priced : liquid.filter((r) => (gain ? r.changePct > 0 : r.changePct < 0));
  if (!st.sort) (st.sort = biggest ? "rank" : "changePct"), (st.dir = biggest || !gain ? 1 : -1);
  const getters = { rank: (r) => r.rank, ticker: (r) => r.ticker, price: (r) => r.price, changePct: (r) => r.changePct, volume: (r) => r.volume, marketCap: (r) => r.marketCap };
  const rows = sortRows(list, getters);
  $("#table").innerHTML = `<thead><tr><th class="l">#</th>${th("ticker", loc("Coin"), "l")}${th("rank", loc("Rank"), "opt2")}${th("price", loc("Price (USD)"))}${th("changePct", loc("24h change"))}${th("volume", loc("24h volume"))}${th("marketCap", loc("Market cap"))}</tr></thead><tbody>${rows.map((r, i) => `<tr data-href="${esc(pageUrl(r.symbol))}">
    <td class="l muted">${i + 1}</td>
    <td class="l"><div class="sym-cell">${starButton(r.symbol)}<a class="sym" href="${esc(pageUrl(r.symbol))}">${badge(r.symbol, r.ticker)}<span><b>${esc(r.ticker)}</b><small title="${esc(r.name || "")}">${esc(r.name || "")}</small></span></a></div></td>
    <td class="muted opt2" title="${loc("Rank by market cap among all coins")}">${r.rank ?? "—"}</td>
    <td>${fmtPrice(r.price)}</td>
    <td class="${cls(r.changePct)}"><b>${fmtPct(r.changePct)}</b></td>
    <td>${fmtCap(r.volume)}</td>
    <td>${fmtCap(r.marketCap)}</td>
  </tr>`).join("") || `<tr><td class="l muted" colspan="7">${priced.length ? (gain ? loc("No coin is up in the last 24 hours.") : loc("No coin is down in the last 24 hours.")) : loc("No prices yet.")}</td></tr>`}</tbody>`;
  $("#count").textContent = biggest ? loc("{n} coins by market cap", { n: priced.length }) : gain ? loc("{n} of {of} coins up in 24 hours", { n: list.length, of: liquid.length }) : loc("{n} of {of} coins down in 24 hours", { n: list.length, of: liquid.length });
  $("#note").textContent = biggest
    ? loc("The 500 biggest coins by market cap (Rank counts every coin, stablecoins too; they aren't listed). Prices in US dollars from Binance, Coinbase, Kraken and CoinGecko.")
    : loc("Coins trading at least $2M in the last 24 hours, so thinly traded tokens don't crowd the list. 24-hour change, in US dollars.");
}

const draw = () => {
  drawControls();
  if (st.market === "crypto") drawCoins();
  else st.tab === "sectors" ? drawIndices() : drawStocks();
};

async function loadCoins() {
  try {
    coins = await api.get("/api/screener?universe=crypto500");
    draw();
  } catch (e) {
    $("#table").innerHTML = `<tbody><tr><td class="l muted">${loc("Crypto prices aren't loading right now ({error}).", { error: esc(e.message) })}</td></tr></tbody>`;
  }
}

async function load() {
  if (st.market === "crypto") return loadCoins();
  const [s, ix, m] = await Promise.allSettled([api.get(`/api/screener?universe=${H.universe}`), api.get(`/api/screener?universe=${H.indices}`), indexMembers()]);
  if (s.status === "fulfilled") stocks = s.value;
  if (ix.status === "fulfilled") indices = ix.value;
  if (m.status === "fulfilled") members = m.value;
  const failed = [s, ix].find((x) => x.status === "rejected");
  if (failed && !stocks.length && !indices.length) {
    $("#table").innerHTML = `<tbody><tr><td class="l muted">${loc("Prices aren't loading right now ({error}).", { error: esc(failed.reason.message) })}</td></tr></tbody>`;
    return;
  }
  draw();
}

$("#markets").onclick = (e) => {
  const m = e.target.closest("[data-m]")?.dataset.m;
  if (!m || m === st.market) return;
  st.market = m;
  st.tab = TABS[m][0][0];
  st.sort = null;
  save();
  draw();
  load();
};
$("#tabs").onclick = (e) => {
  const t = e.target.closest("[data-t]")?.dataset.t;
  if (!t || t === st.tab) return;
  st.tab = t;
  st.sort = null;
  save();
  draw();
};
$("#groups").onclick = (e) => {
  const g = e.target.closest("[data-g]")?.dataset.g;
  if (!g) return;
  st.group = g;
  save();
  draw();
};
$("#index").onchange = (e) => {
  st.index = e.target.value;
  if (st.index !== "SECTOR") {
    st.sector = "";
    $("#index").querySelector('option[value="SECTOR"]')?.remove();
  }
  save();
  draw();
};
$("#table").onclick = (e) => {
  const k = e.target.closest("th")?.dataset.k;
  if (k) {
    st.dir = st.sort === k ? -st.dir : k === "ticker" || k === "sector" || k === "rank" ? 1 : -1;
    st.sort = k;
    return draw();
  }
  if (e.target.closest("a, button")) return;
  const href = e.target.closest("tr")?.dataset.href;
  if (href) location.href = href;
};

drawControls();
save();
await load();
// Fresh prices every minute while the page is in view.
setInterval(() => !document.hidden && load(), 60e3);

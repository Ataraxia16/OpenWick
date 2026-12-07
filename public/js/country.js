// The country picked in the top bar: which market the home page, Markets, Screener, Heatmap, news
// and calendar show. Remembered on this computer; on a first visit it's guessed from the
// browser's language and time zone (see guess()). Charts don't depend on it: every symbol
// keeps its own exchange's hours and currency.
import { COUNTRIES, countryByCode, EXCHANGES, shortName } from "../lib/markets.js";
import { loc, locx } from "./i18n.js";

// The market names shown in the interface (name and shortName from lib/markets.js), for translation.
export const PLACE_NAMES = [locx("India"), locx("United States"), locx("USA"), locx("United Kingdom"), locx("UK"), locx("Japan"), locx("Germany"), locx("Hong Kong")];
// The names of the main lists that lib/markets.js gives in words.
export const LIST_NAMES = [locx("DAX and MDAX"), locx("Hang Seng Index"), locx("Top 500 coins")];
// A market's short name in the interface language: "USA", "日本".
export const placeName = (c) => loc(shortName(c));

const KEY = "ow.country";
// First visit: the nearest of the six markets by time zone; where none is near, the browser's
// language region when it's one of the six (en-IN, de-AT…); otherwise the USA. (The language
// comes second because most browsers say en-US wherever they are.)
const BY_REGION = { IN: "IN", US: "US", GB: "GB", JP: "JP", DE: "DE", AT: "DE", CH: "DE", HK: "HK", MO: "HK" };
const ZONES = [
  ["IN", /^(Asia\/(Kolkata|Calcutta|Colombo|Kathmandu|Katmandu|Dhaka|Dacca|Thimphu|Thimbu)|Indian\/Maldives)$/],
  ["JP", /^Asia\/(Tokyo|Seoul)$/],
  ["HK", /^Asia\/(Hong_Kong|Macau|Shanghai|Chongqing|Chungking|Harbin|Urumqi|Taipei|Singapore|Kuala_Lumpur|Manila|Jakarta|Bangkok|Ho_Chi_Minh|Saigon)$/],
  ["GB", /^(Europe\/(London|Dublin|Belfast|Isle_of_Man|Jersey|Guernsey|Lisbon)|Atlantic\/(Reykjavik|Canary|Madeira|Faroe)|Africa\/)/],
  ["DE", /^(Europe|Arctic)\//],
];
function guess() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const byZone = ZONES.find(([, re]) => re.test(tz))?.[0];
  if (byZone) return byZone;
  for (const lang of navigator.languages || [navigator.language]) {
    const region = /[-_]([A-Za-z]{2})\b/.exec(lang || "")?.[1]?.toUpperCase();
    if (BY_REGION[region]) return BY_REGION[region];
  }
  return "US";
}

export function countryCode() {
  // ?country=US in a link wins (and is remembered), so a shared link opens the same market.
  const fromUrl = new URLSearchParams(location.search).get("country")?.toUpperCase();
  if (fromUrl && countryByCode[fromUrl]?.ex) {
    localStorage.setItem(KEY, fromUrl);
    return fromUrl;
  }
  const saved = localStorage.getItem(KEY);
  return saved && countryByCode[saved]?.ex ? saved : guess();
}
export const country = () => countryByCode[countryCode()];
export function setCountry(code) {
  if (!countryByCode[code]?.ex) return;
  localStorage.setItem(KEY, code);
  // Also saved in the data folder, so the desktop app and a browser on this computer agree.
  fetch("/api/setup", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ home: code }) }).catch(() => {});
  const u = new URL(location.href);
  if (u.searchParams.has("country")) u.searchParams.delete("country");
  // Pages that show one country's lists pick their own default tab again.
  for (const k of ["list", "index", "universe", "group"]) u.searchParams.delete(k);
  location.href = u.pathname + (u.search ? u.search : "") + u.hash;
}
// The picker's choices: the stock markets. Crypto isn't one: it's on every country's pages.
export const PICKS = COUNTRIES.filter((c) => c.ex);
export const homeExchange = () => country().ex;
export const homeHours = () => EXCHANGES[homeExchange()];

// What each country's home page and Markets page show. `universe` is the screener feed of its main
// list; `indices` its index feed. Crypto, gold and a currency or two are on every home page.
const COMMON = [["Bitcoin", "BINANCE:BTCUSDT"], ["Ethereum", "BINANCE:ETHUSDT"], ["Gold", "FX:XAUUSD"]];
export const HOME = {
  IN: {
    adjective: "Indian", stocksHead: locx("Indian stocks"), marketsHead: locx("Indian markets"), indicesHead: locx("Indian indices"), universe: "nse", indices: "indices", news: "india", newsSources: "Economic Times, Mint, Business Standard, Moneycontrol",
    tiles: [["NIFTY 50", "YAHOO:^NSEI"], ["SENSEX", "YAHOO:^BSESN"], ["NIFTY BANK", "YAHOO:^NSEBANK"], ["NIFTY IT", "YAHOO:^CNXIT"], ["INDIA VIX", "YAHOO:^INDIAVIX"], ["Bitcoin", "BINANCE:BTCUSDT"], ["Ethereum", "BINANCE:ETHUSDT"], ["USD / INR", "FX:USDINR"]],
    chips: [["NIFTY 50", "YAHOO:^NSEI"], ["BANK NIFTY", "YAHOO:^NSEBANK"], ["SENSEX", "YAHOO:^BSESN"], ["RELIANCE", "YAHOO:RELIANCE.NS"], ["HDFC BANK", "YAHOO:HDFCBANK.NS"], ["Bitcoin", "BINANCE:BTCUSDT"], ["Ethereum", "BINANCE:ETHUSDT"], ["USD/INR", "FX:USDINR"]],
    placeholder: "RELIANCE, BANKNIFTY, BTC…", calendar: locx("India calendar"), calendarNote: locx("RBI, data and F&O expiry"),
  },
  US: {
    adjective: "US", stocksHead: locx("US stocks"), marketsHead: locx("US markets"), indicesHead: locx("US indices"), universe: "us", indices: "us-indices", news: "market:US", newsSources: "CNBC, MarketWatch",
    tiles: [["S&P 500", "YAHOO:^GSPC"], ["Nasdaq", "YAHOO:^IXIC"], ["Dow Jones", "YAHOO:^DJI"], ["Russell 2000", "YAHOO:^RUT"], ["VIX", "YAHOO:^VIX"], ...COMMON],
    chips: [["S&P 500", "YAHOO:^GSPC"], ["Nasdaq-100", "YAHOO:^NDX"], ["Apple", "US:AAPL"], ["Nvidia", "US:NVDA"], ["Microsoft", "US:MSFT"], ["Tesla", "US:TSLA"], ["Bitcoin", "BINANCE:BTCUSDT"], ["EUR/USD", "FX:EURUSD"]],
    placeholder: "AAPL, NVDA, S&P 500, BTC…", calendar: locx("US calendar"), calendarNote: locx("Fed, jobs, inflation, expiries"),
  },
  GB: {
    adjective: "UK", stocksHead: locx("UK stocks"), marketsHead: locx("UK markets"), indicesHead: locx("UK indices"), universe: "gb", indices: "gb-indices", news: "market:GB", newsSources: "BBC Business, City A.M.",
    tiles: [["FTSE 100", "YAHOO:^FTSE"], ["FTSE 250", "YAHOO:^FTMC"], ["FTSE All-Share", "YAHOO:^FTAS"], ["GBP / USD", "FX:GBPUSD"], ["EUR / GBP", "FX:EURGBP"], ...COMMON],
    chips: [["FTSE 100", "YAHOO:^FTSE"], ["Shell", "YAHOO:SHEL.L"], ["AstraZeneca", "YAHOO:AZN.L"], ["HSBC", "YAHOO:HSBA.L"], ["Rolls-Royce", "YAHOO:RR.L"], ["BP", "YAHOO:BP.L"], ["Bitcoin", "BINANCE:BTCUSDT"], ["GBP/USD", "FX:GBPUSD"]],
    placeholder: "SHEL, AZN, FTSE 100, BTC…", calendar: locx("UK calendar"), calendarNote: locx("Bank of England, inflation, FTSE expiries"),
  },
  JP: {
    adjective: "Japanese", stocksHead: locx("Japanese stocks"), marketsHead: locx("Japanese markets"), indicesHead: locx("Japanese indices"), universe: "jp", indices: "jp-indices", news: "market:JP", newsSources: "Nikkei Asia, Japan Times",
    tiles: [["Nikkei 225", "YAHOO:^N225"], ["TOPIX (fund)", "YAHOO:1306.T"], ["USD / JPY", "FX:USDJPY"], ["EUR / JPY", "FX:EURJPY"], ["S&P 500", "YAHOO:^GSPC"], ...COMMON],
    chips: [["Nikkei 225", "YAHOO:^N225"], ["Toyota", "YAHOO:7203.T"], ["Sony", "YAHOO:6758.T"], ["SoftBank", "YAHOO:9984.T"], ["Mitsubishi UFJ", "YAHOO:8306.T"], ["Nintendo", "YAHOO:7974.T"], ["Bitcoin", "BINANCE:BTCUSDT"], ["USD/JPY", "FX:USDJPY"]],
    placeholder: "Toyota, 7203, Nikkei 225, BTC…", calendar: locx("Japan calendar"), calendarNote: locx("Bank of Japan, inflation, SQ"),
  },
  DE: {
    adjective: "German", stocksHead: locx("German stocks"), marketsHead: locx("German markets"), indicesHead: locx("German indices"), universe: "de", indices: "de-indices", news: "market:DE", newsSources: "DW Business, Handelsblatt",
    tiles: [["DAX", "YAHOO:^GDAXI"], ["MDAX", "YAHOO:^MDAXI"], ["SDAX", "YAHOO:^SDAXI"], ["TecDAX", "YAHOO:^TECDAX"], ["EUR / USD", "FX:EURUSD"], ...COMMON],
    chips: [["DAX", "YAHOO:^GDAXI"], ["SAP", "YAHOO:SAP.DE"], ["Siemens", "YAHOO:SIE.DE"], ["Allianz", "YAHOO:ALV.DE"], ["Deutsche Telekom", "YAHOO:DTE.DE"], ["Rheinmetall", "YAHOO:RHM.DE"], ["Bitcoin", "BINANCE:BTCUSDT"], ["EUR/USD", "FX:EURUSD"]],
    placeholder: "SAP, Siemens, DAX, BTC…", calendar: locx("Euro area calendar"), calendarNote: locx("ECB, German data, DAX expiries"),
  },
  HK: {
    adjective: "Hong Kong", stocksHead: locx("Hong Kong stocks"), marketsHead: locx("Hong Kong markets"), indicesHead: locx("Hong Kong indices"), universe: "hk", indices: "hk-indices", news: "market:HK", newsSources: "SCMP Business",
    tiles: [["Hang Seng", "YAHOO:^HSI"], ["Hang Seng TECH", "YAHOO:HSTECH.HK"], ["HS China Enterprises", "YAHOO:^HSCE"], ["S&P 500", "YAHOO:^GSPC"], ["Nikkei 225", "YAHOO:^N225"], ...COMMON],
    chips: [["Hang Seng", "YAHOO:^HSI"], ["Tencent", "YAHOO:0700.HK"], ["Alibaba", "YAHOO:9988.HK"], ["HSBC", "YAHOO:0005.HK"], ["Meituan", "YAHOO:3690.HK"], ["Xiaomi", "YAHOO:1810.HK"], ["Bitcoin", "BINANCE:BTCUSDT"], ["Ethereum", "BINANCE:ETHUSDT"]],
    placeholder: "Tencent, 0700, Hang Seng, BTC…", calendar: locx("China calendar"), calendarNote: locx("China's data, the PBoC, HSI expiries"),
  },
};
// A new user's first watchlist, for the country picked (or guessed) on their first visit: the
// main indices, the five biggest companies by market cap (from OpenWick's own figures, November
// 2026), then Bitcoin, Ether, the home currency and gold. The watchlist groups them into Indices,
// Stocks, Crypto and Forex by itself, so anything added later lands in the right group.
const Y = (s) => `YAHOO:${s}`;
const EXTRA = (fx) => ["BINANCE:BTCUSDT", "BINANCE:ETHUSDT", fx, "FX:XAUUSD"];
export const STARTER = {
  IN: { indices: ["^NSEI", "^BSESN", "^NSEBANK", "^CNXIT", "^INDIAVIX"].map(Y), stocks: ["RELIANCE.NS", "HDFCBANK.NS", "BHARTIARTL.NS", "ICICIBANK.NS", "SBIN.NS"].map(Y), extra: EXTRA("FX:USDINR") },
  US: { indices: ["^GSPC", "^IXIC", "^DJI", "^RUT", "^VIX"].map(Y), stocks: ["US:AAPL", "US:MSFT", "US:NVDA", "US:GOOGL", "US:AMZN"], extra: EXTRA("FX:EURUSD") },
  GB: { indices: ["^FTSE", "^FTMC", "^FTAS"].map(Y), stocks: ["AZN.L", "HSBA.L", "SHEL.L", "ULVR.L", "RR.L"].map(Y), extra: EXTRA("FX:GBPUSD") },
  JP: { indices: ["^N225", "1306.T"].map(Y), stocks: ["7203.T", "8306.T", "9983.T", "6758.T", "6098.T"].map(Y), extra: EXTRA("FX:USDJPY") },
  DE: { indices: ["^GDAXI", "^MDAXI", "^SDAXI", "^TECDAX"].map(Y), stocks: ["SAP.DE", "SIE.DE", "ALV.DE", "DTE.DE", "ENR.DE"].map(Y), extra: EXTRA("FX:EURUSD") },
  HK: { indices: ["^HSI", "HSTECH.HK", "^HSCE"].map(Y), stocks: ["0700.HK", "1398.HK", "0939.HK", "0005.HK", "3988.HK"].map(Y), extra: EXTRA("FX:USDHKD") },
};
export const starterWatchlist = (code = countryCode()) => {
  const s = STARTER[code] || STARTER.US;
  return [...s.indices, ...s.stocks, ...s.extra];
};
export const CRYPTO_STARTER = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "XRPUSDT", "SOLUSDT", "DOGEUSDT", "ADAUSDT", "TRXUSDT"].map((s) => `BINANCE:${s}`);

// The watchlists the first-run setup makes (first-run.js): one per market ticked, home market
// first, each with its indices, five biggest stocks, currency and gold; and a Crypto list when
// crypto is ticked. One market alone makes "Main", as before. Run again from Settings, it's given
// the lists already there (`existing`) and returns only new ones, named after the country, so
// nothing anyone made is replaced.
export function starterLists({ countries = [], home, crypto = false } = {}, existing = null) {
  const ticked = countries.filter((c) => STARTER[c]);
  const order = [...(ticked.includes(home) ? [home] : []), ...ticked.filter((c) => c !== home)];
  const lists = {};
  const named = existing || order.length > 1;
  for (const c of order) {
    const s = STARTER[c];
    lists[named ? shortName(countryByCode[c]) : "Main"] = [...s.indices, ...s.stocks, ...s.extra.filter((x) => !x.startsWith("BINANCE:"))];
  }
  if (crypto) lists.Crypto = [...CRYPTO_STARTER];
  if (!existing && !Object.keys(lists).length) lists.Main = starterWatchlist(STARTER[home] ? home : "US");
  if (existing) for (const k of Object.keys(lists)) if (k in existing) delete lists[k];
  return lists;
}

export const home = () => HOME[countryCode()];

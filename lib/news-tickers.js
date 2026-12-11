// Which companies and coins a headline names, so the news page can show them with today's move.
// A headline names a company by its short name ("Netflix", "Meta", "Toyota"), by a ticker written
// the way news writes one ("$TSLA", "(NASDAQ: AAPL)"), or by an upper-case ticker such as NVDA or
// BTC. Names are matched case-sensitively, so "a visa" or "the next quarter" don't count, and names
// that are ordinary words, people's names or shared by several companies are left out. A company's
// first word alone ("Meta" for Meta Platforms) only counts for the well-known brands in FIRST_WORDS.
import { NSE, COINS } from "./universe.js";
import * as markets from "./markets-data.js";
import { stockId, plainTicker } from "../public/lib/markets.js";

const MAX_PER_HEADLINE = 3;

// Company names that are everyday words, or headline words, more often than the company.
const NAME_STOP = new Set([
  "Target", "Block", "Match", "Ball", "Gap", "Next", "Booking", "Progressive", "Public", "Southern", "Dominion",
  "Fair", "Global", "Universal", "Live", "Trade", "Super", "Smart", "Prudential", "Principal", "Allstate",
  "Equity", "Realty", "Energy", "Capital", "Financial", "Insurance", "Bank", "Banco", "Bancorp", "Trust",
  "Union", "National", "International", "General", "American", "United", "First", "Royal", "Standard",
  "Sun", "Star", "Diamond", "Crown", "Pioneer", "Vista", "Aviva", "Legal", "Phoenix", "Severn", "Associated",
  "Continental", "Infrastructure", "Power", "Steel", "Oil", "Gas", "Motors", "Health", "Foods", "Housing",
  "Industries", "Holdings", "Group", "India", "China", "Japan", "Hong", "Kong", "Germany", "Britain", "London",
  "Tokyo", "Pacific", "Atlantic", "Northern", "Western", "Eastern", "New", "Old", "Dollar", "Coin", "Open",
  "Near", "Stellar", "Cosmos", "Render", "Theta", "Optimism", "Gate", "Sonic", "Flow", "Story", "Pi", "Bitget",
  "Dow", "Nasdaq", "News", "Strategy", "Dover", "Waters", "Flex", "Everest", "Man", "Hunting", "Unite", "Saga",
  "Coats", "Princes", "Compass", "Sharp", "Disco", "Recruit", "Screen", "Shift", "Trip", "Swan", "Urban",
  "Eternal", "Cupid", "Nava", "Trident", "Genus", "Keller", "Goodwin", "Grainger", "Hays", "Fox",
]);
// Upper-case words in headlines that are not tickers here.
const CAPS_STOP = new Set([
  "CEO", "CFO", "COO", "CTO", "IPO", "ETF", "ETFS", "GDP", "CPI", "PPI", "PCE", "USA", "USD", "EUR", "GBP", "JPY",
  "FED", "SEC", "FDA", "FTC", "DOJ", "IRS", "EPS", "NYSE", "API", "ALL", "ARE", "ONE", "NOW", "LOW", "KEY",
  "NEW", "BIG", "CAR", "HAS", "WAS", "FOR", "AND", "THE", "NOT", "OUT", "TOP", "WHO", "ECB", "BOE", "BOJ", "RBI",
  "IMF", "OPEC", "NATO", "AI", "EV", "EVS", "UK", "EU", "US", "IT", "ESG", "DEI", "SPAC", "ATH", "TVL", "DEX",
  "CEX", "NFT", "NFTS", "DAO", "LLC", "PLC", "INC", "LTD", "AG", "SE", "NV", "HK", "UAE", "OK", "TV", "PC",
]);
// Stablecoins and wrapped coins move with what they track; a tag for them says nothing.
const COIN_SKIP = /^(USDT|USDC|DAI|FDUSD|TUSD|USDE|USDS|PYUSD|USD1|BUSD|WBTC|WETH|STETH|WSTETH|WEETH|CBBTC)$/;

// Brands a headline names by the first word of the company's name.
const FIRST_WORDS = new Set([
  "Meta", "Costco", "Chipotle", "Cisco", "Coinbase", "Palantir", "Robinhood", "Lockheed", "Micron", "Marvell",
  "Uber", "Verizon", "Ford", "Delta", "Dell", "Deere", "Gilead", "Regeneron", "JPMorgan", "Berkshire", "Northrop",
  "Motorola", "Marriott", "Mondelez", "Occidental", "Seagate", "Skyworks", "Valero", "Wynn", "Tyson", "Goldman",
  "Honda", "Mazda", "Suzuki", "Isuzu", "Mizuho", "Murata", "Renesas", "Takeda", "Daikin", "Astellas",
  "Lloyds", "Vodafone", "Barratt", "Reckitt", "Rentokil", "Hikma", "Bayer", "Infineon", "Porsche", "Daimler",
  "Beiersdorf", "Evonik", "Geely", "Kuaishou", "Techtronic", "Haier", "Maruti", "Kotak", "Hindalco", "Grasim",
  "Britannia", "Dabur", "Havells", "Polycab", "Suzlon", "Pidilite", "Motherson", "Muthoot", "Glenmark",
  "Aurobindo", "Eicher", "Hexaware", "Lenskart", "IndusInd", "UltraTech",
]);
// Names a headline uses that aren't in the company's listed name.
const EXTRA = {
  Google: "US:GOOGL",
  Alphabet: "US:GOOGL",
  Disney: "US:DIS",
  Exxon: "US:XOM",
  Lilly: "US:LLY",
  Toyota: "YAHOO:7203.T",
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "Meta Platforms, Inc." -> "Meta Platforms"; "Amazon.com, Inc." -> "Amazon"; "ABB India Ltd." -> "ABB India".
export function shortName(n) {
  let s = String(n || "").replace(/\s*\(.*?\)\s*/g, " ").replace(/^The\s+/, "").trim();
  for (let k = 0; k < 3; k++)
    s = s
      .replace(/,?\s+(Inc|Incorporated|Corp|Corporation|Company|Co|Ltd|Limited|plc|PLC|SE|AG|N\.?V|S\.?A|Holdings?|Group|Class [A-C]|& Co|and Company|KGaA|ADR)\.?$/i, "")
      .replace(/\.com$/i, "")
      .replace(/\s*&$/, "")
      .trim();
  return s;
}

// A matcher over entries [{ id, name, ticker, caps }]: `caps` lets an upper-case ticker count on
// its own (US stocks and coins); every list's tickers count as "$TICK" or "(EXCHANGE: TICK)".
export function matcher(entries) {
  // A company listed twice (two share classes) counts once, under its first listing.
  const named = new Set();
  entries = entries.filter((e) => {
    const k = shortName(e.name);
    return named.has(k) ? false : named.add(k);
  });
  const byAlias = new Map();
  const add = (alias, id) => {
    if (!alias || alias.length < 3 || NAME_STOP.has(alias)) return;
    // "adidas" is written "Adidas" in a headline; "eBay" and "easyJet" as they are.
    if (/^[a-z]+$/.test(alias)) alias = alias[0].toUpperCase() + alias.slice(1);
    if (!/^[A-Z0-9]|[A-Z]/.test(alias)) return;
    if (byAlias.has(alias) && byAlias.get(alias) !== id) byAlias.set(alias, null); // shared: nobody's
    else byAlias.set(alias, id);
  };
  const byTicker = new Map();
  for (const e of entries) {
    const full = shortName(e.name);
    add(full, e.id);
    // "NVIDIA" and "QUALCOMM" are written "Nvidia" and "Qualcomm" in headlines.
    if (/^[A-Z]{4,}$/.test(full)) add(full[0] + full.slice(1).toLowerCase(), e.id);
    const first = full.split(/\s+/)[0];
    if (first !== full && FIRST_WORDS.has(first)) add(first, e.id);
    if (e.ticker && /^[A-Z][A-Z0-9.]{0,6}$/.test(e.ticker)) byTicker.set(e.ticker, { id: e.id, caps: !!e.caps });
  }
  const ids = new Set(entries.map((e) => e.id));
  for (const [alias, id] of Object.entries(EXTRA)) if (ids.has(id)) byAlias.set(alias, id);
  const aliases = [...byAlias.keys()].filter((a) => byAlias.get(a)).sort((a, b) => b.length - a.length);
  const nameRe = aliases.length ? new RegExp(`(?<![\\w&'.-])(${aliases.map(esc).join("|")})(?![\\w&-])`, "g") : null;
  const tickRe = /\$([A-Z][A-Z0-9.]{0,6})\b|\((?:NYSE|NASDAQ|Nasdaq|LSE|TSE|TYO|NSE|BSE|HKEX|ETR|XETRA)\s*:\s*([A-Z0-9][A-Z0-9.]{0,7})\)|\b([A-Z][A-Z0-9]{2,5})\b/g;
  return (text) => {
    const hits = [];
    const seen = new Set();
    const take = (at, id) => {
      if (id && !seen.has(id)) {
        seen.add(id);
        hits.push({ at, id });
      }
    };
    const t = String(text || "");
    if (nameRe) for (const m of t.matchAll(nameRe)) take(m.index, byAlias.get(m[1]));
    for (const m of t.matchAll(tickRe)) {
      const sym = m[1] || m[2] || m[3];
      const e = byTicker.get(sym);
      if (!e) continue;
      if (m[3] && (!e.caps || CAPS_STOP.has(sym))) continue; // a bare upper-case word
      take(m.index, e.id);
    }
    return hits.sort((a, b) => a.at - b.at).slice(0, MAX_PER_HEADLINE).map((h) => h.id);
  };
}

// The biggest coins, by name and ticker; every feed gets them, since markets news names Bitcoin too.
const coinEntries = (top) =>
  COINS.items.filter((c) => c.r && c.r <= top && !COIN_SKIP.test(c.b)).map((c) => ({ id: c.id, name: c.n, ticker: c.b, caps: true }));

// The entries a feed's headlines are matched against: "IN", "US", "GB", "JP", "DE", "HK" or "CRYPTO".
export function entriesFor(code) {
  code = String(code || "").toUpperCase();
  if (code === "CRYPTO") return coinEntries(100);
  const stocks =
    code === "IN"
      ? NSE.items.map((x) => ({ id: stockId("IN", x.s), name: x.n, ticker: x.s }))
      : markets.isCountry(code)
        ? markets.list(code).items.map((x) => ({ id: stockId(code, x.s), name: x.n, ticker: plainTicker(x.s), caps: code === "US" }))
        : [];
  return [...stocks, ...coinEntries(20)];
}

const cache = new Map();
// Adds `symbols` (up to three ids) to each headline of a feed for market `code`.
export function tagNews(items, code) {
  if (!cache.has(code)) cache.set(code, matcher(entriesFor(code)));
  const find = cache.get(code);
  return items.map((n) => {
    const symbols = find(n.title);
    return symbols.length ? { ...n, symbols } : n;
  });
}

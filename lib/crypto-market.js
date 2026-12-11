// The Crypto view of the Markets page: the whole market at a glance, crypto sectors and futures
// funding rates. These functions only shape what CoinGecko and Binance send (lib/providers.js fetches
// it), so they can be tested without going online.

// Crypto sectors, like the sectors of a stock market: CoinGecko categories chosen for being real
// kinds of coin. CoinGecko has 700+ categories, most of them investors' portfolios, launchpads or
// trivia ("Made in USA"), which would bury these.
export const SECTORS = [
  ["layer-1", "Layer 1"],
  ["layer-2", "Layer 2"],
  ["proof-of-work-pow", "Proof of work"],
  ["stablecoins", "Stablecoins"],
  ["decentralized-finance-defi", "DeFi"],
  ["decentralized-exchange", "Decentralized exchanges"],
  ["lending-borrowing", "Lending"],
  ["decentralized-perpetuals", "Perpetuals"],
  ["decentralized-derivatives", "Derivatives"],
  ["liquid-staking", "Liquid staking"],
  ["exchange-based-tokens", "Exchange tokens"],
  ["real-world-assets-rwa", "Real-world assets"],
  ["tokenized-gold", "Tokenized gold"],
  ["tokenized-stock", "Tokenized stocks"],
  ["meme-token", "Memecoins"],
  ["artificial-intelligence", "AI"],
  ["ai-agents", "AI agents"],
  ["gaming", "Gaming"],
  ["non-fungible-tokens-nft", "NFTs"],
  ["oracle", "Oracles"],
  ["depin", "DePIN"],
  ["privacy-coins", "Privacy"],
  ["zero-knowledge-zk", "Zero knowledge"],
  ["data-availability", "Data availability"],
  ["storage", "Storage"],
  ["prediction-markets", "Prediction markets"],
  ["payment-solutions", "Payments"],
];

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

// CoinGecko's /global: the size of the whole crypto market.
export function parseGlobal(j) {
  const d = j?.data;
  if (!d?.total_market_cap?.usd) throw new Error("CoinGecko sent no market totals");
  const fg = d.fear_and_greed_index;
  return {
    marketCap: d.total_market_cap.usd,
    marketCapChangePct: num(d.market_cap_change_percentage_24h_usd),
    volume: num(d.total_volume?.usd),
    btcDominance: num(d.market_cap_percentage?.btc),
    ethDominance: num(d.market_cap_percentage?.eth),
    fearGreed: num(fg?.value) != null ? { value: num(fg.value), label: String(fg.sentiment || "").replace(/_/g, " ") } : null,
    coins: num(d.active_cryptocurrencies),
    updated: num(d.updated_at),
  };
}

// The chosen sectors from CoinGecko's /coins/categories, biggest first, with each one's three
// biggest coins as OpenWick symbols when OpenWick lists them.
export function parseCategories(list, coinByCg = () => null) {
  const byId = new Map((Array.isArray(list) ? list : []).map((c) => [c.id, c]));
  return SECTORS.map(([id, name]) => {
    const c = byId.get(id);
    if (!c || !(c.market_cap > 0)) return null;
    const top = (c.top_3_coins_id || []).map(coinByCg).filter(Boolean).map((x) => ({ ticker: x.b, symbol: x.id }));
    return { id, name, marketCap: c.market_cap, changePct: num(c.market_cap_change_24h), volume: num(c.volume_24h), top };
  })
    .filter(Boolean)
    .sort((a, b) => b.marketCap - a.marketCap);
}

// Binance USDⓈ-M perpetuals' funding (/fapi/v1/premiumIndex), for the coins on OpenWick's top-500
// list. Most contracts settle every 8 hours; /fapi/v1/fundingInfo lists the ones that don't.
// "1000PEPEUSDT" is PEPE in lots of 1,000: the coin is PEPE, the price is per 1,000.
export function parseFunding(index, info = [], coinByBase = () => null) {
  const hours = new Map((Array.isArray(info) ? info : []).map((x) => [x.symbol, Number(x.fundingIntervalHours) || 8]));
  const out = [];
  for (const r of Array.isArray(index) ? index : []) {
    const m = /^(1000000|1000)?([A-Z0-9]+?)USDT$/.exec(r.symbol || "");
    const rate = num(r.lastFundingRate), mark = num(r.markPrice);
    if (!m || rate == null || !(mark > 0)) continue;
    const coin = coinByBase(m[2]);
    if (!coin) continue;
    const h = hours.get(r.symbol) || 8;
    out.push({
      ticker: coin.b,
      name: coin.n,
      symbol: `BINANCE:${r.symbol}.P`,
      coin: coin.id,
      rank: coin.r ?? null,
      lot: m[1] ? Number(m[1]) : 1,
      price: mark,
      ratePct: rate * 100,
      hours: h,
      yearPct: rate * 100 * (24 / h) * 365,
      next: num(r.nextFundingTime) ? Math.round(r.nextFundingTime / 1000) : null,
    });
  }
  // One row per coin: the plain contract if there is one.
  const seen = new Map();
  for (const r of out) if (!seen.has(r.ticker) || seen.get(r.ticker).lot > r.lot) seen.set(r.ticker, r);
  return [...seen.values()];
}

// How many of the listed coins rose over 24 hours, 7 days and 30 days (the screener rows of the
// top 500, which leave stablecoins out).
export function coinBreadth(rows) {
  const count = (k) => {
    const has = rows.filter((r) => Number.isFinite(r[k]));
    return { up: has.filter((r) => r[k] > 0).length, down: has.filter((r) => r[k] < 0).length, of: has.length };
  };
  return { day: count("changePct"), week: count("perfW"), month: count("perfM") };
}

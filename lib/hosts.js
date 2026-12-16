// The outside services OpenWick may contact: every host the code names, with what it's for.
//
// Two checks keep this list true:
//   - test/hosts.test.js fails when the code names a host that isn't here, so a change that adds a new
//     service can't slip in unnoticed. Adding one is a deliberate line in this file, in the same commit.
//   - lib/proxy.js refuses, while the app runs, any request the server or its helper scripts make to a
//     host that isn't marked "contact" (the app's own server on this computer is always allowed).
// Two exceptions, both for addresses the user chose or a listed source named: webhooks the user types
// in for alerts, and company homepages Wikidata lists, read only for their logo (allowAnyHost below).
//
// Redirects are checked too: an approved service can only send a request on to another approved host.
//
// "contact": OpenWick connects to it. "mention": only named (a link the user can open, a credit, a
// namespace in a file format); the app never connects to it.
// A host that starts with "." covers its subdomains too.
import { AsyncLocalStorage } from "node:async_hooks";

export const HOSTS = [
  // Prices and charts
  ["query1.finance.yahoo.com", "contact", "Yahoo Finance: stock, index and forex prices, charts, search, company figures"],
  ["query2.finance.yahoo.com", "contact", "Yahoo Finance (second host)"],
  ["api.binance.com", "contact", "Binance: crypto prices and charts"],
  ["data-api.binance.vision", "contact", "Binance's public market data host"],
  ["api.binance.us", "contact", "Binance US, where binance.com is blocked"],
  ["fapi.binance.com", "contact", "Binance futures"],
  ["stream.binance.com", "contact", "Binance live prices (the chart's websocket)"],
  ["data-stream.binance.vision", "contact", "Binance live prices (second host)"],
  ["fstream.binance.com", "contact", "Binance futures live prices"],
  ["api.exchange.coinbase.com", "contact", "Coinbase: crypto prices (fallback)"],
  ["api.kraken.com", "contact", "Kraken: crypto and forex prices (fallback)"],
  ["api.bybit.com", "contact", "Bybit: crypto spot and futures"],
  ["openapi.blofin.com", "contact", "BloFin: crypto futures charts"],
  ["api.coingecko.com", "contact", "CoinGecko: coin rankings"],
  [".coingecko.com", "contact", "CoinGecko's coin images (logos)"],
  ["api.nasdaq.com", "contact", "Nasdaq: US stock prices, earnings dates, screener"],
  ["nsearchives.nseindia.com", "contact", "NSE: index member lists"],
  ["archives.nseindia.com", "contact", "NSE: index member lists (second host)"],
  // Your own data feeds (data/feeds.json, off unless you add a key)
  ["data.alpaca.markets", "contact", "Alpaca, with your own key"],
  ["api.massive.com", "contact", "Massive (Polygon), with your own key"],
  ["api-fxpractice.oanda.com", "contact", "OANDA practice account, with your own token"],
  ["api-fxtrade.oanda.com", "contact", "OANDA live account, with your own token"],
  // News and calendar
  ["news.google.com", "contact", "Google News headlines (RSS)"],
  ["nfs.faireconomy.media", "contact", "Forex Factory economic calendar"],
  ["cointelegraph.com", "contact", "Cointelegraph headlines (RSS)"],
  ["decrypt.co", "contact", "Decrypt headlines (RSS)"],
  ["www.cnbc.com", "contact", "CNBC headlines (RSS)"],
  ["feeds.content.dowjones.io", "contact", "MarketWatch headlines (RSS)"],
  ["feeds.bbci.co.uk", "contact", "BBC Business headlines (RSS)"],
  ["www.cityam.com", "contact", "City A.M. headlines (RSS)"],
  ["asia.nikkei.com", "contact", "Nikkei Asia headlines (RSS)"],
  ["www.japantimes.co.jp", "contact", "Japan Times headlines (RSS)"],
  ["rss.dw.com", "contact", "DW business headlines (RSS)"],
  ["www.handelsblatt.com", "contact", "Handelsblatt headlines (RSS)"],
  [".handelsblatt.com", "contact", "Where Handelsblatt's feed address redirects"],
  ["www.scmp.com", "contact", "SCMP Business headlines (RSS)"],
  ["economictimes.indiatimes.com", "contact", "Economic Times headlines (RSS)"],
  ["www.livemint.com", "contact", "Mint headlines (RSS)"],
  ["www.moneycontrol.com", "contact", "Moneycontrol headlines (RSS)"],
  ["www.business-standard.com", "contact", "Business Standard headlines (RSS)"],
  // Logos and lists (scripts/update-logos.js, update-markets.js)
  ["financialmodelingprep.com", "contact", "Company logos"],
  ["query.wikidata.org", "contact", "Wikidata: company websites and logos"],
  ["commons.wikimedia.org", "contact", "Wikimedia Commons: company logos (also the home page photo credit)"],
  [".wikimedia.org", "contact", "Where Wikimedia Commons redirects a logo file (upload.wikimedia.org)"],
  ["en.wikipedia.org", "contact", "Wikipedia: index member lists"],
  ["www.google.com", "contact", "Website icons, as a last resort for a company logo"],
  [".gstatic.com", "contact", "Where Google's website icons redirect"],
  // OpenWick itself
  ["api.github.com", "contact", "The update check and What's new"],
  ["github.com", "contact", "Release downloads; links to the project"],
  ["nodejs.org", "contact", "The installers download Node.js when it's missing"],
  ["raw.githubusercontent.com", "mention", "The one-line install commands in install.sh and install.ps1"],
  ["openwick.netlify.app", "mention", "The website's download page"],
  ["www.nasdaq.com", "mention", "Links to Nasdaq's news articles; the origin Nasdaq's API expects"],
  ["www.nyse.com", "mention", "Source citation for the bundled US equity holiday calendar"],
  ["www.londonstockexchange.com", "mention", "Source citation for the bundled LSE equity holiday calendar"],
  ["docs.londonstockexchange.com", "mention", "Source citation for the 2026 LSE trading days"],
  ["api.telegram.org", "mention", "Recognised in a webhook address you type in"],
  ["telegram.org", "mention", "Recognised in a webhook address you type in"],
  ["slack.com", "mention", "Recognised in a webhook address you type in"],
  ["www.tradingview.com", "mention", "The Lightweight Charts licence credit (Apache 2.0)"],
  ["www.w3.org", "mention", "The SVG file format's namespace"],
  ["www.apple.com", "mention", "The macOS file format's definition in install.sh"],
];

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export const isLoopback = (host) => LOOPBACK.has(String(host).toLowerCase());
// Names reserved for testing (RFC 2606, 6761), which are never real sites on the internet.
const RESERVED = /\.(test|example|invalid|localhost)$|(^|\.)example\.(com|net|org)$/i;

// Is `host` on the list (of `kind`, or either kind when none is given)?
export function listed(host, kind = null) {
  const h = String(host || "").toLowerCase().replace(/\.$/, "");
  return HOSTS.some(([name, k]) => (!kind || k === kind) && (name.startsWith(".") ? h.endsWith(name) || h === name.slice(1) : h === name));
}

// May the app connect to this URL? Its own server, a listed "contact" host, or anything while
// allowAnyHost is running.
const anyHost = new AsyncLocalStorage();
export function allowedUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (!/^(https?|wss?):$/.test(u.protocol)) return false;
  return isLoopback(u.hostname) || RESERVED.test(u.hostname) || listed(u.hostname, "contact") || anyHost.getStore() === true;
}

// Runs fn with any host allowed: only for an address the user typed in (an alert's webhook) or one a
// listed source named (a company's homepage from Wikidata, read for its logo).
export const allowAnyHost = (fn) => anyHost.run(true, fn);

export class HostNotAllowed extends Error {
  constructor(host) {
    super(`${host} isn't on OpenWick's list of approved services (lib/hosts.js), so it wasn't contacted`);
    this.name = "HostNotAllowed";
    this.host = host;
  }
}

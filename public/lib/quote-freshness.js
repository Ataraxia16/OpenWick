// Use a source-supplied trade/update time, never a request time or a candle's opening time.
export function quoteTime(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

export function yahooQuote(meta, { delayed = false, extended = false } = {}) {
  // Yahoo's regular-session time doesn't describe the price of a pre/post-market candle.
  const time = extended ? null : quoteTime(meta?.regularMarketTime);
  const delayMinutes = Number(meta?.exchangeDataDelayedBy);
  return {
    time,
    mode: delayed || delayMinutes > 0 ? "delayed" : "unknown",
    ...(Number.isFinite(delayMinutes) && delayMinutes > 0 ? { delayMinutes } : {}),
  };
}

export function quoteFreshness(quote, { now = Date.now() / 1000, trading = false } = {}) {
  const time = quoteTime(quote?.time);
  if (quote?.stale) return "stale";
  if (time == null || time > now + 30) return quote?.mode === "delayed" ? "delayed" : "unknown";
  const age = now - time;
  // Avoid declaring overnight/holiday closes stale from age alone. For live streams use
  // a short allowance; for known delayed data allow its published delay and headroom.
  if (trading && age > (quote.mode === "live" ? 60 : (quote.delayMinutes || 20) * 60 + 300))
    return "stale";
  return quote.mode === "live" || quote.mode === "delayed" ? quote.mode : "unknown";
}

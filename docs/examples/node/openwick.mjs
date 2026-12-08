/**
 * Drive OpenWick's local API from Node.js.
 * No external packages required.
 *
 * Usage:
 *   node docs/examples/node/openwick.mjs
 *   node docs/examples/node/openwick.mjs --listen
 *
 * OpenWick must be running (npm start).
 * Set OW_URL if it isn't at http://127.0.0.1:3777.
 */

const BASE = (process.env.OW_URL || "http://127.0.0.1:3777").replace(/\/$/, "");

/**
 * Make an API request.
 * Write requests require the x-ow header.
 */
async function call(method, path, body) {
  const headers = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (method !== "GET") {
    headers["x-ow"] = "1";
  }

  let response;

  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (error) {
    throw new Error(
      `Can't reach OpenWick at ${BASE} (${error.message}). Start it with npm start, or set OW_URL.`,
    );
  }

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`${method} ${path} returned invalid JSON.`);
    }
  }

  if (!response.ok) {
    throw new Error(
      `${method} ${path} failed (${response.status}): ${data?.error || text || "Unknown error"}`,
    );
  }

  return data;
}


async function candles(symbol, tf = "1D", limit = 500) {
  const params = new URLSearchParams({
    symbol,
    tf,
    limit: String(limit),
  });

  return call("GET", `/api/candles?${params}`);
}

async function backtest(
  symbol,
  strategy,
  tf = "1D",
  limit = 1500,
  quantChecks = false,
) {
  return call("POST", "/api/backtest", {
    symbol,
    tf,
    limit,
    strategy,
    quantChecks,
  });
}

async function addAlert(alert) {
  return call("POST", "/api/alerts", alert);
}


async function main() {
  const health = await call("GET", "/api/health");

  const feeds = health.feeds?.length ? health.feeds.join(", ") : "none";

  console.log(`OpenWick ${health.version} is running. Your own data keys: ${feeds}`);

  // Fetch the latest 10 hourly BTCUSDT candles.
  const result = await candles("BTCUSDT", "1h", 10);

  console.log(`\nLast 3 hourly BTC bars from ${result.provider}:`);

  for (const candle of result.candles.slice(-3)) {
    console.log(
      `  ${candle.time}  open ${candle.open.toFixed(2)}  close ${candle.close.toFixed(2)}`,
    );
  }

  // Define an EMA 9/21 crossover strategy.
  const emaCross = {
    indicators: {
      fast: { id: "ema", params: { length: 9 } },
      slow: { id: "ema", params: { length: 21 } },
    },
    entryLong: [
      { left: "fast", op: "crossesAbove", right: "slow" },
    ],
    exitLong: [
      { left: "fast", op: "crossesBelow", right: "slow" },
    ],
    feePct: 0.1,
    slippagePct: 0.05,
  };

  // Run the backtest with quant checks enabled.
  const bt = await backtest("BTCUSDT", emaCross, "1D", 1500, true);
  const stats = bt.stats;

  console.log(
    `\nEMA 9/21 cross on ${bt.symbol} ${bt.tf}, ${bt.bars} bars: ` +
      `${stats.totalTrades} trades, net ${stats.netProfitPct}%, ` +
      `buy and hold ${stats.buyHoldPct}%, worst drop ${stats.maxDrawdownPct}%`,
  );

  const quant = bt.quantChecks;

  console.log(`Quant checks: passed ${quant.passed} of ${quant.total}`);

  for (const gate of quant.gates) {
    console.log(
      `  ${gate.pass ? "PASS" : "FAIL"}  ${gate.label}: ${gate.value}`,
    );
  }

  // Create a test alert.
  const alert = await addAlert({
    symbol: "BINANCE:BTCUSDT",
    tf: "1h",
    conditions: [{ left: "close", op: ">", right: 0 }],
    trigger: "once",
    message: "Node.js example: test alert",
  });

  try {
    await call("POST", "/api/alerts/check");

    const log = await call("GET", "/api/alerts/log");
    const fired = log.filter((event) => event.alertId === alert.id);

    console.log(
      `\nAdded alert ${alert.id}, it fired ${fired.length} time(s). Deleting it.`,
    );
  } finally {
    await call("DELETE", `/api/alerts/${alert.id}`);
  }

  // Start listening if --listen was provided.
  if (process.argv.includes("--listen")) {
    console.log("\nListening for alerts (Ctrl+C to stop)...");
    await listen();
  }
}


async function listen() {
  let response;

  try {
    response = await fetch(`${BASE}/api/events`);
  } catch (error) {
    throw new Error(`Can't connect to the alert stream: ${error.message}`);
  }

  if (!response.ok || !response.body) {
    throw new Error(`Alert stream failed (${response.status}).`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let event = "";

  while (true) {
    const { value, done } = await reader.read();

    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:") && event === "alert") {
        try {
          const alert = JSON.parse(line.slice(5).trim());

          console.log(
            `${alert.at}  ${alert.symbol} ${alert.tf}  ${alert.text}`,
          );
        } catch {
          console.error("Received an invalid alert event.");
        }
      } else if (line === "") {
        event = "";
      }
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

# OpenWick for developers

Running it from the code, where things are, your own data and indicators, the strategy format, the local API and the build. The [README](../README.md) has the short version.

## Where things are

OpenWick is a small Node server with no dependencies that serves plain HTML pages. The desktop app is a window around the same server.

| Folder | What's in it |
|---|---|
| `server.js` | Starts the server: page routes, the `/api/…` endpoints, custom indicators and live updates |
| `lib/` | Server-only code: market data (`providers.js`), the approved outside services (`hosts.js`), the network proxy (`proxy.js`), alerts, calendars, fundamentals, logos, and what you save (`store.js`) |
| `lib/universe/` | The symbol and company lists, built by `scripts/update-lists.js` |
| `public/` | The pages, one `.html` file each (`index.html` is the chart) |
| `public/js/` | Browser code: `app.js` runs the chart page, `chart.js` is one chart, `panels.js` the side panels, `home.js` the home page, and the other pages each have a `*-page.js` |
| `public/lib/` | Code shared by the browser and the server: indicators, the strategy tester, the journal's statistics, markets and trading hours, timeframes. Alerts on the server and charts in the browser use the same code, so they agree |
| `public/css/` | Styles: `app.css` on every page, `site.css` for the pages other than the chart, and a few for single parts (`journal.css`, `script-editor.css`, `menus.css`) |
| `public/locales/` | Translations, one file per language |
| `public/vendor/` | The chart library, not edited here |
| `electron/` | The desktop app: its window, its updater and the installer settings |
| `scripts/` | Commands: start, checks, list and logo updates, packaging (see [Commands](#commands)) |
| `test/` | Tests, run with `npm test`. `node scripts/check.js` runs them with live data too |
| `docs/` | These docs, the translated READMEs, and `docs/examples/` with example indicators and API clients |
| `custom/` | Your own indicators. Empty in the repo |
| `data/` | What you save, on your computer only. Not in the repo |

Where a change usually goes:

- **A built-in indicator:** an entry in `public/lib/indicators.js`, with a test in `test/indicators.test.js`. `test/reference.test.js` checks every built-in against a separate implementation of its formula.
- **A data source:** `lib/providers.js`, plus one line for its host in `lib/hosts.js` (see [Outside services](#outside-services)).
- **A page:** an `.html` file in `public/`, its script in `public/js/`, and its route in `server.js`.
- **Text people see:** wrap it in `loc()` and add it to every file in `public/locales/`. `node scripts/i18n-keys.js <language>` lists what's missing.
- **An example indicator:** `docs/examples/`, not `custom/`.

## Install without the desktop app

**The one-command install** runs OpenWick in your browser instead of its own window. One command. No admin rights, no account, nothing else to set up. If you don't have Node.js, the installer fetches its own copy just for this app.

**macOS and Linux** (in Terminal):

```bash
curl -fsSL https://raw.githubusercontent.com/openwickhq/OpenWick/main/install.sh | sh
```

**Windows** (in PowerShell):

```powershell
irm https://raw.githubusercontent.com/openwickhq/OpenWick/main/install.ps1 | iex
```

It installs into your home folder (`~/.openwick`, or `%LOCALAPPDATA%\OpenWick` on Windows), adds an **OpenWick** entry to your app menu (Start menu and desktop on Windows), and opens the app in your browser.

After that:

| Command | What it does |
|---|---|
| `openwick` | Start it and open your browser (or just open the browser if it's running) |
| `openwick stop` | Stop it |
| `openwick update` | Get the newest version. Your watchlists, drawings, alerts and indicators are kept |
| `openwick status` | Is it running, and at which address |
| `openwick doctor` | Check Node.js and which data sources your connection can reach |
| `openwick uninstall` | Remove it. Your data is copied to a backup folder in your home folder first |

Prefer to read a script before running it? Download [`install.sh`](../install.sh) or [`install.ps1`](../install.ps1), read it, then run it with `sh install.sh` or `.\install.ps1`.

**By hand, from the code.** Install Node.js 18 or newer from [nodejs.org](https://nodejs.org), download this repository, and in its folder run `npm start`. There's no `npm install` step: the app has no dependencies. Always open it at the localhost address it prints; double-clicking `public/index.html` shows a page with no chart.

## Your own data feed (optional)

The public sources need no account, and that's how this copy is set up. If you have an OANDA token for forex and metals (EURUSD, XAUUSD), put it in `data/feeds.json` and forex charts use it first:

```json
{ "oanda": { "token": "...", "account": "practice" } }
```

Use `"account": "practice"` with a demo account's token and `"live"` with a real account's. These are OANDA's own prices, not exchange data.

The file stays on your computer. The data folder isn't in git, updates leave it alone, and each key goes only to its own provider, in a request header. A change to the file applies on the next chart load. `npm run doctor` checks each key you added.

## Your own data files

The strategy tester's **Your own data** row imports two kinds of CSV, kept in `data/imports/` on your computer.

- **Bars.** Columns `time, open, high, low, close, volume`, one symbol per file. Exports with a `symbol, timestamp, open, ...` layout, other charting platforms' exports and MetaTrader's separate date and time columns all read as they are. Times can be ISO (`2026-10-14T14:30:00Z`), `2026-10-14 14:30:00` (read as UTC) or Unix seconds. The file charts as `CSV:NAME` on its own timeframe and any longer one, built from its bars (1-minute bars give 5m, 1h, 1D and the rest), and backtests like any other symbol. Charts and tests use the most recent 20,000 bars at the timeframe you pick.
- **Signal.** Columns `time, position`, where position is `1` (long), `0` (flat) or `-1` (short), or the words long, short and flat. Each row is the position to hold from that bar's close; it fills at the next bar's open, like every signal in the tester. The file becomes an indicator (`custom/signal-<name>.js`) and loads into the tester as rules, so **Run on chart** and **Run quant checks** test your strategy exactly as your own code decided it. Open the bars the signal was made on first.

With no settings to vary, a signal gets the deflated Sharpe, cost stress and Monte Carlo checks; walk-forward, overfitting and nearby settings need a setting like an indicator's length. `POST /api/import/bars?name=NAME` and `POST /api/import/signal?name=NAME` take the CSV as the request body, for scripts (see [`docs/api.md`](api.md)).

## Your own indicators

Each custom indicator is a JavaScript file in `custom/`, in one standard format: [`docs/custom-indicators.md`](custom-indicators.md) sets out the inputs, outputs, plotting and how to add one, and [`docs/examples/indicator-template.js`](examples/indicator-template.js) is a file to start from. Every indicator is checked against the format before it loads, and a file that doesn't fit is refused with each problem named. This one is included as an example:

```js
export default {
  name: 'EMA ribbon squeeze',
  overlay: true,
  inputs: [{ key: 'fast', label: 'Fast EMA', type: 'int', default: 8 }, { key: 'slow', label: 'Slow EMA', type: 'int', default: 34 }],
  outputs: [{ key: 'fast', label: 'Fast', kind: 'line', color: '#26a69a' }, { key: 'slow', label: 'Slow', kind: 'line', color: '#ef5350' }],
  calc(bars, p, ta) {
    const close = ta.source(bars, 'close');
    return { fast: ta.ema(close, p.fast), slow: ta.ema(close, p.slow) };
  },
};
```

`ta` has `sma, ema, rma, wma, hma, rsi, atr, stdev, highest, lowest, crossover, crossunder, source` and `compute(id, bars, params)` for any built-in indicator. Return `markers` to put arrows or labels on the chart. To turn a Pine `alertcondition` into an alert, return the signal as an output (1 or 0) and alert on it: [`docs/examples/alert-example.js`](examples/alert-example.js) is a working one.

## Strategy format

The tester, alerts and screener share one rule format, so an AI agent can write strategies for you:

```json
{
  "indicators": { "fast": { "id": "ema", "params": { "length": 9 } }, "slow": { "id": "ema", "params": { "length": 21 } } },
  "entryLong": [{ "left": "fast", "op": "crossesAbove", "right": "slow" }],
  "exitLong": [{ "left": "fast", "op": "crossesBelow", "right": "slow" }],
  "stopLossPct": 5, "feePct": 0.1, "slippagePct": 0.05
}
```

Entry conditions must all be true. Exits need all of theirs too, unless you set `"exitMatch": "any"` to exit on whichever one fires first. `"maxBarsInTrade": 10` closes a trade after 10 bars if nothing else has.

`"spreadPct"` is the bid to ask spread: buys fill at the ask, sells at the bid, and stops trigger on that side (the tester's Live spread button reads it from Binance, Coinbase or Kraken). `"intrabar"` sets how stops and targets fill inside a bar: `"worst"` (stop first when a bar touches both, the default), `"ohlc"` (open, the nearer of high and low, the other, close) or `"magnifier"` (the real lower-timeframe bars inside each bar).

Operators: `>`, `<`, `>=`, `<=`, `crossesAbove`, `crossesBelow`, `crosses`. Operands: a number, a price field (`close`, `high`, `hl2`...), an indicator key, or `key.output` such as `macd.signal`. Signals use a bar's close and fill at the next bar's open.

A backtest shows how rules did on past prices. It doesn't tell you whether the result was luck.

## Drive it from your own code

Everything in the app runs through a local HTTP API on your computer, so your own scripts can use it: bars and quotes, backtests with the quant checks (`POST /api/backtest`), alerts with webhooks, and a live stream of alerts as they fire. [`docs/api.md`](api.md) lists every request. [`docs/examples/`](examples) has working Python, Node.js and Rust programs, with nothing extra to install:

```bash
python3 docs/examples/python/openwick.py
node docs/examples/node/openwick.mjs
cd docs/examples/rust && cargo run --release
```

Add `--listen` to any of them to print alerts as they fire.

## Outside services

Every host OpenWick contacts is listed in [`lib/hosts.js`](../lib/hosts.js), with what it's for. Two checks keep that list true:

- `test/hosts.test.js` reads the code that ships (the server, `lib/`, the pages, the desktop app, the scripts, the installers and `docs/examples/`) and fails when it names a host that isn't on the list, or when a listed host is no longer used.
- While the app runs, the server's `fetch` (the one `lib/proxy.js` puts in place) refuses any host that isn't marked `contact`, and logs it once. Its own server on `127.0.0.1` is always allowed.

Two things may reach other hosts, through `allowAnyHost`: the webhooks you set up for alerts, and the company homepages Wikidata lists, which the logo script reads for their icon. The test checks that nothing else uses it. A new data source means one line in `lib/hosts.js` in the same change. Redirects are checked hop by hop, so a listed service can only send a request on to another listed host.

The pages have their own lock, a Content-Security-Policy set in `server.js`: scripts, styles, pictures and requests come from OpenWick's server only, plus the chart's live prices from Binance (`connect-src`). Inline scripts and inline event handlers (`onclick="…"`) are blocked, so use `addEventListener` instead. `test/hosts.test.js` checks that `connect-src` lists exactly the `wss://` addresses the pages use.

The desktop app's updater only downloads files from the release's own downloads on GitHub (`https://github.com/<owner>/<repo>/releases/download/v<version>/…`) and checks the package against the release's SHA256SUMS.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Start and open your browser (http://localhost:3777, or the next free port) |
| `npm run serve` | Start without opening a browser |
| `npm run doctor` | Check Node and which data sources you can reach |
| `npm test` | Offline tests (indicators, backtester, server, imports, calendar) |
| `npm run smoke` | Start the server and check it serves live data |
| `node scripts/update-lists.js` | Refresh India's NIFTY 500 list, the index sizes, the top-500 coin list and their watchlists (then restart the app); the other countries' lists ship with each release. Add `--fundamentals` to refresh company figures by hand; the app also does this weekly on its own |
| `node scripts/update-markets.js` | Rebuild the other countries' stock lists from the index pages (add `GB` or other codes for just those); then restart the app |
| `npm run compare -- BTCUSDT 1D 2026-10-10` | Print indicator values for one bar, to check against another charting tool |

`PORT=4000 npm start` picks a port. `HOST=0.0.0.0 npm start` lets a phone on your home network open it (only do that on a network you trust).

## Building the desktop app

The desktop app (`electron/main.cjs` starts `electron/app.cjs`, or a newer version downloaded by `electron/updater.cjs`) is a window around the same local server: it starts `server.js` with Electron's built-in Node and shows the app. `npm run desktop` runs it from a source copy (it downloads Electron the first time, about 100 MB, into the npm cache). `npm run desktop:build` makes the installers for the computer you're on, in `dist/desktop`. Releases build all of them on GitHub (`.github/workflows/release.yml`); the build settings are in `electron/builder.yml`.

Windows gets two files: `OpenWick-<version>-win-x64-setup.exe` (the installer) and `OpenWick-<version>-win-x64-portable.exe` (the portable app). The portable app unpacks itself to a temporary folder each time it starts, and its launcher passes the folder the `.exe` is in as `PORTABLE_EXECUTABLE_DIR`. `electron/main.cjs` then points Electron's user folder at `OpenWick-data` next to the `.exe`, and `electron/app.cjs` keeps OpenWick's `data`, `custom` and `lists` folders there too, so nothing goes in AppData. The portable app doesn't download updates; it shows the update notice with a link to the new portable `.exe` (`portableDownload` in `electron/updater.cjs`). To try that path from a source copy, set `PORTABLE_EXECUTABLE_DIR` to a folder before `npm run desktop`.

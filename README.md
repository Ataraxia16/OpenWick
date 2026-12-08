<p align="center">
  <img src="public/img/logo.svg" width="72" height="72" alt="OpenWick logo" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Serious charts for stocks and crypto. Free, on your own computer.</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Latest version" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS and Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT licence" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/demo/"><b>Try the journal (no install)</b></a> ·
  <a href="https://openwick.netlify.app/download"><b>Download</b></a> ·
  <a href="https://openwick.netlify.app">Website</a>
</p>

<p align="center">
  <b>English</b> · <a href="docs/README.zh-CN.md">简体中文</a> · <a href="docs/README.zh-TW.md">繁體中文</a> · <a href="docs/README.ja.md">日本語</a> · <a href="docs/README.ko.md">한국어</a> · <a href="docs/README.es.md">Español</a> · <a href="docs/README.pt-BR.md">Português</a> · <a href="docs/README.de.md">Deutsch</a> · <a href="docs/README.fr.md">Français</a> · <a href="docs/README.it.md">Italiano</a>
</p>

![OpenWick in use: four markets on synced charts, one chart with its indicators, a market heatmap, the screener and the trade journal](docs/screenshots/demo.gif)

OpenWick is a charting app for traders and investors. It works for the **US, UK, Germany, Japan, Hong Kong and India**, plus crypto.

- **Free.** No account, no subscription, no ads.
- **Yours.** It runs on your computer. Your watchlists, drawings and trades never leave it.
- **Open.** Every line of code is here, under the MIT licence.

## Try the trade journal

[Open the browser demo](https://openwick.netlify.app/demo/) and pick one of the 30 sample trades. See the entry and exit on the chart, then replay the trade one bar at a time.

In the desktop app, open **Journal** and import your own Zerodha tradebook or a supported broker CSV. Tag mistakes as you review trades, then use the mistake breakdown to see which patterns cost you most. Your trade file stays on your computer.

## Download

| Your computer | Get |
|---|---|
| Windows 10 or 11 | [Installer (.exe)](https://openwick.netlify.app/download) or [portable app (.exe)](https://openwick.netlify.app/download) |
| Mac (Apple chip or Intel) | [Disk image (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage or .deb](https://openwick.netlify.app/download) |

Open the file and you're done. It needs no admin rights, and **it updates itself**: when a new version is out, it asks you to restart and keeps all your charts and settings.

**Portable Windows app:** nothing to install. Run it from any folder or a USB drive; it keeps its data in an `OpenWick-data` folder next to it. It doesn't update itself: when a new version is out it says so and links to the new file.

**The first time only:** the installers aren't code-signed yet, so your computer may ask whether you trust them.

- **Windows:** "Windows protected your PC". Click **More info**, then **Run anyway**.
- **Mac:** "can't be opened". Right-click the app in Applications and choose **Open**.
- **Linux:** make the AppImage runnable first: `chmod +x OpenWick-*.AppImage`.

## What you can do

**Chart anything.** Stocks, indices, crypto and forex, on any timeframe. 92 indicators with no limit per chart, 25 drawing tools, up to 16 charts at once, and bar replay to practise.

**Find opportunities.** A screener with ready-made screens, a heatmap of each market, today's biggest movers, and a page for every company with its financials.

**Never miss a move.** Alerts on price, indicators or your own trend lines, as a pop-up or a message to Discord, Slack or Telegram.

**Learn from your trades.** Drop in your broker's trade file and see every trade on its chart. Find out your win rate and which setups work, and see what your mistakes cost you. [Try it in your browser →](https://openwick.netlify.app/demo/)

![The trade journal](docs/screenshots/journal.png)

**Stay informed.** Market and crypto news, economic calendars, and a portfolio page for your holdings.

| | |
|---|---|
| ![Screener](docs/screenshots/screener.png) | ![Heatmap](docs/screenshots/heatmap.png) |
| **Screener:** filter any market by value, growth, dividends or technicals | **Heatmap:** a whole market at a glance |
| ![A company page](docs/screenshots/symbol.png) | ![Markets](docs/screenshots/markets.png) |
| **Company pages:** price, key stats, financials and news | **Markets:** today's gainers, losers and sectors |

[See everything OpenWick does →](docs/features.md)

## Your data stays yours

There's no OpenWick account and no OpenWick server. Prices and news come from free public sources: crypto is live; stock prices can be delayed, by up to about 20 minutes on some exchanges. Everything you make is kept as plain files in a folder on your computer. OpenWick isn't a broker and never places real orders.

## Good to know

- Alerts only run while OpenWick is open.
- NSE market status includes the bundled 2026 holiday and special-session calendar. For unverified years, the app uses regular hours and warns that holiday data is missing. Other markets use their regular schedules.
- No phone app or cloud sync, yet.
- Nothing in OpenWick is investment advice.

## For developers

OpenWick is one small Node.js app with no dependencies. Run it from the code with `npm start`, write your own indicators in JavaScript, test strategies, or drive it from Python or Rust through its local API. [Read the developer guide →](docs/developers.md)

## Credits

Made by **Sourav Chakraborty** and the [contributors](AUTHORS). Built on Quant Terminal by Lewis Jackson (MIT). Charts are drawn with [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). The home page photo is by Dietmar Rabich (CC BY-SA 4.0). Details are in [`NOTICE`](NOTICE) and [`LICENSE`](LICENSE).

If OpenWick is useful to you, a star on GitHub helps other people find it.

# Changelog

What changed in each version of OpenWick. The section for a version is also the text of its
release on GitHub.

## v0.6.1

### Added

- **The Kaufman Adaptive Moving Average (KAMA),** under Moving averages. It follows price closely in a steady trend and flattens when the market chops.
- **The Schaff Trend Cycle (STC),** under Momentum. It shows trend turns in its own pane from 0 to 100, with lines at 25 and 75. OpenWick now has 95 built-in indicators.
- **US market holidays and early closes.** The market status knows the NYSE and Nasdaq holidays for 2026 and 2027 and the 13:00 closes on the day after Thanksgiving and on Christmas Eve, when after-hours runs from 13:00 to 17:00.

### Changed

- **Running from the code needs Node.js 20 or newer.** Node.js 18 no longer gets security updates. The desktop apps bring their own Node.js, and the one-command install downloads a current one when it finds an older version, so neither needs anything from you.

### Fixed

- **Portfolio symbols without an exchange.** A symbol written without its exchange, such as AAPL or SHEL, was always taken as an NSE stock. It now counts as a stock of the market picked at the top of the page, unless only another market lists it, and a file with an Exchange column uses it for each row. Zerodha's files are NSE as before.
- **Hourly charts of recently listed stocks load again.** Yahoo refuses a two-year hourly history for some stocks that listed about two years ago (Swiggy, for one), so their 1h, 2h and 4h charts failed. The chart now asks for a shorter history instead.
- **Journal imports report unreadable rows.** Importing a file that added nothing said everything in it was already in the journal, even when some of its rows couldn't be read. It now says how many were already there and how many were left out.
- **Indicator panes keep their height.** A pane such as RSI or MACD dragged to a new height went back to the default within a second or two on a live chart, and on any change of symbol or timeframe. It now keeps its height, which is saved with the layout.

## v0.6.0

### Added

- **What's new.** A new page, `/whats-new`, shows the release notes of the newest version, with a link to every release on GitHub. The home page shows your version, small, above the headline: green when it's the newest release, grey when a newer one is out. It opens What's new.
- **Recently used indicators.** The indicator picker has a Recently used section with the last 12 indicators and strategies you added, newest first. It opens there when the list has something in it, and Clear the list empties it.
- **Kraken trades in the journal.** The journal imports Kraken's Trades export (CSV), and the trades show on Kraken's charts.

- **Crypto in Markets.** Markets has a Crypto view next to Movers and Breadth. It shows the size of the whole crypto market, Bitcoin's and Ethereum's share of it, a fear and greed reading, and how many coins rose over 24 hours, 7 days and 30 days. Its tables list the biggest coins with their 7- and 30-day moves and distance from their all-time high, the day's gainers and losers, crypto sectors such as Layer 1, DeFi, memecoins and AI, and futures funding rates.
- **Companies and coins under news headlines.** On the News page, a market or crypto headline shows the companies and coins it names, such as NVDA or BTC, with today's move. Click one to open its page.
- **Sample holdings on the Portfolio page.** Before you import anything, Or look around with sample holdings fills the page with five holdings from your market and one from abroad, so you can see the totals, P&L and sector mix. Nothing is saved, and Close the sample empties the page again.
- **A Williams Vix Fix example indicator.** `docs/examples/williams-vix-fix.js` plots the Williams Vix Fix in its own pane with a Bollinger Band, and colours the spikes that reach the band. Copy it into your `custom/` folder to use it.
- **New custom indicator files wait for your OK.** A file added to your `custom/` folder from outside OpenWick no longer runs on its own: it waits under Indicators → My scripts, where you can read the code, turn it on or delete it. It's asked once per file, and files you save in the Script editor or already had are on.

### Changed

- **A neutral chart in the Dark and Light themes.** The chart area is plain charcoal in Dark and light grey in Light, without the navy tint, and the high and low labels on the price scale are grey. Indicators are gold by default, with grey for their second line, such as MACD's signal or RSI's average, and colours you picked yourself stay as they are.
- **A painting on the home page.** The forest photo is replaced by Hans Bollongier's Floral Still Life, a vase of striped tulips painted in 1639, two years after tulip mania, the first famous market bubble, burst. It glows out of the dark beside the headline in dark themes and hangs as a framed print in light ones, with a small caption. The home page also downloads far less: 55 to 190 kB instead of up to 2.4 MB.
- **Clearer dividers between chart panes.** RSI, MACD and other indicators in their own panes are now set apart from the price chart and from each other by a visible band, instead of a faint one-pixel line.
- **The market summary is on the first screen of the home page.** The picture and headline above it are a shorter band, so the summary shows without scrolling.
- **The top story on the News page no longer has an empty area** above its headline.
- **The empty Notes page explains notes once,** beside the list instead of in both columns.
- **Brokers in a neutral order.** The journal lists the brokers it reads alphabetically, with Any other broker last, and the Portfolio page's Zerodha steps are one item after the any-broker CSV.
- **The Screener's Custom technical rule row** opens with a chevron like the rest of the app, instead of the browser's own triangle.
- **A tidier top bar.** The page links sit next to the logo, with the current page in a soft pill. The search box is on the right with its Ctrl K shortcut shown, and the market, language, notes and theme buttons are grouped before Charts. In a narrow window a menu button lists every page, so they stay one click away.
- **Shorter index names in lists.** Watchlists and other lists show long index names in their short form, such as Dow Jones, Nasdaq and VIX, so they fit; the full name shows when you point at the row and on the details panel.
- **Indicators in their own pane are named in that pane.** RSI, MACD and other indicators under the chart show their name, values and a remove button at the top left of their pane, and no longer take up room in the list over the price chart.
- **OpenWick contacts only approved services.** Every outside service it uses is listed with what it's for in `lib/hosts.js`, and the app refuses any other address, including when a service redirects. Webhooks you set up for alerts still go wherever you point them.
- **The pages are locked to OpenWick's own server.** They can't load scripts from elsewhere or send data anywhere except the chart's live prices from Binance, and other sites can't embed them.
- **Desktop updates come only from OpenWick's GitHub releases.** An update offered from any other address is refused before it downloads.
- **The EMA ribbon squeeze example no longer comes installed.** New copies start with an empty `custom/` folder, and the example is in `docs/examples/` to copy there. Copies that already have it keep it.

### Fixed

- **Company revenue is back** on stock pages, in the screener and in the financials charts. Yahoo stopped filling the revenue figures it used to send, so OpenWick now reads them where Yahoo moved them, and figures downloaded without revenue are downloaded again.

## v0.5.1

### Added

- **Bybit spot trades in the journal.** The journal now imports Bybit's spot trade history export. The trades show on Bybit's own spot charts, such as `BYBIT:BTCUSDT`, which can now be opened like any other symbol, with a live spread for the strategy tester.
- **The Ulcer Index indicator,** under Volatility. It measures how deep and how long prices have fallen from their recent high. OpenWick now has 93 built-in indicators.
- **Rectangles that extend to the edge of the chart.** Two buttons on a rectangle's toolbar stretch it to the left or right edge, so a price zone stays in view as new bars arrive.
- **A colour for each Fibonacci level.** On the two Fibonacci tools, the colour panel now sets each level's colour, and style templates keep them.
- **The data source and delay under the symbol.** Settings → Status line → Data source and delay shows which provider a chart's price comes from, whether it is live, delayed or stale, and the provider's own quote time. It is off by default.
- **2026 NSE and BSE holidays.** Market status, the bar countdown and intraday bar times skip the 2026 closures and open for the Budget and Muhurat special sessions. When a closure lies ahead, the markets menu names the day the market reopens.
- **A Node.js example for the local API,** next to the Python and Rust ones in `docs/examples`.

### Changed

- **BSE symbols (`.BO` and the Sensex) are now shown as BSE** instead of NSE, with the same hours and holidays.

## v0.5.0

### Added

- **Ten interface languages.** OpenWick is now in English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Spanish, Portuguese (Brazil), German, French and Italian. It starts in your system's language when it's one of these. Change it with the new language button in the top bar, or in Settings on the chart page. The README is also translated into the nine other languages.
- **Favorite intervals.** Star any interval in the interval menu, custom ones such as 45m included, and it shows as a button in the chart's top bar, in the order you starred them.
- **Quick measure.** With the cursor, Shift + click on the chart and move the mouse to see the price change, the percent change, the number of bars and the time between the two points. Click again to fix the end; Esc or the next click clears it. Nothing is saved.
- **Themes and a colour panel.** Five new themes, Graphite, Ember, Moss, Paper and Chalk, join Light and Dark. Settings → Appearance changes each theme's colours with a live preview: accent, background, panels, text, chart background, grid, crosshair, line charts, and candle bodies and wicks. Reset to preset puts a theme's own colours back. The theme is saved on this computer and used on every page.
- **Style templates for drawings.** Save a drawing's colour, thickness, line style and Fibonacci levels under a name, apply it to another drawing made with the same tool, make it the default for new drawings, or reset a drawing to the standard look. The Fibonacci tools also take your own levels.
- **Favorite drawing tools.** Star any tool in the left toolbar's menus to put it on a small bar over the charts. Drag the bar by its handle to where you want it; it keeps its place.
- **Remove drawings with the middle mouse button.** Middle-click a drawing to remove it, or hold the middle button and sweep across several. Locked drawings stay, and one Undo brings back everything a sweep removed.
- **A magnet for drawings.** A button on the left toolbar sets it to off, weak or strong. Weak snaps a point to a candle's open, high, low or close when the pointer is close to it; strong always snaps. Holding Ctrl (Cmd on Mac) still snaps at full strength.
- **Exact points for drawings.** Double-click a drawing to type the date and price of each of its points. Dates follow the chart's time axis, and only the fields you change move.
- **Pre-market and after-hours bars on US stock charts.** Intraday charts of US stocks and funds now show pre-market (04:00 to 09:30 New York time) and after-hours (16:00 to 20:00) bars, with their history, lightly shaded. The Ext button next to the symbol turns them off for that chart. Daily and longer bars, indices and other markets keep the regular session. The countdown, indicators, alerts set on the chart and the strategy tester use the same bars. Prices outside the regular session can be thin and delayed, and when Yahoo isn't answering the chart falls back to the regular session.
- **A portable Windows app.** Each release now has a portable `.exe` next to the installer. It needs no install and runs from any folder or a USB drive, keeping its data in an `OpenWick-data` folder next to it instead of in AppData. It doesn't update itself: when a new version is out, it says so and links to the new portable file.
- **A link to OpenWick on GitHub** at the end of Settings → General, under the credits.
- **A network proxy setting.** Settings → Network offers Use system proxy (the default), Manual (an HTTP proxy as `host:port`, or a SOCKS5 proxy as `socks5://host:port`) and Off. It covers every request OpenWick makes to the internet: prices, news, the calendar, logos and the desktop app's update check. A change applies straight away, with no restart, and Test connection shows which data sources answer before you save. The `HTTPS_PROXY` environment variable still works, now on every supported Node version.

### Changed

- **The Windows installer's file name now ends in `-setup.exe`** (for example `OpenWick-0.5.0-win-x64-setup.exe`), and the portable app's in `-portable.exe`, so the two can't be mixed up.
- **US intraday bars of 2 hours and longer start at the 09:30 open,** like hourly bars and the countdown already did. They used to start on the UTC hour.
- **The first start follows the system's light or dark setting** instead of always opening dark. A light or dark choice made before this version is kept.

## v0.4.3

### Fixed

- **Trade markers no longer read backwards.** A long trade's Sell was always drawn above the candles, so a losing trade whose exit came a bar or two after the entry looked like it was bought low and sold high. An exit now sits on the side the price went: under the bars when it filled below the entry, over them when it filled above. This applies to the journal and to the journal markers on the main chart.
- **Fills close together no longer print over each other.** Adding to a position or scaling out a few bars apart used to stack two labels in one place; the first label now shows the total.
- **MAE and MFE lines appear straight away.** The first trade shown when the journal opened got its MAE and MFE lines only after you clicked another trade and came back.

### Changed

- The web demo opens on its best trade, a six-day winner, and has a Star on GitHub link in its top bar.

## v0.4.2

### Fixed

- **No more grey lines across intraday charts.** The dashed line at the start of each day and the shaded trading hours on crypto and forex charts made busy charts look jittery, and weren't from an indicator, so turning indicators off didn't remove them. Both are now off, for new and existing users. Settings → Scales and lines (Day separators) and Settings → Canvas (shaded hours) turn them back on.
- **Chart changes are kept even if you close straight away.** Adding or removing an indicator, or any other chart change, is saved a moment later; closing the app or the page within that moment could lose it. The change is now saved as the page closes, and the desktop app waits for it before quitting.
- **Exchange-prefixed tickers open the right market.** `TSE:7203` and `HKEX:700` failed to load, and `LSE:SHEL` or `XETR:SAP` showed the US listing instead of London or Frankfurt. They now open 7203.T, 0700.HK, SHEL.L and SAP.DE, and `NASDAQ:AAPL` or `NYSE:BRK.B` open the US stock.

## v0.4.1

### Fixed

- **The desktop app updates itself again.** Since v0.3.0, the update package left out the desktop app's own files, so installed apps downloaded each new version, refused it, and said nothing. The package now has them, and every release is installed once with the app's own updater before it's published, so a package the app would refuse can't go out again. Copies on v0.3.0 and v0.4.0 pick up this version by themselves.
- **No more silent misses.** If a new version can't be downloaded by itself, the app now says so and offers the installer. It also checks again every six hours while it stays open, not only when it starts.

## v0.4.0

### New

- **Trade journal** (`/journal`, in the top bar as Journal). Drop in your broker's file and see every trade you made, on its chart, with the numbers that tell you what's working.
  - **Import from nine brokers' files:** Zerodha's tradebook (equity and F&O, CSV or Excel), Interactive Brokers (Activity Statement CSV, or a Flex Query's Trades section), Binance and Coinbase trade history, Robinhood, Charles Schwab, Webull, Trading 212 and Groww, or any CSV with Date, Time, Symbol, Side, Quantity and Price (Fees, Currency and Exchange optional). Shares from all six markets and crypto. Futures and options from Zerodha count in the stats (they have no chart). Each import can be taken out again on its own (Settings).
  - **Indian charges:** Zerodha's tradebook has no charges in it, so the journal adds an estimate of brokerage, STT, exchange and SEBI fees, stamp duty, GST and the DP charge from the published rates (intraday, delivery, futures and options). It can be turned off; the page then says the figures are before charges. Buys and sells are matched into complete trades by themselves: flat to flat, with scaling in and out, shorts, and a fill that goes through zero closing one trade and opening the next. Importing the same file again adds nothing.
  - **Every trade on the chart:** entry and exit markers, lines at the entry, exit and stop, and how far price went against you (MAE) and in your favour (MFE) while you were in, in R or %. MAE and MFE come from the finest bars still kept for the trade's dates (5-minute for the last 60 days, hourly for two years, daily before that). The main chart shows your trades too (Settings → Events turns them off).
  - **Stats:** win rate, expectancy (average R a trade), average win and loss in R, profit factor, total R, max drawdown, net P&L (trades in other currencies converted at today's rates into one currency you can pick), and an equity curve in R or money. Broken down by setup, symbol, weekday, time of day (in each exchange's own hours), mistake and long/short, with the longest winning and losing streaks and how long winners and losers were held. Filter by period, symbol, setup or tag.
  - **Calendar:** daily P&L by month with weekly totals; click a day for its trades, a note and how the day went.
  - **R spread:** how many trades ended in each band of R, and what the total would be without your three best trades.
  - **MAE / MFE map:** every trade by how far it went against you and for you, with what that says about your stops and exits.
  - **R:** type a stop price on a trade to set its 1R; trades without one use a default stop distance (2% of the entry, changeable in the journal's Settings).
  - **One screen to review:** the trade list sits beside the picked trade (↑ and ↓ move through them), with the key numbers above and the performance views below.
  - **Review:** replay any trade bar by bar from before the entry (play, step, three speeds; the open P&L in R as it goes), or open it on the full chart with Replay already started at the entry. Tag the setup and mistakes ("Moved stop", "FOMO entry", "Early exit", your own), and add a note. A "Mistakes cost" card shows the R lost on tagged trades and your expectancy without them.
  - **Export** the trades with their R, MAE, MFE, tags and notes as a CSV.
  - The file is read in your browser; the trades are kept in `data/journal.json` on your computer.
- **Try the journal without installing anything:** the same page runs on the website with 30 sample trades on made-up prices (https://openwick.netlify.app/demo/). Your own file can be dropped in there too; it stays in your browser.

## v0.3.0

### New

- **Six countries.** A country picker in the top bar (the globe): India, USA, UK, Japan, Germany and Hong Kong. The home page, Markets, Screener, Heatmap, News and the calendar show the picked market, with crypto on every country's pages. It's guessed from your time zone and remembered; a link with `?country=US` opens that market.
  - **USA:** S&P 500 + Nasdaq-100 (518 stocks), the S&P 500, Nasdaq, Dow Jones, Russell 2000 and VIX, and the 11 sector funds.
  - **UK:** FTSE 350, with the FTSE 100, FTSE 250 and All-Share.
  - **Japan:** Nikkei 225, with TOPIX.
  - **Germany:** DAX and MDAX, with the SDAX and TecDAX.
  - **Hong Kong:** the Hang Seng Index, with Hang Seng TECH and HS China Enterprises.
- **Every country gets every page:** movers and breadth, the screener with company figures, the heatmap by sector, stock pages (financials, peers, index weights, news), market news from local English sources, and its economic calendar (Fed, Bank of England, Bank of Japan, ECB, China).
- **Charts follow each exchange:** trading hours, Tokyo's and Hong Kong's lunch breaks, the bar countdown, live refresh and session shading come from the symbol's own exchange. Prices show in the right currency (pence for London shares).
- **Portfolio for any country:** any CSV with Symbol, Quantity and Average price columns (`NASDAQ:AAPL`, `SHEL.L`, `7203.T`, `SAP.DE`, `0700.HK`), or typed in. Countries can be mixed; totals are converted at today's rates, and your sectors are compared with the country's main index.
- **Watchlist files** read and write other exchanges' tickers (`NASDAQ:AAPL`, `LSE:SHEL`, `TSE:7203`, `XETR:SAP`, `HKEX:700`).
- **Updates without the installer:** the desktop app (Windows, macOS and Linux) downloads only OpenWick's own files, about 7 MB instead of the whole installer, checks them against the release's checksum, and asks to restart (Restart now, Later or Skip this version). A version that fails to start is set aside automatically and the previous one is used; installing an older installer rolls back. Only a release that needs a newer desktop runtime asks for the installer.
- **First-run setup:** the first time OpenWick opens (desktop app or browser), it asks which markets you follow (India, USA, UK, Japan, Germany, Hong Kong and crypto; tick any) and which is home, with your time zone's market ticked already. Each market gets a starter watchlist: its main indices, its five biggest companies by market cap, its currency and gold; crypto gets the big coins. The first chart opens on the home market's main index. The choice is saved in the data folder, so the desktop app and a browser agree. Settings → General → Markets runs it again (adding lists, never replacing yours). People already using OpenWick never see it.
- **Market dot in the chart's top bar:** green while the chart's market is open, red while it's closed (crypto is always open; forex closes for the weekend). Hover for when it opens or closes; click for every market at a glance. The country menu's dots are red for closed markets too.

### How data is loaded

- The name lists for every country come with the app (about 150 KB in all), so search and switching are instant.
- A country's company figures and logos download in the background the first time you open it, and refresh weekly while you keep using it.
- A country not opened for 30 days has its figures and logos deleted; they come back the next time.
- Prices are never saved.

### Better

- **Search** finds stocks and indices from every country, and suggests the picked country's before you type.
- **Big numbers** read the way each country writes them: crore and lakh crore for India, millions and billions elsewhere.
- **Script editor, full screen:** write indicators and strategies in JavaScript with line numbers, highlighting, a console that names the line of an error, and a live preview on the active chart's bars (lines, markers, inputs to try, and a strategy's backtest). Start from six templates. Strategies written in code show in the Strategy tester under "Written in code". The Strategy tester itself has a full-screen button too.
- **More shortcuts:** Alt + a letter for 23 drawing tools (Alt+D pen, Alt+Y ray, Alt+P pitchfork, Alt+L long position…), Alt+A alert, / indicators, Ctrl+D clone, Ctrl+C and Ctrl+V copy a drawing to any chart, arrow keys to move a drawing, Alt+Shift+H hide all drawings, Alt+Shift+L lock them, Alt+Shift+S chart image. Press ? for the list.
- **Indicators on a higher timeframe:** Timeframe is now the first setting in every indicator's Inputs, with every common timeframe from 3 minutes to 1 month (only those above the chart's). The daily 200 EMA on a 15-minute chart matches the daily chart exactly, and history never peeks ahead.
- **Divergences on RSI and MACD:** Settings → Divergences: Regular, or Regular and hidden. Lines on the oscillator between the two pivots, arrows on the candles, and a signal output for alerts and the strategy tester.
- **VWAP bands:** one, two or three standard deviations around the VWAP (one by default), reset with each session.
- **Relative Volume (RVOL):** intraday, the session's volume so far against the usual volume by the same time of day; on daily bars, each bar against the average of the ones before. Bars from 2× are highlighted.
- **Auto Fib Retracement:** the last swing's Fibonacci levels (0 to 1, extensions optional), labelled on the price scale and redrawn as new swings form.
- **Auto Trendlines:** support and resistance through recent pivots, the newest unbroken ones running to the last bar, with "B" arrows where lines were broken and a break signal for alerts.
- **Company metrics on the chart for every country:** the 21 Fundamentals metrics (revenue, EPS, market cap, P/E…) now work for US, UK, Japanese, German and Hong Kong stocks too, in each company's own currency ($114B, £207B, ¥39.86T; crore for India). London prices in pence are handled.
- **Calendars for every country:** the USA, UK, Germany (euro area), Japan and Hong Kong (China) now list central-bank decisions from each bank's published schedule (Fed, Bank of England, ECB, Bank of Japan, China's Loan Prime Rate) and their index expiries, as well as the week's data, so they're never empty at a weekend. The chart's Calendar panel has all six countries.
- **No India default for the rest of the world:** a first visit picks the nearest of the six markets by time zone (the USA when none is near).
- **Fixes:** Breadth no longer says "NIFTY 500" for other countries; Japan's and other countries' news leave out Indian outlets and non-English headlines, and a failed news top-up is retried within a minute; a Hong Kong home tile with one price point no longer breaks its sparkline; US stock pages show volume as a whole number and market cap as $5.21T; the portfolio's quantities use the right digit grouping; the README no longer says "India first". Only one top-bar menu opens at a time (several could stay open together), and clicking Layouts again closes its menu. India's company figures and logos no longer download at start for people who don't follow India; like every other country, they come the first time an India page is opened. The chart's Financials view works for stocks in every country (it only knew India's). The exchange clock's tooltip names the right market. Pages, installers and examples no longer assume India.
- **Top bar always fits:** no more sideways scrolling. In a narrower window some labels become icons, then the least-used buttons move into a "More" (⋯) menu at the right end.
- **Price in the browser tab:** the tab shows the chart's symbol, last price and today's change (for example "RELIANCE 1,382.60 ▼ −0.97%"), updated live.
- **Shorter right-click menu:** at most 10 rows on the chart (alert, horizontal line or copy at the price, paste, indicators, hide or remove drawings, remove indicators, settings) and 8 on a drawing.
- **Script editor, redesigned:** one clean top bar (Scripts menu, name, Run, Save, Add to chart), the code on the left and the preview on the right, each in its own box so nothing overlaps; errors show under the code with a "Go to line" button; the preview can be resized or hidden, and moves under the code in a narrow window.
- **Fold the indicator list:** a small arrow under the symbol name hides the indicator names on the chart (it then shows how many there are) and brings them back.
- **Smoother pen:** freehand strokes keep every mouse sample at its exact position (they used to step from candle to candle) and are drawn as smooth curves.
- **Countdown on/off:** a clock button in the corner below the price scale shows or hides the countdown to the bar's close on every chart (also in Settings → Scales).

## v0.2.0

### New

- **Markets page** (`/markets`, Markets in the top bar), with two parts:
  - **Movers:** the full lists behind the home page's panels. Shows today's gainers and losers among the NIFTY 500 or within any of 34 indices (NIFTY 50, NIFTY BANK, NIFTY IT and others). Also lists every sector, broad-market and strategy index sorted by today's move, and for crypto the biggest coins, gainers and losers. Every column sorts.
  - **Breadth:** market breadth for any index: stocks up and down, 52-week highs and lows, the share above their 50- and 200-day averages, and sectors. Includes one table comparing every index.
- **Notes**, beside the chart and on their own page (`/notes`, the notes icon in the top bar):
  - Four kinds: trade ideas (entry, stop and target, with risk, reward and R:R worked out), investment theses (fair value and upside), journal entries and plain notes.
  - A note linked to a symbol shows how far the price has moved since you wrote it.
  - Pin, tag, search, filter and download notes as Markdown.
  - Notes are saved as you type, on your computer.
- **Your watchlist on the home page**, as a compact list with live prices that folds after nine symbols.

### Better

- **Live stock charts:** while NSE is open, Indian stock and index charts refresh every 2.5 seconds, and the current candle is built from minute data.
- **Top bar:** the chart button is now called Charts, Movers and Breadth share one Markets link, and Notes is an icon beside light/dark.
- **Dialogs:** confirmations, names and messages open in the app's own dialog instead of the browser's "localhost says" boxes. Deletes get a red button.
- **Dropdowns:** select boxes and the app's menus now share one design in both themes. Long choices end in "…".
- **Tables:** the Markets and Breadth tables fit the window, shortening long names and hiding the least important columns on smaller screens.
- **Watchlist panel:** the chart's side panel is labelled Watchlist, with the list name beside it.

### Fixed

- **Candles:** 5-minute and other intraday candles could show as thin lines that jumped forward during market hours until the page was reloaded.
- **Holidays:** charts no longer refresh at the fast market-hours rate on NSE holidays.

## v0.1.0

The first release.

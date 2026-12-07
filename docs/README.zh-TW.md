<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick 標誌" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>專業的股票與加密貨幣圖表。免費，在你自己的電腦上執行。</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="最新版本" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows、macOS 和 Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT 授權" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>下載</b></a> ·
  <a href="https://openwick.netlify.app/demo/">在瀏覽器中試用交易日誌</a> ·
  <a href="https://openwick.netlify.app">網站</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <b>繁體中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> 本頁譯自英文版 README，內容可能略有滯後。如有出入，以英文版為準。

![OpenWick 使用示範：四個市場的同步圖表、帶指標的圖表、市場熱力圖、選股器和交易日誌](screenshots/demo.gif)

OpenWick 是一款面向交易者和投資者的圖表軟體，支援**美國、英國、德國、日本、香港和印度**市場，以及加密貨幣。

- **免費。** 無需註冊帳戶，沒有訂閱，沒有廣告。
- **屬於你。** 它在你的電腦上執行。你的自選清單、畫線和交易記錄不會離開你的電腦。
- **開源。** 全部程式碼都在這裡，採用 MIT 授權。

## 下載

| 你的電腦 | 下載 |
|---|---|
| Windows 10 或 11 | [安裝程式 (.exe)](https://openwick.netlify.app/download) 或 [可攜版 (.exe)](https://openwick.netlify.app/download) |
| Mac（Apple 晶片或 Intel） | [磁碟映像 (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage 或 .deb](https://openwick.netlify.app/download) |

開啟檔案即可使用。無需管理員許可權，並且**會自動更新**：有新版本時，它會提示你重啟，你的圖表和設定都會保留。

**Windows 可攜版：**無需安裝。可以從任意資料夾或隨身碟執行，資料儲存在它旁邊的 `OpenWick-data` 資料夾中。它不會自動更新：有新版本時會提示你，並提供新檔案的下載連結。

**僅限首次：** 安裝程式暫未進行程式碼簽名，因此系統可能會詢問你是否信任它。

- **Windows：** 出現「Windows 已保護你的電腦」時，點選**更多資訊**，然後點選**仍要執行**。
- **Mac：** 提示「無法開啟」時，在「應用程式」資料夾中右鍵點選該應用程式，選擇**開啟**。
- **Linux：** 先讓 AppImage 可執行：`chmod +x OpenWick-*.AppImage`。

## 功能

**什麼都能畫。** 股票、指數、加密貨幣和外匯，任意週期。92 種指標且每張圖不限數量，25 種畫線工具，最多同時顯示 16 張圖表，還有 K 線回放用於練習。

**發現機會。** 帶現成方案的選股器、各市場的熱力圖、當日漲跌幅榜，以及每家公司的專屬頁面和財務資料。

**不錯過任何行情。** 可以針對價格、指標或你自己畫的趨勢線設定警示，以彈出視窗提示，或傳送到 Discord、Slack 或 Telegram。

**從交易中學習。** 匯入券商匯出的交易檔案，就能在圖表上看到每一筆交易。瞭解你的勝率、哪些策略有效，以及失誤讓你付出了多少代價。[在瀏覽器中試用 →](https://openwick.netlify.app/demo/)

![交易日誌](screenshots/journal.png)

**掌握動態。** 市場與加密貨幣新聞、經濟日曆，以及用於管理持股的投資組合頁面。

| | |
|---|---|
| ![選股器](screenshots/screener.png) | ![熱力圖](screenshots/heatmap.png) |
| **選股器：** 按估值、成長、股息或技術面篩選任意市場 | **熱力圖：** 一眼看清整個市場 |
| ![公司頁面](screenshots/symbol.png) | ![市場](screenshots/markets.png) |
| **公司頁面：** 價格、關鍵資料、財務報表和新聞 | **市場：** 當日漲幅榜、跌幅榜和產業 |

[檢視 OpenWick 的全部功能（英文）→](features.md)

## 你的資料屬於你

OpenWick 沒有帳戶，也沒有自己的伺服器。價格和新聞來自免費的公開資料來源：加密貨幣為即時行情；股票價格可能有延遲，部分交易所最多約 20 分鐘。你建立的所有內容都以普通檔案的形式儲存在你電腦上的一個資料夾中。OpenWick 不是券商，也從不下達真實訂單。

## 須知

- 警示僅在 OpenWick 開啟時執行。
- 暫不包含市場假日資訊，因此在假日當天市場會顯示為開盤。
- 暫無手機 App 和雲端同步。
- OpenWick 中的任何內容都不構成投資建議。

## 開發者

OpenWick 是一個小巧的 Node.js 應用程式，沒有任何依賴。用 `npm start` 從原始碼執行，用 JavaScript 編寫自己的指標，測試策略，或透過本機 API 用 Python 或 Rust 控制它。[閱讀開發者指南（英文）→](developers.md)

## 致謝

由 **Sourav Chakraborty** 及[貢獻者](../AUTHORS)開發。基於 Lewis Jackson 的 Quant Terminal（MIT）。圖表由 [Lightweight Charts](https://github.com/tradingview/lightweight-charts)（Apache 2.0）繪製。首頁照片作者為 Dietmar Rabich（CC BY-SA 4.0）。詳情見 [`NOTICE`](../NOTICE) 和 [`LICENSE`](../LICENSE)。

如果 OpenWick 對你有用，在 GitHub 上點個星能幫助更多人找到它。

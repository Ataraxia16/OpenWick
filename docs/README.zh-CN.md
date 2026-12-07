<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick 标志" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>专业的股票与加密货币图表。免费，运行在你自己的电脑上。</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="最新版本" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows、macOS 和 Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT 许可证" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>下载</b></a> ·
  <a href="https://openwick.netlify.app/demo/">在浏览器中试用交易日志</a> ·
  <a href="https://openwick.netlify.app">网站</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <b>简体中文</b> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> 本页译自英文版 README，内容可能略有滞后。如有出入，以英文版为准。

![OpenWick 使用演示：四个市场的同步图表、带指标的图表、市场热力图、选股器和交易日志](screenshots/demo.gif)

OpenWick 是一款面向交易者和投资者的图表软件，支持**美国、英国、德国、日本、香港和印度**市场，以及加密货币。

- **免费。** 无需注册账户，没有订阅，没有广告。
- **属于你。** 它运行在你的电脑上。你的自选列表、画线和交易记录不会离开你的电脑。
- **开源。** 全部代码都在这里，采用 MIT 许可证。

## 下载

| 你的电脑 | 下载 |
|---|---|
| Windows 10 或 11 | [安装程序 (.exe)](https://openwick.netlify.app/download) 或 [便携版 (.exe)](https://openwick.netlify.app/download) |
| Mac（Apple 芯片或 Intel） | [磁盘映像 (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage 或 .deb](https://openwick.netlify.app/download) |

打开文件即可使用。无需管理员权限，并且**会自动更新**：有新版本时，它会提示你重启，你的图表和设置都会保留。

**Windows 便携版：**无需安装。可以从任意文件夹或 U 盘运行，数据保存在它旁边的 `OpenWick-data` 文件夹中。它不会自动更新：有新版本时会提示你，并给出新文件的下载链接。

**仅限首次：** 安装程序暂未进行代码签名，因此系统可能会询问你是否信任它。

- **Windows：** 出现"Windows 已保护你的电脑"时，点击**更多信息**，然后点击**仍要运行**。
- **Mac：** 提示"无法打开"时，在"应用程序"文件夹中右键点击该应用，选择**打开**。
- **Linux：** 先让 AppImage 可执行：`chmod +x OpenWick-*.AppImage`。

## 功能

**什么都能画。** 股票、指数、加密货币和外汇，任意周期。92 种指标且每张图不限数量，25 种画线工具，最多同时显示 16 张图表，还有 K 线回放用于练习。

**发现机会。** 带现成方案的选股器、各市场的热力图、当日涨跌幅榜，以及每家公司的专属页面和财务数据。

**不错过任何行情。** 可以针对价格、指标或你自己画的趋势线设置提醒，以弹窗形式提示，或发送到 Discord、Slack 或 Telegram。

**从交易中学习。** 导入券商导出的交易文件，就能在图表上看到每一笔交易。了解你的胜率、哪些策略有效，以及失误让你付出了多少代价。[在浏览器中试用 →](https://openwick.netlify.app/demo/)

![交易日志](screenshots/journal.png)

**掌握动态。** 市场与加密货币新闻、经济日历，以及用于管理持仓的投资组合页面。

| | |
|---|---|
| ![选股器](screenshots/screener.png) | ![热力图](screenshots/heatmap.png) |
| **选股器：** 按估值、成长、股息或技术面筛选任意市场 | **热力图：** 一眼看清整个市场 |
| ![公司页面](screenshots/symbol.png) | ![市场](screenshots/markets.png) |
| **公司页面：** 价格、关键数据、财务报表和新闻 | **市场：** 当日涨幅榜、跌幅榜和板块 |

[查看 OpenWick 的全部功能（英文）→](features.md)

## 你的数据属于你

OpenWick 没有账户，也没有自己的服务器。价格和新闻来自免费的公开数据源：加密货币为实时行情；股票价格可能有延迟，部分交易所最多约 20 分钟。你创建的所有内容都以普通文件的形式保存在你电脑上的一个文件夹中。OpenWick 不是券商，也从不下达真实订单。

## 须知

- 提醒仅在 OpenWick 打开时运行。
- 暂不包含市场假日信息，因此在假日当天市场会显示为开盘。
- 暂无手机应用和云同步。
- OpenWick 中的任何内容都不构成投资建议。

## 开发者

OpenWick 是一个小巧的 Node.js 应用，没有任何依赖。用 `npm start` 从源码运行，用 JavaScript 编写自己的指标，测试策略，或通过本地 API 用 Python 或 Rust 控制它。[阅读开发者指南（英文）→](developers.md)

## 致谢

由 **Sourav Chakraborty** 及[贡献者](../AUTHORS)开发。基于 Lewis Jackson 的 Quant Terminal（MIT）。图表由 [Lightweight Charts](https://github.com/tradingview/lightweight-charts)（Apache 2.0）绘制。首页照片作者为 Dietmar Rabich（CC BY-SA 4.0）。详情见 [`NOTICE`](../NOTICE) 和 [`LICENSE`](../LICENSE)。

如果 OpenWick 对你有用，在 GitHub 上点个星能帮助更多人找到它。

<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick のロゴ" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>株式と暗号資産のための本格的なチャート。無料で、あなたのパソコン上で動きます。</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="最新バージョン" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows、macOS、Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT ライセンス" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>ダウンロード</b></a> ·
  <a href="https://openwick.netlify.app/demo/">トレード日誌をブラウザで試す</a> ·
  <a href="https://openwick.netlify.app">ウェブサイト</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <b>日本語</b> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> このページは英語版 README の翻訳です。更新が遅れることがあります。内容が異なる場合は英語版が正となります。

![OpenWick の使用例：4 つの市場の同期チャート、インジケーター付きのチャート、市場ヒートマップ、スクリーナー、トレード日誌](screenshots/demo.gif)

OpenWick はトレーダーと投資家のためのチャートアプリです。**米国、英国、ドイツ、日本、香港、インド**の市場と暗号資産に対応しています。

- **無料。** アカウント登録、サブスクリプション、広告は一切ありません。
- **あなたのもの。** アプリはあなたのパソコン上で動きます。ウォッチリスト、描画、取引記録が外部に送られることはありません。
- **オープン。** すべてのコードをここで公開しています（MIT ライセンス）。

## ダウンロード

| お使いのパソコン | ダウンロード |
|---|---|
| Windows 10 / 11 | [インストーラー (.exe)](https://openwick.netlify.app/download) または [ポータブル版 (.exe)](https://openwick.netlify.app/download) |
| Mac（Apple シリコンまたは Intel） | [ディスクイメージ (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage または .deb](https://openwick.netlify.app/download) |

ファイルを開くだけで使えます。管理者権限は不要で、**自動でアップデートされます**。新しいバージョンが出ると再起動を求められ、チャートや設定はすべてそのまま残ります。

**Windows ポータブル版：**インストール不要です。任意のフォルダーや USB メモリから起動でき、データは隣の `OpenWick-data` フォルダーに保存されます。自動アップデートはされません。新しいバージョンが出るとお知らせし、新しいファイルへのリンクを表示します。

**初回のみ：** インストーラーにはまだコード署名がないため、信頼するかどうかを確認される場合があります。

- **Windows：**「Windows によって PC が保護されました」と表示されたら、**詳細情報**をクリックし、**実行**をクリックします。
- **Mac：**「開けません」と表示されたら、「アプリケーション」フォルダでアプリを右クリックし、**開く**を選びます。
- **Linux：** まず AppImage に実行権限を付けます：`chmod +x OpenWick-*.AppImage`

## できること

**あらゆるものをチャートに。** 株式、指数、暗号資産、FX を好きな時間足で。92 種類のインジケーター（1 チャートあたりの上限なし）、25 種類の描画ツール、最大 16 チャートの同時表示、練習用のバーリプレイを備えています。

**チャンスを見つける。** すぐに使えるスクリーナー、各市場のヒートマップ、当日の値上がり・値下がり上位、財務情報付きの企業ページがあります。

**値動きを見逃さない。** 価格、インジケーター、自分で引いたトレンドラインにアラートを設定でき、ポップアップまたは Discord、Slack、Telegram へのメッセージで通知します。

**自分のトレードから学ぶ。** 証券会社の取引ファイルを読み込むと、すべてのトレードをチャート上で確認できます。勝率、うまくいく手法、ミスによる損失がわかります。[ブラウザで試す →](https://openwick.netlify.app/demo/)

![トレード日誌](screenshots/journal.png)

**最新情報を把握する。** 市場と暗号資産のニュース、経済カレンダー、保有銘柄を管理するポートフォリオページがあります。

| | |
|---|---|
| ![スクリーナー](screenshots/screener.png) | ![ヒートマップ](screenshots/heatmap.png) |
| **スクリーナー：** 割安度、成長性、配当、テクニカルで市場を絞り込み | **ヒートマップ：** 市場全体をひと目で把握 |
| ![企業ページ](screenshots/symbol.png) | ![マーケット](screenshots/markets.png) |
| **企業ページ：** 株価、主要指標、財務、ニュース | **マーケット：** 当日の値上がり・値下がり上位とセクター |

[OpenWick の全機能を見る（英語）→](features.md)

## データはあなたのもの

OpenWick のアカウントや OpenWick のサーバーはありません。価格とニュースは無料の公開データから取得します。暗号資産はリアルタイムですが、株価は遅延する場合があります（取引所によっては最大約 20 分）。作成したものはすべて、パソコン上のフォルダにプレーンなファイルとして保存されます。OpenWick は証券会社ではなく、実際の注文を出すことはありません。

## ご注意

- アラートは OpenWick を開いている間だけ動作します。
- 市場の休日情報にはまだ対応していないため、休日でも市場が開いていると表示されます。
- スマートフォンアプリやクラウド同期は、まだありません。
- OpenWick の内容は投資助言ではありません。

## 開発者の方へ

OpenWick は依存関係のない小さな Node.js アプリです。`npm start` でソースから実行し、JavaScript で独自のインジケーターを書き、戦略を検証し、ローカル API を通じて Python や Rust から操作できます。[開発者ガイドを読む（英語）→](developers.md)

## クレジット

**Sourav Chakraborty** と[コントリビューター](../AUTHORS)が開発しています。Lewis Jackson による Quant Terminal（MIT）をもとにしています。チャートの描画には [Lightweight Charts](https://github.com/tradingview/lightweight-charts)（Apache 2.0）を使用しています。ホームページの写真は Dietmar Rabich によるものです（CC BY-SA 4.0）。詳しくは [`NOTICE`](../NOTICE) と [`LICENSE`](../LICENSE) をご覧ください。

OpenWick が役に立ったら、GitHub でスターを付けていただけると、ほかの人にも見つけてもらいやすくなります。

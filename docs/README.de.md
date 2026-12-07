<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick-Logo" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Professionelle Charts für Aktien und Krypto. Kostenlos, auf deinem eigenen Computer.</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Neueste Version" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS und Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT-Lizenz" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Herunterladen</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Das Trading-Journal im Browser ausprobieren</a> ·
  <a href="https://openwick.netlify.app">Website</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <b>Deutsch</b> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> Diese Seite ist eine Übersetzung der englischen README und kann ihr etwas hinterherhinken. Bei Abweichungen gilt die englische Fassung.

![OpenWick im Einsatz: vier Märkte in synchronisierten Charts, ein Chart mit Indikatoren, eine Markt-Heatmap, der Screener und das Trading-Journal](screenshots/demo.gif)

OpenWick ist eine Chart-App für Trader und Anleger. Sie deckt **die USA, Großbritannien, Deutschland, Japan, Hongkong und Indien** ab, dazu Krypto.

- **Kostenlos.** Kein Konto, kein Abo, keine Werbung.
- **Deins.** Sie läuft auf deinem Computer. Deine Watchlists, Zeichnungen und Trades verlassen ihn nie.
- **Offen.** Der gesamte Code ist hier, unter der MIT-Lizenz.

## Download

| Dein Computer | Download |
|---|---|
| Windows 10 oder 11 | [Installer (.exe)](https://openwick.netlify.app/download) oder [portable App (.exe)](https://openwick.netlify.app/download) |
| Mac (Apple-Chip oder Intel) | [Disk-Image (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage oder .deb](https://openwick.netlify.app/download) |

Datei öffnen, fertig. Es braucht keine Administratorrechte, und es **aktualisiert sich selbst**: Wenn eine neue Version erscheint, fragt es nach einem Neustart und behält alle deine Charts und Einstellungen.

**Portable App für Windows:** keine Installation. Starte sie aus einem beliebigen Ordner oder von einem USB-Stick; ihre Daten liegen in einem Ordner `OpenWick-data` daneben. Sie aktualisiert sich nicht selbst: Wenn eine neue Version erscheint, sagt sie Bescheid und verlinkt die neue Datei.

**Nur beim ersten Mal:** Die Installer sind noch nicht code-signiert, daher fragt dein System eventuell, ob du ihnen vertraust.

- **Windows:** „Der Computer wurde durch Windows geschützt“. Klicke auf **Weitere Informationen** und dann auf **Trotzdem ausführen**.
- **Mac:** „kann nicht geöffnet werden“. Klicke im Ordner Programme mit rechts auf die App und wähle **Öffnen**.
- **Linux:** Mach das AppImage zuerst ausführbar: `chmod +x OpenWick-*.AppImage`.

## Was du damit machen kannst

**Alles charten.** Aktien, Indizes, Krypto und Devisen, in jedem Zeitrahmen. 92 Indikatoren ohne Limit pro Chart, 25 Zeichenwerkzeuge, bis zu 16 Charts gleichzeitig und Kerzen-Replay zum Üben.

**Chancen finden.** Ein Screener mit fertigen Screens, eine Heatmap für jeden Markt, die größten Bewegungen des Tages und eine Seite für jedes Unternehmen mit seinen Finanzdaten.

**Keine Bewegung verpassen.** Alarme auf Kurse, Indikatoren oder deine eigenen Trendlinien, als Pop-up oder als Nachricht an Discord, Slack oder Telegram.

**Aus deinen Trades lernen.** Lade die Trade-Datei deines Brokers und sieh jeden Trade in seinem Chart. Finde heraus, wie hoch deine Trefferquote ist, welche Setups funktionieren und was dich deine Fehler kosten. [Im Browser ausprobieren →](https://openwick.netlify.app/demo/)

![Das Trading-Journal](screenshots/journal.png)

**Auf dem Laufenden bleiben.** Markt- und Krypto-Nachrichten, Wirtschaftskalender und eine Portfolio-Seite für deine Bestände.

| | |
|---|---|
| ![Screener](screenshots/screener.png) | ![Heatmap](screenshots/heatmap.png) |
| **Screener:** jeden Markt nach Bewertung, Wachstum, Dividenden oder Technik filtern | **Heatmap:** einen ganzen Markt auf einen Blick |
| ![Unternehmensseite](screenshots/symbol.png) | ![Märkte](screenshots/markets.png) |
| **Unternehmensseiten:** Kurs, Kennzahlen, Finanzdaten und Nachrichten | **Märkte:** die Gewinner, Verlierer und Sektoren des Tages |

[Alles, was OpenWick kann (auf Englisch) →](features.md)

## Deine Daten gehören dir

Es gibt kein OpenWick-Konto und keinen OpenWick-Server. Kurse und Nachrichten kommen aus kostenlosen, öffentlichen Quellen: Krypto ist live; Aktienkurse können verzögert sein, an manchen Börsen um bis zu etwa 20 Minuten. Alles, was du erstellst, wird als normale Dateien in einem Ordner auf deinem Computer gespeichert. OpenWick ist kein Broker und sendet nie echte Orders.

## Gut zu wissen

- Alarme funktionieren nur, solange OpenWick geöffnet ist.
- Börsenfeiertage kennt es noch nicht, daher erscheint der Markt an einem Feiertag als geöffnet.
- Es gibt noch keine Handy-App und keine Cloud-Synchronisierung.
- Nichts in OpenWick ist eine Anlageberatung.

## Für Entwickler

OpenWick ist eine kleine Node.js-App ohne Abhängigkeiten. Starte sie aus dem Quellcode mit `npm start`, schreibe eigene Indikatoren in JavaScript, teste Strategien oder steuere sie über ihre lokale API aus Python oder Rust. [Den Entwicklerleitfaden lesen (auf Englisch) →](developers.md)

## Mitwirkende

Erstellt von **Sourav Chakraborty** und den [Mitwirkenden](../AUTHORS). Basiert auf Quant Terminal von Lewis Jackson (MIT). Die Charts werden mit [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0) gezeichnet. Das Foto der Startseite stammt von Dietmar Rabich (CC BY-SA 4.0). Details stehen in [`NOTICE`](../NOTICE) und [`LICENSE`](../LICENSE).

Wenn dir OpenWick nützlich ist, hilft ein Stern auf GitHub anderen, es zu finden.

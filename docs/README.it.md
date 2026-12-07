<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logo di OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Grafici professionali per azioni e cripto. Gratis, sul tuo computer.</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Ultima versione" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS e Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licenza MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Scarica</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Prova il diario di trading nel browser</a> ·
  <a href="https://openwick.netlify.app">Sito web</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <b>Italiano</b>
</p>

> Questa pagina è una traduzione del README in inglese e potrebbe essere un po' indietro. In caso di differenze vale la versione inglese.

![OpenWick in uso: quattro mercati in grafici sincronizzati, un grafico con i suoi indicatori, una heatmap del mercato, lo screener e il diario di trading](screenshots/demo.gif)

OpenWick è un'app di grafici per trader e investitori. Copre **Stati Uniti, Regno Unito, Germania, Giappone, Hong Kong e India**, oltre alle cripto.

- **Gratis.** Niente account, niente abbonamento, niente pubblicità.
- **Tuo.** Gira sul tuo computer. Le tue watchlist, i disegni e le operazioni non lo lasciano mai.
- **Aperto.** Tutto il codice è qui, con licenza MIT.

## Download

| Il tuo computer | Download |
|---|---|
| Windows 10 o 11 | [Programma di installazione (.exe)](https://openwick.netlify.app/download) o [app portatile (.exe)](https://openwick.netlify.app/download) |
| Mac (chip Apple o Intel) | [Immagine disco (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage o .deb](https://openwick.netlify.app/download) |

Apri il file ed è fatta. Non servono permessi di amministratore e **si aggiorna da solo**: quando esce una nuova versione ti chiede di riavviare e conserva tutti i tuoi grafici e le impostazioni.

**App portatile per Windows:** niente da installare. Avviala da qualsiasi cartella o da una chiavetta USB; tiene i suoi dati in una cartella `OpenWick-data` accanto a sé. Non si aggiorna da sola: quando esce una nuova versione te lo dice e mostra il link al nuovo file.

**Solo la prima volta:** i programmi di installazione non hanno ancora la firma del codice, quindi il sistema potrebbe chiederti se ti fidi.

- **Windows:** "PC protetto da Windows". Fai clic su **Ulteriori informazioni** e poi su **Esegui comunque**.
- **Mac:** "impossibile aprire". Fai clic destro sull'app nella cartella Applicazioni e scegli **Apri**.
- **Linux:** prima rendi eseguibile l'AppImage: `chmod +x OpenWick-*.AppImage`.

## Cosa puoi fare

**Metti in grafico qualsiasi cosa.** Azioni, indici, cripto e valute, su qualsiasi timeframe. 92 indicatori senza limite per grafico, 25 strumenti di disegno, fino a 16 grafici insieme e il replay delle barre per esercitarti.

**Trova opportunità.** Uno screener con filtri pronti, una heatmap per ogni mercato, i maggiori movimenti del giorno e una pagina per ogni azienda con i suoi dati finanziari.

**Non perdere nessun movimento.** Avvisi su prezzi, indicatori o le tue linee di tendenza, come pop-up o come messaggio su Discord, Slack o Telegram.

**Impara dalle tue operazioni.** Carica il file delle operazioni del tuo broker e vedi ogni operazione sul suo grafico. Scopri la tua percentuale di successo, quali setup funzionano e quanto ti costano gli errori. [Provalo nel browser →](https://openwick.netlify.app/demo/)

![Il diario di trading](screenshots/journal.png)

**Resta aggiornato.** Notizie sui mercati e sulle cripto, calendari economici e una pagina portafoglio per le tue posizioni.

| | |
|---|---|
| ![Screener](screenshots/screener.png) | ![Heatmap](screenshots/heatmap.png) |
| **Screener:** filtra qualsiasi mercato per valutazione, crescita, dividendi o analisi tecnica | **Heatmap:** un intero mercato a colpo d'occhio |
| ![Pagina di un'azienda](screenshots/symbol.png) | ![Mercati](screenshots/markets.png) |
| **Pagine aziendali:** prezzo, dati chiave, bilanci e notizie | **Mercati:** i rialzi, i ribassi e i settori del giorno |

[Tutto quello che fa OpenWick (in inglese) →](features.md)

## I tuoi dati sono tuoi

Non c'è un account OpenWick né un server OpenWick. Prezzi e notizie arrivano da fonti pubbliche e gratuite: le cripto sono in tempo reale; i prezzi delle azioni possono essere in ritardo, fino a circa 20 minuti su alcune borse. Tutto ciò che crei viene salvato come normali file in una cartella del tuo computer. OpenWick non è un broker e non invia mai ordini reali.

## Buono a sapersi

- Gli avvisi funzionano solo mentre OpenWick è aperto.
- Non conosce ancora le festività dei mercati, quindi in un giorno festivo il mercato appare aperto.
- Non c'è ancora un'app per il telefono né la sincronizzazione nel cloud.
- Niente in OpenWick è un consiglio d'investimento.

## Per gli sviluppatori

OpenWick è una piccola app Node.js senza dipendenze. Avviala dal codice sorgente con `npm start`, scrivi i tuoi indicatori in JavaScript, testa strategie o controllala da Python o Rust tramite la sua API locale. [Leggi la guida per sviluppatori (in inglese) →](developers.md)

## Riconoscimenti

Creato da **Sourav Chakraborty** e dai [contributori](../AUTHORS). Basato su Quant Terminal di Lewis Jackson (MIT). I grafici sono disegnati con [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). La foto della home è di Dietmar Rabich (CC BY-SA 4.0). I dettagli sono in [`NOTICE`](../NOTICE) e [`LICENSE`](../LICENSE).

Se OpenWick ti è utile, una stella su GitHub aiuta altre persone a trovarlo.

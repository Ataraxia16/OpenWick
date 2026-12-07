<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logo d'OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Des graphiques professionnels pour les actions et les cryptos. Gratuits, sur votre propre ordinateur.</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Dernière version" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS et Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licence MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Télécharger</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Essayer le journal de trading dans votre navigateur</a> ·
  <a href="https://openwick.netlify.app">Site web</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <b>Français</b> · <a href="README.it.md">Italiano</a>
</p>

> Cette page est une traduction du README anglais et peut avoir un peu de retard sur lui. En cas de différence, la version anglaise fait foi.

![OpenWick en action : quatre marchés dans des graphiques synchronisés, un graphique avec ses indicateurs, une carte de chaleur du marché, le screener et le journal de trading](screenshots/demo.gif)

OpenWick est une application de graphiques pour les traders et les investisseurs. Elle couvre **les États-Unis, le Royaume-Uni, l'Allemagne, le Japon, Hong Kong et l'Inde**, ainsi que les cryptos.

- **Gratuite.** Pas de compte, pas d'abonnement, pas de publicité.
- **À vous.** Elle tourne sur votre ordinateur. Vos listes de surveillance, dessins et transactions ne le quittent jamais.
- **Ouverte.** Tout le code est ici, sous licence MIT.

## Téléchargement

| Votre ordinateur | Téléchargement |
|---|---|
| Windows 10 ou 11 | [Installateur (.exe)](https://openwick.netlify.app/download) ou [application portable (.exe)](https://openwick.netlify.app/download) |
| Mac (puce Apple ou Intel) | [Image disque (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage ou .deb](https://openwick.netlify.app/download) |

Ouvrez le fichier, c'est tout. Aucun droit d'administrateur n'est nécessaire, et elle **se met à jour toute seule** : quand une nouvelle version sort, elle vous propose de redémarrer et conserve tous vos graphiques et réglages.

**Application portable pour Windows :** rien à installer. Lancez-la depuis n'importe quel dossier ou une clé USB ; elle garde ses données dans un dossier `OpenWick-data` à côté d'elle. Elle ne se met pas à jour toute seule : quand une nouvelle version sort, elle vous prévient et donne le lien du nouveau fichier.

**La première fois seulement :** les installateurs ne sont pas encore signés, votre système peut donc vous demander si vous leur faites confiance.

- **Windows :** « Windows a protégé votre ordinateur ». Cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**.
- **Mac :** « impossible d'ouvrir ». Faites un clic droit sur l'app dans Applications et choisissez **Ouvrir**.
- **Linux :** rendez d'abord l'AppImage exécutable : `chmod +x OpenWick-*.AppImage`.

## Ce que vous pouvez faire

**Tout mettre en graphique.** Actions, indices, cryptos et devises, sur n'importe quelle unité de temps. 92 indicateurs sans limite par graphique, 25 outils de dessin, jusqu'à 16 graphiques à la fois et le replay des barres pour s'entraîner.

**Trouver des opportunités.** Un screener avec des filtres prêts à l'emploi, une carte de chaleur pour chaque marché, les plus fortes variations du jour et une page pour chaque entreprise avec ses données financières.

**Ne manquer aucun mouvement.** Des alertes sur les prix, les indicateurs ou vos propres lignes de tendance, en fenêtre surgissante ou en message vers Discord, Slack ou Telegram.

**Apprendre de vos transactions.** Chargez le fichier de transactions de votre courtier et voyez chaque transaction sur son graphique. Découvrez votre taux de réussite, les configurations qui marchent et ce que vous coûtent vos erreurs. [Essayer dans votre navigateur →](https://openwick.netlify.app/demo/)

![Le journal de trading](screenshots/journal.png)

**Rester informé.** Actualités des marchés et des cryptos, calendriers économiques et une page de portefeuille pour vos positions.

| | |
|---|---|
| ![Screener](screenshots/screener.png) | ![Carte de chaleur](screenshots/heatmap.png) |
| **Screener :** filtrez n'importe quel marché par valorisation, croissance, dividendes ou analyse technique | **Carte de chaleur :** tout un marché d'un coup d'œil |
| ![Page d'une entreprise](screenshots/symbol.png) | ![Marchés](screenshots/markets.png) |
| **Pages d'entreprise :** cours, chiffres clés, finances et actualités | **Marchés :** les hausses, les baisses et les secteurs du jour |

[Tout ce que fait OpenWick (en anglais) →](features.md)

## Vos données vous appartiennent

Il n'y a ni compte OpenWick ni serveur OpenWick. Les prix et les actualités viennent de sources publiques et gratuites : les cryptos sont en temps réel ; les cours des actions peuvent être différés, jusqu'à environ 20 minutes sur certaines places. Tout ce que vous créez est enregistré sous forme de fichiers ordinaires dans un dossier de votre ordinateur. OpenWick n'est pas un courtier et n'envoie jamais d'ordres réels.

## Bon à savoir

- Les alertes ne fonctionnent que lorsque OpenWick est ouvert.
- Il ne connaît pas encore les jours fériés des marchés, donc un jour férié le marché apparaît comme ouvert.
- Il n'y a pas encore d'application mobile ni de synchronisation dans le cloud.
- Rien dans OpenWick ne constitue un conseil en investissement.

## Pour les développeurs

OpenWick est une petite application Node.js sans dépendances. Lancez-la depuis le code source avec `npm start`, écrivez vos propres indicateurs en JavaScript, testez des stratégies ou pilotez-la depuis Python ou Rust via son API locale. [Lire le guide du développeur (en anglais) →](developers.md)

## Crédits

Créé par **Sourav Chakraborty** et les [contributeurs](../AUTHORS). Basé sur Quant Terminal de Lewis Jackson (MIT). Les graphiques sont dessinés avec [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). La photo de la page d'accueil est de Dietmar Rabich (CC BY-SA 4.0). Les détails figurent dans [`NOTICE`](../NOTICE) et [`LICENSE`](../LICENSE).

Si OpenWick vous est utile, une étoile sur GitHub aide d'autres personnes à le trouver.

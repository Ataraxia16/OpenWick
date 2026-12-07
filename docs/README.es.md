<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logotipo de OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Gráficos profesionales para acciones y criptomonedas. Gratis, en tu propia computadora.</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Última versión" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS y Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licencia MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Descargar</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Prueba el diario de operaciones en tu navegador</a> ·
  <a href="https://openwick.netlify.app">Sitio web</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <b>Español</b> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> Esta página es una traducción del README en inglés y puede ir un poco por detrás. Si hay diferencias, vale la versión en inglés.

![OpenWick en uso: cuatro mercados en gráficos sincronizados, un gráfico con sus indicadores, un mapa de calor del mercado, el screener y el diario de operaciones](screenshots/demo.gif)

OpenWick es una aplicación de gráficos para traders e inversores. Funciona para **EE. UU., Reino Unido, Alemania, Japón, Hong Kong e India**, además de criptomonedas.

- **Gratis.** Sin cuenta, sin suscripción, sin anuncios.
- **Tuyo.** Se ejecuta en tu computadora. Tus listas de seguimiento, dibujos y operaciones nunca salen de ella.
- **Abierto.** Todo el código está aquí, con licencia MIT.

## Descarga

| Tu computadora | Descarga |
|---|---|
| Windows 10 u 11 | [Instalador (.exe)](https://openwick.netlify.app/download) o [app portátil (.exe)](https://openwick.netlify.app/download) |
| Mac (chip de Apple o Intel) | [Imagen de disco (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage o .deb](https://openwick.netlify.app/download) |

Abre el archivo y listo. No necesita permisos de administrador y **se actualiza solo**: cuando sale una versión nueva, te pide reiniciar y conserva todos tus gráficos y ajustes.

**App portátil para Windows:** no hay que instalar nada. Ejecútala desde cualquier carpeta o una memoria USB; guarda sus datos en una carpeta `OpenWick-data` a su lado. No se actualiza sola: cuando sale una versión nueva, te avisa y enlaza el archivo nuevo.

**Solo la primera vez:** los instaladores todavía no tienen firma de código, así que tu sistema puede preguntarte si confías en ellos.

- **Windows:** "Windows protegió su PC". Haz clic en **Más información** y luego en **Ejecutar de todas formas**.
- **Mac:** "no se puede abrir". Haz clic derecho en la app dentro de Aplicaciones y elige **Abrir**.
- **Linux:** primero haz ejecutable el AppImage: `chmod +x OpenWick-*.AppImage`.

## Qué puedes hacer

**Grafica lo que quieras.** Acciones, índices, criptomonedas y divisas, en cualquier temporalidad. 92 indicadores sin límite por gráfico, 25 herramientas de dibujo, hasta 16 gráficos a la vez y repetición de barras para practicar.

**Encuentra oportunidades.** Un screener con filtros listos para usar, un mapa de calor de cada mercado, los mayores movimientos del día y una página para cada empresa con sus datos financieros.

**No te pierdas ningún movimiento.** Alertas de precio, de indicadores o de tus propias líneas de tendencia, como aviso en pantalla o como mensaje a Discord, Slack o Telegram.

**Aprende de tus operaciones.** Carga el archivo de operaciones de tu bróker y ve cada operación en su gráfico. Descubre tu tasa de acierto, qué setups funcionan y cuánto te cuestan tus errores. [Pruébalo en tu navegador →](https://openwick.netlify.app/demo/)

![El diario de operaciones](screenshots/journal.png)

**Mantente informado.** Noticias de mercados y criptomonedas, calendarios económicos y una página de cartera para tus posiciones.

| | |
|---|---|
| ![Screener](screenshots/screener.png) | ![Mapa de calor](screenshots/heatmap.png) |
| **Screener:** filtra cualquier mercado por valor, crecimiento, dividendos o análisis técnico | **Mapa de calor:** todo un mercado de un vistazo |
| ![Página de una empresa](screenshots/symbol.png) | ![Mercados](screenshots/markets.png) |
| **Páginas de empresas:** precio, datos clave, finanzas y noticias | **Mercados:** los que más suben, los que más bajan y los sectores del día |

[Todo lo que hace OpenWick (en inglés) →](features.md)

## Tus datos son tuyos

No hay cuenta de OpenWick ni servidor de OpenWick. Los precios y las noticias vienen de fuentes públicas y gratuitas: las criptomonedas van en tiempo real; los precios de las acciones pueden tener retraso, de hasta unos 20 minutos en algunas bolsas. Todo lo que creas se guarda como archivos normales en una carpeta de tu computadora. OpenWick no es un bróker y nunca envía órdenes reales.

## Conviene saber

- Las alertas solo funcionan mientras OpenWick está abierto.
- Todavía no conoce los festivos de los mercados, así que en un festivo el mercado aparece como abierto.
- Aún no hay app para el teléfono ni sincronización en la nube.
- Nada en OpenWick es asesoramiento de inversión.

## Para desarrolladores

OpenWick es una pequeña aplicación de Node.js sin dependencias. Ejecútala desde el código con `npm start`, escribe tus propios indicadores en JavaScript, prueba estrategias o contrólala desde Python o Rust a través de su API local. [Lee la guía para desarrolladores (en inglés) →](developers.md)

## Créditos

Creado por **Sourav Chakraborty** y los [colaboradores](../AUTHORS). Basado en Quant Terminal de Lewis Jackson (MIT). Los gráficos se dibujan con [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). La foto de la página de inicio es de Dietmar Rabich (CC BY-SA 4.0). Los detalles están en [`NOTICE`](../NOTICE) y [`LICENSE`](../LICENSE).

Si OpenWick te resulta útil, una estrella en GitHub ayuda a que otras personas lo encuentren.

<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logotipo do OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Gráficos profissionais para ações e criptomoedas. Grátis, no seu próprio computador.</b>
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Versão mais recente" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS e Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licença MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Baixar</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Experimente o diário de operações no navegador</a> ·
  <a href="https://openwick.netlify.app">Site</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <b>Português</b> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> Esta página é uma tradução do README em inglês e pode estar um pouco desatualizada. Em caso de diferença, vale a versão em inglês.

![OpenWick em uso: quatro mercados em gráficos sincronizados, um gráfico com seus indicadores, um mapa de calor do mercado, o screener e o diário de operações](screenshots/demo.gif)

OpenWick é um aplicativo de gráficos para traders e investidores. Funciona para **EUA, Reino Unido, Alemanha, Japão, Hong Kong e Índia**, além de criptomoedas.

- **Grátis.** Sem conta, sem assinatura, sem anúncios.
- **Seu.** Ele roda no seu computador. Suas listas de acompanhamento, desenhos e operações nunca saem dele.
- **Aberto.** Todo o código está aqui, sob a licença MIT.

## Download

| Seu computador | Baixar |
|---|---|
| Windows 10 ou 11 | [Instalador (.exe)](https://openwick.netlify.app/download) ou [app portátil (.exe)](https://openwick.netlify.app/download) |
| Mac (chip Apple ou Intel) | [Imagem de disco (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage ou .deb](https://openwick.netlify.app/download) |

Abra o arquivo e pronto. Não precisa de permissão de administrador e **se atualiza sozinho**: quando sai uma versão nova, ele pede para reiniciar e mantém todos os seus gráficos e configurações.

**App portátil para Windows:** nada para instalar. Rode de qualquer pasta ou de um pendrive; ele guarda os dados numa pasta `OpenWick-data` ao lado dele. Ele não se atualiza sozinho: quando sai uma versão nova, ele avisa e mostra o link do arquivo novo.

**Só na primeira vez:** os instaladores ainda não têm assinatura de código, então o seu computador pode perguntar se você confia neles.

- **Windows:** "O Windows protegeu o computador". Clique em **Mais informações** e depois em **Executar assim mesmo**.
- **Mac:** "não pode ser aberto". Clique com o botão direito no app em Aplicativos e escolha **Abrir**.
- **Linux:** primeiro torne o AppImage executável: `chmod +x OpenWick-*.AppImage`.

## O que você pode fazer

**Faça o gráfico de qualquer coisa.** Ações, índices, criptomoedas e câmbio, em qualquer tempo gráfico. 92 indicadores sem limite por gráfico, 25 ferramentas de desenho, até 16 gráficos ao mesmo tempo e replay de barras para praticar.

**Encontre oportunidades.** Um screener com filtros prontos, um mapa de calor de cada mercado, as maiores altas e baixas do dia e uma página para cada empresa com seus dados financeiros.

**Não perca nenhum movimento.** Alertas de preço, de indicadores ou das suas próprias linhas de tendência, como aviso na tela ou como mensagem no Discord, Slack ou Telegram.

**Aprenda com suas operações.** Carregue o arquivo de operações da sua corretora e veja cada operação no gráfico. Descubra sua taxa de acerto, quais setups funcionam e quanto seus erros custam. [Experimente no navegador →](https://openwick.netlify.app/demo/)

![O diário de operações](screenshots/journal.png)

**Fique bem informado.** Notícias do mercado e de criptomoedas, calendários econômicos e uma página de carteira para os seus ativos.

| | |
|---|---|
| ![Screener](screenshots/screener.png) | ![Mapa de calor](screenshots/heatmap.png) |
| **Screener:** filtre qualquer mercado por valor, crescimento, dividendos ou análise técnica | **Mapa de calor:** um mercado inteiro de relance |
| ![Página de uma empresa](screenshots/symbol.png) | ![Mercados](screenshots/markets.png) |
| **Páginas de empresas:** preço, dados principais, finanças e notícias | **Mercados:** maiores altas, maiores baixas e setores do dia |

[Tudo o que o OpenWick faz (em inglês) →](features.md)

## Seus dados são seus

Não existe conta do OpenWick nem servidor do OpenWick. Preços e notícias vêm de fontes públicas e gratuitas: criptomoedas são em tempo real; preços de ações podem ter atraso, de até cerca de 20 minutos em algumas bolsas. Tudo o que você cria fica salvo como arquivos comuns numa pasta do seu computador. O OpenWick não é uma corretora e nunca envia ordens reais.

## Bom saber

- Os alertas só funcionam enquanto o OpenWick está aberto.
- Os feriados dos mercados ainda não são conhecidos, então num feriado o mercado aparece como aberto.
- Ainda não há app para celular nem sincronização na nuvem.
- Nada no OpenWick é recomendação de investimento.

## Para desenvolvedores

O OpenWick é um pequeno aplicativo Node.js sem dependências. Rode-o a partir do código com `npm start`, escreva seus próprios indicadores em JavaScript, teste estratégias ou controle-o pelo Python ou Rust através da sua API local. [Leia o guia para desenvolvedores (em inglês) →](developers.md)

## Créditos

Feito por **Sourav Chakraborty** e pelos [colaboradores](../AUTHORS). Baseado no Quant Terminal, de Lewis Jackson (MIT). Os gráficos são desenhados com [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). A foto da página inicial é de Dietmar Rabich (CC BY-SA 4.0). Os detalhes estão em [`NOTICE`](../NOTICE) e [`LICENSE`](../LICENSE).

Se o OpenWick é útil para você, uma estrela no GitHub ajuda outras pessoas a encontrá-lo.

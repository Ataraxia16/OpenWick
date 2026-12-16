import { EXCHANGES } from "../lib/markets.js";
import { homeExchange, home, HOME, starterWatchlist, starterLists, countryCode, PICKS, placeName } from "./country.js";
import { marketStatus, exchangeStatus, forexOpen, tzText } from "./market-status.js";
import { firstRun, openSetup } from "./first-run.js";
import { api, download, esc, fmtPrice, ticker, exchange, TAB_ID } from "./api.js";
import { ChartPane, CHART_TYPES, newUid } from "./chart.js";
import { TOOLS, TOOL_BY_ID, TOOL_GROUPS, MAGNET_MODES, cleanLevelColors } from "./drawings.js";
import { defaultFor } from "./draw-styles.js";
import { favList, toggleFav, placeBar, favTfList } from "./fav-tools.js";
import { pointFields, timeMode, timeToInput, priceToInput, applyInputs } from "./point-edit.js";
import { isIntraday } from "../lib/series.js";
import { adoptOld, onThemeChange, toggleTheme, loadChoice, saveChoice, applyChoice, currentPreset, pick, setEdit, resetEdits, paletteOf, solid, PRESETS, PRESET_BY_ID, TOKEN_GROUPS } from "./theme.js";
import {
  INDICATORS,
  BY_ID,
  registerIndicator,
  compute,
} from "../lib/indicators.js";
import { parseTf, toCsv } from "../lib/series.js";
import { initPanels } from "./panels.js";
import { History, chartSnapshot, UI_ONLY_SETTINGS } from "./history.js";
import { UNNAMED, cleanName, layoutEntry, describeLayout } from "./layouts.js";
import { parseIntervalInput, shortcutSections } from "./keys.js";
import { FUND_INDICATORS } from "../lib/fund-metrics.js";
import { openIndicatorPicker as openPicker } from "./ind-picker.js";
import { openSymbolSearch } from "./sym-search.js";
import { initPickMenus, syncPickMenus } from "./pick-menus.js";
import { ask, askText } from "./dialog.js";
import { loc, locx, LANGS, savedLang, setLang } from "./i18n.js";
import "./selects.js";
import { initTopbarFit } from "./topbar-fit.js";

// Drawing tool shortcuts, as in other charting apps. Alt+R stays "reset chart view".
// Alt + a letter picks a drawing tool. (Alt+R resets the view and Alt+A adds an alert.)
const DRAW_KEYS = {
  KeyT: "trend", KeyY: "ray", KeyE: "extended", KeyH: "hline", KeyJ: "hray", KeyV: "vline", KeyK: "crossline", KeyI: "arrow",
  KeyC: "channel", KeyF: "fib", KeyG: "fibext", KeyP: "pitchfork",
  KeyB: "rect", KeyO: "ellipse", KeyN: "triangle", KeyD: "brush",
  KeyM: "measure", KeyQ: "pricerange", KeyZ: "daterange", KeyL: "long", KeyS: "short",
  KeyX: "text", KeyU: "arrowup", KeyW: "arrowdown",
};
const DRAW_KEYS_BY_TOOL = Object.fromEntries(Object.entries(DRAW_KEYS).map(([k, t]) => [t, k.slice(3)]));

const $ = (s, el = document) => el.querySelector(s);
const TF_QUICK = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1D", "1W", "1M"];
const TF_NAMES = {
  s: [locx("{n} second"), locx("{n} seconds")], m: [locx("{n} minute"), locx("{n} minutes")], h: [locx("{n} hour"), locx("{n} hours")],
  D: [locx("{n} day"), locx("{n} days")], W: [locx("{n} week"), locx("{n} weeks")], M: [locx("{n} month"), locx("{n} months")],
};
const tfName = (t) => {
  const m = /^(\d+)([smhDWM])$/.exec(t);
  return m ? loc(TF_NAMES[m[2]][m[1] === "1" ? 0 : 1], { n: m[1] }) : t;
};
// The interval button shows D, W, M for one day, week, month, like most charting tools.
const tfShort = (t) => ({ "1D": "D", "1W": "W", "1M": "M" })[t] || t;
// One way of writing each interval, for starring (60m and 1h are the same).
const normTf = (t) => parseIntervalInput(t) || t;
// Range buttons under the chart: [label, interval to switch to, how far back in seconds]
const RANGES = [
  ["1D", "1m", 86400],
  ["5D", "5m", 5 * 86400],
  ["1M", "30m", 31 * 86400],
  ["3M", "1h", 92 * 86400],
  ["6M", "2h", 183 * 86400],
  ["YTD", "1D", "ytd"],
  ["1Y", "1D", 366 * 86400],
  ["5Y", "1W", 5 * 366 * 86400],
  ["All", "1M", "all"],
];
const LAYOUTS = { 1: 1, "2v": 2, "2h": 2, 3: 3, 4: 4, 6: 6, 8: 8, 16: 16 };
// A first run's watchlist, for the country picked in the top bar (guessed from the time zone on a
// first visit): its indices, its five biggest stocks, crypto, its currency and gold (country.js).
const DEFAULT_WATCHLISTS = () => ({ Main: starterWatchlist() });

// Timeframes an indicator can be worked out on (Inputs → Timeframe), and the ones it can't.
const MTF_CHOICES = ["3m", "5m", "15m", "30m", "45m", "1h", "2h", "3h", "4h", "1D", "1W", "1M"];
const NO_MTF = new Set(["vpvr", "svp", "volume"]);

// The Volume every chart starts with; its moving average is there but hidden (Style tab turns it on).
const volumeIndicator = () => ({ uid: newUid(), id: "volume", params: {}, style: { off: { ma: true } } });

// What each data source is for, as Settings → Network → Test connection lists them (lib/providers.js PROBES).
locx("Crypto prices"); locx("Crypto prices (fallback)"); locx("Crypto and forex prices (fallback)"); locx("Crypto futures (fallback)");
locx("Stock, index and forex prices"); locx("US stock prices and earnings dates"); locx("Coin rankings"); locx("Economic calendar");
locx("News headlines"); locx("Company logos"); locx("Update check"); locx("Your own API key");

// A horseshoe magnet; the weak one has open tips, the strong one filled tips, and off is crossed out.
const MAGNET_ICON = '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/>';
const magnetIcon = (mode) =>
  MAGNET_ICON +
  (mode === "strong" ? '<path d="M6 4h4v3H6zM14 4h4v3h-4z" fill="currentColor"/>' : '<path d="M6 7h4M14 7h4"/>') +
  (mode === "off" ? '<path d="M3.5 3.5l17 17"/>' : "");

class App {
  constructor() {
    this.panes = [];
    this.active = null;
    this.tool = "cursor";
    this.prices = {};
    this.priceListeners = new Set();
    this.saveTimer = null;
    this.history = new History();
  }

  async init() {
    await firstRun();
    let state = {};
    try {
      state = await api.get("/api/state");
    } catch {
      /* first run */
    }
    this.state = {
      layout: "1",
      panes: [
        {
          // A first run opens on the top of its first watchlist: the home market's main index.
          symbol: state?.watchlists?.[state.activeWatchlist]?.[0] || starterWatchlist()[0],
          tf: "1D",
          type: "candles",
          indicators: [
            volumeIndicator(),
            { uid: newUid(), id: "ema", params: { length: 21 } },
            { uid: newUid(), id: "rsi", params: {} },
          ],
        },
      ],
      watchlists: DEFAULT_WATCHLISTS(),
      activeWatchlist: "Main",
      drawings: {},
      settings: {},
      paper: null,
      strategies: {},
      ...state,
    };
    this.settings = {
      bars: 3000,
      utc: false,
      stayInDrawMode: false,
      syncCrosshair: false,
      ...this.state.settings,
    };
    // The dashed day lines and the shaded trading hours on intraday charts looked jittery when
    // scrolling, and people took them for a fault. Since v0.4.2 they're off, once for everyone;
    // Settings → Scales and lines and Settings → Canvas turn them back on.
    if (!this.settings.linesOff042) Object.assign(this.settings, { daySeparators: false, nseHours: false, linesOff042: true });
    this.state.settings = this.settings;
    this.moveVolumeToIndicator();
    // The theme lives on this computer now (theme.js); an older light or dark choice is taken over once.
    adoptOld(this.settings.theme);
    onThemeChange(() => {
      this.panes?.forEach((p) => p.applyTheme());
      this.panels?.onTheme?.();
    });
    for (const d of FUND_INDICATORS) registerIndicator(d);
    await this.loadCustomIndicators();
    this.buildToolbar();
    initTopbarFit();
    // One menu at a time. Each top-bar button stops its click from reaching the page, so the other
    // dropdowns' "click elsewhere to close" never heard it and several stayed open together. This
    // runs first, on every click: any dropdown or pop-up menu the click isn't in, or isn't the
    // button of, closes.
    document.addEventListener("click", (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const own = t.closest(".dd");
      document.querySelectorAll(".dd.open").forEach((dd) => {
        if (dd !== own) {
          dd.classList.remove("open");
          dd.querySelector("[aria-expanded]")?.setAttribute("aria-expanded", "false");
        }
      });
      if (t.closest(".wl-menu, .draw-fly")) return;
      const keep = t.closest("#layoutsBtn") ? ".layouts-menu" : t.closest("#mktBtn") ? ".mkt-menu" : t.closest("#drawbar") ? ".draw-fly" : null;
      document.querySelectorAll(".wl-menu, .draw-fly").forEach((m) => {
        if (!keep || !m.matches(keep)) m.remove();
      });
    }, true);
    this.buildRangebar();
    this.buildDrawbar();
    this.setLayout(this.state.layout, false);
    this.history.reset(chartSnapshot(this.state));
    this.panels = initPanels(this);
    this.bindKeys();
    this.listenAlerts();
    this.checkHealth();
    setInterval(() => this.checkHealth(), 60000);
    $("#mktBtn").onclick = (e) => { e.stopPropagation(); this.openMarketsMenu(); };
    setInterval(() => this.updateMarketDot(), 30000);
    await this.openFromUrl();
  }

  // /chart?symbol=RELIANCE&tf=1D&tab=screener, used by links on the home page.
  async openFromUrl() {
    const qp = new URLSearchParams(location.search);
    if (![...qp.keys()].length) return;
    history.replaceState(null, "", location.pathname);
    // /chart?symbol=…&tf=…&replay=<unix time>, from a trade on the Journal page: replay from a little
    // before that moment once the chart has loaded (onPaneLoaded).
    if (Number(qp.get("replay")) > 0) this.pendingReplay = { t: Number(qp.get("replay")), tf: qp.get("tf") || null };
    if (qp.get("symbol")) {
      try {
        const r = await api.get(`/api/resolve?symbol=${encodeURIComponent(qp.get("symbol"))}`);
        this.setSymbol(r.id);
      } catch (e) {
        this.toast(esc(e.message), "err");
      }
    }
    if (qp.get("tf")) {
      try { parseTf(qp.get("tf")); this.setTf(qp.get("tf")); } catch { /* ignore a bad interval */ }
    }
    const tab = qp.get("tab");
    // Old links: the screener and heatmap moved to their own pages.
    if (tab === "screener" || tab === "heatmap") location.href = `/${tab}`;
    else if (tab) this.panels.showBottom(tab);
    // /chart?symbol=TCS&alert=1 (from the portfolio page) opens a new alert for that symbol.
    if (qp.get("alert") === "1") setTimeout(() => this.panels.openAlertDialog(), 600);
  }

  // ---------- range bar under the charts ----------
  buildRangebar() {
    $("#rangeButtons").innerHTML = RANGES.map(
      ([k, tf]) => `<button data-range="${k}" title="${k === "All" ? loc("Everything, on {tf} bars", { tf: tfName(tf) }) : loc("Last {range}, on {tf} bars", { range: k, tf: tfName(tf) })}">${k === "All" ? loc("All") : k}</button>`,
    ).join("");
    $("#rangeButtons").onclick = (e) => {
      const k = e.target.closest("[data-range]")?.dataset.range;
      if (k) this.applyRange(k);
    };
    $("#gotoBtn").onclick = () => this.goToDate();
    const tick = () => {
      // The picked country's exchange time (IST for India, New York time for the US…).
      const ex = EXCHANGES[homeExchange()];
      $("#clock").textContent = `${new Date().toLocaleTimeString("en-GB", { timeZone: ex.tz, hour12: false })} ${ex.tzLabel === "IST" ? "IST" : loc(ex.tzLabel)}`;
      $("#clock").title = tzText(ex.tzLabel);
    };
    tick();
    setInterval(tick, 1000);
  }

  // Bars from `from` (unix seconds) to the end, as a logical range: immune to the chart's time zone.
  showFrom(pane, from) {
    const bars = pane.shown?.length ? pane.shown : pane.bars;
    if (!bars.length) return;
    let i = bars.findIndex((b) => b.time >= from);
    if (i < 0) i = 0;
    pane.chart.timeScale().setVisibleLogicalRange({ from: i, to: bars.length + 3 });
  }

  async applyRange(key) {
    const [, tf, span] = RANGES.find((r) => r[0] === key);
    const p = this.active;
    if (!p) return;
    if (p.cfg.tf !== tf) {
      p.cfg.tf = tf;
      this.syncToolbar();
      this.persist();
      await p.load();
    }
    // Long ranges need the full history, which may still be arriving in the background.
    if (["all", "ytd"].includes(span) || span > 300 * 86400) await p.moreLoading;
    const bars = p.shown?.length ? p.shown : p.bars;
    const last = bars.at(-1)?.time;
    if (!last) return;
    if (span === "all") p.chart.timeScale().fitContent();
    else if (span === "ytd") this.showFrom(p, Date.UTC(new Date(last * 1000).getUTCFullYear(), 0, 1) / 1000);
    else this.showFrom(p, last - span);
    document.querySelectorAll("#rangeButtons button").forEach((b) => b.classList.toggle("active", b.dataset.range === key));
  }

  async goToDate() {
    const p = this.active;
    if (!p?.bars.length) return;
    const v = await askText(loc("Go to date (YYYY-MM-DD):"), new Date((p.bars.at(-1).time - 30 * 86400) * 1000).toISOString().slice(0, 10), { ok: loc("Go"), field: { max: 10 } });
    if (!v) return;
    const t = Date.parse(`${v.trim()}T00:00:00Z`) / 1000;
    if (!Number.isFinite(t)) return this.toast(loc("Use a date like 2025-03-15."), "err");
    const bars = p.shown?.length ? p.shown : p.bars;
    let i = bars.findIndex((b) => b.time >= t);
    if (i < 0) i = bars.length - 1;
    p.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, i - 60), to: i + 60 });
  }

  // ---------- persistence ----------
  persist() {
    this.state.panes = this.panes.map((p) => p.cfg);
    this.state.active = this.panes.indexOf(this.active);
    const cur = this.state.currentLayout;
    if (cur && this.state.layouts?.[cur]) this.state.layouts[cur] = layoutEntry(this.state);
    if (this.history.current != null) {
      const snap = chartSnapshot(this.state);
      if (this._restoring) this.history.current = snap;
      else this.history.record(snap);
      this.syncUndoButtons();
    }
    this.panels?.onObjectsChanged?.();
    clearTimeout(this.saveTimer);
    this.savePending = true;
    this.saveTimer = setTimeout(() => this.flushSave(), 400);
  }
  // Saves now if a change is waiting (persist() waits 0.4 s to group quick changes). Runs when the
  // page is hidden or closed, and from the desktop app before its window closes, so a change made
  // just before closing (an indicator removed, a drawing moved) is never lost. `closing` sends it
  // with keepalive, which lets the request finish after the page has gone.
  flushSave(closing = false) {
    if (!this.savePending) return Promise.resolve();
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const body = JSON.stringify(this.state);
    const sent = closing && body.length < 60000
      ? fetch("/api/state", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json", "x-ow": "1", "x-tab": TAB_ID }, body })
      : api.put("/api/state", this.state);
    return sent
      .catch((e) => closing || this.toast(loc("Couldn't save: {error}", { error: esc(e.message) }), "err"))
      .finally(() => (this.savePending = false));
  }
  // ---------- undo / redo ----------
  undo() {
    const snap = this.history.undo();
    if (snap) this.restoreSnapshot(snap);
  }
  redo() {
    const snap = this.history.redo();
    if (snap) this.restoreSnapshot(snap);
  }
  syncUndoButtons() {
    $("#undoBtn")?.toggleAttribute("disabled", !this.history.canUndo);
    $("#redoBtn")?.toggleAttribute("disabled", !this.history.canRedo);
  }
  // Put the charts back to a snapshot from history.js. Charts whose symbol, interval or compared
  // symbols are unchanged are only redrawn, so undoing a drawing or an indicator doesn't reload data.
  restoreSnapshot(json) {
    const s = JSON.parse(json);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const nextSettings = { ...Object.fromEntries(Object.entries(this.settings).filter(([k]) => UI_ONLY_SETTINGS.has(k))), ...s.settings };
    const settingsChanged = !same(
      Object.fromEntries(Object.entries(this.settings).filter(([k]) => !UI_ONLY_SETTINGS.has(k))),
      s.settings,
    );
    const reloadAll = ["utc", "bars", "corpActions"].some((k) => !same(this.settings[k], nextSettings[k]));
    for (const k of Object.keys(this.settings)) delete this.settings[k];
    Object.assign(this.settings, nextSettings);
    this.state.drawings = s.drawings;
    this._restoring = true;
    try {
      if (s.layout !== this.state.layout || s.panes.length !== this.panes.length) {
        this.rebuildPanes(s.layout, s.panes, s.active);
      } else {
        this.panes.forEach((p, i) => {
          const next = structuredClone(s.panes[i]);
          const reload = reloadAll || ["symbol", "tf", "compare", "currency"].some((k) => !same(p.cfg[k], next[k]));
          const changed = !same(p.cfg, next);
          p.cfg = next;
          p.drawings.setItems(this.getDrawings(next.symbol));
          if (settingsChanged) p.applyTheme();
          if (reload) p.load({ keepView: true });
          else if (changed && !settingsChanged) p.render(false);
        });
        const a = this.panes[Math.min(s.active ?? 0, this.panes.length - 1)];
        if (a && a !== this.active) this.setActive(a);
      }
      this.syncToolbar();
      this.persist();
    } finally {
      this._restoring = false;
    }
  }
  // Replace every chart with new ones built from `cfgs` (undo across a layout change, or a saved layout).
  rebuildPanes(layout, cfgs, active = 0) {
    for (const p of this.panes) p.destroy();
    this.panes = [];
    this.active = null;
    $("#grid").innerHTML = "";
    this.state.panes = structuredClone(cfgs);
    this.state.active = active;
    this.setLayout(layout, false);
  }

  // Volume used to be a fixed part of every chart, switched on or off in Settings. Now it's the Volume
  // indicator: charts that showed it get one (saved layouts too), once.
  moveVolumeToIndicator() {
    if (this.state.volumeIsIndicator) return;
    const wasOn = this.settings.volume !== false;
    delete this.settings.volume;
    const add = (cfg) => {
      if (!wasOn || !cfg || cfg.indicators?.some((x) => x.id === "volume")) return;
      cfg.indicators = [volumeIndicator(), ...(cfg.indicators || [])];
    };
    (this.state.panes || []).forEach(add);
    for (const L of Object.values(this.state.layouts || {})) (L.panes || []).forEach(add);
    this.state.volumeIsIndicator = true;
  }

  // Daily units of `code` per US dollar ({ times, closes }), for showing charts in another currency
  // (fx.js). USD itself is null. Fetched once an hour at most and shared by every chart.
  usdRates(code) {
    if (code === "USD") return Promise.resolve(null);
    this.fxRates ||= {};
    const hit = this.fxRates[code];
    if (hit && Date.now() - hit.at < 3600e3) return hit.p;
    const p = api.candles(`FX:USD${code}`, "1D", 4000).then((r) => {
      const c = (r.candles || []).filter((b) => Number.isFinite(b.close) && b.close > 0);
      if (!c.length) throw new Error(`no ${code} rates`);
      return { times: c.map((b) => b.time), closes: c.map((b) => b.close) };
    });
    this.fxRates[code] = { at: Date.now(), p };
    p.catch(() => delete this.fxRates[code]);
    return p;
  }

  // Company figures for the Fundamentals indicators (fund-metrics.js), from /api/company. Returns
  // them, an { error }, or null while they load (then calls `then`).
  companyFigures(symbol, then) {
    this.figures ||= {};
    const f = this.figures[symbol];
    if (f && !f.loading) return f;
    if (f) {
      f.waiting.push(then);
      return null;
    }
    // Any stock on OpenWick's lists, in any country; indices, crypto and forex have no figures.
    if (!/^(YAHOO|US|NSE|BSE):[^^=]+$/.test(symbol) || /=X$|-USD$/.test(symbol))
      return (this.figures[symbol] = { error: loc("Company figures are for stocks") });
    const entry = (this.figures[symbol] = { loading: true, waiting: [then] });
    const done = (val) => {
      this.figures[symbol] = val;
      entry.waiting.forEach((fn) => fn?.());
    };
    api
      .get(`/api/company?id=${encodeURIComponent(symbol)}`)
      .then((r) =>
        done(
          r?.kind !== "stock" ? { error: r?.error ? loc("Company figures are for stocks on OpenWick's lists") : loc("Company figures are for stocks") }
            : r.fin?.ann || r.fin?.qtr ? { fin: r.fin, shares: r.shares, currency: r.currency || (r.country === "IN" || !r.country ? "INR" : null), pence: !!r.pence }
              : { error: r.finPending ? loc("Company figures are still downloading; try again in a minute") : loc("No company figures for this stock yet") },
        ),
      )
      .catch((e) => done({ error: loc("Couldn't load company figures: {error}", { error: e.message }) }));
    return null;
  }

  // ---------- saved layouts (layouts.js) ----------
  syncLayoutName() {
    $("#layoutName").textContent = this.state.currentLayout || loc(UNNAMED);
  }
  // Before switching away from charts that were never saved under a name, keep them as "Unnamed".
  keepUnsaved() {
    if (this.state.currentLayout) return null;
    const all = this.state.layouts || {};
    let n = loc(UNNAMED), i = 2;
    while (all[n]) n = `${loc(UNNAMED)} ${i++}`;
    this.state.layouts = { ...all, [n]: layoutEntry(this.state) };
    return n;
  }
  switchTo(layout, panes, active, name) {
    this.persist(); // saves the layout being left
    const kept = this.keepUnsaved();
    this.state.currentLayout = name;
    this.rebuildPanes(layout, panes, active);
    this.state.panes = this.panes.map((p) => p.cfg);
    this.history.reset(chartSnapshot(this.state));
    this.persist();
    this.syncToolbar();
    this.syncLayoutName();
    if (kept) this.toast(loc("Your unsaved charts are kept in Layouts as “{name}”.", { name: esc(kept) }));
  }
  loadLayout(name) {
    const L = this.state.layouts?.[name];
    if (!L || name === this.state.currentLayout) return;
    this.switchTo(L.layout, L.panes, L.active, name);
  }
  newLayout() {
    const p = this.active?.cfg;
    this.switchTo("1", [{ symbol: p?.symbol || (home() || HOME.US).chips[0][1], tf: "1D", type: "candles", indicators: [volumeIndicator()], compare: [] }], 0, null);
  }
  saveLayout() {
    const n = this.state.currentLayout;
    if (!n) return this.saveLayoutDialog();
    this.persist();
    this.toast(loc("Layout “{name}” saved.", { name: esc(n) }));
  }
  saveLayoutDialog({ rename = false } = {}) {
    const cur = this.state.currentLayout;
    const card = this.modal(rename ? loc("Rename layout") : loc("Save layout as"), `<div class="form-grid">
      <label class="field">${loc("Name")}<input id="layoutNameIn" placeholder="${loc("Intraday, Swing trades…")}" maxlength="40" autocomplete="off" value="${rename ? esc(cur) : ""}"></label>
      </div><p class="hint-text">${rename ? "" : `${this.panes.length === 1 ? loc("Saves this chart: symbols, intervals, chart types, indicators and compared symbols. Later changes are saved to it automatically.") : loc("Saves these {n} charts: symbols, intervals, chart types, indicators and compared symbols. Later changes are saved to it automatically.", { n: this.panes.length })} `}${loc("Drawings belong to each symbol, so they show on every layout with that symbol.")}</p>`,
      { foot: `<button class="btn primary" data-ok>${rename ? loc("Rename") : loc("Save")}</button>` });
    const input = card.querySelector("#layoutNameIn");
    setTimeout(() => { input.focus(); input.select(); }, 30);
    const done = async () => {
      const n = cleanName(input.value);
      if (!n) return input.focus();
      const all = { ...(this.state.layouts || {}) };
      if (n !== cur && all[n] && !(await ask(loc("Replace the layout “{name}”?", { name: n }), { ok: loc("Replace") }))) return;
      if (rename && cur) delete all[cur];
      all[n] = layoutEntry(this.state);
      this.state.layouts = all;
      this.state.currentLayout = n;
      this.persist();
      this.syncLayoutName();
      this.closeModal();
      this.toast(rename ? loc("Renamed to “{name}”.", { name: esc(n) }) : loc("Saved the layout “{name}”.", { name: esc(n) }));
    };
    card.querySelector("[data-ok]").onclick = done;
    input.onkeydown = (e) => { if (e.key === "Enter") done(); };
  }
  openLayouts(anchor) {
    // The Layouts button again closes its menu.
    const open = document.querySelector(".layouts-menu");
    if (open) return open.remove();
    document.querySelector(".wl-menu")?.remove();
    const all = this.state.layouts || {};
    const cur = this.state.currentLayout;
    const names = Object.keys(all).sort((a, b) => (b === cur) - (a === cur) || a.localeCompare(b));
    const m = document.createElement("div");
    m.className = "wl-menu tpl-menu layouts-menu tb-menu";
    m.innerHTML = `<div class="tpl-h">${loc("Layouts")}</div>${names.map((n) => `<div class="tpl-row ${n === cur ? "cur" : ""}"><button data-apply="${esc(n)}" title="${n === cur ? loc("In use") : loc("Switch to this layout")}"><span>${esc(n)}</span><span class="n">${esc(describeLayout(all[n]))}</span></button><button class="tpl-del" data-del="${esc(n)}" title="${loc("Delete")}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join("") || `<div class="tpl-empty">${loc("None saved yet.")}</div>`}
      <div class="sep"></div>
      <button data-cmd="save"><span>${loc("Save layout")}</span><span class="n">Ctrl+S</span></button>
      <button data-cmd="saveas"><span>${loc("Save as a new layout…")}</span></button>
      ${cur ? `<button data-cmd="rename"><span>${loc("Rename…")}</span></button>` : ""}
      <button data-cmd="new"><span>${loc("New layout")}</span><span class="n">${loc("1 chart")}</span></button>`;
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    m.style.top = `${r.bottom + 4}px`;
    m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8))}px`;
    m.onclick = async (e) => {
      e.stopPropagation();
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.del) {
        const n = b.dataset.del;
        if (!(await ask(loc(n === cur ? "Delete the layout “{name}”?\nThe charts on screen stay as they are." : "Delete the layout “{name}”?", { name: n }), { ok: loc("Delete"), danger: true }))) return;
        const next = { ...all };
        delete next[n];
        this.state.layouts = next;
        if (n === cur) this.state.currentLayout = null;
        this.persist();
        this.syncLayoutName();
        m.remove();
        return this.openLayouts(anchor);
      }
      m.remove();
      if (b.dataset.apply) return this.loadLayout(b.dataset.apply);
      const cmd = b.dataset.cmd;
      if (cmd === "save") this.saveLayout();
      if (cmd === "saveas") this.saveLayoutDialog();
      if (cmd === "rename") this.saveLayoutDialog({ rename: true });
      if (cmd === "new") this.newLayout();
    };
    setTimeout(() => document.addEventListener("click", function close(e) {
      if (m.contains(e.target)) return document.addEventListener("click", close, { once: true });
      m.remove();
    }, { once: true }));
  }

  // Drawing styles (draw-styles.js): the saved ones per tool, and the look a new drawing starts with.
  drawStyles() {
    return (this.state.drawStyles ||= {});
  }
  newDrawingStyle(tool) {
    return defaultFor(this.drawStyles(), tool);
  }

  getDrawings(symbol) {
    return structuredClone(this.state.drawings[symbol] || []);
  }
  saveDrawings(symbol, items) {
    this.state.drawings[symbol] = items.map(
      ({ id, type, points, text, color, rr, width, dash, levels, levelColors, hidden, locked, extendLeft, extendRight }) => ({
        id,
        type,
        points,
        text,
        color,
        rr,
        ...(type === "rect" ? { extendLeft: extendLeft === true, extendRight: extendRight === true } : {}),
        ...(width ? { width } : {}),
        ...(dash && dash !== "solid" ? { dash } : {}),
        ...(Array.isArray(levels) && levels.length ? { levels: [...levels] } : {}),
        ...(["fib", "fibext"].includes(type) && Object.keys(cleanLevelColors(levelColors)).length ? { levelColors: cleanLevelColors(levelColors) } : {}),
        ...(hidden ? { hidden: true } : {}),
        ...(locked ? { locked: true } : {}),
      }),
    );
    for (const p of this.panes)
      if (p.cfg.symbol === symbol && p.drawings.items !== items)
        p.drawings.setItems(this.getDrawings(symbol));
    this.persist();
  }

  // ---------- custom indicators ----------
  async loadCustomIndicators() {
    try {
      const list = await api.get("/api/custom");
      // Files that appeared in the custom folder from outside the app wait in My scripts for your OK.
      this.customWaiting = list.filter((c) => c.trusted === false).map((c) => c.file);
      for (const c of list) if (c.trusted !== false) await this.importCustom(c.file, c.mtime);
    } catch {
      /* none */
    }
  }
  async importCustom(file, v = Date.now()) {
    try {
      const mod = await import(`/custom/${encodeURIComponent(file)}?v=${v}`);
      return registerIndicator({
        ...mod.default,
        id: `custom:${file.replace(/\.js$/, "")}`,
      });
    } catch (e) {
      this.toast(
        loc("Custom indicator {file} failed to load: {error}", { file: esc(file), error: esc(e.message) }),
        "err",
      );
      return null;
    }
  }

  // ---------- layout ----------
  setLayout(layout, save = true) {
    const count = LAYOUTS[layout] || 1;
    this.state.layout = String(layout);
    const grid = $("#grid");
    grid.dataset.count = count;
    const cols = {
      1: "1fr",
      2: layout === "2h" ? "1fr" : "1fr 1fr",
      3: "2fr 1fr",
      4: "1fr 1fr",
      6: "1fr 1fr 1fr",
      8: "1fr 1fr 1fr 1fr",
      16: "repeat(4, 1fr)",
    }[count];
    const rows = {
      1: "1fr",
      2: layout === "2h" ? "1fr 1fr" : "1fr",
      3: "1fr 1fr",
      4: "1fr 1fr",
      6: "1fr 1fr",
      8: "1fr 1fr",
      16: "repeat(4, 1fr)",
    }[count];
    grid.style.gridTemplateColumns = cols;
    grid.style.gridTemplateRows = rows;
    const cfgs = this.panes.length
      ? this.panes.map((p) => p.cfg)
      : this.state.panes;
    while (this.panes.length > count) this.panes.pop().destroy();
    const tfs = ["1D", "4h", "1h", "15m", "1W", "5m", "30m", "2h"];
    for (let i = 0; i < count; i++) {
      if (this.panes[i]) continue;
      const el = document.createElement("div");
      el.className = "pane";
      grid.appendChild(el);
      const base = cfgs[i] || {
        ...structuredClone(cfgs[0] || {}),
        tf: tfs[i % tfs.length],
        indicators: [volumeIndicator()],
      };
      const pane = new ChartPane(this, el, base);
      this.panes.push(pane);
      pane.load();
    }
    [...grid.children].forEach((el) => {
      if (!this.panes.some((p) => p.el === el)) el.remove();
    });
    if (count === 3) this.panes[0].el.style.gridRow = "span 2";
    else if (this.panes[0]) this.panes[0].el.style.gridRow = "";
    this.setActive(
      this.panes[Math.min(this.state.active ?? 0, count - 1)] || this.panes[0],
    );
    syncPickMenus(this);
    if (save) this.persist();
  }

  setActive(pane) {
    if (!pane || this.active === pane) return;
    this.active?.el.classList.remove("active");
    this.active = pane;
    pane.el.classList.add("active");
    this.syncToolbar();
    this.panels?.onActiveChange?.();
  }

  onPaneLoaded(pane) {
    if (pane === this.active) {
      this.syncToolbar();
      this.panels?.onActiveChange?.();
      if (this.pendingReplay && (!this.pendingReplay.tf || this.pendingReplay.tf === pane.cfg.tf)) this.replayFromJournal(pane);
    }
  }
  async replayFromJournal(pane) {
    const { t } = this.pendingReplay;
    this.pendingReplay = null;
    // Daily charts show a year first and fetch the rest in the background.
    if (pane.bars.length && pane.bars[0].time > t && pane.moreLoading) await pane.moreLoading.catch(() => {});
    const i = pane.bars.findLastIndex((b) => b.time <= t);
    if (i < 0 || pane.bars[0].time > t) return this.toast(loc("This chart's history doesn't go back to that trade. Pick a longer timeframe, or more bars in Settings → General."), "err");
    pane.startReplay(Math.max(1, i - 30));
    this.toast(loc("Replaying from 30 bars before your entry. Press play, or step forward bar by bar."));
  }

  // ---------- toolbar ----------
  buildToolbar() {
    const tfBox = $("#tfButtons");
    this.renderTfMenu();
    tfBox.onclick = (e) => {
      const star = e.target.closest("[data-star-tf]");
      if (star) {
        e.stopPropagation();
        return this.toggleFavTf(star.dataset.starTf);
      }
      const tf = e.target.closest("[data-tf]")?.dataset.tf;
      if (tf) {
        this.setTf(tf);
        $("#tfDd").classList.remove("open");
      }
    };
    $("#tfFavs").onclick = (e) => {
      const tf = e.target.closest("[data-tf]")?.dataset.tf;
      if (tf && normTf(tf) !== normTf(this.active?.cfg.tf || "")) this.setTf(tf);
    };
    // Interval dropdown: the menu is fixed-position so the scrolling top bar can't clip it.
    $("#tfBtn").onclick = (e) => {
      e.stopPropagation();
      const dd = $("#tfDd");
      const r = $("#tfBtn").getBoundingClientRect();
      Object.assign($("#tfMenu").style, { left: `${r.left}px`, top: `${r.bottom + 4}px` });
      dd.classList.toggle("open");
    };
    $("#tfMenu").onclick = (e) => e.stopPropagation();
    document.addEventListener("click", () => $("#tfDd").classList.remove("open"));
    $("#fullBtn").onclick = () =>
      document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    $("#tfCustom").onkeydown = (e) => {
      if (e.key !== "Enter") return;
      const v = e.target.value
        .trim()
        .replace(/^(\d+)d$/i, "$1D")
        .replace(/^(\d+)w$/i, "$1W");
      try {
        parseTf(v);
        this.setTf(v);
        e.target.value = "";
        e.target.blur();
        $("#tfDd").classList.remove("open");
      } catch (err) {
        this.toast(err.message, "err");
      }
    };
    initPickMenus(this);
    $("#symbolBtn").onclick = () => this.openSymbolSearch();
    $("#indicatorsBtn").onclick = () => this.openIndicatorPicker();
    $("#tplBtn").onclick = (e) => { e.stopPropagation(); this.openTemplates(e.currentTarget); };
    $("#compareBtn").onclick = () =>
      this.openSymbolSearch(
        "",
        (sym) => {
          this.active.cfg.compare.push(sym);
          this.persist();
          this.active.load({ keepView: true });
        },
        loc("Compare with…"),
      );
    $("#syncSymbol").checked = !!this.settings.syncSymbol;
    $("#syncSymbol").onchange = (e) => {
      this.settings.syncSymbol = e.target.checked;
      this.persist();
    };
    $("#replayBtn").onclick = () => {
      if (this.active.replay) return this.active.stopReplay();
      this.setTool("replay-pick");
      this.toast(loc("Click the bar you want replay to start from."));
    };
    $("#alertBtn").onclick = () => this.panels.openAlertDialog();
    $("#logBtn").onclick = () => {
      this.active.cfg.log = !this.active.cfg.log;
      this.active.render(false);
      this.syncToolbar();
      this.persist();
    };
    $("#snapBtn").onclick = () =>
      this.active
        .screenshot()
        .toBlob((b) =>
          download(
            `${ticker(this.active.cfg.symbol)}-${this.active.cfg.tf}.png`,
            b,
          ),
        );
    $("#csvBtn").onclick = () => this.exportCsv();
    $("#themeBtn").onclick = () => toggleTheme();
    $("#settingsBtn").onclick = () => this.openSettings();
    $("#layoutsBtn").onclick = (e) => { e.stopPropagation(); this.openLayouts(e.currentTarget); };
    this.syncLayoutName();
    $("#undoBtn").onclick = () => this.undo();
    $("#redoBtn").onclick = () => this.redo();
    this.syncUndoButtons();
  }

  syncToolbar() {
    const p = this.active;
    if (!p) return;
    $("#symbolLabel").textContent =
      this.panels?.labelOf?.(p.cfg.symbol) || ticker(p.cfg.symbol).replace(/\.(NS|BO)$/, "");
    $("#tfLabel").textContent = tfShort(p.cfg.tf);
    $("#tfBtn").title = `Interval: ${tfName(p.cfg.tf)}`;
    $("#symbolBtn").title =
      `${ticker(p.cfg.symbol)} — change symbol (or just start typing)`;
    this.renderTfMenu();
    $("#tfCustom").placeholder = TF_QUICK.includes(p.cfg.tf) ? "7m" : p.cfg.tf;
    $("#tfCustom").classList.toggle("on", !TF_QUICK.includes(p.cfg.tf));
    syncPickMenus(this);
    $("#logBtn").classList.toggle("on", !!p.cfg.log);
    $("#replayBtn").classList.toggle("on", !!p.replay);
    this.updateTitle();
    this.updateMarketDot();
  }

  // The browser tab shows the active chart's symbol, last price and change, like
  // "RELIANCE 1,412.30 ▲ +0.85%". The change is against the previous day's close (the previous
  // bar on a daily or longer chart).
  updateTitle() {
    const p = this.active;
    if (!p) return;
    const name = $("#symbolLabel").textContent || ticker(p.cfg.symbol);
    const bars = p.replay ? [] : (p.bars || []).filter((b) => Number.isFinite(b.close));
    const last = bars.at(-1);
    if (!last) {
      document.title = `${name} · OpenWick`;
      return;
    }
    let prev = null;
    if (parseTf(p.cfg.tf).seconds >= 86400) prev = bars.at(-2)?.close;
    else {
      const day = (t) => Math.floor((p.toChart ? p.toChart(t) : t) / 86400);
      const today = day(last.time);
      for (let i = bars.length - 2; i >= 0; i--) if (day(bars[i].time) < today) { prev = bars[i].close; break; }
    }
    let chg = "";
    if (prev) {
      const pct = ((last.close - prev) / prev) * 100;
      chg = ` ${pct > 0 ? "▲" : pct < 0 ? "▼" : "•"} ${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}%`;
    }
    const title = `${name} ${fmtPrice(last.close)}${chg}`;
    if (document.title !== title) document.title = title;
  }

  setTf(tf) {
    document.querySelectorAll("#rangeButtons button").forEach((b) => b.classList.remove("active"));
    this.active.cfg.tf = tf;
    this.active.load();
    this.syncToolbar();
    this.persist();
  }

  setSymbol(sym, pane = this.active) {
    const targets = this.settings.syncSymbol ? this.panes : [pane];
    for (const p of targets) {
      p.cfg.symbol = sym;
      p.cfg.compare = p.cfg.compare.filter((s) => s !== sym);
      p.load();
    }
    this.syncToolbar();
    this.persist();
  }

  // The left toolbar: one button per group of tools (TOOL_GROUPS), showing the tool last used from
  // that group; the small arrow in its corner (or a right-click) lists the whole group.
  buildDrawbar() {
    const bar = $("#drawbar");
    let picked = {};
    try {
      picked = JSON.parse(localStorage.getItem("ow.drawGroups") || "{}");
    } catch {
      /* ignore */
    }
    this.drawGroupPick = (g) => (g.tools.includes(picked[g.id]) ? picked[g.id] : g.tools[0]);
    const icon = (id) => `<svg viewBox="0 0 24 24">${TOOL_BY_ID[id].icon}</svg>`;
    const keyOf = (id) => (DRAW_KEYS_BY_TOOL[id] ? `Alt+${DRAW_KEYS_BY_TOOL[id]}` : "");
    const titleOf = (id) => `${loc(TOOL_BY_ID[id].label)}${keyOf(id) ? ` (${keyOf(id)})` : ""}`;
    const groupHtml = (g) => {
      const t = this.drawGroupPick(g);
      return `<div class="dgrp" data-group="${g.id}"><button data-tool="${t}" title="${esc(titleOf(t))}">${icon(t)}</button>${g.tools.length > 1 ? `<span class="dg-more" data-fly="${g.id}" title="${esc(loc(g.label))}"></span>` : ""}</div>`;
    };
    const svgBtn = (act, title, d) => `<button data-act="${act}" title="${title}"><svg viewBox="0 0 24 24">${d}</svg></button>`;
    bar.innerHTML =
      TOOL_GROUPS.filter((g) => !g.own).map((g, i) => `${i === 1 ? "<hr>" : ""}${groupHtml(g)}`).join("") +
      "<hr>" +
      TOOL_GROUPS.filter((g) => g.own).map(groupHtml).join("") +
      svgBtn("zoomin", loc("Zoom in"), '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6M10.5 7.5v6"/>') +
      svgBtn("zoomout", loc("Zoom out"), '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>') +
      `<button data-act="magnet" class="magnet-btn"><svg viewBox="0 0 24 24">${MAGNET_ICON}</svg></button>` +
      `<hr><button data-act="alert" title="${loc("Add alert on the selected line or rectangle")}"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20h4"/></svg></button>` +
      `<button data-act="delete" title="${loc("Delete selected drawing (Delete key)")}"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>` +
      `<button data-act="clear" title="${loc("Remove all drawings on this symbol")}"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg></button>` +
      `<div class="spacer"></div><button data-act="paper" title="${loc("Paper trading: practise orders at live prices")}"><svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="13" rx="2"/><path d="M3.5 10h17M15 14.5h2.5M7 3.5h10"/></svg></button>`;
    const closeFly = () => document.querySelector(".draw-fly")?.remove();
    const openFly = (g, anchor) => {
      const open = document.querySelector(".draw-fly");
      closeFly();
      if (open?.dataset.group === g.id) return;
      const m = document.createElement("div");
      m.className = "draw-fly";
      m.dataset.group = g.id;
      const star = (id) => {
        const on = this.favTools().includes(id);
        return `<span class="df-star ${on ? "on" : ""}" data-star="${id}" role="button" title="${esc(on ? loc("Remove from favorites") : loc("Add to favorites"))}"><svg viewBox="0 0 24 24"><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/></svg></span>`;
      };
      m.innerHTML = `<div class="df-h">${esc(loc(g.label))}</div>${g.tools
        .map((id) => `<button data-pick="${id}" class="${this.tool === id ? "on" : ""}">${icon(id)}<span>${esc(loc(TOOL_BY_ID[id].label))}</span><kbd>${keyOf(id)}</kbd>${id === "cursor" ? "" : star(id)}</button>`)
        .join("")}`;
      document.body.appendChild(m);
      const r = anchor.getBoundingClientRect();
      m.style.left = `${r.right + 6}px`;
      m.style.top = `${Math.max(8, Math.min(r.top - 4, innerHeight - m.offsetHeight - 8))}px`;
      m.onclick = (e) => {
        const st = e.target.closest("[data-star]");
        if (st) {
          // The star keeps the menu open, so several tools can be starred in a row.
          e.stopPropagation();
          this.toggleFavTool(st.dataset.star);
          const on = this.favTools().includes(st.dataset.star);
          st.classList.toggle("on", on);
          st.title = on ? loc("Remove from favorites") : loc("Add to favorites");
          return;
        }
        const id = e.target.closest("[data-pick]")?.dataset.pick;
        if (!id) return;
        closeFly();
        this.pickDrawTool(id);
      };
      setTimeout(() => document.addEventListener("mousedown", function off(e) {
        if (m.contains(e.target) || e.target.closest?.(".dg-more")) return document.addEventListener("mousedown", off, { once: true });
        m.remove();
      }, { once: true }));
    };
    this.pickDrawTool = (id) => {
      const g = TOOL_GROUPS.find((x) => x.tools.includes(id));
      if (g && g.tools.length > 1) {
        picked[g.id] = id;
        localStorage.setItem("ow.drawGroups", JSON.stringify(picked));
        const el = bar.querySelector(`[data-group="${g.id}"]`);
        el.outerHTML = groupHtml(g);
      }
      this.setTool(this.tool === id ? "cursor" : id);
    };
    bar.oncontextmenu = (e) => {
      const grp = e.target.closest(".dgrp");
      const g = grp && TOOL_GROUPS.find((x) => x.id === grp.dataset.group);
      // Every group has a menu on right-click (one-tool groups too, so every tool can be starred).
      if (!g || g.id === "cursor") return;
      e.preventDefault();
      openFly(g, grp);
    };
    // The magnet: off, weak or strong (drawings.js magnetPrice). A small menu like the tool groups'.
    const openMagnet = (anchor) => {
      const open = document.querySelector(".draw-fly");
      closeFly();
      if (open?.dataset.group === "magnet") return;
      const m = document.createElement("div");
      m.className = "draw-fly magnet-fly";
      m.dataset.group = "magnet";
      const mode = this.settings.magnet || "off";
      const rows = [
        ["off", loc("Off"), ""],
        ["weak", loc("Weak magnet"), loc("Points snap to a bar's open, high, low or close when the pointer is close to it.")],
        ["strong", loc("Strong magnet"), loc("Points always snap to the nearest open, high, low or close.")],
      ];
      m.innerHTML = `<div class="df-h">${esc(loc("Magnet"))}</div>` +
        rows.map(([id, label, note]) => `<button data-magnet="${id}" class="${mode === id ? "on" : ""}"><svg viewBox="0 0 24 24">${magnetIcon(id)}</svg><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ""}</span></button>`).join("") +
        `<div class="df-note">${esc(loc("Hold Ctrl (Cmd on Mac) while drawing for a strong magnet at any time."))}</div>`;
      document.body.appendChild(m);
      const r = anchor.getBoundingClientRect();
      m.style.left = `${r.right + 6}px`;
      m.style.top = `${Math.max(8, Math.min(r.top - 4, innerHeight - m.offsetHeight - 8))}px`;
      m.onclick = (e) => {
        const id = e.target.closest("[data-magnet]")?.dataset.magnet;
        if (!id) return;
        closeFly();
        this.setMagnet(id);
      };
      setTimeout(() => document.addEventListener("mousedown", function off(e) {
        if (m.contains(e.target) || e.target.closest?.(".magnet-btn")) return document.addEventListener("mousedown", off, { once: true });
        m.remove();
      }, { once: true }));
    };
    this.showMagnet();
    bar.onclick = async (e) => {
      if (e.target.closest(".magnet-btn")) return openMagnet(e.target.closest(".magnet-btn"));
      const fly = e.target.closest("[data-fly]");
      if (fly) return openFly(TOOL_GROUPS.find((g) => g.id === fly.dataset.fly), fly.parentElement);
      const b = e.target.closest("button");
      if (!b) return;
      closeFly();
      if (b.dataset.tool) this.pickDrawTool(b.dataset.tool);
      if (b.dataset.act === "zoomin") this.active?.zoom(0.7);
      if (b.dataset.act === "zoomout") this.active?.zoom(1 / 0.7);
      if (b.dataset.act === "alert") this.alertOnSelectedDrawing();
      if (b.dataset.act === "paper") this.panels?.togglePaper();
      if (b.dataset.act === "delete" && !this.active.deleteSelectedDrawing())
        this.toast(loc("Click a drawing first to select it."));
      if (
        b.dataset.act === "clear" &&
        (await ask(loc("Remove every drawing on {symbol}?", { symbol: ticker(this.active.cfg.symbol) }), { ok: loc("Remove all"), danger: true }))
      )
        this.active.clearDrawings();
    };
    this.renderFavBar();
    this.setTool("cursor");
  }

  // ---------- exact points (point-edit.js): double-click a drawing ----------
  editDrawingPoints(pane, d) {
    const fields = pointFields(d);
    if (!fields) return this.toast(loc("A brush stroke can't be edited point by point. Drag it to move it."));
    if (d.locked) return this.toast(loc("This drawing is locked. Unlock it to change its points."));
    const intraday = isIntraday(pane.cfg.tf);
    const mode = timeMode(intraday, !!this.settings.utc);
    const seconds = intraday && pane.step < 60;
    const ref = pane.bars?.at(-1)?.close ?? d.points[0].price;
    const hasTime = fields.some((f) => f.time), hasPrice = fields.some((f) => f.price);
    const timeHead = mode === "date" ? loc("Date") : mode === "utc" ? loc("Date and time (UTC)") : loc("Date and time");
    const tType = mode === "date" ? "date" : "datetime-local";
    const label = (f) => esc(loc(f.label, { n: f.n }));
    const cols = `${fields.length > 1 ? "auto " : ""}${hasTime ? "minmax(0, 1.4fr) " : ""}${hasPrice ? "minmax(0, 1fr)" : ""}`;
    const body =
      `<div class="pe-grid" style="grid-template-columns: ${cols}">` +
      (fields.length > 1 ? "<span></span>" : "") + (hasTime ? `<span class="pe-h">${esc(timeHead)}</span>` : "") + (hasPrice ? `<span class="pe-h">${esc(loc("Price"))}</span>` : "") +
      fields.map((f) => {
        const p = d.points[f.i];
        return (fields.length > 1 ? `<span class="pe-l">${label(f)}</span>` : "") +
          (f.time ? `<input type="${tType}" data-t="${f.i}" ${seconds ? 'step="1"' : ""} value="${timeToInput(p.time, mode, seconds)}" aria-label="${label(f)}: ${esc(timeHead)}">` : "") +
          (f.price ? `<input type="number" step="any" data-p="${f.i}" value="${priceToInput(p.price, ref)}" aria-label="${label(f)}: ${esc(loc("Price"))}">` : "");
      }).join("") +
      "</div>" +
      (d.type === "text" ? `<label class="field pe-text">${esc(loc("Note text:"))}<input data-text maxlength="500" value="${esc(d.text || "")}"></label>` : "") +
      `<div class="pe-err"></div>`;
    const card = this.modal(loc("Edit points: {tool}", { tool: loc(TOOL_BY_ID[d.type]?.label || d.type) }), body, {
      foot: `<button class="btn" data-close>${esc(loc("Cancel"))}</button><button class="btn primary" data-ok>${esc(loc("Apply"))}</button>`,
    });
    card.querySelector(".modal-foot [data-close]").onclick = () => this.closeModal();
    setTimeout(() => card.querySelector(".pe-grid input")?.focus(), 30);
    const apply = () => {
      card.querySelectorAll(".pe-grid input.bad").forEach((el) => el.classList.remove("bad"));
      const rows = fields.map((f) => ({
        time: card.querySelector(`[data-t="${f.i}"]`)?.value,
        price: card.querySelector(`[data-p="${f.i}"]`)?.value,
        seconds,
      }));
      const r = applyInputs(d, rows, mode, ref);
      if (r.error) {
        const el = card.querySelector(`[data-${r.error.field === "time" ? "t" : "p"}="${r.error.i}"]`);
        el?.classList.add("bad");
        el?.focus();
        card.querySelector(".pe-err").textContent = r.error.field === "time" ? loc("That date isn't complete or doesn't exist.") : loc("Type the price as a number, like 1234.5.");
        return;
      }
      d.points = r.points;
      const text = card.querySelector("[data-text]")?.value.trim();
      if (text) d.text = text;
      this.saveDrawings(pane.cfg.symbol, pane.drawings.items);
      pane.drawings.update();
      this.closeModal();
    };
    card.querySelector("[data-ok]").onclick = apply;
    card.onkeydown = (e) => {
      if (e.key === "Enter" && e.target.matches("input")) apply();
    };
  }

  // ---------- the magnet ----------
  setMagnet(mode) {
    this.settings.magnet = MAGNET_MODES.includes(mode) ? mode : "off";
    this.showMagnet();
    this.persist();
  }
  showMagnet() {
    const b = $("#drawbar .magnet-btn");
    if (!b) return;
    const mode = MAGNET_MODES.includes(this.settings.magnet) ? this.settings.magnet : "off";
    const label = { off: loc("Magnet: off"), weak: loc("Magnet: weak"), strong: loc("Magnet: strong") }[mode];
    b.classList.toggle("active", mode !== "off");
    b.innerHTML = `<svg viewBox="0 0 24 24">${magnetIcon(mode)}</svg>`;
    b.title = label;
  }

  // ---------- favorite tools (fav-tools.js) ----------
  // ---------- favorite intervals ----------
  // Starred in the interval menu (any interval, custom ones too), shown as buttons beside it.
  favTfs() {
    const valid = (t) => {
      try {
        parseTf(t);
        return true;
      } catch {
        return false;
      }
    };
    return favTfList(this.state.favTfs, normTf, valid);
  }
  toggleFavTf(tf) {
    this.state.favTfs = toggleFav(this.favTfs(), normTf(tf));
    this.renderTfMenu();
    this.persist();
  }
  // The menu: the usual intervals, then starred custom ones and the chart's own custom interval,
  // each with a star. Also fills the header's buttons.
  renderTfMenu() {
    const favs = this.favTfs(), cur = this.active?.cfg.tf;
    const same = (a, b) => !!a && !!b && normTf(a) === normTf(b);
    const extra = [...favs.filter((t) => !TF_QUICK.includes(t))];
    if (cur && !TF_QUICK.some((t) => same(t, cur)) && !extra.some((t) => same(t, cur))) extra.push(cur);
    const star = (t) => {
      const on = favs.includes(normTf(t));
      return `<span class="df-star ${on ? "on" : ""}" data-star-tf="${esc(t)}" role="button" title="${esc(on ? loc("Remove from the header") : loc("Show in the header"))}"><svg viewBox="0 0 24 24"><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/></svg></span>`;
    };
    const row = (t) => `<button data-tf="${esc(t)}" class="${same(t, cur) ? "active" : ""}"><span>${esc(tfName(t))}</span>${star(t)}</button>`;
    $("#tfButtons").innerHTML = TF_QUICK.map(row).join("") + (extra.length ? `<div class="dd-sep"></div>${extra.map(row).join("")}` : "");
    $("#tfFavs").innerHTML = favs.map((t) => `<button class="tb small ${same(t, cur) ? "on" : ""}" data-tf="${esc(t)}" title="${esc(tfName(t))}">${esc(tfShort(t))}</button>`).join("");
  }

  favTools() {
    return favList(this.state.favTools?.tools, new Set(Object.keys(TOOL_BY_ID)));
  }
  toggleFavTool(id) {
    const before = this.favTools();
    const tools = toggleFav(before, id);
    this.state.favTools = { ...(this.state.favTools || {}), tools };
    this.renderFavBar();
    this.persist();
    if (!before.length && tools.length) this.toast(loc("Starred tools sit on a small bar over the chart. Drag it by its handle to move it."));
  }
  // The bar of starred tools, over the charts. Drag it by the handle at its left end; its place is saved.
  renderFavBar() {
    const center = document.querySelector(".main > .center"), grid = $("#grid");
    let bar = $("#favBar");
    const tools = this.favTools();
    if (!tools.length) return bar?.remove();
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "favBar";
      bar.className = "fav-bar";
      bar.setAttribute("role", "toolbar");
      center.appendChild(bar);
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-tool]");
        if (b) this.pickDrawTool(b.dataset.tool);
      });
      bar.addEventListener("contextmenu", (e) => e.preventDefault());
      bar.addEventListener("pointerdown", (e) => {
        if (!e.target.closest(".fb-grip") || e.button !== 0) return;
        e.preventDefault();
        const start = { x: e.clientX, y: e.clientY, left: bar.offsetLeft - grid.offsetLeft, top: bar.offsetTop - grid.offsetTop };
        bar.classList.add("moving");
        bar.setPointerCapture(e.pointerId);
        const move = (ev) => this.placeFavBar({ x: start.left + ev.clientX - start.x, y: start.top + ev.clientY - start.y }, false);
        const up = () => {
          bar.classList.remove("moving");
          bar.removeEventListener("pointermove", move);
          bar.removeEventListener("pointerup", up);
          bar.removeEventListener("pointercancel", up);
          this.state.favTools = { ...(this.state.favTools || {}), ...this._favPos };
          this.persist();
        };
        bar.addEventListener("pointermove", move);
        bar.addEventListener("pointerup", up);
        bar.addEventListener("pointercancel", up);
      });
      new ResizeObserver(() => $("#favBar") && this.placeFavBar(this.state.favTools, false)).observe(grid);
    }
    const icon = (id) => `<svg viewBox="0 0 24 24">${TOOL_BY_ID[id].icon}</svg>`;
    bar.innerHTML = `<span class="fb-grip" title="${esc(loc("Drag to move"))}"><svg viewBox="0 0 24 24"><circle cx="9" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="17" r="1.2"/><circle cx="15" cy="17" r="1.2"/></svg></span>` +
      tools.map((id) => `<button data-tool="${id}" class="${this.tool === id ? "active" : ""}" title="${esc(loc(TOOL_BY_ID[id].label))}" aria-label="${esc(loc(TOOL_BY_ID[id].label))}">${icon(id)}</button>`).join("");
    this.placeFavBar(this.state.favTools, false);
  }
  placeFavBar(pos) {
    const bar = $("#favBar"), grid = $("#grid");
    if (!bar || !grid) return;
    const p = placeBar(pos, bar.offsetWidth, bar.offsetHeight, grid.clientWidth, grid.clientHeight);
    this._favPos = p;
    bar.style.left = `${grid.offsetLeft + p.x}px`;
    bar.style.top = `${grid.offsetTop + p.y}px`;
  }

  setTool(tool) {
    this.tool = tool;
    document
      .querySelectorAll("#drawbar [data-tool], #favBar [data-tool]")
      .forEach((b) => b.classList.toggle("active", b.dataset.tool === tool));
    for (const p of this.panes) {
      p.setInteractive(tool === "cursor");
      if (tool !== "cursor") p.clearMeasure();
    }
    document.body.style.cursor = tool === "cursor" ? "" : "crosshair";
  }

  // ---------- chart templates ----------
  // A template is a chart's look without its symbol: chart type, log scale, indicators with their
  // settings, and (if you choose) the timeframe. Saved in data/state.json.
  templateFrom(p, withTf) {
    return {
      type: p.cfg.type,
      log: !!p.cfg.log,
      indicators: p.cfg.indicators.map(({ uid, ...rest }) => structuredClone(rest)),
      ...(withTf ? { tf: p.cfg.tf } : {}),
      saved: new Date().toISOString(),
    };
  }
  applyTemplate(name) {
    const t = this.state.chartTemplates?.[name], p = this.active;
    if (!t || !p) return;
    p.cfg.type = t.type || p.cfg.type;
    p.cfg.log = !!t.log;
    p.cfg.indicators = (t.indicators || []).map((ind) => ({ ...structuredClone(ind), uid: newUid() }));
    if (t.tf && t.tf !== p.cfg.tf) this.setTf(t.tf);
    else p.render(true);
    this.persist();
    this.syncToolbar();
    this.toast(loc("Applied the template “{name}”.", { name: esc(name) }));
  }
  openTemplates(anchor) {
    document.querySelector(".wl-menu")?.remove();
    const all = this.state.chartTemplates || {};
    const m = document.createElement("div");
    m.className = "wl-menu tpl-menu";
    const names = Object.keys(all).sort((a, b) => a.localeCompare(b));
    m.innerHTML = `<div class="tpl-h">${loc("Chart templates")}</div>${names.map((n) => {
      const t = all[n];
      const note = [t.tf, loc("{n} ind.", { n: (t.indicators || []).length })].filter(Boolean).join(" · ");
      return `<div class="tpl-row"><button data-apply="${esc(n)}" title="${loc("Apply to this chart")}"><span>${esc(n)}</span><span class="n">${esc(note)}</span></button><button class="tpl-del" data-del="${esc(n)}" title="${loc("Delete")}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
    }).join("") || `<div class="tpl-empty">${loc("None saved yet.")}</div>`}<div class="sep"></div><button data-save="1"><span>${loc("Save this chart as a template…")}</span></button>`;
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    m.style.top = `${r.bottom + 4}px`;
    m.style.left = `${Math.min(r.left, innerWidth - m.offsetWidth - 8)}px`;
    m.onclick = async (e) => {
      e.stopPropagation();
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.del) {
        if (!(await ask(loc("Delete the template “{name}”?", { name: b.dataset.del }), { ok: loc("Delete"), danger: true }))) return;
        const next = { ...all };
        delete next[b.dataset.del];
        this.state.chartTemplates = next;
        this.persist();
        m.remove();
        return this.openTemplates(anchor);
      }
      m.remove();
      if (b.dataset.apply) return this.applyTemplate(b.dataset.apply);
      this.saveTemplateDialog();
    };
    setTimeout(() => document.addEventListener("click", function close(e) {
      if (m.contains(e.target)) return document.addEventListener("click", close, { once: true });
      m.remove();
    }, { once: true }));
  }
  saveTemplateDialog() {
    const p = this.active;
    if (!p) return;
    const inds = p.cfg.indicators.map((i) => BY_ID[i.id]?.name || i.id);
    const typeName = loc(CHART_TYPES.find((t) => t[0] === p.cfg.type)?.[1] || p.cfg.type);
    const card = this.modal(loc("Save chart template"), `<div class="form-grid">
      <label class="field">${loc("Name")}<input id="tplName" placeholder="${loc("Swing setup")}" maxlength="40" autocomplete="off"></label>
      <label class="field">${loc("Timeframe")}<select id="tplTf"><option value="0">${loc("Keep each chart's own")}</option><option value="1">${loc("Always {tf}", { tf: esc(p.cfg.tf) })}</option></select></label>
      </div><p class="hint-text">${esc(loc(!inds.length ? (p.cfg.log ? "Saves the chart type ({type}), log scale and no indicators. The symbol and drawings aren't part of it." : "Saves the chart type ({type}) and no indicators. The symbol and drawings aren't part of it.")
        : p.cfg.log ? "Saves the chart type ({type}), log scale and {n} indicators: {list}. The symbol and drawings aren't part of it." : "Saves the chart type ({type}) and {n} indicators: {list}. The symbol and drawings aren't part of it.",
        { type: typeName, n: inds.length, list: inds.join(", ") }))}</p>`,
      { foot: `<button class="btn primary" data-ok>${loc("Save")}</button>` });
    const name = card.querySelector("#tplName");
    setTimeout(() => name.focus(), 30);
    const save = async () => {
      const n = name.value.trim();
      if (!n) return name.focus();
      if (this.state.chartTemplates?.[n] && !(await ask(loc("Replace the template “{name}”?", { name: n }), { ok: loc("Replace") }))) return;
      this.state.chartTemplates = { ...(this.state.chartTemplates || {}), [n]: this.templateFrom(p, card.querySelector("#tplTf").value === "1") };
      this.persist();
      this.closeModal();
      this.toast(loc("Saved the template “{name}”.", { name: esc(n) }));
    };
    card.querySelector("[data-ok]").onclick = save;
    name.onkeydown = (e) => { if (e.key === "Enter") save(); };
  }

  // ---------- modals ----------
  modal(title, bodyHtml, { foot = "", wide = false } = {}) {
    const card = $("#modalCard");
    card.style.width = wide ? "min(780px, 96vw)" : "";
    card.innerHTML = `<div class="modal-head"><span>${esc(title)}</span><button data-close title="${loc("Close")}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="modal-body">${bodyHtml}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ""}`;
    $("#modal").classList.remove("hidden");
    card.querySelector("[data-close]").onclick = () => this.closeModal();
    $("#modal").onmousedown = (e) => {
      if (e.target.id === "modal") this.closeModal();
    };
    return card;
  }
  closeModal() {
    $("#modal").classList.add("hidden");
    $("#modalCard").innerHTML = "";
    $("#modalCard").className = "modal-card";
    const after = this._onModalClose;
    this._onModalClose = null;
    after?.();
  }

  openSymbolSearch(initial = "", onPick = null, title = "Symbol search") {
    openSymbolSearch(this, initial, onPick, title);
  }

  openIndicatorPicker() {
    openPicker(this);
  }

  /** Wait for a click on the chart and anchor indicator `uid` there (Anchored VWAP). Escape keeps the current anchor. */
  pickAnchor(pane, uid, key) {
    this.pendingAnchor = { pane, uid, key };
    this.setTool("anchor-pick");
    this.toast(loc("Click the bar to anchor it to."));
  }

  // One indicator's settings in three tabs (Inputs, Style, Visibility). Changes show on the chart
  // straight away; Cancel (or ×, Esc, clicking outside) puts the indicator back as it was.
  openIndicatorSettings(pane, ind) {
    const def = BY_ID[ind.id];
    const before = structuredClone({ params: ind.params, colors: ind.colors, tf: ind.tf, style: ind.style, visibility: ind.visibility });
    let tab = "inputs";
    const row = (label, controls) => `<div class="st-row"><div class="st-label">${label}</div><div class="st-ctrls">${controls}</div></div>`;
    const head = (t) => `<div class="st-head">${esc(t)}</div>`;
    const check = (attrs, on, label) => `<label class="st-check"><input type="checkbox" ${attrs} ${on ? "checked" : ""}><span class="box"></span>${label ? `<span>${esc(label)}</span>` : ""}</label>`;
    const inputs = () => {
      const fields = (def.inputs || []).map((i) => {
        const v = ind.params?.[i.key] ?? i.default;
        if (i.type === "source") {
          // Indicators on indicators: any output of another indicator on this chart can be the source.
          const others = pane.cfg.indicators
            .filter((x) => x.uid !== ind.uid && !String(x.params?.source || "").includes(ind.uid) && BY_ID[x.id]?.outputs.length)
            .flatMap((x) => BY_ID[x.id].outputs.map((o) => [`ind:${x.uid}:${o.key}`, `${(/\(([^)]+)\)$/.exec(BY_ID[x.id].name)?.[1].split(" / ")[0] || BY_ID[x.id].name)} ${pane.indicatorParamsLabel(x)}: ${o.label}`]));
          const price = ["close", "open", "high", "low", "hl2", "hlc3", "ohlc4", "hlcc4"].map((x) => `<option ${x === v ? "selected" : ""}>${x}</option>`).join("");
          const inds = others.map(([val, label]) => `<option value="${esc(val)}" ${val === v ? "selected" : ""}>${esc(label)}</option>`).join("");
          return row(esc(i.label), `<select class="st-select" data-k="${i.key}"><optgroup label="${loc("Price")}">${price}</optgroup>${inds ? `<optgroup label="${loc("Another indicator")}">${inds}</optgroup>` : ""}</select>`);
        }
        if (i.type === "bool") return row(check(`data-k="${i.key}" data-type="bool"`, v, i.label), "");
        if (i.type === "select")
          return row(esc(i.label), `<select class="st-select" data-k="${i.key}">${i.options.map((x) => `<option ${x === v ? "selected" : ""}>${x}</option>`).join("")}</select>`);
        if (i.type === "time") {
          const local = v ? new Date((v - new Date(v * 1000).getTimezoneOffset() * 60) * 1000).toISOString().slice(0, 16) : "";
          return row(esc(i.label), `<input class="st-input" data-k="${i.key}" data-type="time" type="datetime-local" value="${local}"><button class="btn small" type="button" data-pick="${i.key}">${loc("Pick on chart")}</button>`);
        }
        return row(esc(i.label), `<input class="st-input" data-k="${i.key}" data-type="${i.type}" type="number" step="${i.type === "int" ? 1 : "any"}" value="${v}">`);
      }).join("");
      // Timeframe first: any indicator can be worked out on a higher timeframe (the daily 200 EMA
      // on a 15-minute chart). Not for company figures or volume profiles, which have their own.
      const chartSec = parseTf(pane.cfg.tf).seconds;
      const tfs = MTF_CHOICES.filter((t) => parseTf(t).seconds > chartSec || t === ind.tf);
      const tfRow = def.fundamental || def.chartOnly || NO_MTF.has(def.id)
        ? ""
        : row(loc("Timeframe"), `<select class="st-select" data-tf><option value="">${loc("Same as chart ({tf})", { tf: esc(pane.cfg.tf) })}</option>${tfs.map((t) => `<option value="${t}" ${ind.tf === t ? "selected" : ""}>${esc(tfName(t))}</option>`).join("")}</select>`) +
          `<p class="st-note">${loc("On a higher timeframe each value shows once that timeframe's bar has closed, so history never peeks ahead; the newest bar updates live.")}</p>`;
      return tfRow + (fields || `<p class="st-note">${loc("This indicator has no inputs.")}</p>`);
    };
    const style = () => {
      const st = ind.style || {};
      const lines = def.outputs.filter((o) => !o.hidden).map((o) => {
        const color = (ind.colors?.[o.key] || o.color).slice(0, 7);
        const plots = o.plot !== false;
        const line = o.kind !== "histogram" && !o.dots && plots;
        return row(
          plots ? check(`data-off="${o.key}"`, !st.off?.[o.key], o.label) : `<span>${esc(o.label)}</span>`,
          `<label class="st-swatch" title="${loc("Colour")}"><input type="color" data-c="${o.key}" value="${color}"></label>` +
            (line
              ? `<select class="st-select narrow" data-w="${o.key}" title="${loc("Thickness")}">${[1, 2, 3, 4].map((w) => `<option value="${w}" ${(st.width?.[o.key] || o.lineWidth || 1) === w ? "selected" : ""}>${w}px</option>`).join("")}</select>` +
                `<select class="st-select narrow" data-d="${o.key}" title="${loc("Line style")}">${[[0, loc("Solid")], [2, loc("Dashed")], [1, loc("Dotted")]].map(([d, t]) => `<option value="${d}" ${(st.dash?.[o.key] || 0) === d ? "selected" : ""}>${t}</option>`).join("")}</select>`
              : ""),
        );
      }).join("");
      return head(loc("Plots")) + lines + head(loc("Output values")) +
        row(check('data-s="scaleLabels"', st.scaleLabels ?? !def.overlay, loc("Labels on price scale")), "") +
        row(check('data-s="statusValues"', st.statusValues !== false, loc("Values in status line")), "");
    };
    const UNITS = [["s", loc("Seconds")], ["m", loc("Minutes")], ["h", loc("Hours")], ["D", loc("Days")], ["W", loc("Weeks")], ["M", loc("Months")]];
    const visibility = () => UNITS.map(([u, name]) => row(check(`data-v="${u}"`, ind.visibility?.[u] !== false, name), "")).join("") +
      `<p class="st-note">${loc("The indicator is drawn only on charts whose timeframe is ticked.")}</p>`;
    const TABS = { inputs: [loc("Inputs"), inputs], style: [loc("Style"), style], visibility: [loc("Visibility"), visibility] };
    const shortName = def.short || /\(([^)]+)\)$/.exec(def.name)?.[1].split(" / ")[0] || def.name;
    const card = this.modal(
      shortName,
      `<div class="it-tabs">${Object.entries(TABS).map(([id, [name]]) => `<button data-tab="${id}" class="${id === tab ? "on" : ""}">${name}</button>`).join("")}</div><div class="it-body" id="itBody">${inputs()}</div>`,
      { foot: `<button class="btn st-reset" data-reset>${loc("Defaults")}</button><span class="spacer"></span><button class="btn" data-cancel>${loc("Cancel")}</button><button class="btn primary" data-ok>${loc("OK")}</button>` },
    );
    card.classList.add("it-card");
    const draw = () => {
      card.querySelector("#itBody").innerHTML = TABS[tab][1]();
      card.querySelectorAll(".it-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
      wirePick();
    };
    // Read whichever tab is showing into the indicator (other tabs' values are already in it).
    const read = () => {
      const body = card.querySelector("#itBody");
      if (tab === "inputs") {
        const params = {};
        body.querySelectorAll("[data-k]").forEach((el) => {
          params[el.dataset.k] = el.dataset.type === "bool" ? el.checked
            : el.dataset.type === "time" ? (el.value ? Math.floor(new Date(el.value).getTime() / 1000) : 0)
            : el.dataset.type ? Number(el.value) : el.value;
        });
        ind.params = params;
        ind.tf = body.querySelector("[data-tf]")?.value || undefined;
      } else if (tab === "style") {
        const st = { off: {}, width: {}, dash: {} };
        ind.colors = { ...(ind.colors || {}) };
        body.querySelectorAll("[data-c]").forEach((el) => (ind.colors[el.dataset.c] = el.value));
        body.querySelectorAll("[data-off]").forEach((el) => { if (!el.checked) st.off[el.dataset.off] = true; });
        body.querySelectorAll("[data-w]").forEach((el) => (st.width[el.dataset.w] = Number(el.value)));
        body.querySelectorAll("[data-d]").forEach((el) => (st.dash[el.dataset.d] = Number(el.value)));
        body.querySelectorAll("[data-s]").forEach((el) => (st[el.dataset.s] = el.checked));
        ind.style = st;
      } else {
        const vis = {};
        body.querySelectorAll("[data-v]").forEach((el) => { if (!el.checked) vis[el.dataset.v] = false; });
        ind.visibility = Object.keys(vis).length ? vis : undefined;
      }
    };
    let timer;
    const preview = () => {
      clearTimeout(timer);
      timer = setTimeout(() => pane.render(false), 120);
    };
    const onEdit = () => { read(); preview(); };
    card.addEventListener("input", onEdit);
    card.addEventListener("change", onEdit);
    card.querySelector(".it-tabs").onclick = (e) => {
      const b = e.target.closest("[data-tab]");
      if (!b) return;
      tab = b.dataset.tab;
      draw();
    };
    const wirePick = () => card.querySelectorAll("[data-pick]").forEach((b) => {
      b.onclick = () => {
        this._onModalClose = null; // keep what's been changed so far
        this.closeModal();
        this.persist();
        this.pickAnchor(pane, ind.uid, b.dataset.pick);
      };
    });
    wirePick();
    this._onModalClose = () => {
      clearTimeout(timer);
      Object.assign(ind, structuredClone(before));
      pane.render(false);
    };
    card.querySelector("[data-cancel]").onclick = () => this.closeModal();
    card.querySelector("[data-reset]").onclick = () => {
      Object.assign(ind, { params: {}, colors: {}, tf: undefined, style: undefined, visibility: undefined });
      draw();
      preview();
    };
    card.querySelector("[data-ok]").onclick = () => {
      clearTimeout(timer);
      this._onModalClose = null;
      for (const k of ["tf", "style", "visibility"]) if (ind[k] === undefined) delete ind[k];
      this.closeModal();
      pane.render(false);
      this.persist();
    };
  }

  // Chart settings, laid out like the usual charting-app dialog: categories on the left, changes
  // preview on the charts at once, Cancel puts everything back, Ok keeps it.
  openSettings() {
    const before = structuredClone(this.settings);
    const DEFAULTS = {
      body: true, border: false, wick: true, bodyUp: null, bodyDown: null, borderUp: null, borderDown: null, wickUp: null, wickDown: null,
      legendOhlc: true, legendChange: true, legendQuote: false, legendIndValues: true, legendIndArgs: true,
      priceLine: true, priceLabel: true, countdown: true, utc: false, daySeparators: false,
      grid: "both", highLow: true, scalePriceOnly: true, nseHours: false, syncCrosshair: false, corpActions: true, journalMarks: true,
      bars: 3000, stayInDrawMode: false,
    };
    const v = { ...DEFAULTS, ...structuredClone(this.settings) };
    const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const hex = (c, fallback) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : /^#[0-9a-f]{6}$/i.test(fallback) ? fallback : "#888888");
    const PAGES = [
      ["appearance", loc("Appearance"), '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.8 0-1 .8-1.6 1.8-1.6h2.2a3.7 3.7 0 0 0 3.7-3.7C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.3" r="1.1"/><circle cx="14.5" cy="7.3" r="1.1"/>'],
      ["symbol", loc("Symbol"), '<path d="M8 4v16M16 4v16"/><rect x="5.5" y="8" width="5" height="7" rx="1"/><rect x="13.5" y="6" width="5" height="9" rx="1"/>'],
      ["status", loc("Status line"), '<path d="M4 7h16M4 12h10M4 17h13"/>'],
      ["scales", loc("Scales and lines"), '<path d="M19 4v16M19 8h-3M19 12h-5M19 16h-3M4 20h12"/>'],
      ["canvas", loc("Canvas"), '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 12h16M12 5v14"/>'],
      ["events", loc("Events"), '<rect x="4" y="5.5" width="16" height="14" rx="1.5"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/>'],
      ["network", loc("Network"), '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.5 3.6 5.3 3.6 8.5s-1.2 6-3.6 8.5c-2.4-2.5-3.6-5.3-3.6-8.5s1.2-6 3.6-8.5z"/>'],
      ["general", loc("General"), '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'],
    ];
    let page = this._settingsPage || "symbol";
    // The interface language is kept on this computer (i18n.js), not with the charts; Ok applies it.
    let pickedLang = savedLang();
    const langSelect = () => `<select class="st-select" data-lang>${[["auto", loc("Same as the system")], ...LANGS].map(([code, name]) => `<option value="${code}" ${code === pickedLang ? "selected" : ""}>${esc(name)}</option>`).join("")}</select>`;
    // The proxy is kept by the server (data/proxy.json), not with the charts: Ok sends it there and it
    // applies to the next request. Test connection tries what's typed in, before it's saved.
    const px = { mode: "system", manual: "", saved: null, inUse: "", env: "", desktop: false, results: null, testing: false, error: "" };
    const pxBody = () => {
      const opt = (mode, label, hint, extra = "") => `<label class="px-opt"><input type="radio" name="pxMode" value="${mode}" data-px-mode ${px.mode === mode ? "checked" : ""}><span class="px-dot"></span><span class="px-txt"><b>${esc(label)}</b><small>${esc(hint)}</small>${extra}</span></label>`;
      const sys = px.desktop
        ? loc("Your computer's proxy settings. The HTTPS_PROXY environment variable comes first when it's set.")
        : loc("The HTTPS_PROXY and HTTP_PROXY environment variables, when they're set.");
      const manualInput = `<input class="st-input px-addr" data-px-manual value="${esc(px.manual)}" placeholder="127.0.0.1:8080, socks5://127.0.0.1:1080" spellcheck="false" autocomplete="off" ${px.mode === "manual" ? "" : "disabled"}>`;
      const results = px.results
        ? `<div class="px-sum">${esc(loc("{n} of {total} sources answer.", { n: px.results.filter((r) => r.ok).length, total: px.results.length }))}</div><div class="px-list">${px.results.map((r) =>
            `<div class="px-r ${r.ok ? "ok" : "bad"}"><span class="px-st"></span><span class="px-src">${esc(r.source)}</span><span class="px-what">${esc(loc(r.what))}</span><span class="px-ms" title="${esc(r.ok ? "" : r.error || "")}">${r.ok ? esc(loc("{ms} ms", { ms: r.ms })) : r.status ? esc(loc("Error {status}", { status: r.status })) : esc(loc("No answer"))}</span></div>`).join("")}</div>`
        : "";
      return head(loc("Proxy")) +
        note(esc(loc("Every request OpenWick makes to the internet goes this way: prices, news, the calendar, logos and the update check. The app's own server on this computer is never proxied."))) +
        `<div class="px-opts">${opt("system", loc("Use system proxy"), sys)}${opt("manual", loc("Manual"), loc("An HTTP proxy as host:port, or a SOCKS5 proxy as socks5://host:port."), manualInput)}${opt("off", loc("Off"), loc("Connect directly, even when the computer has a proxy set."))}</div>` +
        (px.error ? `<div class="px-err">${esc(px.error)}</div>` : "") +
        `<div class="px-now">${esc(px.inUse ? loc("In use now: {proxy}", { proxy: px.inUse }) : loc("In use now: no proxy (direct connection)"))}</div>` +
        head(loc("Test connection")) +
        `<div class="st-row"><div class="st-label">${esc(loc("Checks which data sources answer with the choice above, before you save it."))}</div><div class="st-ctrls"><button class="btn" data-px-test ${px.testing ? "disabled" : ""}>${esc(px.testing ? loc("Testing…") : loc("Test connection"))}</button></div></div>` +
        `<div class="px-results">${results}</div>`;
    };
    const pxSetting = () => ({ mode: px.mode, manual: px.manual.trim() });
    const pxChanged = () => px.saved && (px.saved.mode !== px.mode || (px.mode === "manual" && px.saved.manual !== px.manual.trim()));
    const pxRedraw = () => {
      if (page !== "network") return;
      const at = document.activeElement?.matches?.("[data-px-manual]") ? document.activeElement.selectionStart : null;
      card.querySelector("#stBody").innerHTML = body();
      if (at != null) {
        const inp = card.querySelector("[data-px-manual]");
        inp?.focus();
        inp?.setSelectionRange(at, at);
      }
    };
    api.get("/api/proxy").then((st) => {
      Object.assign(px, { mode: st.mode, manual: st.manual || "", saved: { mode: st.mode, manual: st.manual || "" }, inUse: st.inUse || "", env: st.env || "", desktop: !!st.desktop });
      pxRedraw();
    }).catch(() => {});
    const badAddress = loc("Enter the proxy as host:port, or socks5://host:port");
    const check = (key, label) => `<label class="st-check"><input type="checkbox" data-k="${key}" ${v[key] !== false ? "checked" : ""}><span class="box"></span>${label ? `<span>${esc(label)}</span>` : ""}</label>`;
    const color = (key, fallbackVar, title) => `<label class="st-swatch" title="${esc(title)}"><input type="color" data-k="${key}" value="${hex(v[key], cssVar(fallbackVar))}"></label>`;
    const select = (key, opts) => `<select class="st-select" data-k="${key}">${opts.map(([val, txt]) => `<option value="${val}" ${String(v[key]) === String(val) ? "selected" : ""}>${esc(txt)}</option>`).join("")}</select>`;
    const row = (label, controls) => `<div class="st-row"><div class="st-label">${label}</div><div class="st-ctrls">${controls}</div></div>`;
    const head = (t) => `<div class="st-head">${esc(t)}</div>`;
    const span = (t) => `<span>${esc(t)}</span>`;
    const note = (t) => `<p class="st-note">${t}</p>`;
    const up = loc("Up"), down = loc("Down");
    // Appearance: the theme (theme.js), kept on this computer. Changes preview at once; Ok saves them
    // and Cancel puts the old look back.
    const thBefore = loadChoice();
    let th = thBefore;
    const thId = () => currentPreset(th);
    const SYMBOL_COLOURS = ["bodyUp", "bodyDown", "borderUp", "borderDown", "wickUp", "wickDown"];
    const thSwatch = (k, label) => {
      const pal = paletteOf(thId(), th.edits[thId()]);
      const edited = th.edits[thId()]?.[k] != null;
      const val = solid(pal[k], pal.chartBg);
      return `<span class="th-val ${edited ? "edited" : ""}"><span class="th-hex" data-hex="${k}">${val}</span><label class="st-swatch" title="${esc(label)}"><input type="color" data-th="${k}" value="${val}"></label></span>`;
    };
    const thCard = (p) => {
      const c = paletteOf(p.id, th.edits[p.id]);
      const vars = `--p-bg:${c.bg};--p-panel:${c.panel};--p-chart:${c.chartBg};--p-text:${c.text};--p-accent:${c.accent};--p-up:${c.upBody};--p-down:${c.downBody}`;
      return `<button class="th-card ${p.id === thId() ? "on" : ""}" data-preset="${p.id}" style="${esc(vars)}"><span class="th-prev"><span class="th-side"></span><span class="th-plot"><i class="u" style="height:38%;margin-top:14%"></i><i class="d" style="height:30%;margin-top:20%"></i><i class="u" style="height:44%;margin-top:4%"></i><i class="u" style="height:26%;margin-top:0"></i><b></b></span></span><span class="th-name">${esc(loc(p.name))}${th.edits[p.id] ? `<small>${esc(loc("changed"))}</small>` : ""}</span></button>`;
    };
    const appearance = () =>
      head(loc("Theme")) +
      `<div class="th-presets">${PRESETS.map(thCard).join("")}</div>` +
      (th.preset ? "" : note(esc(loc("Following your system's light or dark setting until you pick a theme.")))) +
      TOKEN_GROUPS.map(([g, list]) => head(loc(g)) + list.map(([k, label]) => row(span(loc(label)), thSwatch(k, loc(label)))).join("")).join("") +
      (SYMBOL_COLOURS.some((k) => v[k])
        ? `<div class="th-warn"><span>${esc(loc("Settings → Symbol has its own candle colours, and they come first."))}</span><button class="btn" data-th-symbol>${esc(loc("Use the theme's candle colours"))}</button></div>`
        : "") +
      `<div class="th-foot"><button class="btn" data-th-reset ${th.edits[thId()] ? "" : "disabled"}>${esc(loc("Reset to preset"))}</button><span>${esc(loc("Saved on this computer. Every OpenWick page and pop-up uses it."))}</span></div>`;
    const body = () => ({
      appearance: appearance(),
      symbol: head(loc("Candles")) +
        row(check("body", loc("Body")), color("bodyUp", "--candle-up", up) + color("bodyDown", "--candle-down", down)) +
        row(check("border", loc("Borders")), color("borderUp", "--candle-up", up) + color("borderDown", "--candle-down", down)) +
        row(check("wick", loc("Wick")), color("wickUp", "--wick-up", up) + color("wickDown", "--wick-down", down)) +
        note(esc(loc("Colours apply to candles, hollow candles and bars. Colours you don't change here follow the theme (Appearance), which also sets the line chart colour."))),
      status: head(loc("Symbol")) + row(check("legendOhlc", loc("OHLC values")), "") + row(check("legendChange", loc("Bar change values")), "") + row(check("legendQuote", loc("Data source and delay")), "") +
        head(loc("Indicators")) + row(check("legendIndArgs", loc("Arguments")), "") + row(check("legendIndValues", loc("Values")), ""),
      scales: head(loc("Price scale")) + row(check("priceLine", loc("Last price line")), "") + row(check("priceLabel", loc("Last price label")), "") + row(check("countdown", loc("Countdown to bar close (under the last price label; also the clock below the price scale)")), "") + row(check("highLow", loc("High and low price labels (bars in view)")), "") + row(check("scalePriceOnly", loc("Scale price chart only (lines on the price chart don't stretch it)")), "") +
        head(loc("Time scale")) + row(span(loc("Time zone")), select("utc", [["false", loc("My local time")], ["true", "UTC"]])) +
        row(check("daySeparators", loc("Day separators (intraday)")), ""),
      canvas: head(loc("Chart basic styles")) + row(span(loc("Grid lines")), select("grid", [["both", loc("Vert and horz")], ["v", loc("Vert only")], ["h", loc("Horz only")], ["none", loc("None")]])) +
        row(check("nseHours", loc("Shade {exchange} hours on crypto and forex (intraday)", { exchange: loc(EXCHANGES[homeExchange()].name) })), "") +
        head(loc("Crosshair")) + row(check("syncCrosshair", loc("Sync crosshair across charts")), ""),
      events: head(loc("On the chart")) + row(check("corpActions", loc("Dividends and splits")), "") +
        note(esc(loc("Marked under the bar as D (dividend) and S (split), for UK, Japanese, German, Hong Kong and Indian stocks (the US price feed doesn't list them)."))) +
        row(check("journalMarks", loc("My trades from the Journal")), "") +
        note(esc(loc("An arrow where each trade you imported on the Journal page opened, and a dot with its result where it closed."))),
      network: pxBody(),
      general: head(loc("Language")) + row(span(loc("Interface language")), langSelect()) +
        head(loc("Data")) + row(span(loc("Bars to load per chart")), `<input class="st-input" type="number" data-k="bars" min="200" max="20000" step="100" value="${Number(v.bars) || 3000}">`) +
        head(loc("Drawing")) + row(span(loc("After placing a drawing")), select("stayInDrawMode", [["false", loc("Back to cursor")], ["true", loc("Keep the tool")]])) +
        head(loc("Markets")) + row(span(loc("The markets you follow and your home market")), `<button class="btn" data-setup>${loc("Change…")}</button>`) +
        note(loc("Press {key} on the chart for the list of keyboard shortcuts.", { key: "<kbd>?</kbd>" })) + note(esc(loc("Everything you save stays on your computer, in your OpenWick data folder."))) +
        (window.openwickDesktop ? head(loc("Desktop app")) + row(esc(loc("Interface size")), `<select class="st-input" data-zoom><option value="auto">${loc("Auto (fits your screen)")}</option>` + [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((z) => `<option value="${z}">${Math.round(z * 100)}%</option>`).join("") + "</select>") + `<div class="st-desk"><button class="btn" data-desk="checkForUpdates">${loc("Check for updates")}</button><button class="btn" data-desk="openDataFolder">${loc("Open data folder")}</button><button class="btn" data-desk="about">${loc("About OpenWick")}</button></div>` : "") +
        note(esc(loc("OpenWick, created by Sourav Chakraborty and the OpenWick contributors. Open source under the MIT licence."))) +
        // A quiet link to the project on GitHub (the desktop app opens it in the browser).
        note(`<a href="https://github.com/openwickhq/OpenWick" target="_blank" rel="noopener">${esc(loc("Star OpenWick on GitHub"))}</a>`) +
        note(loc("Charts are drawn with {name}'s open-source Lightweight Charts™ library (Apache 2.0, see NOTICE).", { name: '<a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView</a>' })),
    })[page];
    const card = this.modal(
      loc("Settings"),
      `<div class="st"><nav class="st-nav">${PAGES.map(([id, name, icon]) => `<button data-page="${id}" class="${id === page ? "on" : ""}"><svg viewBox="0 0 24 24">${icon}</svg><span>${name}</span></button>`).join("")}</nav><div class="st-body" id="stBody">${body()}</div></div>`,
      { wide: true, foot: `<button class="btn st-reset" data-reset>${loc("Reset to defaults")}</button><span class="spacer"></span><button class="btn" data-cancel>${loc("Cancel")}</button><button class="btn primary" data-ok>${loc("OK")}</button>` },
    );
    card.classList.add("st-card");
    const read = () => {
      for (const el of card.querySelectorAll("[data-k]")) {
        const k = el.dataset.k;
        if (el.type === "checkbox") v[k] = el.checked;
        else if (el.type === "color") v[k] = el.value.toLowerCase() === hex(null, cssVar(`--${/^wick/.test(k) ? "wick" : "candle"}-${/Down$/.test(k) ? "down" : "up"}`)).toLowerCase() && v[k] == null ? null : el.value;
        else if (el.type === "number") v[k] = Math.max(200, Math.min(20000, Number(el.value) || 3000));
        else v[k] = el.value === "true" ? true : el.value === "false" ? false : el.value;
      }
    };
    const preview = () => {
      const { utc, bars, ...live } = v; // these two need the data reloaded, so they wait for Ok
      Object.assign(this.settings, live);
      this.panes.forEach((p) => p.applyTheme());
    };
    const draw = () => {
      card.querySelector("#stBody").innerHTML = body();
      syncZoom();
      card.querySelectorAll(".st-nav button").forEach((b) => b.classList.toggle("on", b.dataset.page === page));
    };
    card.querySelector(".st-nav").onclick = (e) => {
      const b = e.target.closest("[data-page]");
      if (!b) return;
      page = this._settingsPage = b.dataset.page;
      draw();
    };
    // Desktop app: show the interface size in use, and change it straight away.
    const syncZoom = async () => {
      const sel = card.querySelector("[data-zoom]");
      if (!sel || !window.openwickDesktop?.getZoom) return;
      const z = await window.openwickDesktop.getZoom();
      sel.value = String(z.setting);
      sel.options[0].textContent = loc("Auto (fits your screen: {pct}%)", { pct: Math.round(z.auto * 100) });
    };
    syncZoom();
    card.addEventListener("change", async (e) => {
      if (!e.target.matches("[data-zoom]")) return;
      e.stopPropagation();
      await window.openwickDesktop.setZoom(e.target.value === "auto" ? "auto" : Number(e.target.value));
    }, true);
    card.addEventListener("click", (e) => {
      const b = e.target.closest("[data-desk]");
      if (b) window.openwickDesktop?.[b.dataset.desk]?.();
      if (e.target.closest("[data-setup]")) {
        this.closeModal();
        this.runSetup();
      }
    });
    card.addEventListener("change", (e) => {
      if (e.target.matches("[data-lang]")) pickedLang = e.target.value;
      if (e.target.matches("[data-px-mode]")) {
        px.mode = e.target.value;
        px.error = "";
        px.results = null;
        pxRedraw();
        if (px.mode === "manual") card.querySelector("[data-px-manual]")?.focus();
      }
    }, true);
    card.addEventListener("input", (e) => {
      if (!e.target.matches("[data-px-manual]")) return;
      px.manual = e.target.value;
      if (px.error) {
        px.error = "";
        card.querySelector(".px-err")?.remove();
      }
    }, true);
    card.addEventListener("click", async (e) => {
      if (!e.target.closest("[data-px-test]") || px.testing) return;
      px.testing = true;
      px.error = "";
      px.results = null;
      pxRedraw();
      try {
        const r = await api.post("/api/proxy/test", pxSetting());
        px.results = r.results;
      } catch {
        px.error = px.mode === "manual" ? badAddress : loc("The test couldn't run. Is OpenWick still running?");
      }
      px.testing = false;
      pxRedraw();
    });
    // Appearance: a colour changes as the picker moves (without redrawing the page, which would close
    // the picker); a preset or reset redraws it.
    const thOnColour = (el) => {
      const id = thId(), k = el.dataset.th;
      const base = PRESET_BY_ID[id].colors;
      if (!th.preset) th = pick(th, id);
      th = setEdit(th, id, k, el.value.toLowerCase() === solid(base[k], base.chartBg) ? null : el.value);
      applyChoice(th);
      const hexEl = card.querySelector(`[data-hex="${k}"]`);
      if (hexEl) hexEl.textContent = el.value;
      el.closest(".th-val")?.classList.toggle("edited", th.edits[id]?.[k] != null);
      const reset = card.querySelector("[data-th-reset]");
      if (reset) reset.disabled = !th.edits[id];
    };
    card.addEventListener("input", (e) => {
      if (e.target.matches("[data-th]")) return thOnColour(e.target);
    }, true);
    card.addEventListener("change", (e) => {
      if (!e.target.matches("[data-th]")) return;
      thOnColour(e.target);
      draw();
    }, true);
    card.addEventListener("click", (e) => {
      const c = e.target.closest(".th-card[data-preset]");
      if (c) {
        th = pick(th, c.dataset.preset);
        applyChoice(th);
        return draw();
      }
      if (e.target.closest("[data-th-reset]")) {
        th = resetEdits(th, thId());
        applyChoice(th);
        return draw();
      }
      if (e.target.closest("[data-th-symbol]")) {
        for (const k of SYMBOL_COLOURS) v[k] = null;
        preview();
        draw();
      }
    });
    card.addEventListener("input", (e) => { if (e.target.matches("[data-th]")) return; read(); preview(); });
    card.addEventListener("change", (e) => { if (e.target.matches("[data-th]")) return; read(); preview(); });
    // Closing any way other than Ok (Cancel, ×, Esc, clicking outside) puts the old settings back.
    this._onModalClose = () => {
      for (const k of Object.keys(this.settings)) if (!(k in before)) delete this.settings[k];
      Object.assign(this.settings, before);
      applyChoice(thBefore);
      this.panes.forEach((p) => p.applyTheme());
    };
    card.querySelector("[data-cancel]").onclick = () => this.closeModal();
    card.querySelector("[data-reset]").onclick = () => {
      Object.assign(v, structuredClone(DEFAULTS));
      draw();
      preview();
    };
    card.querySelector("[data-ok]").onclick = async () => {
      if (pxChanged()) {
        try {
          await api.put("/api/proxy", pxSetting());
        } catch {
          px.error = badAddress;
          page = this._settingsPage = "network";
          draw();
          return;
        }
      }
      read();
      const reload = v.utc !== before.utc || v.bars !== before.bars || v.corpActions !== before.corpActions;
      this._onModalClose = null;
      if (JSON.stringify(th) !== JSON.stringify(thBefore)) saveChoice(th);
      Object.assign(this.settings, v);
      this.closeModal();
      this.persist();
      if (pickedLang !== savedLang()) {
        // A new language: the page loads again in it, once the charts are saved.
        setLang(pickedLang);
        return this.flushSave().finally(() => location.reload());
      }
      if (reload) this.panes.forEach((p) => p.load({ keepView: true }));
      else this.panes.forEach((p) => p.applyTheme());
    };
  }

  syncCrosshair(src, p) {
    const utc = src.timeOfLogical(p.logical);
    for (const pane of this.panes) {
      if (pane === src || !pane.shown.length) continue;
      const l = pane.logicalOf(utc);
      const i = Math.max(0, Math.min(pane.shown.length - 1, Math.round(l)));
      const b = pane.shown[i];
      if (b) pane.chart.setCrosshairPosition(b.close, pane.times[i], pane.main);
    }
  }

  exportCsv() {
    const p = this.active;
    const extra = {};
    for (const ind of p.cfg.indicators) {
      const def = BY_ID[ind.id];
      const res = p.indResults[ind.uid] || {};
      for (const o of def?.outputs || [])
        if (Array.isArray(res[o.key])) extra[`${ind.id}_${o.key}`] = res[o.key];
    }
    download(`${ticker(p.cfg.symbol)}-${p.cfg.tf}.csv`, toCsv(p.shown, extra));
  }

  // Settings → General → Markets: the first-run setup again. Adds the watchlists of newly ticked
  // markets (never replacing a list) and moves the home market.
  async runSetup() {
    let current = {};
    try {
      current = (await api.get("/api/setup")) || {};
    } catch {
      /* start from the guess */
    }
    const choice = await openSetup({ again: true, current: { ...current, home: current.home || countryCode(), lists: this.state.watchlists } });
    if (!choice) return;
    const add = starterLists(choice, this.state.watchlists || {});
    if (Object.keys(add).length) {
      this.state.watchlists = { ...this.state.watchlists, ...add };
      await api.put("/api/state", { watchlists: this.state.watchlists });
    }
    await api.post("/api/setup", choice).catch(() => {});
    localStorage.setItem("ow.country", choice.home);
    location.reload();
  }

  // Reset chart view: the active chart, or every chart when they're synced.
  resetView() {
    const panes = this.settings.syncSymbol ? this.panes : [this.active];
    for (const p of panes) p?.resetView();
    document.querySelectorAll("#rangeButtons button").forEach((b) => b.classList.remove("active"));
  }

  // ---------- keys ----------
  bindKeys() {
    document.addEventListener("keydown", (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(
        document.activeElement?.tagName,
      );
      if (e.key === "Escape") {
        if (!$("#modal").classList.contains("hidden")) return this.closeModal();
        // A quick measure (Shift + click) goes first.
        if (this.panes.map((p) => p.clearMeasure()).some(Boolean)) return;
        if (this.tool !== "cursor") return this.setTool("cursor");
        if (this.active?.drawings.selected) {
          this.active.drawings.selected = null;
          this.active.drawings.update();
        }
        return;
      }
      // Alt+letter picks a drawing tool (Alt+T trend line, Alt+H horizontal line…).
      const drawTool = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !typing && DRAW_KEYS[e.code];
      if (drawTool) {
        e.preventDefault();
        return this.pickDrawTool(drawTool);
      }
      // Alt+R resets the chart view, as in most charting apps.
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyR" && !typing) {
        e.preventDefault();
        return this.resetView();
      }
      const modalOpen = !$("#modal").classList.contains("hidden");
      // Alt+A: an alert on the selected line or rectangle, or a new one.
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "KeyA" && !typing && !modalOpen) {
        e.preventDefault();
        const d = this.active?.drawings.selected;
        return d && (d.type === "rect" || this.lineOperandFor(d)) ? this.alertOnSelectedDrawing() : this.panels.openAlertDialog();
      }
      // Alt+Shift+H hides or shows every drawing, Alt+Shift+L locks or unlocks them, Alt+Shift+S saves an image.
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && !typing && !modalOpen) {
        const act = { KeyH: () => this.active?.toggleAllDrawings("hidden"), KeyL: () => this.active?.toggleAllDrawings("locked"), KeyS: () => $("#snapBtn").click() }[e.code];
        if (act) {
          e.preventDefault();
          return act();
        }
      }
      // Ctrl+D clones the selected drawing; Ctrl+C copies it and Ctrl+V pastes it (on any chart).
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !typing && !modalOpen) {
        const sel = this.active?.drawings.selected;
        if (e.code === "KeyD" && sel) {
          e.preventDefault();
          return this.active.cloneDrawing(sel);
        }
        if (e.code === "KeyC" && sel && !String(getSelection?.() || "")) {
          e.preventDefault();
          this.drawingClipboard = structuredClone(sel);
          return this.toast(loc("{name} copied. Ctrl+V pastes it on any chart.", { name: esc(loc(TOOL_BY_ID[sel.type]?.label || "Drawing")) }));
        }
        if (e.code === "KeyV" && this.drawingClipboard) {
          e.preventDefault();
          return this.active?.pasteDrawing();
        }
      }
      // Ctrl+S saves the layout (asks for a name the first time).
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === "KeyS") {
        e.preventDefault();
        if ($("#modal").classList.contains("hidden")) this.saveLayout();
        return;
      }
      // Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo (Cmd on a Mac), when no text box or dialog has focus.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing && $("#modal").classList.contains("hidden")) {
        if (e.code === "KeyZ" && !e.shiftKey) { e.preventDefault(); return this.undo(); }
        if (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey)) { e.preventDefault(); return this.redo(); }
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        this.active?.deleteSelectedDrawing()
      ) {
        e.preventDefault();
        return;
      }
      if (!$("#modal").classList.contains("hidden")) return;
      if (e.key === "?") {
        e.preventDefault();
        return this.openShortcuts();
      }
      // "/" opens the indicator picker.
      if (e.key === "/") {
        e.preventDefault();
        return this.openIndicatorPicker();
      }
      // Arrow keys move the selected drawing a pixel at a time (Shift: ten).
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow && this.active?.drawings.selected) {
        const k = e.shiftKey ? 10 : 1;
        if (this.active.nudgeDrawing(arrow[0] * k, arrow[1] * k)) e.preventDefault();
        return;
      }
      // A number (or a comma) changes the interval; letters search for a symbol.
      if (/^[0-9,]$/.test(e.key)) {
        e.preventDefault();
        return this.openIntervalBox(e.key === "," ? "" : e.key);
      }
      if (/^[a-z^]$/i.test(e.key)) {
        e.preventDefault();
        this.openSymbolSearch(e.key.toUpperCase());
      }
    });
  }

  // The box that opens when you type a number over the chart: "15" Enter is 15 minutes, "4h" four
  // hours, "1D" a day. It shows what it will switch to as you type.
  openIntervalBox(initial = "") {
    document.querySelector(".tf-type")?.remove();
    const box = document.createElement("div");
    box.className = "tf-type";
    box.innerHTML = `<div class="tt-h">${loc("Change interval")}</div><input maxlength="8" autocomplete="off" spellcheck="false" /><div class="tt-hint"></div>`;
    const r = (this.active?.el || document.body).getBoundingClientRect();
    box.style.left = `${r.left + r.width / 2}px`;
    box.style.top = `${r.top + Math.min(r.height * 0.35, 260)}px`;
    document.body.appendChild(box);
    const input = box.querySelector("input"),
      hint = box.querySelector(".tt-hint");
    const read = () => {
      const tf = parseIntervalInput(input.value);
      try {
        if (tf) parseTf(tf);
        return tf;
      } catch {
        return null;
      }
    };
    const show = () => {
      const tf = read();
      hint.textContent = input.value ? (tf ? tfName(tf) : loc("Not an interval. Try 15, 4h, 1D or 1W")) : "15, 4h, 1D, 1W, 1M…";
      hint.classList.toggle("bad", !!input.value && !tf);
    };
    const close = () => box.remove();
    input.value = initial;
    input.oninput = show;
    input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") return close();
      if (e.key !== "Enter") return;
      const tf = read();
      if (!tf) return;
      close();
      if (tf !== this.active?.cfg.tf) this.setTf(tf);
    };
    input.onblur = close;
    show();
    input.focus();
  }

  openShortcuts() {
    const sections = shortcutSections(DRAW_KEYS, (id) => (TOOL_BY_ID[id]?.label ? loc(TOOL_BY_ID[id].label) : id));
    const kbd = (k) => k.split(/\s+\/\s+/).map((alt) => alt.split(/\s*\+\s*/).map((x) => `<kbd>${esc(x === "Arrow keys" ? loc(x) : x)}</kbd>`).join("<i>+</i>")).join(`<i class="or">${loc("or")}</i>`);
    const card = this.modal(
      loc("Keyboard shortcuts"),
      `<div class="sc-grid">${sections.map((sec) => `<section><h4>${esc(loc(sec.title))}</h4>${sec.rows.map(([k, what]) => `<div class="sc-row"><span>${esc(loc(what))}</span><span class="sc-keys">${/^(Type|Press|Right-click|Shift while|Ctrl while)/.test(k) ? `<em>${esc(loc(k))}</em>` : kbd(k)}</span></div>`).join("")}</section>`).join("")}</div><p class="hint-text">${loc("Use Cmd instead of Ctrl on a Mac.")}</p>`,
      { wide: true },
    );
    card.classList.add("sc-card");
  }

  // A drawn line as an alert condition: trend lines and rays are checked at the line's price on
  // each bar, on the server, so they fire with this tab closed.
  lineOperandFor(d) {
    const [a, b] = d.points;
    const line = (extend, label) => ({ kind: "line", label, line: { t1: a.time, p1: a.price, t2: b.time, p2: b.price, extend } });
    switch (d.type) {
      case "hline": return { kind: "value", v: Number(a.price.toPrecision(8)) };
      case "hray": return { kind: "line", label: "Horizontal ray", line: { t1: a.time, p1: a.price, t2: a.time + 1, p2: a.price, extend: "right" } };
      case "trend": return line("none", "Trend line (between its two points)");
      case "ray": return line("right", "Ray");
      case "extended": return line("both", "Extended line");
      case "channel": return line("none", "Channel's first line");
      case "arrow": return line("none", "Arrow (between its two points)");
      case "crossline": return { kind: "value", v: Number(a.price.toPrecision(8)) };
      default: return null;
    }
  }

  async alertOnRectangle(pane, d) {
    if (pane.replay) return this.toast(loc("Exit replay before creating a zone alert."));
    const x = d.points?.[0]?.price, y = d.points?.[1]?.price;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x === y)
      return this.toast(loc("Draw a rectangle with two different prices."), "err");
    const { symbol, tf } = pane.cfg;
    const ext = pane.extOn();
    const right = { low: Math.min(x, y), high: Math.max(x, y) };
    const title = `${symbol} · ${tf} · ${loc("Close enters fixed zone {low}–{high}", right)}`;
    const note = loc("Alert when one bar closes outside and the next closes inside. Only the prices are saved. Moving or deleting the rectangle won’t change the alert.");
    if (!(await ask(note, { title, ok: loc("Create alert") })) || pane.replay) return;
    try {
      await api.post("/api/alerts", { symbol, tf, ext, left: "close", op: "entersZone", right, trigger: "oncePerBarClose" });
      this.toast(loc("Alert created."));
      this.panels.showSide("alerts");
    } catch (e) {
      this.toast(e.message, "err");
    }
  }

  alertOnSelectedDrawing(pane = this.active) {
    const d = pane?.drawings.selected;
    if (!d) return this.toast(loc("Select a line or rectangle first."));
    if (d.type === "rect") return this.alertOnRectangle(pane, d);
    const right = this.lineOperandFor(d);
    if (!right) return this.toast(loc("Select a line or rectangle first."));
    this.panels.openAlertDialog({ rules: [{ left: { kind: "price", field: "close" }, op: "crosses", right }] });
  }

  // ---------- replay across charts ----------
  syncReplayFrom(pane, bar) {
    if (!bar) return;
    const end = bar.time + parseTf(pane.cfg.tf).seconds;
    for (const p of this.panes) if (p !== pane && p.bars.length && !(p.replay && !p.replay.follower)) p.replayTo(end);
  }
  onReplayStart(pane) {
    if (this.settings.syncReplay && !pane.replay?.follower) this.syncReplayFrom(pane, pane.bars[pane.replay.index]);
    this.syncToolbar();
    this.panels?.onReplayChange?.();
  }
  onReplayBar(pane, bar) {
    if (this.settings.syncReplay && !pane.replay?.follower) this.syncReplayFrom(pane, bar);
    this.panels?.onReplayBar?.(pane, bar);
  }
  onReplayStop(pane) {
    for (const p of this.panes) if (p !== pane && p.replay?.follower) p.stopReplay();
    this.syncToolbar();
    this.panels?.onReplayChange?.();
  }

  // ---------- prices, alerts, status ----------
  onPrice(symbol, price) {
    this.prices[symbol] = price;
    if (symbol === this.active?.cfg.symbol) this.updateTitle();
    for (const fn of this.priceListeners) fn(symbol, price);
  }

  listenAlerts() {
    const es = new EventSource("/api/events");
    // A watchlist changed in another tab or page (a stock page's "Add to watchlist", for example).
    es.addEventListener("watchlists", async (m) => {
      if (JSON.parse(m.data || "{}").from === TAB_ID || this.savePending) return;
      try {
        const fresh = await api.get("/api/state");
        if (!fresh?.watchlists) return;
        this.state.watchlists = fresh.watchlists;
        if (!fresh.watchlists[this.state.activeWatchlist]) this.state.activeWatchlist = Object.keys(fresh.watchlists)[0];
        this.panels?.reloadWatchlist?.();
      } catch {
        /* next change will try again */
      }
    });
    es.addEventListener("alert", (m) => {
      const e = JSON.parse(m.data);
      this.toast(`<b>${loc("Alert")}</b><br>${esc(e.text)}`, "alert", 12000);
      this.beep();
      if ("Notification" in window && Notification.permission === "granted")
        new Notification(loc("OpenWick alert"), { body: e.text });
      this.panels?.onAlertFired?.(e);
    });
  }

  beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.frequency.value = 880;
      g.gain.value = 0.08;
      o.start();
      o.stop(ctx.currentTime + 0.25);
    } catch {
      /* no audio */
    }
  }

  async checkHealth() {
    try {
      const h = await api.get("/api/health");
      const failing = Object.entries(h.providers || {})
        .filter(([, v]) => !v.ok)
        .map(([k]) => k);
      this.setStatus(
        failing.length ? "warn" : "ok",
        failing.length
          ? loc("Some sources are failing ({names}); fallbacks are in use.", { names: failing.join(", ") })
          : loc("All data sources responding"),
      );
    } catch {
      this.setStatus(
        "bad",
        loc("The local server is not responding. Is it still running?"),
      );
    }
  }
  // The data sources' health, shown in the markets menu (and the dot greys out when the local
  // server stops answering).
  setStatus(level, title) {
    this.health = { level, title };
    this.updateMarketDot();
  }

  // The top-right dot: the chart's market, green while it's open and red while it's closed.
  updateMarketDot() {
    const b = $("#mktBtn");
    if (!b || !this.active) return;
    const m = marketStatus(this.active.cfg.symbol);
    const offline = this.health?.level === "bad";
    b.classList.toggle("open", !offline && m.open === true);
    b.classList.toggle("closed", !offline && m.open === false);
    const line = offline ? this.health.title : m.open == null ? loc("Market hours aren't known for this symbol") : `${m.market}: ${m.text}`;
    b.title = `${line}\n${loc("Click for every market")}`;
    b.setAttribute("aria-label", line);
  }

  // Click the dot: every market, open or closed now, with the chart's own at the top.
  openMarketsMenu() {
    const old = document.querySelector(".mkt-menu");
    if (old) return old.remove();
    const dot = (open) => `<span class="mk-dot ${open ? "open" : open === false ? "closed" : ""}"></span>`;
    const row = (name, sub, st, cur = false) => `<div class="mk-row ${cur ? "cur" : ""}">${dot(st.open)}<span class="mk-name">${esc(name)}<small>${esc(sub)}</small></span><span class="mk-txt">${esc(st.text)}</span></div>`;
    const sym = this.active.cfg.symbol;
    const mine = marketStatus(sym);
    const fx = forexOpen();
    const m = document.createElement("div");
    m.className = "wl-menu mkt-menu";
    m.setAttribute("role", "menu");
    m.innerHTML = `<div class="mk-h">${loc("This chart")}</div>${row(ticker(sym), mine.market || "", mine.open == null ? { open: null, text: loc("Hours not known") } : mine, true)}
      <div class="mk-h">${loc("Markets")}</div>${PICKS.map((c) => row(placeName(c), loc(EXCHANGES[c.ex].name), exchangeStatus(c.ex), c.ex === mine.ex)).join("")}
      ${row(loc("Crypto"), loc("Every exchange"), { open: true, text: loc("Open 24/7") })}
      ${row(loc("Forex"), loc("Currencies and gold"), { open: fx, text: fx ? loc("Open · closes Friday 22:00 UTC") : loc("Closed · opens Sunday 22:00 UTC") })}
      <div class="mk-foot">${esc(loc("Times are each exchange's regular session. Holidays and special sessions are included where OpenWick has the exchange's published calendar."))}${this.health?.title ? `<br>${loc("Data: {status}", { status: esc(this.health.title) })}` : ""}</div>`;
    document.body.append(m);
    const r = $("#mktBtn").getBoundingClientRect();
    m.style.top = `${r.bottom + 6}px`;
    m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
    const close = (e) => {
      // The dot itself is left to its click, which closes the menu.
      if (e.type === "keydown" ? e.key !== "Escape" : m.contains(e.target) || $("#mktBtn").contains(e.target)) return;
      m.remove();
      document.removeEventListener("mousedown", close, true);
      document.removeEventListener("keydown", close, true);
    };
    setTimeout(() => {
      document.addEventListener("mousedown", close, true);
      document.addEventListener("keydown", close, true);
    });
  }

  toast(html, kind = "", ms = 3500) {
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    el.innerHTML = html;
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), ms);
  }
}

const app = new App();
window.app = app;
// A change made just before the page closes or is hidden is saved at once, not 0.4 s later.
window.addEventListener("pagehide", () => app.flushSave(true));
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && app.flushSave(true));
app.init().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="toast err" style="position:fixed;left:20px;bottom:20px">${loc("Startup failed: {error}", { error: esc(e.message) })}</div>`,
  );
});

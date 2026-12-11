// "Indicators, metrics and strategies": the picker opened from the top bar. Sections on the left
// (Favorites, Recently used and My scripts; Technicals and Fundamentals), tabs inside each, a
// search across all of them, and a star on every row to keep it in Favorites.
import { api, esc } from "./api.js";
import { INDICATORS, BY_ID } from "../lib/indicators.js";
import { EXAMPLE_STRATEGIES } from "../lib/backtest.js";
import { FUND_CATEGORIES } from "../lib/fund-metrics.js";
import { loc, locx } from "./i18n.js";
import { recentList } from "./fav-tools.js";
import { ask } from "./dialog.js";

const PROFILES = new Set(["vpvr", "svp"]);
const NOT_TECHNICAL = new Set(["Patterns", "Fundamentals", "Custom"]);
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/></svg>';
const NAV = [
  ["h", locx("Personal")],
  ["fav", locx("Favorites"), '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/></svg>'],
  ["recent", locx("Recently used"), '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>'],
  ["mine", locx("My scripts"), '<svg viewBox="0 0 24 24"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/></svg>'],
  ["h", locx("Built-in")],
  ["tech", locx("Technicals"), '<svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 3 6-8 3 3"/></svg>'],
  ["fund", locx("Fundamentals"), '<svg viewBox="0 0 24 24"><path d="M5 20V10M10 20V4M15 20v-7M20 20V8"/></svg>'],
];
const TABS = {
  tech: [locx("Indicators"), locx("Strategies"), locx("Profiles"), locx("Patterns")],
  fund: ["All", ...FUND_CATEGORIES],
};

// Every row the picker can show: { key, name, meta, run }.
function allItems(app) {
  const ind = (d, meta) => ({ key: d.id, name: d.name, meta, kind: "ind", d });
  const strat = (key, name, meta) => ({ key: `strat:${key}`, name, meta, kind: "strat", stratKey: key });
  const defs = INDICATORS.filter((d) => BY_ID[d.id] === d);
  const byName = (a, b) => a.name.localeCompare(b.name);
  const technicals = defs.filter((d) => !NOT_TECHNICAL.has(d.group) && !PROFILES.has(d.id)).map((d) => ind(d, d.group === "Quant (bonus)" ? "Quant" : d.group)).sort(byName);
  const saved = Object.keys(app.state.strategies || {}).map((n) => strat(`sv:${n}`, n, loc("Saved strategy")));
  return {
    Indicators: technicals,
    Strategies: [...Object.keys(EXAMPLE_STRATEGIES).map((n) => strat(`ex:${n}`, n, loc("Example strategy"))), ...saved],
    Profiles: defs.filter((d) => PROFILES.has(d.id)).map((d) => ind(d, loc("Volume profile"))),
    Patterns: defs.filter((d) => d.group === "Patterns").map((d) => ind(d, "Pattern")).sort(byName),
    fund: defs.filter((d) => d.fundamental).map((d) => ind(d, d.category)),
    mine: [...defs.filter((d) => d.group === "Custom" || d.id.startsWith("custom:")).map((d) => ind(d, loc("My indicator"))).sort(byName), ...saved],
  };
}

export function openIndicatorPicker(app) {
  const card = app.modal(
    loc("Indicators, metrics and strategies"),
    `<div class="ip">
      <label class="ip-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="ipQ" placeholder="${loc("Search")}" autocomplete="off" spellcheck="false"></label>
      <div class="ip-main">
        <nav class="ip-nav">${NAV.map(([k, label, icon]) => (k === "h" ? `<div class="ip-h">${loc(label)}</div>` : `<button data-sec="${k}">${icon}<span>${loc(label)}</span>${k === "mine" ? '<b class="ip-count" hidden></b>' : ""}</button>`)).join("")}</nav>
        <div class="ip-body"><div class="ip-tabs"></div><div class="ip-note"></div><div class="ip-col"><span>${loc("Script name")}</span><span></span></div><div class="ip-list"></div></div>
      </div>
    </div>`,
    {
      wide: true,
      foot: `<span class="hint-text" style="margin-right:auto">${loc("No limit per chart. Click to add; the window stays open. Your own indicators and strategies are under My scripts.")}</span>`,
    },
  );
  card.classList.add("ip-card");
  const q = card.querySelector("#ipQ"),
    nav = card.querySelector(".ip-nav"),
    tabsEl = card.querySelector(".ip-tabs"),
    note = card.querySelector(".ip-note"),
    list = card.querySelector(".ip-list");
  const recent = () => (Array.isArray(app.state.pickerRecent) ? app.state.pickerRecent : []);
  // The first time it opens, the picker starts on Recently used when there's something in it.
  const view = (app.pickerView ||= { sec: recent().length ? "recent" : "tech", tab: { tech: "Indicators", fund: "All" } });
  const favs = () => new Set(app.state.pickerFavorites || []);
  let items = allItems(app);

  const row = (it, fav) =>
    `<div class="ip-row" data-key="${esc(it.key)}"><button class="ip-star ${fav.has(it.key) ? "on" : ""}" data-star="${esc(it.key)}" title="${fav.has(it.key) ? loc("Remove from favorites") : loc("Add to favorites")}">${STAR}</button><span class="ip-name">${esc(it.name)}</span><span class="ip-meta">${esc(it.meta)}</span></div>`;
  const empty = (txt) => `<div class="ip-empty">${txt}</div>`;
  const flat = () => {
    const seen = new Map();
    for (const it of [...items.Indicators, ...items.Strategies, ...items.Profiles, ...items.Patterns, ...items.fund, ...items.mine]) if (!seen.has(it.key)) seen.set(it.key, it);
    return seen;
  };

  // Files that came into the custom folder from outside the app: they run only once you turn them on.
  const waiting = () => (Array.isArray(app.customWaiting) ? app.customWaiting : []);
  const waitingHtml = () =>
    waiting().length
      ? `<div class="ip-wait"><div class="ip-wait-h">${loc("Waiting for your OK")}</div><p>${loc("These files were added to your custom folder from outside OpenWick. A custom indicator can do anything on your computer, so turn one on only if you trust where it came from.")}</p>${waiting()
          .map((f) => `<div class="ip-wait-row"><span class="ip-name">${esc(f.replace(/\.js$/, ""))}</span><button class="ip-act" data-wait-view="${esc(f)}"><span>${loc("Read the code")}</span></button><button class="ip-act" data-wait-on="${esc(f)}"><span>${loc("Turn on")}</span></button><button class="ip-act" data-wait-del="${esc(f)}"><span>${loc("Delete")}</span></button></div>`)
          .join("")}</div>`
      : "";

  const draw = () => {
    const fav = favs();
    const count = nav.querySelector(".ip-count");
    count.hidden = !waiting().length;
    count.textContent = waiting().length || "";
    const term = q.value.trim().toLowerCase();
    nav.querySelectorAll("[data-sec]").forEach((b) => b.classList.toggle("on", !term && b.dataset.sec === view.sec));
    const tabs = term ? [] : TABS[view.sec] || [];
    tabsEl.innerHTML = tabs.map((t) => `<button data-tab="${esc(t)}" class="${view.tab[view.sec] === t ? "on" : ""}">${esc(loc(t))}</button>`).join("");
    tabsEl.classList.toggle("hidden", !tabs.length);
    note.innerHTML = "";
    if (term) {
      // Search: everything, grouped as in the sections
      const hits = [...flat().values()].filter((it) => `${it.name} ${it.meta} ${it.key}`.toLowerCase().includes(term));
      list.innerHTML = hits.length ? hits.map((it) => row(it, fav)).join("") : empty(loc("Nothing called “{q}”.", { q: esc(q.value.trim()) }));
      return;
    }
    let rows = [];
    if (view.sec === "fav") {
      const all = flat();
      rows = [...fav].map((k) => all.get(k)).filter(Boolean);
      if (!rows.length) return (list.innerHTML = empty(loc("Star an indicator, metric or strategy and it shows here.")));
    } else if (view.sec === "recent") {
      const all = flat();
      rows = recent().map((k) => all.get(k)).filter(Boolean);
      if (!rows.length) return (list.innerHTML = empty(loc("The indicators and strategies you add show here, the most recent first.")));
      list.innerHTML = rows.map((it) => row(it, fav)).join("") + `<div class="ip-acts ip-acts-end"><button class="ip-act" data-clear-recent><span>${loc("Clear the list")}</span></button></div>`;
      return;
    } else if (view.sec === "mine") {
      rows = items.mine;
      const acts = `<div class="ip-acts"><button class="ip-act" data-editor="new"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>${loc("New indicator")}</span></button><button class="ip-act" data-editor="strategy"><svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 4 8-9"/></svg><span>${loc("New strategy")}</span></button><button class="ip-act" data-editor="open"><svg viewBox="0 0 24 24"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/></svg><span>${loc("Script editor")}</span></button></div>`;
      return (list.innerHTML = waitingHtml() + acts + (rows.length ? rows.map((it) => row(it, fav)).join("") : empty(loc("Indicators and strategies you write in the Script editor, and strategies you save in the Strategy tester, show here."))));
    } else if (view.sec === "fund") {
      const t = view.tab.fund;
      rows = items.fund.filter((it) => t === "All" || it.meta === t);
      note.innerHTML = esc(loc("For stocks in all six countries, from each company's yearly and quarterly results, in its own currency. Each opens in its own pane under the chart."));
    } else {
      const t = view.tab.tech;
      rows = items[t] || [];
      if (t === "Strategies") note.innerHTML = esc(loc("Opens in the Strategy tester and runs on this chart."));
    }
    list.innerHTML = rows.map((it) => row(it, fav)).join("");
  };

  nav.onclick = (e) => {
    const b = e.target.closest("[data-sec]");
    if (!b) return;
    view.sec = b.dataset.sec;
    q.value = "";
    draw();
    list.scrollTop = 0;
  };
  tabsEl.onclick = (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    view.tab[view.sec] = b.dataset.tab;
    draw();
    list.scrollTop = 0;
  };
  q.oninput = draw;
  list.onclick = (e) => {
    const ed = e.target.closest("[data-editor]");
    if (ed) {
      app.closeModal();
      const k = ed.dataset.editor;
      return app.panels.openEditor(k === "new", k === "strategy" ? { template: "strat-ema" } : {});
    }
    const wait = e.target.closest("[data-wait-view],[data-wait-on],[data-wait-del]");
    if (wait) return decide(wait);
    if (e.target.closest("[data-clear-recent]")) {
      app.state.pickerRecent = [];
      app.persist();
      return draw();
    }
    const star = e.target.closest("[data-star]");
    if (star) {
      const f = favs();
      const k = star.dataset.star;
      f.has(k) ? f.delete(k) : f.add(k);
      app.state.pickerFavorites = [...f];
      app.persist();
      return draw();
    }
    const r = e.target.closest("[data-key]");
    const it = r && flat().get(r.dataset.key);
    if (!it) return;
    // Recently used: the list isn't redrawn now, so the rows don't move under the pointer.
    app.state.pickerRecent = recentList(app.state.pickerRecent, it.key);
    app.persist();
    if (it.kind === "strat") {
      app.closeModal();
      return app.panels.loadStrategy(it.stratKey);
    }
    const uid = app.active.addIndicator(it.d.id);
    const anchor = (it.d.inputs || []).find((i) => i.type === "time");
    if (anchor) {
      app.closeModal();
      app.pickAnchor(app.active, uid, anchor.key);
    } else {
      app.toast(loc("Added {name}", { name: esc(it.d.name) }));
      r.classList.add("added");
      setTimeout(() => r.classList.remove("added"), 600);
    }
  };
  async function decide(b) {
    const { waitView: view_, waitOn: on, waitDel: del } = b.dataset;
    if (view_) {
      app.closeModal();
      return app.panels.openEditor(false, { file: view_ });
    }
    const f = on || del;
    try {
      if (on) {
        const r = await api.post(`/api/custom/${encodeURIComponent(f)}/trust`, {});
        const loaded = r.ok && (await app.importCustom(f));
        if (r.error) app.toast(loc("Custom indicator {file} failed to load: {error}", { file: esc(f), error: esc(r.error) }), "err");
        else if (loaded) app.toast(loc("Turned on {name}", { name: esc(loaded.name || f) }));
      } else {
        if (!(await ask(loc("Delete {name}? This removes the file from your custom folder.", { name: esc(f) }), { ok: loc("Delete"), danger: true }))) return;
        await api.del(`/api/custom/${encodeURIComponent(f)}`);
      }
    } catch (e) {
      return app.toast(esc(e.message), "err");
    }
    app.customWaiting = waiting().filter((x) => x !== f);
    items = allItems(app);
    draw();
  }
  q.onkeydown = (e) => {
    if (e.key !== "Enter") return;
    list.querySelector(".ip-row")?.click();
  };
  draw();
  q.focus();
  items = allItems(app);
}

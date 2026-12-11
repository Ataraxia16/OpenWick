// Notes panel on the chart page: trading notes and investing ideas, saved in notes.json in the data
// folder on this computer (see lib/notes.js). Four kinds, each with what that kind of note needs:
//   Trade idea         long or short, entry, stop loss, target, status; risk, reward and R:R worked out
//   Investment thesis  fair value, horizon, conviction; upside from today's price worked out
//   Journal            what happened and what to do differently
//   Note               anything else
// Every note can be tied to a symbol, remembers the price when it was written, and saves itself as
// you type. The list shows the chart's symbol or everything, with a type filter and search.
// Two layouts share this code: the chart page's side panel (list and editor take turns in one
// box) and the Notes page (list on the left, the open note on the right).
import { api, esc, fmtPrice, fmtPct, ticker, download } from "./api.js";
import { localSearch } from "./sym-search.js";
import { ask } from "./dialog.js";
import { loc } from "./i18n.js";

const TYPES = [["trade", loc("Trade idea")], ["thesis", loc("Investment thesis")], ["journal", loc("Journal")], ["note", loc("Note")]];
const PLURAL = { trade: loc("Trade ideas"), thesis: loc("Investment theses"), journal: loc("Journal entries"), note: loc("Notes") };
const TYPE_NAME = Object.fromEntries(TYPES);
// The headings a new note starts with, in the interface language.
const TEMPLATE = {
  trade: loc("Setup\n- \n\nWhy now\n- \n\nWhen I'm wrong\n- \n\nPlan (entries, exits, size)\n- \n"),
  thesis: loc("The business\n- \n\nWhy it's worth more than the price\n- \n\nRisks\n- \n\nWhat would change my mind\n- \n"),
  journal: loc("What I did\n- \n\nWhat went well\n- \n\nWhat to do differently\n- \n"),
  note: "",
};
const STATUS = [["planned", loc("Planned")], ["open", loc("Open")], ["closed", loc("Closed")], ["cancelled", loc("Cancelled")]];
const HORIZON = [["months", loc("Months")], ["1-3y", loc("1–3 years")], ["3y+", loc("3+ years")]];
const CONVICTION = { low: loc("Low"), medium: loc("Medium"), high: loc("High") };
const CONVICTION_LINE = { low: loc("Low conviction"), medium: loc("Medium conviction"), high: loc("High conviction") };
const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 4 3H6l4-3zM12 13v7"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
};

const num = (v) => {
  if (v == null || v === "") return null;
  const x = Number(String(v).replace(/[,\s₹$]/g, ""));
  return Number.isFinite(x) ? x : null;
};
const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (!(m >= 0)) return "";
  if (m < 1) return loc("just now");
  if (m < 60) return loc("{n} min ago", { n: m });
  if (m < 1440) return loc("{n} h ago", { n: Math.round(m / 60) });
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: m > 365 * 1440 ? "numeric" : undefined });
};
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// Risk, reward and R:R of a trade idea, and its result once closed. Percentages are of the entry.
export function tradeMath(t) {
  const { entry, stop, target, exit } = t || {};
  if (!(entry > 0)) return {};
  const dir = t.side === "short" ? -1 : 1;
  const risk = stop != null ? ((entry - stop) / entry) * 100 * dir : null;
  const reward = target != null ? ((target - entry) / entry) * 100 * dir : null;
  const out = { risk, reward };
  if (risk != null && risk <= 0) out.badStop = true;
  if (risk > 0 && reward != null) out.rr = reward / risk;
  if (exit != null) {
    out.result = ((exit - entry) / entry) * 100 * dir;
    if (risk > 0) out.r = out.result / risk;
  }
  return out;
}

// Side panel on the chart page.
export const notesPanel = (side, app) => notesView({ listEl: side, editEl: side, app });

// `app` gives the chart's symbol (app.active), prices (app.prices) and setSymbol; the Notes page
// passes a stand-in with no chart. With separate listEl and editEl, both show at once.
export function notesView({ listEl, editEl, app, onPick }) {
  const page = listEl !== editEl;
  let notes = null;
  let editing = null; // the note open in the editor
  let dirty = false, saveTimer = null;
  let scope = "symbol", typeFilter = "all", query = "", symFilter = "";
  const chartSym = () => app.active?.cfg.symbol || null;
  const label = (s) => (s ? ticker(s).replace(/\.(NS|BO)$/, "") : "");
  const priceOf = (s) => (s ? app.prices?.[s] ?? (app.active?.cfg.symbol === s ? app.active?.bars?.at(-1)?.close : null) : null);
  const $ = (q) => editEl.querySelector(q) || listEl.querySelector(q);

  async function render() {
    if (!notes) {
      listEl.innerHTML = `<div class="pad hint-text">${loc("Loading notes…")}</div>`;
      try {
        notes = (await api.get("/api/notes")).notes || [];
      } catch (e) {
        listEl.innerHTML = `<div class="pad hint-text">${loc("Notes aren't loading right now ({error}).", { error: esc(e.message) })}</div>`;
        notes = null;
        return;
      }
    }
    if (page) {
      drawList();
      editing ? drawEditor() : drawPlaceholder();
    } else editing ? drawEditor() : drawList();
    onPick?.(notes);
  }
  function drawPlaceholder() {
    editEl.innerHTML = `<div class="nt-pick"><b>${notes.length ? loc("Pick a note on the left, or start a new one.") : loc("Your first note")}</b><span>${loc("Write down a trade plan before you take it, why you bought a stock, or what you learned today. Notes stay on this computer.")}</span><button class="btn primary" id="ntNew2">${loc("+ New note")}</button></div>`;
    editEl.querySelector("#ntNew2").onclick = () => openEditor(null);
  }

  // ---------- list ----------
  function visible() {
    const s = chartSym(), q = query.trim().toLowerCase();
    return notes
      .filter((n) => scope === "all" || !s || n.symbol === s)
      .filter((n) => !symFilter || n.symbol === symFilter)
      .filter((n) => typeFilter === "all" || n.type === typeFilter)
      .filter((n) => !q || [n.title, n.body, label(n.symbol), ...(n.tags || [])].join(" ").toLowerCase().includes(q))
      .sort((a, b) => (b.pinned - a.pinned) || Date.parse(b.updated) - Date.parse(a.updated));
  }
  function meta(n) {
    if (n.type === "trade" && n.trade) {
      const t = n.trade, m = tradeMath(t);
      const bits = [`<b class="${t.side === "short" ? "down" : "up"}">${t.side === "short" ? loc("Short") : loc("Long")}</b>`];
      if (t.entry != null) bits.push(loc("Entry {price}", { price: fmtPrice(t.entry) }));
      if (t.stop != null) bits.push(loc("SL {price}", { price: fmtPrice(t.stop) }));
      if (t.target != null) bits.push(loc("Target {price}", { price: fmtPrice(t.target) }));
      if (m.rr != null) bits.push(`R:R ${m.rr.toFixed(1)}`);
      if (t.status === "closed" && m.result != null) bits.push(`<b class="${m.result >= 0 ? "up" : "down"}">${fmtPct(m.result)}${m.r != null ? ` (${m.r >= 0 ? "+" : ""}${m.r.toFixed(1)}R)` : ""}</b>`);
      else bits.push(STATUS.find(([k]) => k === t.status)?.[1] || loc("Planned"));
      return bits.join(" · ");
    }
    if (n.type === "thesis" && n.thesis) {
      const t = n.thesis, now = priceOf(n.symbol);
      const bits = [];
      if (t.fairValue != null) bits.push(loc("Fair value {price}", { price: fmtPrice(t.fairValue) }));
      if (t.fairValue != null && now) bits.push(`<b class="${t.fairValue >= now ? "up" : "down"}">${t.fairValue >= now ? loc("{pct} upside", { pct: fmtPct(((t.fairValue - now) / now) * 100) }) : loc("{pct} downside", { pct: fmtPct(((t.fairValue - now) / now) * 100) })}</b>`);
      bits.push(CONVICTION_LINE[t.conviction] || "");
      return bits.join(" · ");
    }
    const text = (n.body || "").replace(/\s+/g, " ").trim();
    return esc(text.length > 120 ? `${text.slice(0, 120)}…` : text);
  }
  function sinceNoted(n) {
    const now = priceOf(n.symbol);
    if (!n.priceAt || !now) return "";
    const ch = ((now - n.priceAt) / n.priceAt) * 100;
    return `<span class="nt-since" title="${loc("Price when written, and the move since")}">${loc("{price} then", { price: fmtPrice(n.priceAt) })} · <b class="${ch >= 0 ? "up" : "down"}">${loc("{pct} since", { pct: fmtPct(ch) })}</b></span>`;
  }
  function card(n) {
    const title = n.title || (n.body || "").trim().split("\n")[0] || TYPE_NAME[n.type];
    return `<div class="nt-card ${editing?.id === n.id ? "sel" : ""}" data-id="${esc(n.id)}">
      <div class="nt-c-top"><span class="nt-type t-${n.type}">${TYPE_NAME[n.type]}</span>${n.symbol ? `<button class="nt-sym" data-sym="${esc(n.symbol)}" title="${loc("Open {symbol} on the chart", { symbol: esc(label(n.symbol)) })}">${esc(label(n.symbol))}</button>` : ""}${n.pinned ? `<span class="nt-pinned" title="${loc("Pinned")}">${ICON.pin}</span>` : ""}<span class="spacer"></span><span class="nt-when">${esc(ago(n.updated))}</span></div>
      <div class="nt-c-title">${esc(title)}</div>
      <div class="nt-c-meta">${meta(n)}</div>
      ${n.tags?.length ? `<div class="nt-tags">${n.tags.map((t) => `<span>#${esc(t)}</span>`).join("")}</div>` : ""}
      ${sinceNoted(n)}
    </div>`;
  }
  function drawCards() {
    const list = visible(), s = chartSym();
    const box = listEl.querySelector("#ntCards");
    if (!box) return;
    box.innerHTML = list.map(card).join("") || `<div class="nt-empty">${
      notes.length && !query && scope === "symbol" && s
        ? loc("No notes on {symbol} yet.", { symbol: esc(label(s)) })
        : query || typeFilter !== "all" ? loc("No notes match.") : loc("No notes yet.")
    }${
      // On the Notes page the empty editor beside the list already explains what notes are for.
      page && !notes.length ? "" : `<br><span>${loc("Write down a trade plan before you take it, why you bought a stock, or what you learned today. Notes stay on this computer.")}</span>`
    }</div>`;
  }
  function drawList() {
    const s = chartSym();
    const syms = [...new Set(notes.map((n) => n.symbol).filter(Boolean))].sort((a, b) => label(a).localeCompare(label(b)));
    if (symFilter && !syms.includes(symFilter)) symFilter = "";
    listEl.innerHTML = `${page ? "" : `<div class="wl-top nt-top"><span class="wl-label">${loc("Notes")}</span><span class="spacer"></span><button class="tb icon" id="ntExport" title="${loc("Download all notes (Markdown)")}">${ICON.save}</button><button class="btn small primary" id="ntNew">${loc("+ New note")}</button></div>`}
      <div class="nt-filters">
        ${s ? `<div class="nt-seg"><button data-scope="symbol" class="${scope === "symbol" ? "active" : ""}">${esc(label(s))}</button><button data-scope="all" class="${scope === "all" ? "active" : ""}">${loc("All notes")}</button></div>`
          : `<select class="in" id="ntSymF"><option value="">${loc("All symbols")}</option>${syms.map((x) => `<option value="${esc(x)}">${esc(label(x))}</option>`).join("")}</select>`}
        <select class="in" id="ntType"><option value="all">${loc("All kinds")}</option>${TYPES.map(([k]) => `<option value="${k}">${PLURAL[k]}</option>`).join("")}</select>
      </div>
      <div class="nt-search"><input class="in" id="ntQ" placeholder="${loc("Search notes and #tags")}" value="${esc(query)}" /></div>
      <div class="nt-cards" id="ntCards"></div>`;
    listEl.querySelector("#ntType").value = typeFilter;
    drawCards();
    if (!page) {
      listEl.querySelector("#ntNew").onclick = () => openEditor(null);
      listEl.querySelector("#ntExport").onclick = exportAll;
    }
    const seg = listEl.querySelector(".nt-filters .nt-seg");
    if (seg) seg.onclick = (e) => {
      const b = e.target.closest("[data-scope]");
      if (!b) return;
      scope = b.dataset.scope;
      drawList();
    };
    const symF = listEl.querySelector("#ntSymF");
    if (symF) {
      symF.value = symFilter;
      symF.onchange = (e) => { symFilter = e.target.value; drawCards(); };
    }
    listEl.querySelector("#ntType").onchange = (e) => { typeFilter = e.target.value; drawCards(); };
    listEl.querySelector("#ntQ").oninput = (e) => { query = e.target.value; drawCards(); };
    listEl.querySelector("#ntCards").onclick = async (e) => {
      const sym = e.target.closest("[data-sym]")?.dataset.sym;
      if (sym) return app.setSymbol(sym);
      const id = e.target.closest("[data-id]")?.dataset.id;
      if (!id || id === editing?.id) return;
      if (page && editing) await leaveNote();
      openEditor(notes.find((n) => n.id === id));
    };
  }

  // ---------- editor ----------
  async function openEditor(n) {
    if (page && editing && !n) await leaveNote();
    if (n) editing = structuredClone(n);
    else {
      const s = chartSym();
      editing = { id: newId(), type: "trade", symbol: s, title: "", body: TEMPLATE.trade, tags: [], pinned: false, priceAt: priceOf(s), created: new Date().toISOString(), trade: { side: "long", status: "planned" }, thesis: { horizon: "1-3y", conviction: "medium" } };
    }
    editing.trade ||= { side: "long", status: "planned" };
    editing.thesis ||= { horizon: "1-3y", conviction: "medium" };
    dirty = false;
    drawEditor();
    if (page) drawCards();
    if (!n) editEl.querySelector("#ntTitle").focus();
  }
  // Saves the open note (unless it's still blank) before another one opens.
  async function leaveNote() {
    clearTimeout(saveTimer);
    if (dirty && !isBlank(editing)) await save();
    editing = null;
  }
  const isBlank = (n) => !n.title.trim() && (!n.body.trim() || n.body === TEMPLATE[n.type]) && !n.tags.length && !(n.type === "trade" && (n.trade.entry ?? n.trade.stop ?? n.trade.target) != null) && !(n.type === "thesis" && n.thesis.fairValue != null);
  async function closeEditor() {
    await leaveNote();
    if (page) {
      drawPlaceholder();
      drawCards();
    } else drawList();
  }
  function changed() {
    dirty = true;
    $("#ntSaved").textContent = loc("Saving…");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 600);
  }
  async function save() {
    clearTimeout(saveTimer);
    if (!editing || !dirty) return;
    if (isBlank(editing)) {
      if ($("#ntSaved")) $("#ntSaved").textContent = "";
      return;
    }
    const n = editing;
    try {
      const out = await api.put(`/api/notes/${encodeURIComponent(n.id)}`, n);
      notes = [out, ...notes.filter((x) => x.id !== out.id)];
      if (editing?.id === out.id) {
        editing.updated = out.updated;
        dirty = false;
      }
      if (page) drawCards();
      if ($("#ntSaved")) $("#ntSaved").textContent = loc("Saved");
    } catch (e) {
      if ($("#ntSaved")) $("#ntSaved").textContent = loc("Not saved: {error}", { error: e.message });
    }
  }
  function calcHtml() {
    const n = editing;
    if (n.type === "trade") {
      const t = n.trade, m = tradeMath(t), now = priceOf(n.symbol);
      if (!(t.entry > 0)) return `<span class="muted">${loc("Add an entry, stop loss and target to see the risk, reward and R:R.")}</span>`;
      const bits = [];
      if (m.badStop) bits.push(`<b class="down">${t.side === "short" ? loc("The stop loss is on the wrong side of the entry for a short trade.") : loc("The stop loss is on the wrong side of the entry for a long trade.")}</b>`);
      else if (m.risk != null) bits.push(`${loc("Risk")} <b class="down">${m.risk.toFixed(2)}%</b>`);
      if (m.reward != null) bits.push(`${loc("Reward")} <b class="${m.reward >= 0 ? "up" : "down"}">${m.reward.toFixed(2)}%</b>`);
      if (m.rr != null) bits.push(`R:R <b>${m.rr.toFixed(2)}</b>`);
      if (t.status === "closed" && m.result != null) bits.push(`${loc("Result")} <b class="${m.result >= 0 ? "up" : "down"}">${fmtPct(m.result)}${m.r != null ? ` · ${m.r >= 0 ? "+" : ""}${m.r.toFixed(2)}R` : ""}</b>`);
      else if (t.status === "open" && now) {
        const live = ((now - t.entry) / t.entry) * 100 * (t.side === "short" ? -1 : 1);
        bits.push(`${loc("Now")} <b class="${live >= 0 ? "up" : "down"}">${fmtPct(live)}</b>`);
      }
      return bits.join(" · ");
    }
    if (n.type === "thesis") {
      const now = priceOf(n.symbol), fv = n.thesis.fairValue;
      if (fv == null) return `<span class="muted">${loc("Add your fair value to see the upside from today's price.")}</span>`;
      if (!now) return `<span class="muted">${loc("Open the symbol on the chart to compare with today's price.")}</span>`;
      const up = ((fv - now) / now) * 100;
      const v = { price: fmtPrice(now), pct: fmtPct(up) };
      return up >= 0 ? loc("Price now {price} · <b class=\"up\">{pct} upside</b> to fair value", v) : loc("Price now {price} · <b class=\"down\">{pct} downside</b> to fair value", v);
    }
    return "";
  }
  function drawEditor() {
    const n = editing, s = chartSym();
    const val = (v) => (v == null ? "" : esc(String(v)));
    editEl.innerHTML = `<div class="wl-top nt-top">${page ? `<span class="nt-when">${n.updated ? loc("Edited {when}", { when: esc(ago(n.updated)) }) : loc("New note")}</span>` : `<button class="tb small" id="ntBack" title="${loc("Back to all notes")}">${ICON.back}${loc("Notes")}</button>`}<span class="spacer"></span><span class="nt-saved" id="ntSaved"></span><button class="tb icon ${n.pinned ? "on" : ""}" id="ntPin" title="${n.pinned ? loc("Unpin") : loc("Pin to the top")}">${ICON.pin}</button><button class="tb icon" id="ntDel" title="${loc("Delete this note")}">${ICON.trash}</button></div>
      <div class="nt-ed">
        <div class="nt-kinds">${TYPES.map(([k, l]) => `<button data-type="${k}" class="${n.type === k ? "active" : ""}">${l}</button>`).join("")}</div>
        <input class="nt-title" id="ntTitle" maxlength="200" placeholder="${n.type === "trade" ? loc("e.g. Breakout above last month's high") : n.type === "thesis" ? loc("e.g. Why I'm holding this for three years") : n.type === "journal" ? loc("Journal, {date}", { date: new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" }) }) : loc("Title")}" value="${val(n.title)}" />
        <div class="nt-symrow"><span class="muted">${loc("Symbol")}</span>${n.symbol ? `<button class="nt-sym" data-sym="${esc(n.symbol)}" title="${loc("Open on the chart")}">${esc(label(n.symbol))}</button>` : `<span class="muted">${loc("none")}</span>`}${!s || page ? `<span class="nt-symq"><input class="in" id="ntSymQ" placeholder="${n.symbol ? loc("Change…") : loc("Search: {examples}", { examples: "RELIANCE, NIFTY, BTC" })}" autocomplete="off" /><span class="nt-symres" id="ntSymRes"></span></span>` : ""}<span class="spacer"></span>${s && s !== n.symbol ? `<button class="tb small" id="ntUseSym">${loc("Use {symbol}", { symbol: esc(label(s)) })}</button>` : ""}${n.symbol ? `<button class="tb small" id="ntNoSym">${loc("Remove")}</button>` : ""}</div>
        ${n.type === "trade" ? `<div class="nt-trade">
          <div class="nt-seg nt-side"><button data-side="long" class="${n.trade.side !== "short" ? "active up" : ""}">${loc("Long")}</button><button data-side="short" class="${n.trade.side === "short" ? "active down" : ""}">${loc("Short")}</button></div>
          <select class="in" id="ntStatus">${STATUS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>
          <label>${loc("Entry")}<span class="nt-in"><input class="in" data-f="entry" inputmode="decimal" value="${val(n.trade.entry)}" />${priceOf(n.symbol) ? `<button class="nt-now" data-now="entry" title="${loc("Use the current price")}">${loc("now")}</button>` : ""}</span></label>
          <label>${loc("Stop loss")}<input class="in" data-f="stop" inputmode="decimal" value="${val(n.trade.stop)}" /></label>
          <label>${loc("Target")}<input class="in" data-f="target" inputmode="decimal" value="${val(n.trade.target)}" /></label>
          <label class="${n.trade.status === "closed" ? "" : "hidden"}" id="ntExitBox">${loc("Exit price")}<span class="nt-in"><input class="in" data-f="exit" inputmode="decimal" value="${val(n.trade.exit)}" />${priceOf(n.symbol) ? `<button class="nt-now" data-now="exit" title="${loc("Use the current price")}">${loc("now")}</button>` : ""}</span></label>
        </div>` : ""}
        ${n.type === "thesis" ? `<div class="nt-trade">
          <label>${loc("Fair value")}<input class="in" data-tf="fairValue" inputmode="decimal" value="${val(n.thesis.fairValue)}" /></label>
          <label>${loc("Horizon")}<select class="in" id="ntHorizon">${HORIZON.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
          <div class="nt-conv"><span class="muted">${loc("Conviction")}</span><div class="nt-seg">${["low", "medium", "high"].map((c) => `<button data-conv="${c}" class="${n.thesis.conviction === c ? "active" : ""}">${CONVICTION[c]}</button>`).join("")}</div></div>
        </div>` : ""}
        ${n.type === "trade" || n.type === "thesis" ? `<div class="nt-calc" id="ntCalc">${calcHtml()}</div>` : ""}
        <textarea class="nt-body" id="ntBody" placeholder="${loc("Write your note…")}">${esc(n.body)}</textarea>
        <input class="in nt-tagsin" id="ntTags" placeholder="${loc("Tags, separated by commas: breakout, results, swing")}" value="${esc((n.tags || []).join(", "))}" />
        <div class="nt-foot">${n.priceAt
          ? loc("Written {date} at {price}. Saved on this computer as you type.", { date: esc(new Date(n.created).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })), price: fmtPrice(n.priceAt) })
          : loc("Written {date}. Saved on this computer as you type.", { date: esc(new Date(n.created).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })) })}</div>
      </div>`;
    if ($("#ntStatus")) $("#ntStatus").value = n.trade.status;
    if ($("#ntHorizon")) $("#ntHorizon").value = n.thesis.horizon;
    const recalc = () => $("#ntCalc") && ($("#ntCalc").innerHTML = calcHtml());

    if ($("#ntBack")) $("#ntBack").onclick = closeEditor;
    $("#ntPin").onclick = () => { n.pinned = !n.pinned; changed(); drawEditor(); };
    $("#ntDel").onclick = async () => {
      if (!(await ask(loc("Delete this note? This can't be undone."), { ok: loc("Delete"), danger: true }))) return;
      clearTimeout(saveTimer);
      try {
        await api.del(`/api/notes/${encodeURIComponent(n.id)}`);
      } catch { /* it was never saved */ }
      notes = notes.filter((x) => x.id !== n.id);
      editing = null;
      drawList();
      if (page) drawPlaceholder();
    };
    editEl.querySelector(".nt-kinds").onclick = (e) => {
      const t = e.target.closest("[data-type]")?.dataset.type;
      if (!t || t === n.type) return;
      if (!n.body.trim() || n.body === TEMPLATE[n.type]) n.body = TEMPLATE[t];
      n.type = t;
      changed();
      drawEditor();
    };
    $("#ntTitle").oninput = (e) => { n.title = e.target.value; changed(); };
    $("#ntBody").oninput = (e) => { n.body = e.target.value; changed(); };
    $("#ntTags").oninput = (e) => { n.tags = e.target.value.split(",").map((x) => x.trim()).filter(Boolean); changed(); };
    const symQ = editEl.querySelector("#ntSymQ");
    if (symQ) {
      const res = editEl.querySelector("#ntSymRes");
      symQ.oninput = () => {
        const hits = localSearch(symQ.value, 7);
        res.innerHTML = hits.map((h) => `<button data-pick="${esc(h.symbol)}"><b>${esc(label(h.symbol))}</b><span>${esc(h.name || "")}</span></button>`).join("");
      };
      symQ.onkeydown = (e) => {
        if (e.key === "Enter") res.querySelector("[data-pick]")?.click();
        if (e.key === "Escape") (symQ.value = ""), (res.innerHTML = "");
      };
      res.onmousedown = (e) => e.preventDefault();
      res.onclick = (e) => {
        const sym = e.target.closest("[data-pick]")?.dataset.pick;
        if (!sym) return;
        n.symbol = sym;
        n.priceAt = priceOf(sym);
        changed();
        drawEditor();
        onPick?.(notes, sym, (p) => {
          if (editing === n && n.symbol === sym && n.priceAt == null && p) (n.priceAt = p), changed(), drawEditor();
        });
      };
      symQ.onblur = () => setTimeout(() => (res.innerHTML = ""), 150);
    }
    editEl.querySelector(".nt-symrow").onclick = (e) => {
      if (e.target.closest("#ntUseSym")) { n.symbol = s; n.priceAt = priceOf(s); changed(); return drawEditor(); }
      if (e.target.closest("#ntNoSym")) { n.symbol = null; n.priceAt = null; changed(); return drawEditor(); }
      const sym = e.target.closest("[data-sym]")?.dataset.sym;
      if (sym) app.setSymbol(sym);
    };
    editEl.querySelectorAll("[data-f]").forEach((el) => (el.oninput = () => { n.trade[el.dataset.f] = num(el.value); changed(); recalc(); }));
    editEl.querySelectorAll("[data-tf]").forEach((el) => (el.oninput = () => { n.thesis[el.dataset.tf] = num(el.value); changed(); recalc(); }));
    editEl.querySelectorAll("[data-now]").forEach((b) => (b.onclick = (e) => {
      e.preventDefault();
      const p = priceOf(n.symbol);
      if (!p) return;
      n.trade[b.dataset.now] = p;
      editEl.querySelector(`[data-f="${b.dataset.now}"]`).value = p;
      changed();
      recalc();
    }));
    const sideSeg = editEl.querySelector(".nt-side");
    if (sideSeg) sideSeg.onclick = (e) => {
      const v = e.target.closest("[data-side]")?.dataset.side;
      if (!v) return;
      n.trade.side = v;
      changed();
      drawEditor();
    };
    if ($("#ntStatus")) $("#ntStatus").onchange = (e) => {
      n.trade.status = e.target.value;
      $("#ntExitBox").classList.toggle("hidden", n.trade.status !== "closed");
      changed();
      recalc();
    };
    if ($("#ntHorizon")) $("#ntHorizon").onchange = (e) => { n.thesis.horizon = e.target.value; changed(); };
    editEl.querySelector(".nt-conv")?.addEventListener("click", (e) => {
      const c = e.target.closest("[data-conv]")?.dataset.conv;
      if (!c) return;
      n.thesis.conviction = c;
      changed();
      drawEditor();
    });
    $("#ntSaved").textContent = dirty ? loc("Saving…") : "";
  }

  // ---------- export ----------
  function exportAll() {
    const lines = [`# ${loc("OpenWick notes")}`, "", loc("Exported {date}", { date: new Date().toLocaleString() }), ""];
    for (const n of [...notes].sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated))) {
      lines.push(`## ${n.title || TYPE_NAME[n.type]}`, "", `*${TYPE_NAME[n.type]}${n.symbol ? ` · ${label(n.symbol)}` : ""} · ${n.priceAt ? loc("written {date} at {price}", { date: new Date(n.created).toLocaleString(), price: n.priceAt }) : loc("written {date}", { date: new Date(n.created).toLocaleString() })}*`, "");
      if (n.type === "trade" && n.trade) {
        const t = n.trade, m = tradeMath(t);
        lines.push(`- ${t.side === "short" ? loc("Short") : loc("Long")}, ${STATUS.find(([k]) => k === t.status)?.[1] || t.status}`, ...[[loc("Entry"), t.entry], [loc("Stop loss"), t.stop], [loc("Target"), t.target], [loc("Exit"), t.exit]].filter(([, v]) => v != null).map(([k, v]) => `- ${k}: ${v}`));
        if (m.rr != null) lines.push(`- R:R ${m.rr.toFixed(2)}`);
        lines.push("");
      }
      if (n.type === "thesis" && n.thesis) lines.push(`- ${loc("Fair value")}: ${n.thesis.fairValue ?? "—"}`, `- ${loc("Horizon")}: ${HORIZON.find(([k]) => k === n.thesis.horizon)?.[1]}`, `- ${loc("Conviction")}: ${CONVICTION[n.thesis.conviction] || n.thesis.conviction}`, "");
      if (n.body?.trim()) lines.push(n.body.trim(), "");
      if (n.tags?.length) lines.push(n.tags.map((t) => `#${t}`).join(" "), "");
    }
    download(`openwick-notes-${new Date().toISOString().slice(0, 10)}.md`, lines.join("\n"), "text/markdown");
  }

  return {
    render,
    // The chart's symbol changed: the list follows it; an open note stays open.
    onSymbol() {
      if (notes && !editing) drawList();
    },
    // Prices arrived (Notes page): redraw what shows them.
    refresh() {
      if (!notes) return;
      drawCards();
      if (editing && editEl.querySelector("#ntCalc")) editEl.querySelector("#ntCalc").innerHTML = calcHtml();
    },
    newNote: () => openEditor(null),
    exportAll: () => notes && exportAll(),
    // Save before the panel closes or the page goes away.
    flush: () => save(),
  };
}

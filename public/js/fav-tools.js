// Favorite drawing tools: the tools starred in the left toolbar's menus sit on a small bar that floats
// over the charts and can be dragged anywhere inside them. Saved in state.favTools as
// { tools: [ids in the order starred], x, y } (x and y in pixels from the charts' top-left corner,
// or absent until the bar is first moved).

// The saved list, kept to tools that exist (the cursor isn't one you star), without repeats.
export function favList(saved, known) {
  const out = [];
  for (const id of Array.isArray(saved) ? saved : []) if (id !== "cursor" && known.has(id) && !out.includes(id)) out.push(id);
  return out;
}

// Star or unstar a tool: a new tool goes on the end of the bar.
export const toggleFav = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

// Where the bar goes: (x, y) kept inside a W × H area with `margin` to spare. With no saved place it
// sits at the top, in the middle.
export function placeBar(pos, w, h, W, H, margin = 6) {
  const x = Number.isFinite(pos?.x) ? pos.x : (W - w) / 2;
  const y = Number.isFinite(pos?.y) ? pos.y : margin;
  const clamp = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)));
  return { x: clamp(x, margin, Math.max(margin, W - w - margin)), y: clamp(y, margin, Math.max(margin, H - h - margin)) };
}

// Favorite intervals: the ones starred in the interval menu show as buttons in the chart's header,
// in the order starred. Saved in state.favTfs. Each is kept the way the interval box writes it
// (`normalize`, for example 60m → 1h), only if the chart can draw it (`valid`), without repeats.
export function favTfList(saved, normalize, valid) {
  const out = [];
  for (const raw of Array.isArray(saved) ? saved : []) {
    const t = typeof raw === "string" ? normalize(raw) : null;
    if (t && valid(t) && !out.includes(t)) out.push(t);
  }
  return out;
}

// Recently used indicators and strategies: the "Recently used" section of the indicator picker.
// Saved in state.pickerRecent, newest first: the one just added goes to the top (moved there if it
// was already in the list), without repeats, at most `max`.
export const RECENT_MAX = 12;
export function recentList(saved, key, max = RECENT_MAX) {
  const old = (Array.isArray(saved) ? saved : []).filter((k) => typeof k === "string" && k && k !== key);
  return [key, ...new Set(old)].slice(0, max);
}

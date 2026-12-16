// Paper tickets and replay matching. The panel's fill() updates the net position,
// cash and history synchronously; the two accounts never share working orders.
let sequence = 0;
const nextId = () => `o${Date.now()}-${++sequence}`;
// Older saved accounts can have a single protective order without an OCO id.
const isExit = (o) => o.oco || o.note === "stop loss" || o.note === "take profit";

function addBracket(p, order, price, qty, after) {
  const { symbol, side, sl, tp, id } = order;
  if (!(qty > 0) || !(sl > 0 || tp > 0)) return;
  const dir = side === "buy" ? 1 : -1;
  const leg = { symbol, side: dir > 0 ? "sell" : "buy", qty, oco: sl > 0 && tp > 0 ? id : null, after };
  // Stop first is also the strategy tester's cautious rule for ambiguous bars.
  if (sl > 0) p.orders.push({ ...leg, id: id + "s", type: "stop",
    price: price * (100 - dir * sl) / 100, note: "stop loss" });
  if (tp > 0) p.orders.push({ ...leg, id: id + "t", type: "limit",
    price: price * (100 + dir * tp) / 100, note: "take profit" });
}

// Keep existing exits reduce-only across partial closes, flips and saved legacy
// orders. Reserve exposure once per pair, oldest first; do not touch other tickets.
function trimExits(p, symbol) {
  const position = p.positions[symbol]?.qty || 0;
  let remaining = Math.abs(position);
  const reserved = new Map();
  p.orders = p.orders.filter((o) => {
    if (o.symbol !== symbol || !isExit(o)) return true;
    if (o.side !== (position > 0 ? "sell" : "buy")) return false;
    const group = o.oco || o.id;
    if (!reserved.has(group)) {
      const qty = Math.min(remaining, o.qty);
      reserved.set(group, qty);
      remaining -= qty;
    }
    o.qty = reserved.get(group);
    return o.qty > 0;
  });
}

function replayFill(p, order, px, time, fill) {
  const { symbol, side, qty, type } = order;
  fill(symbol, side, qty, px, order.note || (type === "market" ? "" : type + " order"));
  trimExits(p, symbol);
  // A ticket can close an opposite position before opening any new exposure.
  const position = p.positions[symbol]?.qty || 0;
  const opened = Math.min(qty, side === "buy" ? position : -position);
  addBracket(p, order, px, opened, time);
}

export function placePaperOrder(p, { symbol, side, type, amount, price, sl, tp, current }, fill, replayTime) {
  const order = { id: nextId(), symbol, side, type, price, qty: amount / price };
  if (replayTime != null) {
    // Keep the instructions on the parent so cancel and reload work naturally.
    Object.assign(order, { sl, tp, after: replayTime });
    if (type === "market") {
      trimExits(p, symbol);
      replayFill(p, order, price, replayTime, fill);
    } else p.orders.push(order);
    return;
  }
  // Outside replay, keep the existing live-paper ticket and quote-based sizing.
  if (type === "market") fill(symbol, side, order.qty, price);
  else p.orders.push(order);
  addBracket(p, { ...order, sl, tp }, price, amount / current);
}

export function matchReplayOrders(p, symbol, bar, fill) {
  if (!p?.orders.length) return;
  trimExits(p, symbol);
  // Snapshot the orders already working. A newly filled parent's exits cannot
  // use extremes from its entry candle; check membership again after each fill.
  for (const o of [...p.orders]) {
    if (o.symbol !== symbol || bar.time <= o.after) continue;
    if (o.type !== "limit" && o.type !== "stop") continue;
    const below = o.type === "limit" ? o.side === "buy" : o.side === "sell";
    const hit = below ? bar.low <= o.price : bar.high >= o.price;
    if (!hit || !p.orders.includes(o)) continue;
    const px = below ? Math.min(o.price, bar.open) : Math.max(o.price, bar.open);
    p.orders = p.orders.filter((x) => x !== o && !(o.oco && x.symbol === symbol && x.oco === o.oco));
    replayFill(p, o, px, bar.time, fill);
  }
}

// Normal paper trading only. Quotes and replay matching are supplied elsewhere.
const positive = (value) => Number.isFinite(value) && value > 0;
const validSide = (side) => side === "buy" || side === "sell";
const direction = (side) => side === "buy" ? 1 : -1;
const positionQty = (p, symbol) => p.positions?.[symbol]?.qty || 0;
const isExit = (o) => o?.reduceOnly === true;
const legacyExit = (o) => !isExit(o) && (o?.oco || o?.note === "stop loss" || o?.note === "take profit");
const waitingType = (type) => type === "limit" || type === "stop";

export function migrateLivePaperOrders(p) {
  if (!p?.orders?.some(legacyExit)) return false;
  // Old exit rows do not identify a filled parent. A position in the same
  // symbol may be unrelated, so there is no safe way to restore those exits.
  p.orders = p.orders.filter((o) => !legacyExit(o));
  return true;
}

export function trimLivePaperOrders(p, symbol) {
  if (!p?.orders?.length) return false;
  const position = positionQty(p, symbol);
  let available = Number.isFinite(position) ? Math.abs(position) : 0;
  const reserved = new Map();
  let changed = false;
  const orders = p.orders.filter((o) => {
    if (o?.symbol !== symbol) return true;
    if (legacyExit(o)) {
      changed = true;
      return false;
    }
    if (!isExit(o)) return true;
    if (!validSide(o.side) || !waitingType(o.type) || !positive(o.price) ||
        !positive(o.qty) || position * direction(o.side) >= 0) {
      changed = true;
      return false;
    }
    // One quantity reservation per bracket, with older groups taking priority.
    const group = o.oco ?? o;
    if (!reserved.has(group)) {
      const qty = Math.min(available, o.qty);
      reserved.set(group, qty);
      available -= qty;
    }
    const qty = Math.min(o.qty, reserved.get(group));
    if (qty === 0) {
      changed = true;
      return false;
    }
    if (qty !== o.qty) {
      o.qty = qty;
      changed = true;
    }
    return true;
  });
  if (changed) p.orders = orders;
  return changed;
}

function execute(p, order, px, qty, fill) {
  const { id, symbol, side, sl, tp, type, note } = order;
  const dir = direction(side);
  const before = Math.max(0, dir * positionQty(p, symbol));
  fill(symbol, side, qty, px, note || (type === "market" ? "" : type + " order"), p);
  trimLivePaperOrders(p, symbol);
  if (isExit(order) || legacyExit(order)) return;

  // An entry can close an opposite position before creating any exposure.
  const opened = Math.min(qty, Math.max(0, dir * positionQty(p, symbol) - before));
  if (!positive(opened) || !id) return;
  const exitSide = side === "buy" ? "sell" : "buy";
  const add = (suffix, exitType, level, exitNote) => {
    if (!positive(level)) return;
    p.orders.push({
      id: id + suffix, symbol, side: exitSide, type: exitType, price: level,
      qty: opened, oco: id, reduceOnly: true, note: exitNote,
    });
  };
  if (positive(sl)) add("s", "stop", px * (100 - dir * sl) / 100, "stop loss");
  if (positive(tp)) add("t", "limit", px * (100 + dir * tp) / 100, "take profit");
}

export function livePaperTicket(p, order, fill) {
  if (!p?.orders || !order?.symbol || !validSide(order.side) || !positive(order.qty) ||
      !positive(order.price) || isExit(order) || legacyExit(order)) return false;
  if (order.type === "market") {
    execute(p, order, order.price, order.qty, fill);
  } else if (waitingType(order.type)) {
    // Carry protection instructions on the parent until it actually fills.
    p.orders.push(order);
  } else return false;
  return true;
}

export function checkLivePaperOrders(p, symbol, px, fill) {
  if (!p?.orders?.length) return false;
  let changed = trimLivePaperOrders(p, symbol);
  if (!positive(px)) return changed;
  // A new exit cannot trigger on the same quote as its parent.
  for (const o of [...p.orders]) {
    if (o?.symbol !== symbol || !p.orders.includes(o) || !waitingType(o.type) ||
        !validSide(o.side) || !positive(o.qty) || !positive(o.price)) continue;
    const atOrBelow = o.type === "limit" ? o.side === "buy" : o.side === "sell";
    if (atOrBelow ? px > o.price : px < o.price) continue;
    const reduce = isExit(o);
    const qty = reduce ? Math.min(o.qty, -direction(o.side) * positionQty(p, symbol)) : o.qty;
    p.orders = p.orders.filter((x) => x !== o &&
      !(reduce && o.oco && isExit(x) && x.symbol === symbol && x.oco === o.oco));
    if (positive(qty)) execute(p, o, o.type === "limit" ? o.price : px, qty, fill);
    changed = true;
  }
  return changed;
}

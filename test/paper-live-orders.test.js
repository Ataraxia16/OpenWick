import test from "node:test";
import assert from "node:assert/strict";
import {
  checkLivePaperOrders,
  livePaperTicket,
  migrateLivePaperOrders,
  trimLivePaperOrders,
} from "../public/lib/paper-live-orders.js";

function paperAccount() {
  const p = { cash: 100000, positions: {}, orders: [] };
  const fills = [];
  const fill = (symbol, side, qty, price, note, account) => {
    assert.equal(account, p);
    const signed = side === "buy" ? qty : -qty;
    const next = (p.positions[symbol]?.qty ?? 0) + signed;
    if (next) p.positions[symbol] = { qty: next };
    else delete p.positions[symbol];
    p.cash -= signed * price;
    fills.push({ symbol, side, qty, price, note });
  };
  let n = 0;
  const ticket = (opts = {}) => {
    const order = {
      id: `entry-${++n}`, symbol: "X", side: "buy", type: "limit",
      price: 100, qty: 10, sl: 5, tp: 10, ...opts,
    };
    livePaperTicket(p, order, fill);
    return order.id;
  };
  const quote = (price, symbol = "X") => checkLivePaperOrders(p, symbol, price, fill);
  const manual = (side, qty, price, symbol = "X") => {
    fill(symbol, side, qty, price, "manual", p);
    trimLivePaperOrders(p, symbol);
  };
  return { p, fills, ticket, quote, manual };
}

test("canceling an unfilled bracketed buy never sells or consumes an existing same-symbol holding", () => {
  const { p, fills, ticket, quote, manual } = paperAccount();
  manual("buy", 5, 99);
  const ordinary = ticket({ symbol: "Y", sl: 0, tp: 0 });
  const entry = ticket();
  assert.deepEqual(p.orders.map((o) => o.id), [ordinary, entry]);
  assert.equal(quote(111), false);
  p.orders = JSON.parse(JSON.stringify(p.orders)); // saved working orders
  p.orders = p.orders.filter((o) => o.id !== entry); // panel's cancel path
  for (const px of [112, 99, 94]) assert.equal(quote(px), false);
  assert.equal(p.positions.X.qty, 5);
  assert.equal(p.cash, 99505);
  assert.equal(fills.length, 1);
  assert.deepEqual(p.orders.map((o) => o.id), [ordinary]);
});

test("a gapped live stop entry activates exits at the actual fill price for the filled quantity", () => {
  const { p, fills, ticket, quote } = paperAccount();
  ticket({ type: "stop", price: 120 });
  assert.equal(quote(118), false);
  assert.equal(fills.length, 0);
  assert.equal(quote(130), true);
  assert.deepEqual(
    fills.map(({ side, qty, price }) => [side, qty, price]),
    [["buy", 10, 130]],
  );
  assert.deepEqual(p.orders.map((o) => [o.type, o.qty, o.price]).sort(), [
    ["limit", 10, 143], ["stop", 10, 123.5],
  ]);
  assert.equal(quote(140), false);
  assert.equal(quote(144), true);
  assert.equal(quote(122), false);
  assert.equal(fills.length, 2);
  assert.equal(p.positions.X, undefined);
  assert.deepEqual(p.orders, []);
});

for (const side of ["buy", "sell"]) {
  test(`partial manual close leaves a reduce-only ${side} bracket and cancels its sibling on fill`, () => {
    const { p, fills, ticket, quote, manual } = paperAccount();
    const exit = side === "buy" ? "sell" : "buy";
    ticket({ side, type: "market" });
    assert.equal(fills.length, 1);
    manual(exit, 4, 101);
    assert.equal(p.positions.X.qty, side === "buy" ? 6 : -6);
    assert.equal(p.orders.length, 2);
    assert.ok(p.orders.every((o) => o.qty === 6));
    const firstTrigger = side === "buy" ? 111 : 89;
    const secondTrigger = side === "buy" ? 94 : 106;
    assert.equal(quote(firstTrigger), true);
    assert.equal(p.positions.X, undefined);
    assert.equal(quote(secondTrigger), false);
    assert.deepEqual(fills.map((f) => [f.side, f.qty]), [[side, 10], [exit, 4], [exit, 6]]);
    assert.deepEqual(p.orders, []);
  });
}

test("a complete manual close leaves no exits that can rearm against a later position", () => {
  const { p, fills, ticket, quote, manual } = paperAccount();
  ticket({ type: "market" });
  manual("sell", 10, 101);
  assert.deepEqual(p.orders, []);
  manual("buy", 3, 100);
  assert.equal(quote(112), false);
  assert.equal(quote(94), false);
  assert.equal(fills.length, 3);
  assert.equal(p.positions.X.qty, 3);
});

test("multiple same-symbol brackets and another symbol remain independent", () => {
  const { p, fills, ticket, quote, manual } = paperAccount();
  manual("buy", 2, 100);
  ticket({ type: "market" });
  ticket({ type: "market", qty: 5, sl: 20, tp: 20 });
  ticket({ symbol: "Y", type: "market" });
  const otherSymbol = p.orders.filter((o) => o.symbol === "Y").map((o) => ({ ...o }));
  const ordinary = ticket({ qty: 7, price: 75, sl: 0, tp: 0 });
  assert.equal(quote(111), true);
  assert.equal(p.positions.X.qty, 7);
  assert.equal(p.positions.Y.qty, 10);
  assert.deepEqual(p.orders.filter((o) => o.symbol === "Y"), otherSymbol);
  assert.equal(p.orders.filter((o) => o.symbol === "X").length, 3);
  assert.equal(quote(121), true);
  assert.equal(p.positions.X.qty, 2);
  assert.equal(p.positions.Y.qty, 10);
  assert.deepEqual(p.orders.filter((o) => o.symbol === "Y"), otherSymbol);
  assert.deepEqual(p.orders.filter((o) => o.symbol === "X").map((o) => o.id), [ordinary]);
  assert.deepEqual(fills.slice(-2).map(({ side, qty }) => [side, qty]), [
    ["sell", 10], ["sell", 5],
  ]);
});

test("a saved legacy orphan is retired without changing a singleton ordinary order", () => {
  const { p, fills, quote } = paperAccount();
  const singleton = { id: "ordinary", symbol: "X", side: "buy", type: "limit", qty: 5, price: 90 };
  p.orders = [
    singleton,
    { id: "legacy-X", symbol: "X", side: "sell", type: "limit", qty: 10, price: 110, note: "take profit" },
    { id: "legacy-Ys", symbol: "Y", side: "buy", type: "stop", qty: 10, price: 110, note: "stop loss", oco: "old" },
    { id: "legacy-Yt", symbol: "Y", side: "buy", type: "limit", qty: 10, price: 90, note: "take profit", oco: "old" },
  ];
  assert.equal(migrateLivePaperOrders(p), true);
  assert.deepEqual(p.orders, [singleton]);
  assert.equal(migrateLivePaperOrders(p), false);
  assert.equal(quote(120), false);
  assert.equal(quote(120, "Y"), false);
  assert.equal(quote(89), true);
  assert.deepEqual(fills.map(({ symbol, side, qty, price }) => [symbol, side, qty, price]), [["X", "buy", 5, 90]]);
  assert.equal(p.positions.X.qty, 5);
  assert.deepEqual(p.orders, []);
});

test("a saved current entry and protective singleton survive migration and reload", () => {
  const { p, fills, ticket, quote } = paperAccount();
  ticket({ sl: 0 });
  p.orders = JSON.parse(JSON.stringify(p.orders));
  assert.equal(migrateLivePaperOrders(p), false);
  assert.equal(quote(111), false);
  assert.equal(quote(100), true);
  assert.equal(p.orders.length, 1);
  p.orders = JSON.parse(JSON.stringify(p.orders));
  assert.equal(migrateLivePaperOrders(p), false);
  assert.equal(quote(111), true);
  assert.equal(fills.length, 2);
  assert.deepEqual(p.positions, {});
  assert.deepEqual(p.orders, []);
});

test("pending short cannot buy back before its entry and a reversal protects only new exposure", () => {
  const { p, fills, ticket, quote } = paperAccount();
  ticket({ type: "market", qty: 5, sl: 0, tp: 0 });
  ticket({ side: "sell", qty: 10 });
  assert.equal(quote(89), false);
  assert.equal(p.positions.X.qty, 5);
  assert.equal(fills.length, 1);
  assert.equal(quote(100), true);
  assert.equal(p.positions.X.qty, -5);
  assert.equal(p.orders.length, 2);
  assert.ok(p.orders.every((o) => o.qty === 5 && o.side === "buy"));
  assert.equal(quote(89), true);
  assert.equal(p.positions.X, undefined);
  assert.deepEqual(fills.map(({ side, qty }) => [side, qty]), [
    ["buy", 5], ["sell", 10], ["buy", 5],
  ]);
  assert.deepEqual(p.orders, []);
});

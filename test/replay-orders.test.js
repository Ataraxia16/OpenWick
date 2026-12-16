import { test } from "node:test";
import assert from "node:assert/strict";
import { placePaperOrder, matchReplayOrders } from "../public/lib/paper-orders.js";

function account() {
  const p = { positions: {}, orders: [], fills: [] };
  let time = 1;
  const fill = (symbol, side, qty, price, note = "") => {
    p.fills.push({ symbol, side, qty, price, note });
    const next = (p.positions[symbol]?.qty || 0) + (side === "buy" ? qty : -qty);
    if (next) p.positions[symbol] = { qty: next };
    else delete p.positions[symbol];
  };
  const ticket = (opts, at = time) => placePaperOrder(p, {
    symbol: "X", side: "buy", type: "market", amount: 1000, price: 100, current: 100, ...opts,
  }, fill, at);
  const step = (open, high, low, symbol = "X", at = ++time) =>
    matchReplayOrders(p, symbol, { open, high, low, time: at }, fill);
  return { p, ticket, step };
}

test("pending replay parent cannot sell early; exits use the actual fill and wait one bar", () => {
  const { p, ticket, step } = account();
  ticket({ type: "limit", price: 90, amount: 900, tp: 10 });
  step(105, 110, 100);
  assert.deepEqual(p.fills, []);
  assert.equal(p.orders.length, 1);
  p.orders = JSON.parse(JSON.stringify(p.orders)); // restore from saved state
  step(80, 120, 79);
  assert.equal(p.fills.length, 1);
  assert.equal(p.positions.X.qty, 10);
  assert.equal(p.orders[0].price, 88);
  assert.equal(p.orders[0].qty, 10);
  step(84, 88, 83);
  assert.equal(p.fills[1].price, 88);
  assert.deepEqual(p.positions, {});
  assert.deepEqual(p.orders, []);
});

test("a canceled stop entry leaves no protective orders", () => {
  const { p, ticket, step } = account();
  ticket({ type: "stop", price: 120, sl: 5, tp: 5 });
  const cancel = p.orders[0].id;
  p.orders = p.orders.filter((o) => o.id !== cancel);
  step(100, 140, 80);
  assert.deepEqual(p.orders, []);
  assert.deepEqual(p.fills, []);
});

for (const side of ["buy", "sell"]) {
  test(`replay ${side} bracket fills only the stop if both exits are touched`, () => {
    const { p, ticket, step } = account();
    ticket({ side, sl: 10, tp: 10 });
    step(100, 115, 85);
    assert.equal(p.fills.length, 2);
    assert.equal(p.fills[1].note, "stop loss");
    assert.equal(p.fills[1].price, side === "buy" ? 90 : 110);
    assert.deepEqual(p.positions, {});
    assert.deepEqual(p.orders, []);
  });
}

test("a replay short stop entry uses its gap price; the target cancels the stop", () => {
  const { p, ticket, step } = account();
  ticket({ side: "sell", type: "stop", price: 95, amount: 950, sl: 10, tp: 10 });
  step(100, 130, 96);
  assert.equal(p.fills.length, 0);
  step(90, 120, 70);
  assert.equal(p.positions.X.qty, -10);
  assert.deepEqual(p.orders.map((o) => o.price), [99, 81]);
  step(75, 90, 70);
  assert.equal(p.fills[1].price, 75);
  assert.equal(p.fills[1].note, "take profit");
  assert.deepEqual(p.orders, []);
  assert.deepEqual(p.positions, {});
});

test("partial closes shrink both exits; an old bracket cannot reverse a position", () => {
  const { p, ticket, step } = account();
  ticket({ sl: 10, tp: 10 });
  ticket({ side: "sell", amount: 600, tp: 5 });
  assert.deepEqual(p.orders.map((o) => o.qty), [4, 4]);
  ticket({ amount: 200 });
  step(80, 88, 75);
  assert.equal(p.fills.at(-1).price, 80);
  assert.equal(p.fills.at(-1).qty, 4);
  assert.equal(p.positions.X.qty, 2);
  assert.deepEqual(p.orders, []);
});

test("a reversing ticket protects only newly opened exposure", () => {
  const { p, ticket, step } = account();
  ticket({ tp: 10 });
  ticket({ side: "sell", type: "limit", price: 110, amount: 1650, sl: 10 });
  // A later manual reversal must also retire the original long's target.
  ticket({ side: "sell", amount: 1300, tp: 10 });
  assert.equal(p.positions.X.qty, -3);
  assert.equal(p.orders.length, 2);
  step(100, 120, 85);
  assert.equal(p.fills.at(-1).qty, 3);
  assert.equal(p.positions.X.qty, -15);
  assert.equal(p.orders.length, 1);
  assert.equal(p.orders[0].qty, 15);
});

test("ordinary replay orders survive independent brackets, symbols and backward steps", () => {
  const { p, ticket, step } = account();
  ticket({ symbol: "Y", side: "sell", type: "limit", price: 105 });
  ticket({ type: "limit", amount: 900, price: 90 });
  ticket({ sl: 10, tp: 10 });
  ticket({ sl: 5, tp: 5 });
  step(100, 120, 80, "X", 0);
  assert.equal(p.fills.length, 2);
  step(100, 120, 80);
  assert.equal(p.fills.length, 5);
  assert.equal(p.positions.X.qty, 10);
  assert.equal(p.orders.length, 1);
  step(120, 130, 80, "Y");
  assert.equal(p.fills.at(-1).price, 120);
  assert.deepEqual(p.orders, []);
});

test("legacy replay exits cannot open positions or flip a partial one", () => {
  const { p, step } = account();
  p.orders.push({ symbol: "X", side: "sell", type: "limit", qty: 9, price: 99, note: "take profit" });
  step(105, 110, 100);
  assert.deepEqual(p.fills, []);
  assert.deepEqual(p.orders, []);
  p.positions.X = { qty: 4 };
  const common = { symbol: "X", side: "sell", qty: 10, oco: "oco123" };
  p.orders.push({ ...common, type: "stop", price: 90 }, { ...common, type: "limit", price: 110 });
  step(100, 115, 85);
  assert.deepEqual(p.positions, {});
  assert.equal(p.fills.length, 1);
  assert.equal(p.fills[0].qty, 4);
});

test("the separate live-paper ticket retains its original quote-based behavior", () => {
  const { p, ticket } = account();
  ticket({ type: "limit", price: 90, amount: 900 }, null);
  ticket({ sl: 10, tp: 10 }, null);
  assert.deepEqual(p.orders.map((o) => [o.type, o.price, o.qty]), [
    ["limit", 90, 10], ["stop", 90, 10], ["limit", 110, 10],
  ]);
  assert.equal(p.fills.length, 1);
  assert.equal(p.positions.X.qty, 10);
});

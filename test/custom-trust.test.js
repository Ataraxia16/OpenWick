// Custom indicator files added from outside the app wait for one OK (lib/custom-trust.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTrust } from "../lib/custom-trust.js";

const dirs = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ow-trust-"));
  fs.mkdirSync(path.join(d, "custom"));
  return { data: path.join(d, "data"), custom: path.join(d, "custom") };
};
const put = (dir, f) => fs.writeFileSync(path.join(dir, f), "export default { name: 'x', calc: () => ({}) };");

test("files already there the first time count as turned on; later ones wait", () => {
  const d = dirs();
  put(d.custom, "old.js");
  let t = createTrust(d.data, d.custom);
  assert.ok(t.trusted("old.js"), "it already ran before this check existed");
  put(d.custom, "dropped.js");
  fs.writeFileSync(path.join(d.custom, "notes.txt"), "not an indicator");
  assert.deepEqual(t.waiting(), ["dropped.js"]);
  assert.ok(!t.trusted("dropped.js"));
  // Restarting doesn't turn it on: the list is kept.
  t = createTrust(d.data, d.custom);
  assert.deepEqual(t.waiting(), ["dropped.js"]);
  t.trust("dropped.js");
  t = createTrust(d.data, d.custom);
  assert.ok(t.trusted("dropped.js"));
  assert.deepEqual(t.waiting(), []);
  // Deleted and added again later: asked again.
  t.forget("dropped.js");
  assert.deepEqual(createTrust(d.data, d.custom).waiting(), ["dropped.js"]);
});

test("a new install with an empty folder trusts nothing in advance", () => {
  const d = dirs();
  createTrust(d.data, d.custom);
  put(d.custom, "later.js");
  assert.deepEqual(createTrust(d.data, d.custom).waiting(), ["later.js"]);
});

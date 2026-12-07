// Translations (public/locales/*.js) against the interface text (public/js/i18n.js explains the
// scheme, scripts/i18n-keys.js finds the text): every line the code passes to loc() or marks with
// locx() has a translation in every language; so does every line the main pages' HTML shows;
// nothing is left over for text the code no longer has; and each translation keeps its {placeholders}.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LANG_FILES, codeKeys, used, report } from "../scripts/i18n-keys.js";

test("the code's loc() text is found", () => {
  assert.ok(used.size > 100, `only ${used.size} lines found`);
  assert.deepEqual(codeKeys('x(loc("A {n}", { n: 1 })); loc(c ? "B" : `C`); y.loc("no"); locx("D")'), ["A {n}", "B", "C", "D"]);
});

for (const code of LANG_FILES) {
  test(`${code}: complete, nothing left over, placeholders kept`, async () => {
    const r = await report(code);
    assert.deepEqual(r.missing, [], `${code} has no translation for these`);
    assert.deepEqual(r.extra, [], `${code} translates text the interface no longer has`);
    assert.deepEqual(r.placeholders, [], `${code} translations with different {placeholders}`);
  });
}

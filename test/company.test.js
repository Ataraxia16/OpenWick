// Offline checks for the stock and index pages' lookups (saved lists only, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { find, page, slugOf, slugForSymbol } from '../lib/company.js';
import { FUNDAMENTALS } from '../lib/universe.js';

test('stock pages answer to the ticker in any common spelling', () => {
  for (const id of ['RELIANCE', 'reliance', 'RELIANCE.NS', 'YAHOO:RELIANCE.NS', 'NSE:RELIANCE']) {
    const f = find(id);
    assert.equal(f?.kind, 'stock', id);
    assert.equal(f.x.s, 'RELIANCE');
  }
});

test('index pages answer to the slug, the name, the Yahoo code and the usual nicknames', () => {
  for (const id of ['NIFTY-50', 'NIFTY 50', '^NSEI', 'YAHOO:^NSEI', 'NIFTY', 'BANKNIFTY', 'NIFTY-BANK']) {
    assert.equal(find(id)?.kind, 'index', id);
  }
  assert.equal(find('BANKNIFTY').x.n, find('NIFTY-BANK').x.n);
  assert.equal(slugOf('NIFTY OIL & GAS'), 'NIFTY-OIL-AND-GAS');
  assert.equal(slugForSymbol('YAHOO:^NSEI'), 'NIFTY-50');
  assert.equal(find('NOT-A-REAL-SYMBOL'), null);
});

test('a stock page lists the indices that hold it', () => {
  const p = page('TCS');
  assert.equal(p.symbol, 'YAHOO:TCS.NS');
  assert.ok(p.indices.some((x) => x.name === 'NIFTY 50'));
  const ix = page('NIFTY-50');
  assert.equal(ix.kind, 'index');
  assert.equal(ix.members, 50);
});

// Company figures are downloaded by each copy (lib/refresh.js) and are not in the repository,
// so a fresh clone or CI has none yet.
test('a stock page lists its financials once the figures are downloaded',
  { skip: !FUNDAMENTALS.TCS && 'no downloaded company figures' }, () => {
    const p = page('TCS');
    assert.ok(p.fin?.ann?.dates?.length >= 3, 'yearly results');
    assert.equal(p.fin.ann.rev.length, p.fin.ann.dates.length);
  });

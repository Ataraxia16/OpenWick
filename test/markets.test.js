import test from 'node:test';
import assert from 'node:assert/strict';
import { exchangeOf, countryOf, sessionNow, barCloseIn, sessionBucket, sessionPhase, bigMoney, stockId, plainTicker } from '../public/lib/markets.js';

test('symbols map to their exchange and country', () => {
  const cases = { 'YAHOO:RELIANCE.NS': 'NSE', 'YAHOO:^NSEI': 'NSE', 'YAHOO:RELIANCE.BO': 'BSE', 'YAHOO:^BSESN': 'BSE', 'US:AAPL': 'US', 'YAHOO:^GSPC': 'US', 'YAHOO:SHEL.L': 'LSE',
    'YAHOO:7203.T': 'TSE', 'YAHOO:SAP.DE': 'XETRA', 'YAHOO:0700.HK': 'HKEX', 'YAHOO:HSTECH.HK': 'HKEX', 'BINANCE:BTCUSDT': null, 'YAHOO:EURUSD=X': null };
  for (const [id, ex] of Object.entries(cases)) assert.equal(exchangeOf(id), ex, id);
  assert.equal(countryOf('YAHOO:7203.T').code, 'JP');
  assert.equal(countryOf('YAHOO:RELIANCE.BO').code, 'IN');
  assert.equal(countryOf('BINANCE:BTCUSDT').code, 'CRYPTO');
  assert.equal(stockId('US', 'BRK-B'), 'US:BRK-B');
  assert.equal(stockId('IN', 'TCS'), 'YAHOO:TCS.NS');
  assert.equal(plainTicker('SHEL.L'), 'SHEL');
});

test('trading hours follow each exchange, including lunch breaks and summer time', () => {
  // Friday 27 Nov 2026, 10:00 UTC: London and Frankfurt open, New York not yet, Tokyo and Hong Kong closed.
  const fri = Date.UTC(2026, 10, 27, 10, 0, 0);
  assert.equal(sessionNow('LSE', fri).open, true);
  assert.equal(sessionNow('XETRA', fri).open, true);
  assert.equal(sessionNow('US', fri).open, false);
  assert.equal(sessionNow('TSE', fri).opensDay, 'Monday');
  // Tokyo at 12:00 local (03:00 UTC) is the lunch break; Hong Kong at 12:30 local (04:30 UTC) too.
  const tokyoLunch = sessionNow('TSE', Date.UTC(2026, 10, 26, 3, 0, 0));
  assert.equal(tokyoLunch.open, false);
  assert.equal(tokyoLunch.opens, '12:30');
  assert.equal(sessionNow('HKEX', Date.UTC(2026, 10, 26, 4, 30, 0)).open, false);
  // New York in July (summer time): 13:30 UTC is the open.
  assert.equal(sessionNow('US', Date.UTC(2026, 6, 15, 13, 31, 0)).open, true);
  assert.equal(sessionNow('US', Date.UTC(2026, 6, 15, 13, 29, 0)).open, false);
  // Saturday: shut everywhere.
  for (const k of ['NSE', 'US', 'LSE', 'TSE', 'XETRA', 'HKEX']) assert.equal(sessionNow(k, Date.UTC(2026, 10, 28, 12)).open, false, k);
});

test('bar-close countdown lines up with the session and stops when closed', () => {
  const t = Date.UTC(2026, 10, 27, 10, 2, 0) / 1000; // London 10:02
  assert.equal(barCloseIn('LSE', 300, t), 180);
  assert.equal(barCloseIn('LSE', 86400, t), (16 * 60 + 30 - (10 * 60 + 2)) * 60);
  assert.equal(barCloseIn('US', 300, t), null);
  // NSE opens 09:15, so a 1-hour bar runs 09:15-10:15: at 09:20 IST (03:50 UTC) 55 minutes remain.
  assert.equal(barCloseIn('NSE', 3600, Date.UTC(2026, 10, 27, 3, 50) / 1000), 55 * 60);
});

test('big amounts are written the local way', () => {
  assert.equal(bigMoney(1.829e13, 'INR'), '₹18.29 L Cr');
  assert.equal(bigMoney(9.45e10, 'INR'), '₹9,450 Cr');
  assert.equal(bigMoney(3.21e12, 'USD'), '$3.21T');
  assert.equal(bigMoney(8.452e10, 'GBP'), '£84.5B');
  assert.equal(bigMoney(-2.5e8, 'EUR'), '-€250M');
});

test('NSE and BSE status skips a Friday holiday and its weekend', () => {
  const regularOpen = Date.parse('2026-12-24T09:15:00+05:30');
  assert.equal(sessionNow('NSE', regularOpen).open, true);
  const holiday = Date.parse('2026-12-25T12:00:00+05:30');
  const st = sessionNow('NSE', holiday);
  assert.equal(st.open, false);
  assert.equal(st.holiday, 'Christmas');
  assert.equal(st.opensDate, '2026-12-28');
  assert.equal(st.opens, '09:15');
  // On the holiday only the weekend lies ahead, so the text says "Monday" as on any Friday.
  assert.equal(st.opensDay, 'Monday');
  assert.equal(st.afterClosure, undefined);
  // The evening before, a weekday closure lies ahead, so the status names the date.
  const eve = sessionNow('NSE', regularOpen + 7 * 3600e3);
  assert.equal(eve.opensDate, '2026-12-28');
  assert.equal(eve.afterClosure, true);
  assert.equal(eve.opensDay, null);
  assert.equal(barCloseIn('NSE', 300, holiday / 1000), null);
  // BSE publishes the same calendar; exchanges without one keep their weekday hours.
  assert.equal(sessionNow('BSE', holiday).holiday, 'Christmas');
  assert.equal(sessionNow('TSE', Date.parse('2026-12-24T08:00:00Z')).afterClosure, undefined);
  assert.equal(sessionNow('NSE', Date.parse('2026-01-15T12:00:00+05:30')).open, false);
});

test('NSE and BSE open for published special Sunday sessions', () => {
  const before = Date.parse('2026-11-08T14:19:59+05:30');
  const start = before + 1000;
  const end = Date.parse('2026-11-08T15:30:00+05:30');
  assert.equal(sessionNow('NSE', before).open, false);
  assert.equal(sessionNow('NSE', before).opens, '14:20');
  assert.equal(sessionNow('NSE', start).open, true);
  assert.equal(sessionNow('NSE', start).closes, '15:30');
  assert.equal(sessionNow('BSE', start).open, true);
  assert.equal(sessionNow('LSE', start).open, false);
  assert.equal(sessionNow('NSE', end).open, false);
  assert.equal(sessionNow('NSE', end).opensDate, '2026-11-09');
  assert.equal(sessionNow('NSE', Date.parse('2026-02-01T12:00:00+05:30')).open, true);
  assert.equal(barCloseIn('NSE', 3600, start / 1000), 3600);
  assert.equal(barCloseIn('NSE', 86400, start / 1000), 70 * 60);
  assert.equal(barCloseIn('NSE', 300, end / 1000), null);
  assert.equal(sessionBucket('NSE', start / 1000 + 900, 3600), start / 1000);
});

test('a year past the published calendar falls back to regular hours', () => {
  const during = Date.parse('2027-01-04T12:00:00+05:30');
  assert.equal(sessionNow('NSE', during).open, true);
  assert.equal(sessionNow('NSE', during).unverifiedYear, 2027);
  const after = Date.parse('2026-12-31T17:00:00+05:30');
  assert.equal(sessionNow('NSE', after).opensDate, '2027-01-01');
  assert.equal(sessionNow('NSE', after).unverifiedYear, 2027);
});

test('closed markets name the weekday as before when no closure lies ahead', () => {
  const fri = sessionNow('US', Date.parse('2026-12-04T22:00:00Z'));
  assert.equal(fri.opensDay, 'Monday');
  assert.equal(fri.opensDate, '2026-12-07');
  assert.equal(sessionNow('US', Date.parse('2026-12-06T12:00:00Z')).opensDay, null); // Sunday: tomorrow
  assert.equal(sessionNow('US', Date.parse('2026-12-08T22:00:00Z')).opensDay, null); // Tuesday night
  assert.equal(sessionNow('US', Date.parse('2026-12-05T12:00:00Z'), true).opens, '04:00');
});

test('US closes for an observed holiday and opens on the next trading day', () => {
  const holiday = Date.parse('2027-07-05T12:00:00-04:00');
  const st = sessionNow('US', holiday);
  assert.equal(st.open, false);
  assert.equal(st.holiday, 'Independence Day');
  assert.equal(st.opensDate, '2027-07-06');
  assert.equal(st.opens, '09:30');
  assert.equal(barCloseIn('US', 300, holiday / 1000), null);
});

test('US published early closes end the core session at 13:00 New York time', () => {
  for (const date of ['2026-11-27', '2026-12-24', '2027-11-26']) {
    const early = Date.parse(date + 'T13:00:00-05:00');
    assert.equal(sessionNow('US', early - 1000).closes, '13:00');
    assert.equal(sessionNow('US', early - 1000).open, true);
    assert.equal(sessionNow('US', early).open, false);
  }
  assert.equal(sessionNow('US', Date.parse('2027-12-23T15:00:00-05:00')).open, true);
});

test('US early-close days keep pre-market and run after-hours from 13:00 to 17:00', () => {
  const at = (hm) => Date.parse('2026-11-27T' + hm + ':00-05:00');
  assert.equal(sessionNow('US', at('08:00')).open, false);
  assert.equal(sessionNow('US', at('08:00'), true).open, true);
  assert.equal(sessionNow('US', at('14:00'), true).open, true);
  assert.equal(sessionNow('US', at('14:00'), true).closes, '17:00');
  assert.equal(sessionNow('US', at('17:00'), true).open, false);
  assert.equal(sessionPhase('US', at('08:00') / 1000), 'pre');
  assert.equal(sessionPhase('US', at('12:30') / 1000), 'regular');
  assert.equal(sessionPhase('US', at('13:30') / 1000), 'post');
  assert.equal(sessionPhase('US', at('17:30') / 1000), null);
  // An hourly after-hours bar starts at 13:00, 14:00 …, not inside the last regular bar.
  assert.equal(sessionBucket('US', at('14:20') / 1000, 3600, true), at('14:00') / 1000);
  assert.equal(sessionBucket('US', at('12:50') / 1000, 3600, true), at('12:30') / 1000);
  // An ordinary day keeps its 16:00 close.
  assert.equal(sessionPhase('US', Date.parse('2026-11-30T15:30:00-05:00') / 1000), 'regular');
});

test('LSE skips published holidays, including substitute days and the long Easter weekend', () => {
  const holidays = [
    '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
    '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28',
  ];
  for (const date of holidays) {
    const t = Date.parse(date + 'T10:00:00Z');
    const st = sessionNow('LSE', t);
    assert.equal(st.open, false, date);
    assert.ok(st.holiday, date);
    assert.equal(barCloseIn('LSE', 300, t / 1000), null, date);
  }
  const easter = sessionNow('LSE', Date.parse('2027-03-26T10:00:00Z'));
  assert.equal(easter.holiday, 'Good Friday');
  assert.equal(easter.opensDate, '2027-03-30');
  assert.equal(easter.opens, '08:00');
  assert.equal(easter.afterClosure, true);
  assert.equal(easter.opensDay, null);
});

test('LSE half days end continuous trading at 12:30 London time', () => {
  for (const date of ['2026-12-24', '2026-12-31', '2027-12-24', '2027-12-31']) {
    const start = Date.parse(date + 'T08:00:00Z');
    const end = Date.parse(date + 'T12:30:00Z');
    assert.equal(sessionNow('LSE', start - 1000).open, false);
    assert.equal(sessionNow('LSE', start).closes, '12:30');
    assert.equal(sessionNow('LSE', end - 1000).closesIn, 1);
    assert.equal(sessionNow('LSE', end).open, false);
    for (const tf of [3600, 86400]) {
      assert.equal(barCloseIn('LSE', tf, end / 1000 - 1), 1);
      assert.equal(barCloseIn('LSE', tf, end / 1000), null);
    }
    assert.equal(sessionBucket('LSE', end / 1000, 1800), end / 1000 - 1800);
  }
  const next = (date) => sessionNow('LSE', Date.parse(date + 'T12:30:00Z'));
  assert.equal(next('2026-12-24').opensDate, '2026-12-29');
  assert.equal(next('2026-12-31').opensDate, '2027-01-04');
  assert.equal(next('2027-12-24').opensDate, '2027-12-29');
  assert.equal(next('2027-12-31').unverifiedYear, 2028);
});

test('LSE follows British Summer Time and falls back to weekdays outside covered years', () => {
  // The clocks advance over Easter 2027. The next trading day still opens at 08:00 local.
  const open = Date.parse('2027-03-30T07:00:00Z');
  assert.equal(sessionNow('LSE', open - 1000).open, false);
  assert.equal(sessionNow('LSE', open).closes, '16:30');
  assert.equal(sessionNow('LSE', Date.parse('2027-03-30T15:30:00Z')).open, false);
  const outside = sessionNow('LSE', Date.parse('2028-01-04T10:00:00Z'));
  assert.equal(outside.unverifiedYear, 2028);
  assert.equal(outside.open, true);
  assert.equal(outside.closes, '16:30');
});

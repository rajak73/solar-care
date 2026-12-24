import test from 'node:test';
import assert from 'node:assert/strict';
import { importReadings, fromMeters, allReadings, rateSystems, todayList, readDate, rupees, losses } from '../src/care.js';
import { familyMessage, familyReport } from '../src/texts.js';
import { readFile } from '../src/files.js';

const homes = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => ({ id: n, name: n, area: 'X', kw: 3, started: '2026-01-05', phone: '' }));
test('running totals become whole months', () => {
  const r = importReadings('name\tdate\tmeter\nA\t31-10-2026\t1,000\nA\t15-11-2026\t1150 kWh\nA\t30-11-2026\t1300\nZ\t30-11-2026\t5\nA\tsoon\t5', homes); assert.equal(r.meters.length, 3); assert.equal(r.readings.length, 0); assert.match(r.errors.join(), /Row 5: no home.*Row 6: check the date/);
  assert.deepEqual(fromMeters(r.meters).readings, [{ home: 'A', from: '2026-11-01', to: '2026-11-30', units: 300, fromMeter: true }]);
});
test('homes read on different days can be compared', () => {
  const meters = homes.flatMap((h, i) => { const perDay = i === 0 ? 3 : 10; const start = 2 + i, end = 25 + i; return [{ home: h.id, date: `2026-10-${String(28 - i).padStart(2, '0')}`, total: 100 }, { home: h.id, date: `2026-11-${end}`, total: 100 + perDay * (end + 3 + i) }].slice(0, start ? 2 : 0); });
  const rated = rateSystems(homes, fromMeters(meters).readings); assert.equal(rated[0].state, 'fault'); assert.ok(rated.slice(1).every((r) => r.state === 'good'), JSON.stringify(rated.map((r) => r.state)));
});
test('a new meter or a long gap is noted, never counted as power', () => {
  const r = fromMeters([{ home: 'A', date: '2026-10-31', total: 900 }, { home: 'A', date: '2026-11-30', total: 20 }, { home: 'B', date: '2026-06-01', total: 0 }, { home: 'B', date: '2026-11-30', total: 900 }]); assert.deepEqual(r.readings, []); assert.match(r.notes[0].text, /went down/); assert.match(r.notes[1].text, /182 days/);
  assert.deepEqual(fromMeters([{ home: 'A', date: '2026-10-31', total: 0 }, { home: 'A', date: '2026-11-10', total: 90 }]).readings, [], 'ten days are too few');
});
test('a typed period wins over the meter', () => { const s = { readings: [{ home: 'A', from: '2026-11-01', to: '2026-11-30', units: 7 }], meters: [{ home: 'A', date: '2026-10-31', total: 0 }, { home: 'A', date: '2026-11-30', total: 300 }] }; assert.deepEqual(allReadings(s).map((r) => r.units), [7]); assert.equal(allReadings({ readings: [] }).length, 0); });
test('losses are shown in rupees once a price is known', () => {
  const readings = homes.map((h, i) => ({ home: h.id, from: '2026-11-01', to: '2026-11-30', units: i ? 330 : 100 })); assert.match(todayList({ homes, readings, price: 7 }, '2026-12-01').find((j) => j.kind === 'system').text, /230 units lost a month, worth Rs 1,610\./); assert.ok(!/worth/.test(todayList({ homes, readings }, '2026-12-01').find((j) => j.kind === 'system').text));
  assert.deepEqual(losses(homes, readings, 7), { units: 230, money: 1610 }); assert.equal(rupees(1234567), 'Rs 12,34,567'); assert.equal(rupees(999), 'Rs 999');
});
test('messages and reports in both languages', () => {
  const rating = { state: 'weak', history: [{ from: '2026-11-01', to: '2026-11-30', units: 310, share: 0.7 }] }; const v = { due: '2027-01-04', state: 'ok' };
  assert.match(familyReport(homes[0], rating, v, 7), /310 units\. At Rs 7 a unit, that is worth about Rs 2,170\.\nThat is 70%.*\n\nThe next service visit is due by 4 January 2027/); assert.match(familyReport(homes[0], rating, v, 0, 'hi'), /310 यूनिट.*\n.*70%.*\n\n.*4 जनवरी 2027/); assert.equal(familyReport(homes[0], { history: [] }), '');
  for (const l of ['en', 'hi']) for (const k of ['visit', 'care', 'system']) assert.ok(!/undefined|null/.test(familyMessage(homes[0], k, rating, l)));
});
test('Excel dates and unreadable files', async () => { assert.equal(readDate('46356'), '2026-11-30'); assert.equal(readDate('12345'), null); const b = (s) => new Uint8Array(Buffer.from(s, 'latin1')); await assert.rejects(readFile(b('%PDF')), /PDF/); assert.equal(await readFile(b('a,b,c')), 'a,b,c'); });

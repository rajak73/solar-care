import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/care.js';
import { makeFleet } from '../scripts/fleet.js';

const homes = (n, area = 'Gaya') => Array.from({ length: n }, (_, i) => ({ id: `h${i}`, name: `h${i}`, area, kw: 3, started: '2026-01-10' }));
const month = (home, units, m = '11', last = 30) => ({ home, from: `2026-${m}-01`, to: `2026-${m}-${last}`, units });

test('dates: leap years, bad dates and day-first reading', () => {
  assert.equal(c.addDays('2026-12-25', 7), '2027-01-01');
  assert.equal(c.addYears('2024-02-29', 5), '2029-02-28');
  assert.ok(!c.isDate('2026-02-30'));
  assert.equal(c.readDate('5/11/2026'), '2026-11-05');
  assert.equal(c.readDate('31-02-2026'), null);
  for (const d of ['5-Jan-2026', '05-Jan-26', '5 January 2026', '05/01/26']) assert.equal(c.readDate(d), '2026-01-05', d);
  assert.equal(c.readDate('5-Jnu-2026'), null);
});

test('units per kW per day', () => {
  assert.equal(c.dailyYield({ kw: 3 }, month('x', 360)), 4);
  assert.equal(c.dailyYield({ kw: 0 }, month('x', 360)), null);
  assert.equal(c.dailyYield({ kw: 3 }, month('x', '')), null);
});

test('a home is compared with its neighbours, not with itself', () => {
  const h = homes(5);
  const r = c.rateSystems(h, [month('h0', 180), ...[1, 2, 3, 4].map((i) => month(`h${i}`, 360))]);
  assert.equal(r[0].state, 'weak');
  assert.equal(r[0].lost, 180);
  assert.match(r[0].text, /50%/);
  assert.ok(r.slice(1).every((x) => x.state === 'good'));
});

test('a cloudy month blames nobody, but the area is flagged', () => {
  const h = homes(6);
  const readings = h.map((x) => month(x.id, 150));
  assert.ok(c.rateSystems(h, readings).every((x) => x.state === 'good'));
  assert.deepEqual(c.lowAreas(h, readings), [{ area: 'Gaya', homes: 6, yield: 1.7 }]);
});

test('too few neighbours gives no verdict unless output is very low', () => {
  const h = homes(3);
  const r = c.rateSystems(h, [month('h0', 200), month('h1', 360), month('h2', 60)]);
  assert.equal(r[0].state, 'unknown');
  assert.equal(r[2].state, 'weak');
  assert.ok(r[2].unsure);
});

test('homes in other areas or with other dates are not neighbours', () => {
  const h = [...homes(5), ...homes(5, 'Leh').map((x, i) => ({ ...x, id: `L${i}`, name: `L${i}` }))];
  const readings = [month('h0', 300), ...[1, 2, 3, 4].map((i) => month(`h${i}`, 300)), ...[0, 1, 2, 3, 4].map((i) => month(`L${i}`, 600))];
  assert.ok(c.rateSystems(h, readings).every((x) => x.state === 'good'));
  assert.equal(c.rateSystems(homes(5), [month('h0', 200, '10', 31), ...[1, 2, 3, 4].map((i) => month(`h${i}`, 360))])[0].state, 'unknown');
});

test('zero output is a fault, and the advice follows the pattern', () => {
  const h = homes(5); const rest = (m, l) => [1, 2, 3, 4].map((i) => month(`h${i}`, 360, m, l));
  const run = (a, b, d) => c.rateSystems(h, [month('h0', a, '09'), ...rest('09'), month('h0', b, '10', 30), ...rest('10', 30), month('h0', d), ...rest('11')])[0];
  assert.equal(run(360, 360, 0).state, 'fault');
  assert.match(run(360, 360, 200).check, /suddenly/);
  assert.match(run(340, 300, 260).check, /sliding/);
  assert.match(run(230, 235, 232).check, /from the start/);
  assert.equal(run(400, 400, 330).state, 'watch');
});

test('complaint clock: day 7 to answer, day 15 for a notice, then 15 days more', () => {
  const st = (x, today) => c.complaintStatus({ received: '2026-12-01', ...x }, today);
  assert.deepEqual([st({}, '2026-12-02').state, st({}, '2026-12-06').state, st({}, '2026-12-08').state, st({}, '2026-12-09').state], ['open', 'urgent', 'urgent', 'late']);
  assert.match(st({}, '2026-12-08').text, /today/);
  assert.match(st({}, '2026-12-09').text, /2026-12-16/);
  assert.equal(st({ answered: '2026-12-05' }, '2026-12-20').state, 'waiting');
  assert.equal(st({ answered: '2026-12-05', notice: '2026-12-16' }, '2026-12-17').due, '2026-12-31');
  assert.equal(st({ notice: '2026-12-16' }, '2027-01-01').state, 'late');
  assert.equal(st({ closed: '2026-12-04' }, '2026-12-30').state, 'closed');
});

test('visits: from the start date, then from the last visit, then the free period ends', () => {
  const h = { id: 'a', started: '2026-01-10' };
  assert.equal(c.visitStatus(h, [], '2026-02-01').due, '2026-04-10');
  assert.equal(c.visitStatus(h, [{ home: 'a', date: '2026-10-01' }, { home: 'b', date: '2026-12-01' }], '2026-12-24').due, '2026-12-30');
  assert.equal(c.visitStatus(h, [], '2026-12-24').state, 'late');
  assert.equal(c.visitStatus(h, [], '2031-01-09').state, 'late');
  assert.equal(c.visitStatus(h, [], '2031-01-10').state, 'paid');
  assert.equal(c.visitStatus({ id: 'a' }, [], '2026-12-24').state, 'unknown');
});

test('the day list puts late complaints first, then faults, then open complaints', () => {
  const h = homes(6).map((x) => ({ ...x, started: '2026-12-01' }));
  const list = c.todayList({ homes: h, readings: [month('h0', 0), month('h1', 200), ...[2, 3, 4, 5].map((i) => month(`h${i}`, 360))],
    complaints: [{ home: 'h2', received: '2026-12-22' }, { home: 'h3', received: '2026-12-10' }, { home: 'gone', received: '2026-12-10' }] }, '2026-12-24');
  assert.deepEqual(list.map((x) => `${x.kind} ${x.home.id}`), ['complaint h3', 'system h0', 'complaint h2', 'system h1']);
});

test('imports keep good rows and explain bad ones', () => {
  const { homes: h, errors } = c.importHomes('Name,Area,kW,Start,Phone\n"Sinha, R.",Patna,3,5/1/2026,+91 98000 00000\nRai,,3\nJha,Patna,abc\nDas,Patna,2,40-1-2026');
  assert.deepEqual(h, [{ id: 'Sinha, R.', name: 'Sinha, R.', area: 'Patna', kw: 3, started: '2026-01-05', phone: '+919800000000' }]);
  assert.equal(errors.length, 3);
  const r = c.importReadings('Home\tFrom\tTo\tUnits\nsinha, r.\t1-11-2026\t30-11-2026\t1,020.5\nX\t1-11-2026\t30-11-2026\t5\nSinha, R.\t30-11-2026\t1-11-2026\t5\nSinha, R.\t1-11-2026\t30-11-2026\t-5', h);
  assert.deepEqual(r.readings, [{ home: 'Sinha, R.', from: '2026-11-01', to: '2026-11-30', units: 1020.5 }]);
  assert.equal(r.errors.length, 3);
});

test('sizes may carry kW, and a bad row names the cell that failed', () => {
  const { homes: h, errors } = c.importHomes('A,Gaya,3 kW\nB,Gaya,3kW\nC,Gaya,3kWp\nD,Gaya,3.3 KW\nE,Gaya,three\n,Gaya,3\nF,,3');
  assert.deepEqual(h.map((x) => x.kw), [3, 3, 3, 3.3]);
  assert.deepEqual(errors, ['Row 5: the size of E should be in kW, like 3 or 3.3 kW, not "three".', 'Row 6: the name is missing.', 'Row 7: the area of F is missing.']);
});

test('two families of one name are kept apart, and their readings must say which', () => {
  const first = c.importHomes('Ramesh Kumar,Danapur,3').homes;
  const r = c.importHomes('Ramesh Kumar,Hajipur,5\nramesh kumar,danapur,3', first);
  assert.deepEqual(r.homes.map((x) => [x.id, x.name]), [['Ramesh Kumar (Hajipur)', 'Ramesh Kumar']]);
  assert.deepEqual(r.errors, ['Row 2: ramesh kumar in danapur is already there.']);
  const all = [...first, ...r.homes];
  const got = c.importReadings('Ramesh Kumar,30-11-2026,4120\nRamesh Kumar (Hajipur),30-11-2026,900\nramesh kumar (danapur),30-11-2026,800', all);
  assert.deepEqual(got.meters.map((m) => [m.home, m.total]), [['Ramesh Kumar (Hajipur)', 900], ['Ramesh Kumar', 800]]);
  assert.deepEqual(got.errors, ['Row 1: 2 homes are called Ramesh Kumar. Write the area too, like "Ramesh Kumar (Hajipur)".']);
});

test('on pretend fleets it finds most faults with few false alarms', () => {
  let bad = 0; let hit = 0; let fine = 0; let alarm = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { homes: h, readings, truth } = makeFleet({ seed });
    for (const r of c.rateSystems(h, readings)) { const f = r.state === 'fault' || r.state === 'weak'; if (truth.get(r.home.id) === 'fine') { fine++; alarm += f; } else { bad++; hit += f; } }
  }
  assert.ok(hit / bad > 0.9, `found ${hit} of ${bad}`);
  assert.ok(alarm / fine < 0.02, `${alarm} false alarms in ${fine}`);
});

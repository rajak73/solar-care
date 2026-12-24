// Makes a pretend set of homes with real-looking weather, noise and planted faults. Same seed, same homes.
import { addDays, addYears } from '../src/care.js';
export function randomFrom(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const PERIODS = [['2026-07-01', '2026-07-31'], ['2026-08-01', '2026-08-31'], ['2026-09-01', '2026-09-30'], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30']];
const SKY = [2.5, 2.4, 3.1, 3.7, 3.5]; // units per kW a day: monsoon months are lower
export function makeFleet({ seed = 1, perArea = 25, areas = ['Patna City', 'Danapur', 'Hajipur'], faultShare = 0.12, spread = 0.07 } = {}) {
  const r = randomFrom(seed); const homes = []; const readings = []; const truth = new Map();
  for (const area of areas) {
    const local = PERIODS.map(() => 1 + normal(r) * 0.1);
    for (let i = 0; i < perArea; i++) {
      const id = `${area} ${String(i + 1).padStart(2, '0')}`;
      const kw = [2, 3, 3, 3, 4, 5][Math.floor(r() * 6)];
      homes.push({ id, name: id, area, kw, started: addDays(addYears('2026-12-01', -1), -Math.floor(r() * 500)), phone: '' });
      const roof = 1 + normal(r) * spread; // direction, tilt and light shade differ from roof to roof
      const kind = r() < faultShare ? ['dead', 'string', 'dust', 'shade'][Math.floor(r() * 4)] : 'fine';
      truth.set(id, kind);
      PERIODS.forEach(([from, to], p) => {
        const days = Number(to.slice(8)); let k = 1;
        if (kind === 'dead' && p === 4) k = 0;
        if (kind === 'string' && p === 4) k = 0.5;
        if (kind === 'dust') k = 1 - 0.09 * p;
        if (kind === 'shade') k = 0.62;
        readings.push({ home: id, from, to, units: Math.max(0, Math.round(kw * days * SKY[p] * local[p] * roof * k * (1 + normal(r) * 0.03))) });
      });
    }
  }
  return { homes, readings, truth };
}

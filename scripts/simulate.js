import { makeFleet } from './fleet.js';
import { rateSystems } from '../src/care.js';
for (const spread of [0.07, 0.12]) {
const tally = {}; let fine = 0; let alarms = 0;
for (let seed = 1; seed <= 200; seed++) {
  const { homes, readings, truth } = makeFleet({ seed, spread });
  for (const r of rateSystems(homes, readings)) {
    const kind = truth.get(r.home.id); const flagged = r.state === 'fault' || r.state === 'weak';
    if (kind === 'fine') { fine++; alarms += flagged; } else { tally[kind] ??= [0, 0]; tally[kind][0]++; tally[kind][1] += flagged; }
  }
}
console.log(`\n200 pretend fleets of 75 homes, roofs differing by about ${Math.round(spread * 100)}%`);
for (const [k, [n, hit]] of Object.entries(tally)) console.log(`${k.padEnd(7)} found ${hit} of ${n} (${Math.round((hit / n) * 1000) / 10}%)`);
console.log(`false alarms ${alarms} of ${fine} healthy homes (${Math.round((alarms / fine) * 1000) / 10}%)`);
}

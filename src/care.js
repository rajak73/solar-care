// All dates are plain yyyy-mm-dd strings and all sums are in whole days, so the time zone never matters.
export const SETTINGS = {
  minPeers: 4, // fewer neighbours than this and the comparison is not trusted
  weak: 0.8, // under 80% of similar homes nearby
  fault: 0.4, // under 40%
  drop: 0.15, // lost 15 points against its own past
  visitDays: 90, // visits every quarter, the most common habit among installers in CEEW's study
  freeYears: 5, // free service owed under the scheme
  idealYield: 3.6, // units per kW per day at 15% use of capacity, CEEW's figure for a well kept system
  poorYield: 2.16, // the same at 9%, CEEW's figure for a poorly kept one
  // Complaint steps from press reports on the June 2026 government order. Reports differ on 7 or 8 days, so the earlier one is used.
  answerDays: 7, noticeDays: 15, noticeReplyDays: 15,
};

const DAY = 86400000;
const toTime = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d ?? ''); if (!m) return NaN; const t = Date.UTC(+m[1], m[2] - 1, +m[3]); return new Date(t).toISOString().slice(0, 10) === d ? t : NaN; };
export const isDate = (d) => !Number.isNaN(toTime(d));
export const addDays = (d, n) => new Date(toTime(d) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((toTime(b) - toTime(a)) / DAY);
export function addYears(d, n) { const [y, m, day] = d.split('-').map(Number); const last = new Date(Date.UTC(y + n, m, 0)).getUTCDate(); return `${y + n}-${String(m).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`; }
export function median(list) { if (!list.length) return null; const s = [...list].sort((a, b) => a - b); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; }
const round = (n, p = 0) => Math.round(n * 10 ** p) / 10 ** p;
const area = (h) => String(h.area ?? '').trim().toLowerCase();

/** Units per kW per day, or null when the reading can't be used. */
export function dailyYield(home, reading) {
  const days = daysBetween(reading.from, reading.to) + 1;
  const units = Number(reading.units);
  if (!(Number(home.kw) > 0) || !(days > 0) || !(units >= 0) || reading.units === '' || reading.units === null) return null;
  return units / Number(home.kw) / days;
}

/**
 * Compares each home with similar homes nearby over the same dates.
 * Neighbours share the weather, so a cloudy month lowers everyone and nobody is blamed for it.
 */
export function rateSystems(homes, readings, settings = SETTINGS) {
  const byId = new Map(homes.map((h) => [h.id, h]));
  const groups = new Map();
  for (const r of readings) {
    const home = byId.get(r.home);
    if (!home) continue;
    const y = dailyYield(home, r);
    if (y === null) continue;
    const key = `${area(home)}|${r.from}|${r.to}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ home: home.id, yield: y, reading: r });
  }
  const scores = new Map(homes.map((h) => [h.id, []]));
  for (const list of groups.values()) {
    for (const item of list) {
      const peers = list.filter((x) => x.home !== item.home).map((x) => x.yield);
      const enough = peers.length >= settings.minPeers;
      const normal = enough ? median(peers) : null;
      scores.get(item.home).push({ from: item.reading.from, to: item.reading.to, yield: item.yield, units: Number(item.reading.units), peers: peers.length, normal, share: normal ? item.yield / normal : null });
    }
  }
  return homes.map((h) => {
    const history = scores.get(h.id).sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : 0));
    return { home: h, history, ...judge(h, history, settings) };
  });
}

function judge(home, history, s) {
  const last = history.at(-1);
  if (!last) return { state: 'none', text: 'No reading yet.' };
  if (last.units === 0) return { state: 'fault', text: 'No power recorded in the last period.', check: 'See if the inverter is on and the app is still connected.', lost: last.normal ? round(last.normal * Number(home.kw) * 30) : null };
  if (last.share === null) {
    if (last.yield < s.poorYield / 2) return { state: 'weak', unsure: true, text: `Very low for any month: ${round(last.yield, 1)} units per kW a day. There are too few homes nearby to compare with.`, check: 'Ask the family for a photo of the panels and the inverter screen.' };
    return { state: 'unknown', text: `Only ${last.peers} other ${last.peers === 1 ? 'home' : 'homes'} nearby with a reading for these dates. At least ${s.minPeers} are needed.` };
  }
  const before = history.slice(0, -1).map((x) => x.share).filter((x) => x !== null);
  const usual = before.length >= 2 ? median(before) : null;
  const fell = usual !== null && usual - last.share >= s.drop;
  const share = `${round(last.share * 100)}% of similar homes nearby`;
  const lost = Math.max(0, round((last.normal - last.yield) * Number(home.kw) * 30));
  if (last.share < s.fault) return { state: 'fault', text: `Making only ${share}.`, check: 'Likely a tripped string, a failed inverter or a loose connection.', lost };
  if (last.share < s.weak) {
    const steady = usual !== null && usual < s.weak && !fell;
    const sliding = before.length >= 2 && last.share < before.at(-1) && before.at(-1) < before.at(-2);
    return { state: 'weak', text: `Making ${share}${fell ? `, down from ${round(usual * 100)}%` : ''}.`, lost,
      check: steady ? 'It has been low from the start of the records. Check for shade, panel direction and wiring.' : sliding ? 'It is sliding slowly. Dust or bird droppings are the first thing to check.' : fell ? 'It dropped suddenly. Check the inverter and the connections first.' : 'Check for dust, shade and loose connections.' };
  }
  if (fell) return { state: 'watch', text: `Still fine at ${share}, but down from ${round(usual * 100)}%.`, check: 'Look at it on the next visit.', lost };
  return { state: 'good', text: `Making ${share}.`, lost: 0 };
}

/** Areas where every home is low at once: weather, dust or a grid problem, not one bad system. */
export function lowAreas(homes, readings, settings = SETTINGS) {
  const byId = new Map(homes.map((h) => [h.id, h]));
  const latest = new Map();
  for (const r of readings) { const h = byId.get(r.home); if (!h) continue; const k = area(h); if (!latest.has(k) || r.to > latest.get(k)) latest.set(k, r.to); }
  const out = [];
  for (const [k, to] of latest) {
    const same = readings.filter((r) => r.to === to && byId.has(r.home) && area(byId.get(r.home)) === k);
    const list = same.map((r) => dailyYield(byId.get(r.home), r)).filter((y) => y !== null);
    const m = median(list);
    if (list.length > settings.minPeers && m < settings.poorYield) {
      out.push({ area: byId.get(same[0].home).area, homes: list.length, yield: round(m, 1) });
    }
  }
  return out;
}

export function complaintStatus(c, today, s = SETTINGS) {
  if (c.closed) return { state: 'closed', text: `Closed on ${c.closed}.` };
  if (c.notice) {
    const due = addDays(c.notice, s.noticeReplyDays);
    if (c.noticeAnswered) return { state: 'waiting', due: null, text: 'You answered the notice. Wait for the decision, and keep proof of what you sent.' };
    return timed(due, today, 'Answer the show-cause notice', 'The time to answer the notice has passed. The scheme account can be switched off for a month.');
  }
  if (c.answered) return { state: 'waiting', due: null, text: 'You answered. Close it once the family agrees that it is fixed.' };
  const due = addDays(c.received, s.answerDays);
  const out = timed(due, today, 'Send your written answer', `The answer is late. A show-cause notice can follow around ${addDays(c.received, s.noticeDays)}. Send the answer and the proof today.`);
  return out;
}
function timed(due, today, doing, late) {
  const left = daysBetween(today, due);
  if (left < 0) return { state: 'late', due, left, text: late };
  return { state: left <= 2 ? 'urgent' : 'open', due, left, text: `${doing} by ${due}${left === 0 ? ', which is today' : left === 1 ? ', which is tomorrow' : `, ${left} days left`}.` };
}

export function visitStatus(home, visits, today, s = SETTINGS) {
  if (!isDate(home.started)) return { state: 'unknown', text: 'Add the start date to plan visits.' };
  const freeUntil = addYears(home.started, s.freeYears);
  const done = visits.filter((v) => v.home === home.id && isDate(v.date) && v.date <= today).map((v) => v.date).sort();
  const last = done.at(-1) ?? null;
  const due = addDays(last && last > home.started ? last : home.started, s.visitDays);
  const free = today < freeUntil;
  const left = daysBetween(today, due);
  if (!free) return { state: 'paid', last, due, freeUntil, text: `Free service ended on ${freeUntil}. Offer paid care.` };
  if (left < 0) return { state: 'late', last, due, freeUntil, left, text: `A visit was due on ${due}.` };
  return { state: left <= 14 ? 'soon' : 'ok', last, due, freeUntil, left, text: `Next visit by ${due}.` };
}

/** One list of what to do, most pressing first. Each home shows once per kind of problem. */
export function todayList({ homes, readings, visits = [], complaints = [], price = 0 }, today, settings = SETTINGS) {
  const byId = new Map(homes.map((h) => [h.id, h]));
  const list = [];
  for (const c of complaints) {
    const home = byId.get(c.home);
    if (!home) continue;
    const st = complaintStatus(c, today, settings);
    const rank = { late: 0, urgent: 1, open: 3 }[st.state];
    if (rank !== undefined) list.push({ rank, sort: st.left, kind: 'complaint', home, complaint: c, tone: rank < 3 ? 'fail' : 'unknown', title: 'Complaint', text: st.text });
  }
  for (const r of rateSystems(homes, readings, settings)) {
    const rank = { fault: 2, weak: 4 }[r.state];
    if (rank !== undefined) list.push({ rank, sort: -(r.lost ?? 0), kind: 'system', home: r.home, rating: r, tone: rank === 2 ? 'fail' : 'unknown', title: r.state === 'fault' ? 'Likely fault' : 'Weak system', text: `${r.text}${r.lost ? ` That is about ${r.lost} units lost a month${price > 0 ? `, worth ${rupees(r.lost * price)}` : ''}.` : ''}`, check: r.check });
  }
  for (const h of homes) {
    const v = visitStatus(h, visits, today, settings);
    if (v.state === 'late' || v.state === 'soon') list.push({ rank: v.state === 'late' ? 5 : 6, sort: v.left, kind: 'visit', home: h, tone: 'unknown', title: v.state === 'late' ? 'Visit overdue' : 'Visit due soon', text: v.text });
  }
  return list.sort((a, b) => a.rank - b.rank || a.sort - b.sort);
}

/** Splits one CSV or spreadsheet row, keeping commas inside quotes. */
export function splitRow(line) {
  if (line.includes('\t')) return line.split('\t').map((x) => x.trim());
  const out = []; let cell = ''; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) { if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cell.trim()); cell = ''; } else cell += ch;
  }
  out.push(cell.trim());
  return out;
}
/** Accepts 2026-11-30, 30-11-2026, 30/11/26 and 30-Nov-2026. Day comes first, as in India. */
export function readDate(text) {
  const t = String(text ?? '').trim();
  if (/^\d{5}(\.\d+)?$/.test(t)) return t >= 36526 && t < 73051 ? new Date((Math.floor(t) - 25569) * DAY).toISOString().slice(0, 10) : null; // a date cell from Excel
  let m; let y; let mo; let d;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) [, y, mo, d] = m;
  else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(t))) [, d, mo, y] = m;
  else if ((m = /^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/., ]+(\d{2}|\d{4})$/i.exec(t))) {
    [, d, mo, y] = m; mo = String(MONTHS.indexOf(mo.toLowerCase()) / 3 + 1);
  }
  else return null;
  const out = `${y.length === 2 ? `20${y}` : y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isDate(out) ? out : null;
}
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';
const num = (x) => { const t = String(x ?? '').replace(/,/g, '').replace(/\s*(kwh|units?)$/i, '').trim(); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const HEAD = /^(home|name|customer|id)\b/i;
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** existing: homes already saved. A second family of the same name in another area gets "Name (Area)" as its id. */
export function importHomes(text, existing = []) {
  const homes = []; const errors = []; const all = [...existing];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || (i === 0 && HEAD.test(line) && /kw/i.test(line))) return;
    const [name, place, kw = '', started, phone] = splitRow(line); const row = `Row ${i + 1}`;
    const size = num(kw.replace(/\s*kwp?$/i, '')); const date = started ? readDate(started) : '';
    if (!name) return errors.push(`${row}: the name is missing.`);
    if (!place) return errors.push(`${row}: the area of ${name} is missing.`);
    if (!(size > 0)) return errors.push(`${row}: the size of ${name} should be in kW, like 3 or 3.3 kW${kw ? `, not "${kw}"` : ''}.`);
    if (date === null) return errors.push(`${row}: the date ${started} can't be read. Use day-month-year.`);
    if (all.some((h) => same(h.name, name) && same(h.area, place))) return errors.push(`${row}: ${name} in ${place} is already there.`);
    const id = all.some((h) => same(h.id, name)) ? `${name} (${place})` : name;
    const home = { id, name, area: place, kw: size, started: date, phone: (phone ?? '').replace(/[^\d+]/g, '') };
    homes.push(home); all.push(home);
  });
  return { homes, errors };
}
/** A home is found by its name, or by "Name (Area)" when two families share a name. */
export function importReadings(text, homes) {
  const ids = new Map(); const readings = []; const meters = []; const errors = [];
  const add = (k, h) => ids.set(k.trim().toLowerCase(), [...(ids.get(k.trim().toLowerCase()) ?? []), h]);
  for (const h of homes) { add(h.name, h); add(`${h.name.trim()} (${h.area.trim()})`, h); }
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || (i === 0 && HEAD.test(line) && /unit|kwh|from|date|meter|total/i.test(line))) return;
    const cells = splitRow(line); while (cells.length > 3 && !cells.at(-1)) cells.pop();
    const [name, from, to, units] = cells; const found = ids.get((name ?? '').trim().toLowerCase()) ?? []; const id = found[0]?.id;
    if (!id) return errors.push(`Row ${i + 1}: no home is called ${name || '(blank)'}.`);
    if (found.length > 1) {
      return errors.push(`Row ${i + 1}: ${found.length} homes are called ${name}. Write the area too, like "${name} (${found[1].area})".`);
    }
    if (cells.length === 3) { // name, date and the running total on the meter or in the inverter app
      const d = readDate(from); const total = num(to);
      if (!d) return errors.push(`Row ${i + 1}: check the date.`);
      if (total === null) return errors.push(`Row ${i + 1}: the meter total must be a number.`);
      return meters.push({ home: id, date: d, total });
    }
    const a = readDate(from); const b = readDate(to); const u = num(units);
    if (!a || !b || b < a) return errors.push(`Row ${i + 1}: check the two dates.`);
    if (u === null) return errors.push(`Row ${i + 1}: the units must be a number.`);
    readings.push({ home: id, from: a, to: b, units: u });
  });
  return { readings, meters, errors };
}

const MIN_DAYS = 20; const MAX_GAP = 45;
/**
 * Turns running meter totals into units per calendar month, so that homes read on different days can be compared.
 * A month counts once at least 20 of its days lie between two totals, and is scaled up to the whole month.
 */
export function fromMeters(meters) {
  const byHome = new Map(); for (const m of meters) byHome.set(m.home, [...(byHome.get(m.home) ?? []), m]);
  const readings = [], notes = [];
  for (const [home, list] of byHome) {
    const seen = [...new Map(list.map((m) => [m.date, m])).values()].sort((a, b) => (a.date < b.date ? -1 : 1)); const months = new Map();
    for (let i = 1; i < seen.length; i++) {
      const [a, b] = [seen[i - 1], seen[i]]; const days = daysBetween(a.date, b.date);
      if (b.total < a.total) { notes.push({ home, date: b.date, text: `The total went down on ${b.date}. A new inverter or meter starts again from zero, or a number was typed wrong.` }); continue; }
      if (days > MAX_GAP) { notes.push({ home, date: b.date, text: `There are ${days} days between two totals. Read the meter at least every ${MAX_GAP} days.` }); continue; }
      const perDay = (b.total - a.total) / days;
      for (let d = addDays(a.date, 1); d <= b.date; d = addDays(d, 1)) { const k = d.slice(0, 7); const m = months.get(k) ?? { days: 0, units: 0 }; m.days++; m.units += perDay; months.set(k, m); }
    }
    for (const [k, m] of months) { const [y, mo] = k.split('-').map(Number); const size = new Date(Date.UTC(y, mo, 0)).getUTCDate(); if (m.days >= MIN_DAYS) readings.push({ home, from: `${k}-01`, to: `${k}-${size}`, units: Math.round((m.units / m.days) * size), fromMeter: true }); }
  }
  return { readings, notes };
}
/** Typed periods win over ones worked out from meter totals. */
export function allReadings(state) {
  const typed = new Set(state.readings.map((r) => `${r.home}|${r.from}|${r.to}`)); return [...state.readings, ...fromMeters(state.meters ?? []).readings.filter((r) => !typed.has(`${r.home}|${r.from}|${r.to}`))];
}
export const rupees = (n) => { const s = String(Math.round(n)); return `₹${s.length > 3 ? `${s.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',')},${s.slice(-3)}` : s}`; };

/** Units and money lost across all weak homes, so the installer can see what one month of waiting costs the families. */
export function losses(homes, readings, price) { const lost = rateSystems(homes, readings).filter((r) => r.state === 'weak' || r.state === 'fault').reduce((s, r) => s + (r.lost ?? 0), 0); return { units: lost, money: price > 0 ? lost * price : null }; }

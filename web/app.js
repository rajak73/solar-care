import { todayList, rateSystems, lowAreas, complaintStatus, visitStatus, importHomes, importReadings, isDate, daysBetween, SETTINGS, allReadings, fromMeters, losses, rupees } from '../src/care.js';
import { familyMessage, familyReport } from '../src/texts.js';
import { readFile } from '../src/files.js';

const $ = (s, root = document) => root.querySelector(s);
const KEY = 'solar-care-v1';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const EMPTY = { homes: [], readings: [], meters: [], visits: [], complaints: [], price: 0 };
const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nice = (d) => (isDate(d) ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const say = (text) => esc(text).replace(/\d{4}-\d{2}-\d{2}/g, nice);
let state = load();
let showAll = false; let write = null; let lang = 'en'; let armed = null; // a Remove button pressed once

/** Accepts only data shaped like ours, so a damaged or foreign backup can't break the page. */
function tidy(s) {
  if (!s || !Array.isArray(s.homes)) return null; const list = (k) => (Array.isArray(s[k]) ? s[k] : []); const text = (...x) => x.every((v) => typeof v === 'string'); const n = (v) => typeof v === 'number' && v >= 0 && Number.isFinite(v);
  if (!s.homes.every((h) => h && text(h.id, h.name, h.area, h.started, h.phone) && h.kw > 0 && typeof h.kw === 'number' && (h.started === '' || isDate(h.started)))) return null; const known = new Set(s.homes.map((h) => h.id)); const ok = (x) => x && known.has(x.home); const day = (d) => d === undefined || isDate(d);
  return { homes: s.homes, readings: list('readings').filter((r) => ok(r) && isDate(r.from) && isDate(r.to) && n(r.units)), meters: list('meters').filter((m) => ok(m) && isDate(m.date) && n(m.total)), visits: list('visits').filter((v) => ok(v) && isDate(v.date)),
    complaints: list('complaints').filter((c) => ok(c) && isDate(c.received) && text(c.number, c.problem) && [c.answered, c.noticeAnswered, c.closed, c.notice].every(day)), price: n(s.price) ? s.price : 0, ...(s.example === true && isDate(s.today) ? { example: true, today: s.today } : {}) };
}

function load() {
  try { const s = tidy(JSON.parse(localStorage.getItem(KEY))); if (s) return s; } catch { /* a private window or old data: start from the example */ }
  return { ...structuredClone(EMPTY), ...structuredClone(EXAMPLE), example: true };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is off; the page still works */ } }
const today = () => (state.example ? state.today : now());
const home = (id) => state.homes.find((h) => h.id === id);
const label = (h) => (state.homes.some((x) => x !== h && x.name === h.name) ? `${h.name} (${h.area})` : h.name);

function jobHtml(j) {
  const h = j.home;
  const buttons = [];
  if (j.kind === 'complaint') {
    const c = state.complaints.indexOf(j.complaint);
    buttons.push(`<button class="main" data-do="reply" data-c="${c}">Write the answer</button>`, `<button data-do="${j.complaint.notice ? 'noticeAnswered' : 'answered'}" data-c="${c}">I sent it</button>`);
  } else {
    buttons.push(`<button class="main" data-do="message" data-h="${esc(h.id)}" data-kind="${j.kind}">Message the family</button>`, `<button data-do="visited" data-h="${esc(h.id)}">Visited today</button>`);
  }
  return `<li class="job"><h3>${esc(h.name)}<span class="tag ${j.tone}">${esc(j.title)}</span></h3><p class="who">${esc(h.area)}, ${h.kw} kW${h.phone ? `, ${esc(h.phone)}` : ''}</p><p>${say(j.text)}</p>${j.check ? `<p>${esc(j.check)}</p>` : ''}<div class="row">${buttons.join('')}</div></li>`;
}
const LABEL = { good: 'Good', watch: 'Watch', weak: 'Weak', fault: 'Fault', unknown: 'Can’t compare', none: 'No reading' };
function draw() {
  const t = today();
  const readings = allReadings(state); const jobs = todayList({ ...state, readings }, t);
  const ratings = rateSystems(state.homes, readings); const loss = losses(state.homes, readings, state.price);
  $('#loss').textContent = loss.units ? `Weak and faulty systems lose about ${loss.units.toLocaleString('en-IN')} units a month${loss.money ? `, worth ${rupees(loss.money)} to the families` : ''}.` : '';
  $('#meter-notes').innerHTML = fromMeters(state.meters).notes.slice(-5).map((x) => `<p class="banner unknown" style="margin:12px 0 0"><strong>${esc(home(x.home)?.name)}.</strong> ${say(x.text)}</p>`).join('');
  if (document.activeElement !== $('#price')) $('#price').value = state.price || '';
  const n = (k) => jobs.filter((j) => j.kind === k).length;
  $('#count').innerHTML = [['complaint', 'open complaints'], ['system', 'weak or faulty systems'], ['visit', 'visits due']].map(([k, l]) => `<li><strong>${n(k)}</strong>${l}</li>`).join('');
  $('#date').textContent = nice(t);
  $('#areas').innerHTML = lowAreas(state.homes, readings).map((a) => `<p class="banner unknown">All of ${esc(a.area)} is low this time: ${a.yield} units per kW a day across ${a.homes} homes. Think weather, dust or power cuts before any one system.</p>`).join('');
  const short = showAll ? jobs : jobs.slice(0, 8);
  $('#jobs').innerHTML = short.map(jobHtml).join('') || `<li class="job"><p>${state.homes.length ? 'Nothing needs you today.' : 'Add your homes to see what needs you.'}</p></li>`;
  $('#more').hidden = jobs.length <= 8;
  $('#more').textContent = showAll ? 'Show fewer' : `Show all ${jobs.length}`;
  const order = { fault: 0, weak: 1, watch: 2, unknown: 3, none: 4, good: 5 };
  $('#homes').innerHTML = [...ratings].sort((a, b) => order[a.state] - order[b.state] || a.home.name.localeCompare(b.home.name)).map((r) => {
    const last = r.history.at(-1);
    const v = visitStatus(r.home, state.visits, t);
    return `<tr><td>${esc(r.home.name)}<br><span class="who" style="color:var(--soft)">${esc(r.home.area)}</span></td><td>${LABEL[r.state]}${last?.share != null ? `<br><span class="track${last.share < SETTINGS.weak ? ' low' : ''}"><i style="width:${Math.min(100, Math.round(last.share * 100))}%"></i></span> ${Math.round(last.share * 100)}%` : ''}</td><td>${v.state === 'paid' ? 'Free period over' : v.due ? nice(v.due) : 'No start date'}</td><td>${last ? `<button data-do="report" data-h="${esc(r.home.id)}">Report</button>` : ''}${v.state === 'paid' ? `<button data-do="message" data-kind="care" data-h="${esc(r.home.id)}">Offer care</button>` : ''}`
      + `<button class="quiet" data-do="remove" data-h="${esc(r.home.id)}">Remove</button></td></tr>`;
  }).join('');
  $('#waiting').innerHTML = state.complaints.map((c, i) => ({ c, i, st: complaintStatus(c, t) })).filter((x) => x.st.state === 'waiting' && home(x.c.home)).map(({ c, i, st }) => `<div class="ask"><p><strong>${esc(home(c.home).name)}.</strong> ${say(st.text)}</p><div class="row"><button data-do="closed" data-c="${i}">Close it</button>${c.notice ? '' : `<button data-do="notice" data-c="${i}">A notice came</button>`}</div></div>`).join('') || '<p class="note" style="margin:0">None.</p>';
  $('#c-home').innerHTML = state.homes.map((h) => `<option value="${esc(h.id)}">${esc(label(h))}</option>`).join('');
  if (!$('#c-date').value) $('#c-date').value = t;
  $('#example').hidden = !state.example;
  $('main').classList.toggle('fresh', !state.homes.length);
  save();
}

function replyText(c) {
  const h = home(c.home); const r = rateSystems([h, ...state.homes.filter((x) => x !== h)], allReadings(state))[0]; const last = r.history.at(-1);
  const visits = state.visits.filter((v) => v.home === h.id && v.date >= c.received && v.date <= today());
  return `${c.notice ? 'Answer to the show-cause notice' : 'Answer to the complaint'}\n\n1. Complaint\nNumber: ${c.number || '[complaint number]'}\nHome: ${h.name}, ${h.area}, ${h.kw} kW${isDate(h.started) ? `, started on ${nice(h.started)}` : ''}\nReceived: ${nice(c.received)}\n\n2. What the family reported\n${c.problem || '[write it in their words]'}\n\n3. What we found\n${visits.length ? visits.map((v) => `Visit on ${nice(v.date)}: [write what you saw]`).join('\n') : '[date of visit, and what you saw]'}\n${last ? `Meter record: ${last.units} units from ${nice(last.from)} to ${nice(last.to)}.` : 'Meter record: [units and dates]'}\n\n4. What we did\n[the repair, the parts, the date, and who checked it]\n\nAttached: [agreement, payment proof, dated photos with location, part numbers, visit note signed by the family]\n\nContact: [name and phone]`;
}
const ratingOf = (h) => rateSystems(state.homes, allReadings(state)).find((x) => x.home.id === h.id);
function showText() { $('#dlg textarea').value = write(lang); for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); }
function openBoth(title, make, phone) { write = make; openText(title, '', phone); $('#dlg-lang').hidden = false; showText(); }
function openText(title, text, phone) {
  $('#dlg h2').textContent = title; $('#dlg-lang').hidden = true; $('#dlg textarea').value = text; $('#dlg').dataset.phone = phone ?? '';
  $('#dlg-send').hidden = !phone; $('#dlg').showModal();
}
function result(el, good, errors) { el.textContent = `${good} added.${errors.length ? ` ${errors.length} left out: ${errors.slice(0, 4).join(' ')}` : ''}`; }
const ownData = () => { if (state.example) { state = structuredClone(EMPTY); $('#c-date').value = ''; } };
/** Takes the home out with everything recorded for it. */
function removeHome(id) {
  const other = (x) => x.home !== id;
  state = { ...state, homes: state.homes.filter((h) => h.id !== id), readings: state.readings.filter(other), meters: state.meters.filter(other),
    visits: state.visits.filter(other), complaints: state.complaints.filter(other) };
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const act = b.dataset.do; const c = state.complaints[b.dataset.c];
  if (armed && armed !== b) { armed.textContent = 'Remove'; armed = null; }
  if (act === 'reply') return openText('Your written answer', replyText(c));
  if (act === 'message') { const h = home(b.dataset.h); return openBoth(`Message to ${h.name}`, (l) => familyMessage(h, b.dataset.kind, ratingOf(h), l), h.phone); }
  if (act === 'report') { const h = home(b.dataset.h); return openBoth(`Report for ${h.name}`, (l) => familyReport(h, ratingOf(h), visitStatus(h, state.visits, today()), state.price, l), h.phone); }
  if (b.dataset.lang) { lang = b.dataset.lang; return showText(); }
  if (b.dataset.pick) return $(`#f-${b.dataset.pick}`).click(); if (b.id === 'restore') return $('#f-backup').click();
  if (b.id === 'backup') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' })); a.download = `solar-care-${today()}.json`; a.click(); return setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  if (act === 'visited') state.visits.push({ home: b.dataset.h, date: today() });
  else if (['answered', 'noticeAnswered', 'closed', 'notice'].includes(act)) c[act] = today();
  else if (b.id === 'more') showAll = !showAll;
  else if (b.id === 'new') ownData();
  else if (act === 'remove') {
    if (armed !== b) { armed = b; b.textContent = 'Press again to remove'; return; }
    armed = null; removeHome(b.dataset.h);
  }
  else if (b.id === 'add-homes') {
    const r = importHomes($('#t-homes').value, state.example ? [] : state.homes);
    if (r.homes.length) { ownData(); state.homes.push(...r.homes); }
    result($('#r-homes'), r.homes.length, r.errors); if (!r.errors.length) $('#t-homes').value = '';
  }
  else if (b.id === 'add-readings') { const r = importReadings($('#t-readings').value, state.homes); for (const x of r.readings) { state.readings = state.readings.filter((y) => !(y.home === x.home && y.from === x.from && y.to === x.to)); state.readings.push(x); } for (const m of r.meters) { state.meters = state.meters.filter((y) => !(y.home === m.home && y.date === m.date)); state.meters.push(m); } result($('#r-readings'), r.readings.length + r.meters.length, r.errors); if (!r.errors.length) $('#t-readings').value = ''; }
  else if (b.id === 'add-c') { const id = $('#c-home').value; const d = $('#c-date').value; if (!id || !isDate(d) || daysBetween(d, today()) < 0) { $('#r-c').textContent = 'Pick a home and the date the complaint was logged, not later than today.'; return; } state.complaints.push({ home: id, received: d, number: $('#c-no').value.trim(), problem: $('#c-text').value.trim() }); $('#c-no').value = ''; $('#c-text').value = ''; $('#r-c').textContent = 'Added.'; }
  else if (b.id === 'dlg-copy') { const t = $('#dlg textarea'); t.select(); (navigator.clipboard?.writeText(t.value) ?? Promise.reject()).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Press Ctrl+C to copy'; }); setTimeout(() => { b.textContent = 'Copy'; }, 2000); return; }
  else if (b.id === 'dlg-send') { const p = $('#dlg').dataset.phone.replace(/\D/g, ''); window.open(`https://wa.me/${p.length === 10 ? `91${p}` : p}?text=${encodeURIComponent($('#dlg textarea').value)}`, '_blank', 'noopener'); return; }
  else if (b.dataset.close !== undefined) { b.closest('dialog').close(); return; }
  else return;
  draw();
});
$('#price').addEventListener('input', (e) => { const v = Number(e.target.value); state.price = v > 0 && v < 100 ? v : 0; draw(); });
for (const k of ['homes', 'readings']) $(`#f-${k}`).addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { if (f.size > 20 * 1024 * 1024) throw new Error('This file is over 20 MB.'); $(`#t-${k}`).value = await readFile(new Uint8Array(await f.arrayBuffer())); $(`#add-${k}`).click(); } catch (x) { $(`#r-${k}`).textContent = x.message; } e.target.value = ''; });
$('#f-backup').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; let s = null; try { s = tidy(JSON.parse(await f.text())); } catch { /* not JSON */ } if (s) { state = s; draw(); } $('#r-backup').textContent = s ? 'Backup opened.' : 'This is not a Solar care backup.'; e.target.value = ''; });
draw();

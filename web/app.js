import { todayList, rateSystems, lowAreas, complaintStatus, visitStatus, importHomes, importReadings, isDate, daysBetween, SETTINGS } from '../src/care.js';

const $ = (s, root = document) => root.querySelector(s);
const KEY = 'solar-care-v1';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const EMPTY = { homes: [], readings: [], visits: [], complaints: [] };
const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nice = (d) => (isDate(d) ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const say = (text) => esc(text).replace(/\d{4}-\d{2}-\d{2}/g, nice);
let state = load();
let showAll = false;

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.homes)) return { ...structuredClone(EMPTY), ...s }; } catch { /* a private window or old data: start from the example */ }
  return { ...structuredClone(EMPTY), ...structuredClone(EXAMPLE), example: true };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is off; the page still works */ } }
const today = () => (state.example ? state.today : now());
const home = (id) => state.homes.find((h) => h.id === id);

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
  const jobs = todayList(state, t);
  const ratings = rateSystems(state.homes, state.readings);
  const n = (k) => jobs.filter((j) => j.kind === k).length;
  $('#count').innerHTML = [['complaint', 'open complaints'], ['system', 'weak or faulty systems'], ['visit', 'visits due']].map(([k, l]) => `<li><strong>${n(k)}</strong>${l}</li>`).join('');
  $('#date').textContent = nice(t);
  $('#areas').innerHTML = lowAreas(state.homes, state.readings).map((a) => `<p class="banner unknown">All of ${esc(a.area)} is low this time: ${a.yield} units per kW a day across ${a.homes} homes. Think weather, dust or power cuts before any one system.</p>`).join('');
  const short = showAll ? jobs : jobs.slice(0, 8);
  $('#jobs').innerHTML = short.map(jobHtml).join('') || `<li class="job"><p>${state.homes.length ? 'Nothing needs you today.' : 'Add your homes to see what needs you.'}</p></li>`;
  $('#more').hidden = jobs.length <= 8;
  $('#more').textContent = showAll ? 'Show fewer' : `Show all ${jobs.length}`;
  const order = { fault: 0, weak: 1, watch: 2, unknown: 3, none: 4, good: 5 };
  $('#homes').innerHTML = [...ratings].sort((a, b) => order[a.state] - order[b.state] || a.home.name.localeCompare(b.home.name)).map((r) => {
    const last = r.history.at(-1);
    const v = visitStatus(r.home, state.visits, t);
    return `<tr><td>${esc(r.home.name)}<br><span class="who" style="color:var(--soft)">${esc(r.home.area)}</span></td><td>${LABEL[r.state]}${last?.share != null ? `<br><span class="track${last.share < SETTINGS.weak ? ' low' : ''}"><i style="width:${Math.min(100, Math.round(last.share * 100))}%"></i></span> ${Math.round(last.share * 100)}%` : ''}</td><td>${v.state === 'paid' ? 'Free period over' : v.due ? nice(v.due) : 'No start date'}</td></tr>`;
  }).join('');
  $('#waiting').innerHTML = state.complaints.map((c, i) => ({ c, i, st: complaintStatus(c, t) })).filter((x) => x.st.state === 'waiting' && home(x.c.home)).map(({ c, i, st }) => `<div class="ask"><p><strong>${esc(home(c.home).name)}.</strong> ${say(st.text)}</p><div class="row"><button data-do="closed" data-c="${i}">Close it</button>${c.notice ? '' : `<button data-do="notice" data-c="${i}">A notice came</button>`}</div></div>`).join('') || '<p class="note" style="margin:0">None.</p>';
  $('#c-home').innerHTML = state.homes.map((h) => `<option value="${esc(h.id)}">${esc(h.name)}</option>`).join('');
  $('#example').hidden = !state.example;
  save();
}

function replyText(c) {
  const h = home(c.home); const r = rateSystems([h, ...state.homes.filter((x) => x !== h)], state.readings)[0]; const last = r.history.at(-1);
  const visits = state.visits.filter((v) => v.home === h.id && v.date >= c.received && v.date <= today());
  return `${c.notice ? 'Answer to the show-cause notice' : 'Answer to the complaint'}\n\n1. Complaint\nNumber: ${c.number || '[complaint number]'}\nHome: ${h.name}, ${h.area}, ${h.kw} kW${isDate(h.started) ? `, started on ${nice(h.started)}` : ''}\nReceived: ${nice(c.received)}\n\n2. What the family reported\n${c.problem || '[write it in their words]'}\n\n3. What we found\n${visits.length ? visits.map((v) => `Visit on ${nice(v.date)}: [write what you saw]`).join('\n') : '[date of visit, and what you saw]'}\n${last ? `Meter record: ${last.units} units from ${nice(last.from)} to ${nice(last.to)}.` : 'Meter record: [units and dates]'}\n\n4. What we did\n[the repair, the parts, the date, and who checked it]\n\nAttached: [agreement, payment proof, dated photos with location, part numbers, visit note signed by the family]\n\nContact: [name and phone]`;
}
function messageText(h, kind) {
  if (kind === 'visit') return `Hello, this is your solar installer. A free service visit is due for your ${h.kw} kW system. Which day this week suits you?`;
  const r = rateSystems(state.homes, state.readings).find((x) => x.home.id === h.id);
  return `Hello, this is your solar installer. Your ${h.kw} kW system made less power than similar homes nearby last month. We would like to check it, at no charge. Please send a photo of the panels and of the inverter screen, and tell us which day suits you for a visit.${r?.state === 'fault' && r.history.at(-1)?.units === 0 ? ' Please also tell us if the inverter light is on.' : ''}`;
}
function openText(title, text, phone) {
  $('#dlg h2').textContent = title; $('#dlg textarea').value = text; $('#dlg').dataset.phone = phone ?? '';
  $('#dlg-send').hidden = !phone; $('#dlg').showModal();
}
function result(el, good, errors) { el.textContent = `${good} added.${errors.length ? ` ${errors.length} left out: ${errors.slice(0, 4).join(' ')}` : ''}`; }
const ownData = () => { if (state.example) state = structuredClone(EMPTY); };

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const act = b.dataset.do; const c = state.complaints[b.dataset.c];
  if (act === 'reply') return openText('Your written answer', replyText(c));
  if (act === 'message') { const h = home(b.dataset.h); return openText(`Message to ${h.name}`, messageText(h, b.dataset.kind), h.phone); }
  if (act === 'visited') state.visits.push({ home: b.dataset.h, date: today() });
  else if (['answered', 'noticeAnswered', 'closed', 'notice'].includes(act)) c[act] = today();
  else if (b.id === 'more') showAll = !showAll;
  else if (b.id === 'new') { state = structuredClone(EMPTY); }
  else if (b.id === 'add-homes') { const text = $('#t-homes').value; const r = importHomes(text); if (r.homes.length) ownData(); const have = new Set(state.homes.map((h) => h.id)); const twice = []; for (const h of r.homes) { if (have.has(h.id)) twice.push(`${h.name} is already there.`); else { have.add(h.id); state.homes.push(h); } } result($('#r-homes'), r.homes.length - twice.length, [...r.errors, ...twice]); if (!r.errors.length) $('#t-homes').value = ''; }
  else if (b.id === 'add-readings') { const r = importReadings($('#t-readings').value, state.homes); for (const x of r.readings) { state.readings = state.readings.filter((y) => !(y.home === x.home && y.from === x.from && y.to === x.to)); state.readings.push(x); } result($('#r-readings'), r.readings.length, r.errors); if (!r.errors.length) $('#t-readings').value = ''; }
  else if (b.id === 'add-c') { const id = $('#c-home').value; const d = $('#c-date').value; if (!id || !isDate(d) || daysBetween(d, today()) < 0) { $('#r-c').textContent = 'Pick a home and the date the complaint was logged, not later than today.'; return; } state.complaints.push({ home: id, received: d, number: $('#c-no').value.trim(), problem: $('#c-text').value.trim() }); $('#c-no').value = ''; $('#c-text').value = ''; $('#r-c').textContent = 'Added.'; }
  else if (b.id === 'dlg-copy') { const t = $('#dlg textarea'); t.select(); (navigator.clipboard?.writeText(t.value) ?? Promise.reject()).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Press Ctrl+C to copy'; }); setTimeout(() => { b.textContent = 'Copy'; }, 2000); return; }
  else if (b.id === 'dlg-send') { const p = $('#dlg').dataset.phone.replace(/\D/g, ''); window.open(`https://wa.me/${p.length === 10 ? `91${p}` : p}?text=${encodeURIComponent($('#dlg textarea').value)}`, '_blank', 'noopener'); return; }
  else if (b.dataset.close !== undefined) { b.closest('dialog').close(); return; }
  else return;
  draw();
});
draw();

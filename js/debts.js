// Deudas con amigos: quién te debe, a quién debes, recordatorios y saldar.
import { icon } from './icons.js';
import { store, fmt, esc, parseAmount, uid, today, toInput, dayLabel } from './store.js';
import { $, makeSheet, open, close, toast, rerender, autosize, empty, shareText } from './ui.js';

// 'in' = me deben · 'out' = debo
const open_ = () => store.state.debts.filter(d => !d.done);
const totals = list => list.reduce((t, d) => { t[d.dir] += d.amount; return t; }, { in: 0, out: 0 });
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const GRADS = ['#7c5cff,#22d3ee', '#ff5c8a,#ffb547', '#2ee6a6,#3d8bff', '#c084fc,#ff5c8a', '#ffb547,#ff6b6b', '#3d8bff,#2ee6a6'];
const gradOf = name => GRADS[[...name.toLowerCase()].reduce((s, c) => s + c.charCodeAt(0), 0) % GRADS.length];
const avatar = name => `<span class="pavatar" style="background:linear-gradient(135deg,${gradOf(name)})">${esc(initials(name))}</span>`;
let showDone = false;

// Agrupa por persona: positivo = te debe, negativo = le debes
function byPerson(list) {
  const map = new Map();
  list.forEach(d => {
    const k = d.person.trim().toLowerCase();
    if (!map.has(k)) map.set(k, { name: d.person.trim(), items: [], net: 0 });
    const p = map.get(k); p.items.push(d); p.net += d.dir === 'in' ? d.amount : -d.amount;
  });
  return [...map.values()].sort((a, z) => Math.abs(z.net) - Math.abs(a.net));
}

// ---------- Tarjeta en Inicio ----------
export function debtsCard() {
  const list = open_();
  if (!list.length) return '';
  const t = totals(list), people = byPerson(list).slice(0, 3);
  return `<section class="glass card"><div class="card-h"><h2>Deudas</h2><button class="link" data-go="debts">Ver todas</button></div>
    <div class="tiles">
      <div class="tile"><small>Te deben</small><b class="good">${fmt(t.in)}</b></div>
      <div class="tile"><small>Debes</small><b class="${t.out ? 'bad' : ''}">${fmt(t.out)}</b></div>
    </div>
    <div class="people">${people.map(p => `<button class="person-chip" data-go="debts">${avatar(p.name)}<span><b>${esc(p.name)}</b>
      <small class="${p.net >= 0 ? 'good' : 'bad'}">${p.net >= 0 ? 'Te debe' : 'Le debes'} ${fmt(Math.abs(p.net))}</small></span></button>`).join('')}</div>
  </section>`;
}

// ---------- Pantalla ----------
export function renderDebts(main) {
  const all = store.state.debts, t = totals(open_());
  const list = all.filter(d => !!d.done === showDone);
  main.innerHTML = `
  <header class="top with-back">
    <button class="ib" data-back aria-label="Volver">${icon('chevL', 20)}</button>
    <h1>Deudas</h1>
    <button class="ib" data-action="newDebt" aria-label="Añadir">${icon('plus', 20)}</button>
  </header>
  <section class="sub-hero debts-hero">
    <div><small>Te deben</small><b class="good">${fmt(t.in)}</b></div>
    <div><small>Debes</small><b class="${t.out ? 'bad' : ''}">${fmt(t.out)}</b></div>
  </section>
  <div class="seg3"><button data-debts-tab="0" class="${showDone ? '' : 'on'}">Pendientes</button><button data-debts-tab="1" class="${showDone ? 'on' : ''}">Saldadas</button></div>
  ${list.length ? byPerson(list).map(p => `
    <section class="glass card person-card">
      <div class="person-head">${avatar(p.name)}
        <div class="grow"><b>${esc(p.name)}</b><small class="${p.net >= 0 ? 'good' : 'bad'}">${showDone ? 'Saldado' : (p.net >= 0 ? 'Te debe ' : 'Le debes ') + fmt(Math.abs(p.net))}</small></div>
        ${showDone ? '' : `<button class="ib" data-debt-remind="${esc(p.name)}" aria-label="Recordar">${icon('bell', 18)}</button>
        <button class="pay" data-debt-settle="${esc(p.name)}">${icon('check', 15, 2.6)}Saldar</button>`}
      </div>
      ${p.items.map(d => `<button class="debt-row" data-debt="${d.id}">
        <span class="dir ${d.dir}">${icon(d.dir === 'in' ? 'arrowIn' : 'arrowOut', 14, 2.4)}</span>
        <span class="grow"><b>${esc(d.note || (d.dir === 'in' ? 'Me debe' : 'Le debo'))}</b><small>${dayLabel(d.date)}${d.done ? ' · saldada ' + dayLabel(d.done) : ''}</small></span>
        <span class="tx-amt ${d.dir === 'in' ? 'in' : ''}">${d.dir === 'in' ? '+' : '−'}${fmt(d.amount)}</span></button>`).join('')}
    </section>`).join('') : `<section class="glass card">${empty(showDone ? 'No hay deudas saldadas' : 'No tienes deudas pendientes.<br>Pulsa + para apuntar una.', 'wallet')}</section>`}
  <p class="about">Toca la campana para mandarle un recordatorio por WhatsApp o Mensajes.</p>`;
}

// ---------- Añadir / editar ----------
const sheet = makeSheet('debtSheet', `
  <div class="seg3" id="dDir"><button data-dir="in">Me deben</button><button data-dir="out">Debo yo</button></div>
  <label class="field wide"><input id="dPerson" placeholder="¿Quién? (Pablo, Laura…)" list="dPeople" maxlength="30" autocomplete="off"></label>
  <datalist id="dPeople"></datalist>
  <div class="amount-wrap"><input id="dAmount" class="amt-in" inputmode="decimal" placeholder="0" autocomplete="off"><span class="cur">€</span></div>
  <div class="fields">
    <label class="field" id="dNoteField"><input id="dNote" placeholder="Concepto (cena, entradas…)" maxlength="40" autocomplete="off"></label>
    <label class="field" id="dDateField"><input id="dDate" type="date"></label>
  </div>
  <button class="btn primary" id="dSave" disabled>Guardar</button>
  <button class="btn ghost" id="dToggle" hidden></button>
  <button class="btn danger" id="dDelete" hidden>Eliminar</button>`);
let editing = null, dirSel = 'in';
$('dNoteField').insertAdjacentHTML('afterbegin', icon('pencil', 16));
$('dDateField').insertAdjacentHTML('afterbegin', icon('calendar', 16));
const paint = () => {
  $('dDir').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.dir === dirSel));
  sheet.dataset.type = dirSel === 'in' ? 'income' : 'expense';
};
const validate = () => { autosize($('dAmount')); $('dSave').disabled = !($('dPerson').value.trim() && parseAmount($('dAmount').value)); };
['dPerson', 'dAmount'].forEach(id => $(id).addEventListener('input', validate));
$('dDir').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { dirSel = b.dataset.dir; paint(); } });

export function openDebt(d) {
  editing = d || null; dirSel = d ? d.dir : 'in';
  const names = [...new Set(store.state.debts.map(x => x.person.trim()))];
  $('dPeople').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
  $('dPerson').value = d ? d.person : '';
  $('dAmount').value = d ? toInput(d.amount) : '';
  $('dNote').value = d ? d.note || '' : '';
  $('dDate').value = d ? d.date : today();
  $('dSave').textContent = d ? 'Guardar cambios' : 'Añadir';
  $('dDelete').hidden = !d; $('dToggle').hidden = !d;
  $('dToggle').textContent = d && d.done ? 'Marcar como pendiente' : 'Marcar como saldada';
  paint(); validate(); open(sheet);
  if (!d) setTimeout(() => $('dPerson').focus(), 300);
}
$('dSave').addEventListener('click', () => {
  const data = { dir: dirSel, person: $('dPerson').value.trim(), amount: parseAmount($('dAmount').value), note: $('dNote').value.trim(), date: $('dDate').value || today() };
  if (!data.person || !data.amount) return;
  if (editing) Object.assign(editing, data);
  else store.state.debts.push({ id: 'd' + uid(), done: '', ...data });
  store.save(); close(); rerender(); toast(editing ? 'Cambios guardados' : 'Deuda apuntada');
});
$('dToggle').addEventListener('click', () => {
  if (!editing) return;
  editing.done = editing.done ? '' : today();
  store.save(); close(); rerender(); toast(editing.done ? 'Deuda saldada' : 'Deuda pendiente otra vez');
});
$('dDelete').addEventListener('click', () => {
  if (!editing || !confirm('¿Eliminar esta deuda?')) return;
  store.state.debts = store.state.debts.filter(x => x !== editing);
  store.save(); close(); rerender(); toast('Deuda eliminada');
});

const pendingOf = name => open_().filter(d => d.person.trim().toLowerCase() === name.toLowerCase());

function remind(name) {
  const items = pendingOf(name);
  const owed = items.filter(d => d.dir === 'in');
  if (!owed.length) {
    const debt = items.reduce((s, d) => s + d.amount, 0);
    return shareText(`¡Hola ${name}! Te debo ${fmt(debt)}, ¿cómo prefieres que te lo pase?`);
  }
  const total = owed.reduce((s, d) => s + d.amount, 0);
  const detail = owed.map(d => `· ${d.note || 'Pendiente'}: ${fmt(d.amount)}`).join('\n');
  shareText(`¡Hola ${name}! Te recuerdo que tienes pendientes ${fmt(total)}:\n${detail}\n¡Gracias!`);
}
function settleAll(name) {
  const items = pendingOf(name); if (!items.length) return;
  const d = today();
  items.forEach(x => { x.done = d; });
  store.save(); rerender();
  toast(`Todo saldado con ${name}`, { icon: 'check', undo: () => { items.forEach(x => { x.done = ''; }); store.save(); rerender(); } });
}

export const debtClicks = {
  debt: id => openDebt(store.state.debts.find(d => d.id === id)),
  debtRemind: name => remind(name),
  debtSettle: name => settleAll(name),
  debtsTab: v => { showDone = v === '1'; rerender(); },
};

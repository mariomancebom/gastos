// Patrimonio: tus cuentas y bienes con su saldo, lo que debes, y cómo evoluciona el total mes a mes.
import { icon } from './icons.js';
import { store, fmt, fmtSigned, fmtBig, esc, parseAmount, uid, today, toInput, dayLabel, pad, monthOnly, addFreq, daysUntil, monthKey } from './store.js';
import { areaChart } from './charts.js';
import { $, makeSheet, open, close, toast, autosize, empty, rerender, modal } from './ui.js';

// Tipos de cuenta. "neg" resta del patrimonio (préstamos, tarjetas de crédito…)
export const KINDS = [
  { id: 'bank',     name: 'Cuenta bancaria', icon: 'landmark', color: '#3d8bff' },
  { id: 'cash',     name: 'Efectivo',        icon: 'banknote', color: '#2ee6a6' },
  { id: 'savings',  name: 'Ahorro',          icon: 'coins',    color: '#22d3ee' },
  { id: 'invest',   name: 'Inversión',       icon: 'trend',    color: '#7c5cff' },
  { id: 'crypto',   name: 'Cripto',          icon: 'hexagon',  color: '#ffb547' },
  { id: 'property', name: 'Bienes',          icon: 'home',     color: '#c084fc' },
  { id: 'loan',     name: 'Préstamo o tarjeta', icon: 'card',  color: '#ff6b6b', neg: true },
];
// Asegura los campos aunque el móvil tenga aún una versión antigua de store.js en caché
const st = () => {
  const s = store.state;
  if (!Array.isArray(s.accounts)) s.accounts = [];
  if (!s.wealthHist || typeof s.wealthHist !== 'object') s.wealthHist = {};
  if (!s.wealthOpts) s.wealthOpts = { goals: false, debts: true };
  if (!Array.isArray(s.transfers)) s.transfers = [];
  if (!Array.isArray(s.adjust)) s.adjust = [];
  return s;
};
const KIND = Object.fromEntries(KINDS.map(k => [k.id, k]));
const kindOf = a => KIND[a.kind] || KIND.bank;

// Todo lo que mete o saca dinero de una cuenta: gastos e ingresos apuntados en ella y transferencias.
// v es el dinero que entra (+) o sale (−) de la cuenta.
function flows() {
  const s = st(), out = [];
  s.tx.forEach(x => { if (x.acc) out.push({ acc: x.acc, date: x.date, created: x.created, v: x.type === 'income' ? x.amount : -x.amount }); });
  s.transfers.forEach(t => {
    out.push({ acc: t.from, date: t.date, created: t.created, v: -t.amount });
    out.push({ acc: t.to, date: t.date, created: t.created, v: t.amount });
  });
  return out;
}
// Saldo de verdad: el que escribiste más lo que ha entrado y salido de esa cuenta después.
// En una tarjeta o préstamo es al revés: lo que sale aumenta lo que debes.
export function moves(a) {
  const sign = kindOf(a).neg ? -1 : 1;
  return flows().reduce((t, f) => (f.acc === a.id && f.created > a.setAt ? t + f.v * sign : t), 0);
}
export const bal = a => a.balance + moves(a);
const signed = a => (kindOf(a).neg ? -bal(a) : bal(a));

// Cuentas donde se pueden apuntar gastos e ingresos (los bienes no)
export const payAccounts = () => st().accounts.filter(a => a.kind !== 'property');
// La cuenta que se propone al apuntar algo: la última que usaste, o la primera bancaria
export function defaultAcc() {
  const list = payAccounts(), m = st().wealthOpts.main;
  if (m === '') return '';
  const a = list.find(x => x.id === m) || list.find(x => x.kind === 'bank') || list.find(x => x.kind === 'cash') || list[0];
  return a ? a.id : '';
}
export const accName = id => { const a = st().accounts.find(x => x.id === id); return a ? a.name : ''; };

// Botones para elegir cuenta (en gastos, ingresos y suscripciones)
export function accChips(sel) {
  const accs = payAccounts().map(a => [a.id, esc(a.name)]);
  if (sel && !accs.some(([id]) => id === sel)) accs.push([sel, esc(accName(sel) || 'Cuenta eliminada')]);
  return [...accs, ['', 'Ninguna']].map(([id, n]) => `<button class="${id === sel ? 'on' : ''}" data-acc="${id}">${n}</button>`).join('');
}

// ---------- Avisos de saldo ----------
const AHEAD = 30;   // días hacia delante que se miran
// Cuenta de la que se cobra una suscripción (las antiguas, sin elegir, usan la habitual)
export const subAcc = s => (s.acc === null || s.acc === undefined ? defaultAcc() : s.acc);
// Pagos e ingresos fijos de una cuenta en los próximos días, en orden.
// Si coinciden el mismo día se cuentan antes los pagos, por si la nómina llega tarde.
function upcoming(a) {
  const out = [];
  st().subs.filter(s => subAcc(s) === a.id).forEach(s => {
    for (let d = s.next, i = 0; daysUntil(d) <= AHEAD && i < 10; d = addFreq(d, s.freq, s.day), i++) out.push({ s, d });
  });
  return out.sort((x, y) => x.d.localeCompare(y.d) || (x.s.inc ? 1 : 0) - (y.s.inc ? 1 : 0));
}
// Va sumando y restando lo que entra y sale para ver si en algún momento la cuenta se queda corta
function simulate(start, list) {
  let left = start, min = start, fail = -1; const short = [];
  list.forEach((x, i) => {
    left += x.s.inc ? x.s.amount : -x.s.amount;
    if (!x.s.inc && left < 0) { if (fail < 0) fail = i; if (!short.includes(x.s)) short.push(x.s); }
    min = Math.min(min, left);
  });
  return { left, min, fail, short };
}
// Estado de cada cuenta: saldo, lo que va a entrar y salir y qué pagos no llegan a cubrirse
function forecast() {
  return payAccounts().filter(a => !kindOf(a).neg).map(a => {
    const b = bal(a), list = upcoming(a);
    return { a, b, list, ...simulate(b, list) };
  });
}
// Suscripciones que se van a cobrar sin saldo suficiente: id → nombre de la cuenta
export function shortSubs() {
  const m = {};
  forecast().forEach(f => f.short.forEach(s => (m[s.id] = f.a.name)));
  return m;
}
const names = list => { const n = [...new Set(list.map(s => s.name))]; return n.length > 2 ? `${n.slice(0, 2).join(', ')} y ${n.length - 2} más` : n.join(' y '); };
const outSum = list => list.reduce((t, x) => t + (x.s.inc ? 0 : x.s.amount), 0);
function alertOf(f) {
  const need = outSum(f.list);
  if (f.b < 0) return { lvl: 2, title: `${f.a.name} en números rojos`, text: `Tienes ${fmtSigned(f.b)}${need ? ` y en los próximos ${AHEAD} días se cobran ${fmt(need)} más` : ''}.` };
  if (f.min >= 0) return null;
  // ¿Hay un ingreso fijo (la nómina…) que llega después del primer pago que no se cubre?
  const i = f.list.findIndex((x, k) => k > f.fail && x.s.inc);
  if (i > 0) {
    const inc = f.list[i];
    return { lvl: 1, title: `No te llega en ${f.a.name}`, text: `Te quedan ${fmt(f.b)} y antes de que llegue ${inc.s.name} (${dayLabel(inc.d).toLowerCase() === 'hoy' ? 'hoy' : dayLabel(inc.d)}) se cobran ${fmt(outSum(f.list.slice(0, i)))} (${names(f.short)}). Te faltan ${fmt(-f.min)}.` };
  }
  const withInc = f.list.some(x => x.s.inc) ? ', aun contando lo que te entra' : '';
  return { lvl: 1, title: `No te llega en ${f.a.name}`, text: `Te quedan ${fmt(f.b)} y en los próximos ${AHEAD} días se cobran ${fmt(need)} (${names(f.short)})${withInc}. Te faltan ${fmt(-f.min)}.` };
}
// Tarjeta roja en Inicio cuando alguna cuenta no llega
export function alertsCard() {
  const list = forecast().map(alertOf).filter(Boolean).sort((a, z) => z.lvl - a.lvl);
  if (!list.length) return '';
  return `<section class="glass card acc-alert" data-go="wealth">${list.map(x => `
    <div class="acc-alert-row"><span class="tx-ic" style="--c:${x.lvl === 2 ? '#ff5c6c' : '#ffb547'}">${icon('alert', 20)}</span>
    <span class="tx-main"><b>${esc(x.title)}</b><small>${esc(x.text)}</small></span></div>`).join('')}</section>`;
}
// Después de apuntar un gasto: avisa si la cuenta acaba de quedarse sin saldo para lo que viene.
// Devuelve true si ha mostrado aviso (para no taparlo con otro).
export function checkAccount(id, prev) {
  const f = forecast().find(x => x.a.id === id);
  if (!f || prev === null) return false;
  const x = alertOf(f);
  if (!x || (f.b < 0 ? prev < 0 : simulate(prev, f.list).min < 0)) return false;   // ya estaba así antes: no repetir
  modal({ ic: 'alert', color: x.lvl === 2 ? '#ff5c6c' : '#ffb547', title: x.title, text: x.text });
  return true;
}
export const balOf = id => { const a = st().accounts.find(x => x.id === id); return a ? bal(a) : null; };
const curMonth = () => today().slice(0, 7);

// ---------- Cálculos ----------
export function breakdown() {
  const s = st(), o = s.wealthOpts;
  const accounts = s.accounts.reduce((t, a) => t + (kindOf(a).neg ? 0 : bal(a)), 0);
  const owed = s.accounts.reduce((t, a) => t + (kindOf(a).neg ? bal(a) : 0), 0);
  const goals = o.goals ? s.goals.reduce((t, g) => t + g.saved, 0) : 0;
  const open_ = s.debts.filter(d => !d.done);
  const friends = o.debts ? open_.reduce((t, d) => t + (d.dir === 'in' ? d.amount : -d.amount), 0) : 0;
  return { accounts, owed, goals, friends, total: accounts - owed + goals + friends };
}
export const netWorth = () => breakdown().total;
export const hasAccounts = () => st().accounts.length > 0;

// Patrimonio día a día de un mes, a partir del total de hoy y de los movimientos que lo han ido cambiando.
// Devuelve los valores (en euros) desde el final del mes anterior hasta el día "upto", y cuánto ha variado.
export function monthWealth(y, m, upto) {
  const acc = Object.fromEntries(st().accounts.map(a => [a.id, a]));
  // Lo que ha entrado y salido de tus cuentas (las transferencias se compensan solas) y las correcciones a mano.
  // Aquí cuentan todos los movimientos, también los anteriores a la última vez que escribiste el saldo:
  // ese saldo ya los incluye, pero ocurrieron en su fecha y forman parte de cómo ha ido cambiando el total.
  const eff = flows().filter(f => acc[f.acc]).concat(st().adjust.filter(a => acc[a.acc]));
  const now = netWorth(), key = monthKey(y, m);
  // Lo que ha cambiado el patrimonio después del día indicado
  const after = d => eff.reduce((t, f) => (f.date > d ? t + f.v : t), 0);
  const vals = [];
  for (let d = 0; d <= upto; d++) vals.push(now - after(d === 0 ? key + '-00' : `${key}-${pad(d)}`));
  return { vals: vals.map(v => v / 100), end: vals[vals.length - 1], change: vals[vals.length - 1] - vals[0] };
}

// Guarda el total del mes actual, para poder ver la evolución
export function snapWealth() {
  const s = st();
  if (!s.accounts.length) return;
  const k = curMonth(), v = netWorth();
  if (s.wealthHist[k] !== v) { s.wealthHist[k] = v; store.save(); }
}

// Serie de los últimos meses (los meses sin dato repiten el anterior)
function history(n = 12) {
  const h = st().wealthHist, keys = Object.keys(h).sort();
  if (!keys.length) return [];
  const now = new Date(), out = [];
  let last = null;
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    if (k in h) last = h[k];
    else if (last === null) { const prev = keys.filter(x => x < k).pop(); if (prev) last = h[prev]; }
    if (last !== null) out.push({ k, y: d.getFullYear(), m: d.getMonth(), v: last });
  }
  return out;
}
// Lo que ha variado tu patrimonio en lo que va de mes
function delta() {
  const t = new Date();
  return monthWealth(t.getFullYear(), t.getMonth(), t.getDate()).change;
}
const deltaChip = d => `<span class="chip delta ${d >= 0 ? 'up' : 'down'}">${icon('trend', 15, 2.2)}${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))} este mes</span>`;
function chart(h, height) {
  const vals = h.map(p => p.v / 100);
  if (vals.length === 1) vals.unshift(vals[0]);
  const neg = vals[vals.length - 1] < 0;
  return areaChart({ series: [{ values: vals, color: neg ? '#ff8fa3' : '#7ef0ff', fill: true }], w: 340, h: height, pad: 6, fit: true });
}
const ago = iso => { const l = dayLabel(iso); return 'Actualizado ' + (l === 'Hoy' || l === 'Ayer' ? l.toLowerCase() : 'el ' + l); };

// ---------- Tarjeta en Inicio ----------
export function wealthCard() {
  const s = st();
  if (!s.accounts.length) return `<section class="glass card"><div class="card-h"><h2>Patrimonio</h2></div>
    <button class="cta" data-action="newAccount">${icon('landmark', 20)}<span>Apunta tus cuentas, efectivo e inversiones y controla todo tu dinero en un sitio</span></button></section>`;
  const total = netWorth(), h = history(), d = delta();
  return `<section class="glass card wealth-card" data-go="wealth">
    <div class="card-h"><h2>Patrimonio</h2><button class="link" data-go="wealth">Ver detalle</button></div>
    <div class="wealth-total ${total < 0 ? 'bad' : ''}">${fmtBig(total)}</div>
    ${deltaChip(d)}
    ${h.length > 1 ? `<div class="wealth-spark">${chart(h, 60)}</div>` : ''}
  </section>`;
}

// ---------- Pantalla de patrimonio ----------
export function renderWealth(main) {
  snapWealth();
  const s = st(), b = breakdown(), h = history(), d = delta();
  const assets = s.accounts.filter(a => !kindOf(a).neg), debts = s.accounts.filter(a => kindOf(a).neg);
  const trs = [...s.transfers].sort((a, z) => z.date.localeCompare(a.date) || z.created - a.created).slice(0, 5);
  // Reparto por tipo (solo lo que suma)
  const parts = KINDS.filter(k => !k.neg).map(k => ({ ...k, v: assets.filter(a => a.kind === k.id).reduce((t, a) => t + bal(a), 0) }));
  if (b.goals > 0) parts.push({ id: 'goals', name: 'Huchas', icon: 'piggy', color: '#14b8a6', v: b.goals });
  if (b.friends > 0) parts.push({ id: 'friends', name: 'Te deben', icon: 'user', color: '#ff9f43', v: b.friends });
  const shown = parts.filter(p => p.v > 0), sum = shown.reduce((t, p) => t + p.v, 0) || 1;
  const row = a => { const k = kindOf(a), v = bal(a), m = moves(a); return `<button class="tx" data-account="${a.id}">
      <span class="tx-ic" style="--c:${k.color}">${icon(k.icon, 20)}</span>
      <span class="tx-main"><b>${esc(a.name)}</b><small>${k.name}${m ? ` · ${m > 0 !== !!k.neg ? '+' : '−'}${fmt(Math.abs(m))} en movimientos` : a.updated ? ' · ' + dayLabel(a.updated) : ''}</small></span>
      <span class="tx-amt ${k.neg || v < 0 ? 'neg' : ''}">${k.neg ? (v > 0 ? '−' : '') + fmt(Math.abs(v)) : fmtSigned(v)}</span></button>`; };
  const sw = (key, label, sub) => `<button class="menu-item" data-wealth-opt="${key}"><span class="grow">${label}<small class="opt-sub">${sub}</small></span><span class="sw ${s.wealthOpts[key] ? 'on' : ''}"></span></button>`;

  main.innerHTML = `
  <header class="top with-back">
    <button class="ib" data-back aria-label="Volver">${icon('chevL', 20)}</button>
    <h1>Patrimonio</h1>
    <button class="ib" data-action="newAccount" aria-label="Nueva cuenta">${icon('plus', 20)}</button>
  </header>
  <section class="hero wealth-hero">
    <div class="hero-row"><span class="hero-label">${icon('landmark', 16)} Patrimonio neto</span></div>
    <div class="big ${b.total < 0 ? 'bad' : ''}" data-count="${b.total}">${fmtBig(b.total)}</div>
    <div class="chips">${deltaChip(d)}</div>
    ${h.length > 1 ? `<div class="spark">${chart(h, 76)}</div>
      <div class="wealth-axis"><span>${monthOnly(h[0].y, h[0].m)}</span><span>${monthOnly(h[h.length - 1].y, h[h.length - 1].m)}</span></div>`
      : s.accounts.length ? '<p class="hint wealth-hint">Cada mes se guarda tu total para que veas cómo crece</p>' : ''}
  </section>
  ${s.accounts.length ? `
  <section class="glass card">
    <div class="tiles">
      <div class="tile"><small>Tienes</small><b class="good">${fmt(b.accounts + b.goals + Math.max(0, b.friends))}</b></div>
      <div class="tile"><small>Debes</small><b class="${b.owed || b.friends < 0 ? 'bad' : ''}">${fmt(b.owed + Math.max(0, -b.friends))}</b></div>
    </div>
    ${shown.length ? `<div class="wealth-bar">${shown.map(p => `<i style="flex:${p.v};background:${p.color}"></i>`).join('')}</div>
    <div class="wealth-legend">${shown.map(p => `<span><i style="background:${p.color}"></i>${p.name}<b>${Math.round(p.v / sum * 100)} %</b></span>`).join('')}</div>` : ''}
  </section>
  ${assets.length ? `<section class="glass card"><div class="card-h"><h2>Cuentas y bienes</h2></div>${assets.sort((a, z) => bal(z) - bal(a)).map(row).join('')}</section>` : ''}
  ${debts.length ? `<section class="glass card"><div class="card-h"><h2>Préstamos y tarjetas</h2></div>${debts.map(row).join('')}</section>` : ''}
  ${payAccounts().length >= 2 ? `<button class="btn cal" data-new-transfer="1">${icon('transfer', 18)}Transferir entre cuentas</button>` : ''}
  ${trs.length ? `<section class="glass card"><div class="card-h"><h2>Últimas transferencias</h2></div>${trs.map(transferRow).join('')}</section>` : ''}
  ` : `<section class="glass card">${empty('Añade tus cuentas, efectivo, inversiones…<br>Pulsa + para empezar.', 'landmark')}</section>`}
  <section class="glass card">
    ${sw('goals', 'Sumar huchas', 'Actívalo si ese dinero no está ya en una de tus cuentas')}
    ${sw('debts', 'Sumar deudas con amigos', 'Lo que te deben suma y lo que debes resta')}
  </section>
  <p class="about">Los gastos e ingresos que apuntas se restan o suman a la cuenta que elijas al apuntarlos.<br>Para pasar dinero de una cuenta a otra (o pagar la tarjeta) usa una transferencia: no cuenta como gasto.<br>Si el saldo no cuadra con el del banco, toca la cuenta y escribe el real.</p>`;
}

// ---------- Crear / editar cuenta ----------
const sheet = makeSheet('accountSheet', `
  <h3 id="aTitle">Nueva cuenta</h3>
  <label class="field wide"><input id="aName" placeholder="Nombre: BBVA, Revolut, cartera, fondo indexado…" maxlength="40" autocomplete="off"></label>
  <div class="field-label">Tipo</div>
  <div class="chips-pick" id="aKinds"></div>
  <div class="field-label" id="aAmountLabel">Saldo actual</div>
  <div class="amount-wrap"><span class="sign" id="aSign" hidden>−</span><input id="aAmount" class="amt-in" inputmode="decimal" placeholder="0" autocomplete="off"><span class="cur">€</span></div>
  <p class="muted sm center" id="aPrev"></p>
  <button class="btn primary" id="aSave" disabled>Guardar</button>
  <button class="btn danger" id="aDelete" hidden>Eliminar cuenta</button>`);
let editing = null, aKind = 'bank';

function paint() {
  $('aKinds').innerHTML = KINDS.map(k => `<button class="${k.id === aKind ? 'on' : ''}" data-k="${k.id}">${icon(k.icon, 15, 2.2)}${k.name}</button>`).join('');
  const neg = KIND[aKind].neg;
  $('aSign').hidden = !neg;
  sheet.dataset.type = neg ? 'expense' : 'income';
  $('aAmountLabel').textContent = neg ? 'Cuánto debes' : aKind === 'property' ? 'Valor aproximado' : 'Saldo actual';
  autosize($('aAmount'));
}
// El saldo puede ser 0 (cuenta vacía), así que solo se pide que haya algo escrito
const validate = () => { autosize($('aAmount')); $('aSave').disabled = !($('aName').value.trim() && $('aAmount').value.trim()); };
['aName', 'aAmount'].forEach(id => $(id).addEventListener('input', validate));
$('aKinds').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { aKind = b.dataset.k; paint(); } });

export function openAccount(a) {
  editing = a || null;
  aKind = a ? a.kind : 'bank';
  $('aTitle').textContent = a ? a.name : 'Nueva cuenta';
  $('aName').value = a ? a.name : '';
  $('aAmount').value = a ? (bal(a) < 0 ? '-' : '') + toInput(Math.abs(bal(a))) : '';
  const m = a ? moves(a) : 0;
  $('aPrev').textContent = !a ? '' : (a.updated ? ago(a.updated) : '') + (m ? ` · incluye ${m > 0 !== !!KIND[a.kind].neg ? '+' : '−'}${fmt(Math.abs(m))} de movimientos` : '');
  $('aSave').textContent = a ? 'Guardar' : 'Añadir';
  $('aDelete').hidden = !a;
  paint(); validate(); open(sheet);
  setTimeout(() => (a ? $('aAmount') : $('aName')).focus(), 300);
}
$('aSave').addEventListener('click', () => {
  const name = $('aName').value.trim(), raw = $('aAmount').value.trim();
  if (!name || !raw) return;
  // Se permite saldo negativo (cuenta en descubierto) escribiendo un "-" delante
  const balance = parseAmount(raw.replace(/^[-−]/, '')) * (/^[-−]/.test(raw) ? -1 : 1);
  const data = { name, kind: aKind, balance, updated: today(), setAt: Date.now() };
  const before = editing ? signed(editing) : 0;
  if (editing) Object.assign(editing, data);
  else st().accounts.push({ id: 'a' + uid(), ...data });
  const ch = (editing ? signed(editing) : 0) - before;
  // Una corrección a mano también es un cambio de tu patrimonio: se apunta para que cuente en el mes
  if (editing && ch) st().adjust.push({ date: today(), created: Date.now(), acc: editing.id, v: ch });
  snapWealth(); store.save(); close(); rerender();
  toast(editing ? (ch ? `Saldo actualizado · ${ch > 0 ? '+' : '−'}${fmt(Math.abs(ch))}` : 'Cuenta actualizada') : 'Cuenta añadida', { icon: 'check' });
});
$('aDelete').addEventListener('click', () => {
  if (!editing || !confirm(`¿Eliminar "${editing.name}"? Dejará de contar en tu patrimonio.`)) return;
  st().accounts = st().accounts.filter(a => a !== editing);
  snapWealth(); store.save(); close(); rerender(); toast('Cuenta eliminada');
});

// ---------- Transferencias entre cuentas ----------
export function transferRow(t) {
  const from = accName(t.from) || 'Cuenta eliminada', to = accName(t.to) || 'Cuenta eliminada';
  return `<button class="tx" data-transfer="${t.id}">
    <span class="tx-ic" style="--c:#8fa3ff">${icon('transfer', 20)}</span>
    <span class="tx-main"><b>${esc(from)} → ${esc(to)}</b><small>${t.note ? esc(t.note) + ' · ' : 'Transferencia · '}${dayLabel(t.date)}</small></span>
    <span class="tx-amt muted">${fmt(t.amount)}</span></button>`;
}
const tSheet = makeSheet('transferSheet', `
  <h3 id="tTitle">Transferencia</h3>
  <p class="muted sm center">Pasa dinero de una cuenta a otra o paga la tarjeta. No cuenta como gasto ni como ingreso.</p>
  <div class="amount-wrap"><input id="tAmount" class="amt-in" inputmode="decimal" placeholder="0" autocomplete="off"><span class="cur">€</span></div>
  <div class="field-label">Desde</div>
  <div class="chips-pick" id="tFrom"></div>
  <div class="field-label">Hacia</div>
  <div class="chips-pick" id="tTo"></div>
  <div class="fields">
    <label class="field">${icon('pencil', 16)}<input id="tNote" placeholder="Concepto (opcional)" maxlength="60" autocomplete="off"></label>
    <label class="field">${icon('calendar', 16)}<input id="tDate" type="date"></label>
  </div>
  <button class="btn primary" id="tSave" disabled>Transferir</button>
  <button class="btn danger" id="tDelete" hidden>Eliminar transferencia</button>`);
let tEditing = null, tFrom = '', tTo = '';
const tChips = sel => payAccounts().map(a => `<button class="${a.id === sel ? 'on' : ''}" data-acc="${a.id}">${esc(a.name)}</button>`).join('');
function tValidate() {
  autosize($('tAmount'));
  $('tSave').disabled = !(parseAmount($('tAmount').value) && tFrom && tTo && tFrom !== tTo);
}
function tPaint() { $('tFrom').innerHTML = tChips(tFrom); $('tTo').innerHTML = tChips(tTo); tValidate(); }
$('tAmount').addEventListener('input', tValidate);
$('tFrom').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  tFrom = b.dataset.acc;
  if (tTo === tFrom) tTo = (payAccounts().find(a => a.id !== tFrom) || {}).id || '';   // no puede ser la misma
  tPaint();
});
$('tTo').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  tTo = b.dataset.acc;
  if (tTo === tFrom) tFrom = (payAccounts().find(a => a.id !== tTo) || {}).id || '';
  tPaint();
});
export function openTransfer(t, amount = '') {
  const list = payAccounts();
  if (!t && list.length < 2) return toast('Añade al menos dos cuentas en Patrimonio para transferir');
  tEditing = t || null;
  tFrom = t ? t.from : defaultAcc() || list[0].id;
  tTo = t ? t.to : (list.find(a => a.id !== tFrom) || {}).id || '';
  $('tTitle').textContent = t ? 'Editar transferencia' : 'Transferencia';
  $('tAmount').value = t ? toInput(t.amount) : amount;
  $('tNote').value = t ? t.note : '';
  $('tDate').value = t ? t.date : today();
  $('tSave').textContent = t ? 'Guardar cambios' : 'Transferir';
  $('tDelete').hidden = !t;
  tPaint(); open(tSheet);
  if (!t) setTimeout(() => $('tAmount').focus(), 300);
}
$('tSave').addEventListener('click', () => {
  const amount = parseAmount($('tAmount').value);
  if (!amount || !tFrom || !tTo || tFrom === tTo) return;
  const prev = balOf(tFrom);
  const data = { amount, from: tFrom, to: tTo, note: $('tNote').value.trim(), date: $('tDate').value || today() };
  if (tEditing) Object.assign(tEditing, data);
  else st().transfers.push({ id: 'r' + uid(), created: Date.now(), ...data });
  snapWealth(); store.save(); close(); rerender();
  toast(tEditing ? 'Transferencia actualizada' : `${fmt(amount)} de ${accName(tFrom)} a ${accName(tTo)}`, { icon: 'transfer' });
  checkAccount(tFrom, prev);
});
$('tDelete').addEventListener('click', () => {
  if (!tEditing || !confirm('¿Eliminar esta transferencia? El dinero vuelve a la cuenta de origen.')) return;
  st().transfers = st().transfers.filter(t => t !== tEditing);
  snapWealth(); store.save(); close(); rerender(); toast('Transferencia eliminada');
});
export const monthTransfers = (y, m) => st().transfers.filter(t => t.date.startsWith(monthKey(y, m)));

// Clics que maneja este módulo
export const wealthClicks = {
  transfer: id => openTransfer(st().transfers.find(t => t.id === id)),
  newTransfer: () => openTransfer(null),
  account: id => openAccount(st().accounts.find(a => a.id === id)),
  wealthOpt: k => { st().wealthOpts[k] = !st().wealthOpts[k]; snapWealth(); store.save(); rerender(); },
};

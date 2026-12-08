import { icon } from './icons.js';
import { store, normalize, emptyState, EXP, INC, catsFor, catOf, fmt, fmtSigned, fmtBig, parseAmount,
  isoDate, monthKey, daysIn, cap, esc, FREQ, addFreq, daysUntil, monthlyCost, uid,
  monthName, ym, sums, newest, dayLabel } from './store.js';
import { subEvent, dailyEvent, ics, openIcs } from './calendar.js';
import { Donut3D, bars3d, areaChart } from './charts.js';
import { $, open, close, modal, toast, autosize, empty, onRender, onGo } from './ui.js';
import { goalsCard, renderGoals, openGoal, goalClicks } from './goals.js';
import { budgetCard, catRows, snapshot, checkBudgets, openCatBudgets, onTotalBudget } from './budget.js';
import { quickRow, addQuick, openQuick } from './quick.js';
import { debtsCard, renderDebts, openDebt, debtClicks } from './debts.js';
import { heatmapCard, dayDetail } from './heatmap.js';
import { wealthCard, renderWealth, openAccount, wealthClicks, snapWealth, netWorth, payAccounts, defaultAcc, accName, hasAccounts, monthWealth,
  accChips, subAcc, shortSubs, alertsCard, checkAccount, balOf,
  openTransfer, transferRow, monthTransfers, accName as accNameOf } from './wealth.js';
import { openWrapped } from './wrapped.js';
import { initLock, lockEnabled, bioEnabled, bioAvailable, bioRegister, bioDisable, setupPin, confirmPin, disableLock } from './lock.js';

const main = $('view');
const now = new Date();
let view = { y: now.getFullYear(), m: now.getMonth() };
let tab = 'home', txFilter = 'all', search = '', statsType = 'expense';
let donut = null, selDay = null;

// ---------- Utilidades ----------
const shortMonth = (y, m) => cap(new Date(y, m, 1).toLocaleDateString('es-ES', { month: 'short' }).replace('.', ''));
const monthTx = ({ y, m } = view) => store.state.tx.filter(t => t.date.startsWith(monthKey(y, m)));
const isCurrent = () => view.y === now.getFullYear() && view.m === now.getMonth();
const lastDay = () => (isCurrent() ? now.getDate() : daysIn(view.y, view.m));

function dayTitle(iso) {
  const l = dayLabel(iso);
  if (l === 'Hoy' || l === 'Ayer') return l;
  const [y, m, d] = iso.split('-').map(Number);
  return cap(new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}
// Acumulado por día de un mes
function cumulative(list, y, m, upto, type) {
  const per = new Array(upto).fill(0);
  list.forEach(t => {
    const d = Number(t.date.slice(8, 10));
    if (d > upto) return;
    const v = type ? (t.type === type ? t.amount : 0) : (t.type === 'income' ? t.amount : -t.amount);
    per[d - 1] += v;
  });
  let acc = 0;
  return per.map(v => (acc += v) / 100);
}

const monthSwitcher = () => `<div class="month">
  <button class="ib" data-m="-1" aria-label="Mes anterior">${icon('chevL', 18)}</button>
  <span>${monthName(view.y, view.m)}</span>
  <button class="ib" data-m="1" aria-label="Mes siguiente">${icon('chevR', 18)}</button></div>`;

function txRow(t) {
  const c = catOf(t), inc = t.type === 'income';
  return `<button class="tx" data-id="${t.id}">
    <span class="tx-ic" style="--c:${c.color}">${icon(c.icon, 20)}</span>
    <span class="tx-main"><b>${esc(t.note || c.name)}</b><small>${c.name} · ${dayLabel(t.date)}</small></span>
    <span class="tx-amt ${inc ? 'in' : ''}">${inc ? '+' : '−'}${fmt(t.amount)}</span></button>`;
}
// ---------- Suscripciones: filas y tarjeta de Inicio ----------
const whenLabel = n => (n < -1 ? `Venció hace ${-n} días` : n === -1 ? 'Venció ayer' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`);
// Renovaciones de hoy, atrasadas o de los próximos 3 días
const dueCount = () => store.state.subs.filter(s => daysUntil(s.next) <= 3).length;
const sortedSubs = () => [...store.state.subs].sort((a, b) => a.next.localeCompare(b.next));
function subRow(s, short = shortSubs()) {
  const c = catOf({ cat: s.cat, type: s.inc ? 'income' : 'expense' }), n = daysUntil(s.next), sg = s.inc ? '+' : '';
  return `<div class="sub-row ${n <= 0 ? 'due' : n <= 3 ? 'soon' : ''}">
    <button class="tx" data-sub="${s.id}">
      <span class="tx-ic" style="--c:${c.color}">${icon(c.icon, 20)}</span>
      <span class="tx-main"><b>${esc(s.name)}</b><small>${whenLabel(n)}${Math.abs(n) <= 1 ? '' : ' · ' + dayLabel(s.next)} · ${FREQ[s.freq]}</small>${short[s.id] ? `<small class="short">${icon('alert', 12, 2.4)}No te llega en ${esc(short[s.id])}</small>` : ''}</span>
      ${n <= 0 ? '' : `<span class="tx-amt ${s.inc ? 'in' : ''}">${sg}${fmt(s.amount)}</span>`}
    </button>
    ${n <= 0 ? `<button class="pay ${s.inc ? 'inc' : ''}" data-pay="${s.id}" aria-label="${s.inc ? 'Marcar como recibido' : 'Marcar como pagado'}">${icon('check', 15, 2.6)}${sg}${fmt(s.amount)}</button>` : ''}
  </div>`;
}
function upcomingCard() {
  const subs = sortedSubs();
  // Sin suscripciones no se muestra nada: se añaden desde el botón "Suscripciones" de arriba
  if (!subs.length) return '';
  const monthly = subs.reduce((t, s) => t + (s.inc ? 0 : monthlyCost(s)), 0);
  return `<section class="glass card"><div class="card-h"><h2>Próximos pagos</h2><button class="link" data-go="subs">Ver todos</button></div>
    ${subs.slice(0, 3).map(s => subRow(s)).join('')}
    <div class="summary" style="margin:8px 2px 0"><span>Gastos fijos al mes</span><b>${fmt(Math.round(monthly))}</b></div></section>`;
}


// ---------- Inicio ----------
// Recordatorio de copia de seguridad: los datos solo viven en este iPhone
function backupCard() {
  const s = store.state, ago = d => (d ? -daysUntil(d) : Infinity);
  if (s.tx.length < 5 && !s.accounts.length) return '';
  if (ago(s.lastBackup) < 30 || ago(s.backupSnooze) < 7) return '';
  return `<section class="glass card backup-card">
    <div class="acc-alert-row"><span class="tx-ic" style="--c:#3d8bff">${icon('shield', 20)}</span>
    <span class="tx-main"><b>Haz una copia de seguridad</b><small>${s.lastBackup ? `La última fue hace ${ago(s.lastBackup)} días.` : 'Aún no has guardado ninguna.'} Tus datos solo están en este iPhone: guárdala en Archivos o en iCloud.</small></span></div>
    <div class="backup-btns"><button class="btn primary" data-action="backup">Guardar copia</button><button class="btn ghost" data-action="backupLater">Luego</button></div>
  </section>`;
}
// Tarjeta principal: tu patrimonio y cuánto ha cambiado en el mes (o el balance del mes si aún no tienes cuentas)
function heroCard(s, net, days) {
  const chips = `<span class="chip in">${icon('arrowIn', 15, 2.2)}${fmt(s.inc)}</span>
      <span class="chip out">${icon('arrowOut', 15, 2.2)}${fmt(s.exp)}</span>`;
  if (!hasAccounts()) return `<section class="hero">
    <div class="hero-row"><span class="hero-label">${icon('wallet', 16)} Balance</span>${monthSwitcher()}</div>
    <div class="big" data-count="${s.net}">${fmtBig(s.net)}</div>
    <div class="chips">${chips}</div>
    <div class="spark">${areaChart({ series: [{ values: net, color: s.net < 0 ? '#ff8fa3' : '#7ef0ff', fill: true }], w: 340, h: 76, pad: 6 })}</div>
  </section>`;
  const w = monthWealth(view.y, view.m, days), up = w.change >= 0;
  return `<section class="hero hero-wealth" data-go="wealth">
    <div class="hero-row"><span class="hero-label">${icon('landmark', 16)} Patrimonio</span>${monthSwitcher()}</div>
    <div class="big ${w.end < 0 ? 'bad' : ''}" data-count="${w.end}">${fmtBig(w.end)}</div>
    <div class="chips">
      <span class="chip delta ${up ? 'up' : 'down'}">${icon('trend', 15, 2.2)}${up ? '+' : '−'}${fmt(Math.abs(w.change))} ${isCurrent() ? 'este mes' : 'en el mes'}</span>
      <span class="io"><span class="in">${icon('arrowIn', 13, 2.4)}${fmt(s.inc)}</span><span class="out">${icon('arrowOut', 13, 2.4)}${fmt(s.exp)}</span></span>
    </div>
    <div class="spark">${areaChart({ series: [{ values: w.vals, color: up ? '#7ef0ff' : '#ff8fa3', fill: true }], w: 340, h: 76, pad: 6, fit: true })}</div>
  </section>`;
}

function renderHome() {
  const list = monthTx(), s = sums(list);
  const prev = sums(monthTx(ym(view.y, view.m - 1)));
  const days = lastDay();
  const net = [0, ...cumulative(list, view.y, view.m, days)];
  const avg = days ? s.exp / days : 0;
  const diff = prev.exp ? (s.exp - prev.exp) / prev.exp * 100 : null;
  const saving = s.inc ? Math.round(s.net / s.inc * 100) : null;
  const recent = newest(list).slice(0, 5);
  const hello = new Date().getHours() < 13 ? 'Buenos días' : new Date().getHours() < 21 ? 'Buenas tardes' : 'Buenas noches';

  main.innerHTML = `
  <header class="top home-top">
    <div><div class="muted sm">${cap(new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}</div><h1>${hello}</h1></div>
    <div class="top-actions">
      <button class="subs-pill" data-go="subs">${icon('repeat', 16, 2.2)}<span>Suscripciones</span>${dueCount() ? `<i class="badge">${dueCount()}</i>` : ''}</button>
      <button class="avatar" data-go="settings" aria-label="Ajustes">${icon('user', 20)}</button>
    </div>
  </header>

  ${heroCard(s, net, days)}

  <section class="actions">
    <button class="act primary" data-action="expense"><span class="act-ic">${icon('minus', 24, 2.2)}</span>Gasto</button>
    <button class="act" data-action="income"><span class="act-ic">${icon('plus', 24, 2.2)}</span>Ingreso</button>
    <button class="act" data-go="goals"><span class="act-ic">${icon('piggy', 23)}</span>Huchas</button>
    <button class="act" data-go="debts"><span class="act-ic">${icon('user', 22)}</span>Deudas</button>
  </section>

  ${alertsCard()}

  ${backupCard()}

  ${hasAccounts() ? '' : wealthCard()}

  ${quickRow()}

  ${upcomingCard()}

  ${budgetCard(list)}

  ${goalsCard()}

  ${debtsCard()}

  <section class="glass card">
    <div class="card-h"><h2>Resumen del mes</h2></div>
    <div class="tiles">
      <div class="tile"><small>Gasto medio al día</small><b>${fmt(Math.round(avg))}</b></div>
      <div class="tile"><small>Vs. mes anterior</small><b class="${diff === null ? '' : diff > 0 ? 'bad' : 'good'}">${diff === null ? '—' : `${diff > 0 ? '+' : ''}${diff.toFixed(0)} %`}</b></div>
      <div class="tile"><small>Ahorro</small><b class="${saving === null ? '' : saving >= 0 ? 'good' : 'bad'}">${saving === null ? '—' : saving + ' %'}</b></div>
      <div class="tile"><small>Movimientos</small><b>${list.length}</b></div>
    </div>
  </section>

  <section class="glass card">
    <div class="card-h"><h2>Últimos movimientos</h2>${list.length > 5 ? '<button class="link" data-go="tx">Ver todo</button>' : ''}</div>
    ${recent.length ? recent.map(txRow).join('') : empty('Aún no hay movimientos este mes.<br>Pulsa + para añadir el primero.')}
  </section>`;
  countUps();
}

// ---------- Movimientos ----------
function renderTx() {
  main.innerHTML = `
  <header class="top"><h1>Movimientos</h1></header>
  ${monthSwitcher()}
  <div class="seg3">${[['all', 'Todo'], ['expense', 'Gastos'], ['income', 'Ingresos']].map(([f, l]) =>
    `<button data-filter="${f}" class="${txFilter === f ? 'on' : ''}">${l}</button>`).join('')}</div>
  <label class="search glass">${icon('search', 18)}<input id="search" placeholder="Buscar por concepto o categoría" value="${esc(search)}" autocomplete="off"></label>
  <div id="txWrap"></div>`;
  renderTxList();
}

function renderTxList() {
  const q = search.trim().toLowerCase();
  const list = newest(monthTx()).filter(t =>
    (txFilter === 'all' || t.type === txFilter) &&
    (!q || (t.note || '').toLowerCase().includes(q) || catOf(t).name.toLowerCase().includes(q)));
  // Las transferencias se ven en "Todo" pero no cuentan en los totales
  const trs = txFilter !== 'all' ? [] : monthTransfers(view.y, view.m).map(t => ({ ...t, type: 'transfer', ref: t })).filter(t => !q ||
    [t.note, accNameOf(t.from), accNameOf(t.to), 'transferencia'].some(x => (x || '').toLowerCase().includes(q)));
  const shown = newest([...list, ...trs]);
  const wrap = $('txWrap');
  if (!shown.length) { wrap.innerHTML = `<div class="glass list-card" style="margin-top:12px">${empty(q ? 'No hay resultados' : 'No hay movimientos este mes', q ? 'search' : 'list')}</div>`; return; }
  const s = sums(list);
  const groups = [];
  shown.forEach(t => {
    const g = groups[groups.length - 1];
    if (g && g.date === t.date) g.items.push(t); else groups.push({ date: t.date, items: [t] });
  });
  wrap.innerHTML = `<div class="summary"><span>${list.length} movimiento${list.length === 1 ? '' : 's'}${trs.length ? ` · ${trs.length} transferencia${trs.length === 1 ? '' : 's'}` : ''}</span><b>${txFilter === 'income' ? '+' + fmt(s.inc) : txFilter === 'expense' ? '−' + fmt(s.exp) : fmtSigned(s.net)}</b></div>` +
    groups.map(g => {
      const n = sums(g.items.filter(t => t.type !== 'transfer')).net;
      return `<div class="day-h"><span>${dayTitle(g.date)}</span><span>${fmtSigned(n)}</span></div>
        <div class="glass list-card">${g.items.map(t => (t.type === 'transfer' ? transferRow(t.ref) : txRow(t))).join('')}</div>`;
    }).join('');
}

// ---------- Estadísticas ----------
function renderStats() {
  const list = monthTx();
  const by = {};
  list.filter(t => t.type === statsType).forEach(t => { by[t.cat] = (by[t.cat] || 0) + t.amount; });
  const entries = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, e) => s + e[1], 0);
  const cats = Object.fromEntries((statsType === 'income' ? INC : EXP).map(c => [c.id, c]));
  const catFor = id => cats[id] || catOf({ cat: id, type: statsType });

  // Últimos 6 meses
  const months = [];
  for (let k = 5; k >= 0; k--) {
    const d = ym(view.y, view.m - k), s = sums(monthTx(d));
    months.push({ label: shortMonth(d.y, d.m), inc: s.inc, exp: s.exp });
  }
  // Gasto acumulado: este mes vs anterior
  const p = ym(view.y, view.m - 1);
  const cur = [0, ...cumulative(list, view.y, view.m, lastDay(), 'expense')];
  const prv = [0, ...cumulative(monthTx(p), p.y, p.m, daysIn(p.y, p.m), 'expense')];
  const dim = Math.max(daysIn(view.y, view.m), daysIn(p.y, p.m)) + 1;
  const s = sums(list);
  const biggest = newest(list.filter(t => t.type === 'expense')).sort((a, b) => b.amount - a.amount)[0];

  main.innerHTML = `
  <header class="top"><h1>Análisis</h1></header>
  ${monthSwitcher()}
  <div class="seg3">${[['expense', 'Gastos'], ['income', 'Ingresos']].map(([t, l]) =>
    `<button data-stype="${t}" class="${statsType === t ? 'on' : ''}">${l}</button>`).join('')}</div>

  <section class="glass card">
    <div class="donut-wrap"><canvas id="donut"></canvas><div class="donut-center" id="donutCenter"></div></div>
    <p class="hint">${entries.length ? 'Toca una parte para verla · Desliza para girar' : ''}</p>
    ${entries.length ? entries.map(([id, v], i) => {
      const c = catFor(id), pc = Math.round(v / total * 100);
      return `<button class="legend-row" data-slice="${i}">
        <span class="tx-ic" style="--c:${c.color}">${icon(c.icon, 17)}</span>
        <span><span class="nm">${c.name}</span><span class="pc">${pc} %</span></span>
        <span class="vl">${fmt(v)}</span>
        <span class="mini" style="--c:${c.color}"><i style="width:${v / entries[0][1] * 100}%"></i></span></button>`;
    }).join('') : empty(statsType === 'income' ? 'No hay ingresos este mes' : 'No hay gastos este mes', 'pie')}
  </section>

  <button class="wrapped-banner slim" data-wrapped="${view.y}-${view.m}">
    <span class="wb-ic">${icon('sparkles', 20)}</span>
    <span class="grow"><b>Resumen animado de ${monthName(view.y, view.m).split(' ')[0].toLowerCase()}</b><small>Tu mes contado en historias</small></span>
    ${icon('chevR', 18)}</button>

  ${heatmapCard(list, view.y, view.m, selDay)}

  ${statsType === 'expense' ? budgetCard(list) : ''}

  <section class="glass card">
    <div class="card-h"><h2>Últimos 6 meses</h2>
      <div class="keys"><span><i style="background:#2ee6a6"></i>Ingresos</span><span><i style="background:#8b6cff"></i>Gastos</span></div></div>
    ${bars3d(months, { highlight: 5 })}
  </section>

  <section class="glass card">
    <div class="card-h"><h2>Gasto acumulado</h2>
      <div class="keys"><span><i style="background:#7ef0ff"></i>Este mes</span><span><i style="background:#666"></i>Anterior</span></div></div>
    ${areaChart({ series: [{ values: prv, color: '#9a9aa8', dashed: true }, { values: cur, color: '#7ef0ff', fill: true }], w: 340, h: 170, len: dim,
      axis: [[1, '1'], [10, '10'], [20, '20'], [dim - 1, String(dim - 1)]] })}
    <div class="summary" style="margin:6px 2px 0"><span>Llevas</span><b>${fmt(s.exp)}</b></div>
    <div class="summary" style="margin:4px 2px 0"><span>A estas alturas del mes anterior</span><b>${fmt(Math.round((prv[Math.min(cur.length - 1, prv.length - 1)] || 0) * 100))}</b></div>
  </section>

  <section class="glass card">
    <div class="card-h"><h2>Datos del mes</h2></div>
    <div class="tiles">
      <div class="tile"><small>Ingresos</small><b class="good">${fmt(s.inc)}</b></div>
      <div class="tile"><small>Gastos</small><b>${fmt(s.exp)}</b></div>
      <div class="tile"><small>Mayor gasto</small><b>${biggest ? fmt(biggest.amount) : '—'}</b></div>
      <div class="tile"><small>Categoría top</small><b>${statsType === 'expense' && entries[0] ? catFor(entries[0][0]).name : '—'}</b></div>
    </div>
  </section>`;

  const center = $('donutCenter');
  const placeCenter = () => {
    const wrap = center.parentElement, h = wrap.clientHeight;
    const tilt = 0.55, W = wrap.clientWidth, R = Math.max(10, Math.min(W / 2 - 18, (h - 30) / (2 * tilt + 0.3)));
    center.style.top = ((h - R * 0.26) / 2 - 4) + 'px';
  };
  placeCenter();
  const legendRows = [...main.querySelectorAll('.legend-row')];
  donut = new Donut3D($('donut'), i => {
    legendRows.forEach((r, k) => r.classList.toggle('on', k === i));
    if (!entries.length) { center.innerHTML = `<small>Sin datos</small><b>${fmt(0)}</b>`; return; }
    if (i < 0) { center.innerHTML = `<small>${statsType === 'income' ? 'Ingresos' : 'Gastos'}</small><b>${fmt(total)}</b>`; return; }
    const [id, v] = entries[i];
    center.innerHTML = `<small>${catFor(id).name} · ${Math.round(v / total * 100)} %</small><b>${fmt(v)}</b>`;
  });
  donut.setData(entries.map(([id, v]) => ({ value: v, color: catFor(id).color })));
}

// ---------- Suscripciones ----------
function renderSubs() {
  const all = sortedSubs(), subs = all.filter(s => !s.inc), incs = all.filter(s => s.inc);
  const monthly = subs.reduce((t, s) => t + monthlyCost(s), 0), monthlyIn = incs.reduce((t, s) => t + monthlyCost(s), 0);
  main.innerHTML = `
  <header class="top with-back">
    <button class="ib" data-back aria-label="Volver">${icon('chevL', 20)}</button>
    <h1>Suscripciones</h1>
    <button class="ib" data-action="newSub" aria-label="Añadir">${icon('plus', 20)}</button>
  </header>
  <section class="sub-hero">
    <div><small>Al mes</small><b>${fmt(Math.round(monthly))}</b></div>
    <div><small>Al año</small><b>${fmt(Math.round(monthly * 12))}</b></div>
  </section>
  ${all.length ? `<button class="btn cal" data-action="calAll">${icon('calPlus', 18)}Añadir todos los avisos al Calendario</button>` : ''}
  <section class="glass card">
    ${subs.length ? subs.map(s => subRow(s)).join('') : empty('Aún no tienes suscripciones.<br>Pulsa + para añadir la primera.', 'repeat')}
  </section>
  <section class="glass card">
    <div class="card-h"><h2>Ingresos fijos</h2>${incs.length ? `<span class="muted sm">${fmt(Math.round(monthlyIn))} al mes</span>` : ''}</div>
    ${incs.length ? incs.map(s => subRow(s)).join('') : `<button class="cta" data-action="newIncome">${icon('briefcase', 20)}<span>Añade tu nómina u otros ingresos fijos y los avisos de saldo contarán con ellos</span></button>`}
  </section>
  <p class="about">El Calendario del iPhone te avisará los días y a la hora que elijas en cada uno (toca uno para cambiarlo).<br>Cuando pagues o cobres, pulsa el botón verde y se apunta solo en su cuenta.</p>`;
}

// ---------- Ajustes ----------
function renderSettings() {
  const n = store.state.tx.length;
  const item = (action, ic, color, label, sub = '', cls = '', right = icon('chevR', 16)) => `<button class="menu-item ${cls}" data-action="${action}">
    <span class="tx-ic" style="--c:${color}">${icon(ic, 18)}</span><span class="grow">${label}</span><small>${sub}</small>${right}</button>`;
  const locked = lockEnabled();
  main.innerHTML = `
  <header class="top"><h1>Ajustes</h1></header>
  <section class="glass card">
    ${item('lock', 'lock', '#ff9f43', 'Bloqueo con código', '', '', `<span class="sw ${locked ? 'on' : ''}"></span>`)}
    ${locked && canBio ? item('bio', 'scan', '#2ee6a6', 'Desbloquear con Face ID', '', '', `<span class="sw ${bioEnabled() ? 'on' : ''}"></span>`) : ''}
    ${locked ? item('lockChange', 'key', '#3d8bff', 'Cambiar código') : ''}
  </section>
  <section class="glass card">
    ${item('budget', 'target', '#7c5cff', 'Presupuesto mensual', store.state.budget ? fmt(store.state.budget) : 'Sin poner')}
    ${item('catBudgets', 'pie', '#3d8bff', 'Límites por categoría', String(Object.keys(store.state.catBudgets).length || ''))}
    ${item('quickEdit', 'sparkles', '#22d3ee', 'Gastos rápidos', String(store.state.quick.length || ''))}
    ${item('goWealth', 'landmark', '#3d8bff', 'Patrimonio', store.state.accounts.length ? fmt(netWorth()) : '')}
    ${item('goGoals', 'piggy', '#2ee6a6', 'Huchas', String(store.state.goals.length || ''))}
    ${item('goDebts', 'user', '#ffb547', 'Deudas con amigos', String(store.state.debts.filter(d => !d.done).length || ''))}
    ${item('goSubs', 'repeat', '#ff5c8a', 'Suscripciones y pagos fijos', String(store.state.subs.length))}
    ${item('daily', 'bell', '#ffb547', 'Recordatorio diario', 'Calendario')}
  </section>
  <section class="glass card">
    ${item('csv', 'sheet', '#2ee6a6', 'Exportar a Excel', 'CSV')}
    ${item('backup', 'download', '#3d8bff', 'Guardar copia de seguridad', store.state.lastBackup ? 'Última: ' + dayLabel(store.state.lastBackup) : 'Nunca')}
    ${item('restore', 'upload', '#22d3ee', 'Restaurar copia')}
  </section>
  <section class="glass card">
    ${item('wipe', 'trash', '#ff5c6c', 'Borrar todos los datos', '', 'danger')}
  </section>
  <p class="about">${icon('shield', 18)}<br>Tienes ${n} movimiento${n === 1 ? '' : 's'} guardado${n === 1 ? '' : 's'}.<br>Tus datos se quedan solo en este iPhone: no se envían a ningún sitio.<br>Haz una copia de seguridad de vez en cuando.</p>`;
  main.querySelector('.about .i').style.margin = '0 auto 6px';
}

// ---------- Navegación ----------
const TABS = { home: ['home', 'Inicio', renderHome], tx: ['list', 'Movimientos', renderTx], stats: ['bars', 'Análisis', renderStats], settings: ['settings', 'Ajustes', renderSettings], subs: [null, null, renderSubs],
  goals: [null, null, () => renderGoals(main)], debts: [null, null, () => renderDebts(main)],
  wealth: [null, null, () => renderWealth(main)] };
const SUBVIEWS = ['subs', 'goals', 'debts', 'wealth'];
let prevTab = 'home';
onRender(render); onGo(go);
document.querySelectorAll('[data-tab]').forEach(b => {
  const [ic, label] = TABS[b.dataset.tab];
  b.innerHTML = `${icon(ic, 24)}<span>${label}</span>`;
  b.addEventListener('click', () => go(b.dataset.tab));
});
$('addBtn').innerHTML = `<span>${icon('plus', 28, 2.4)}</span>`;
$('addBtn').addEventListener('click', () => openTx(null, 'expense'));

function render(animate = true) {
  if (donut) { donut.destroy(); donut = null; }
  snapWealth();
  TABS[tab][2]();
  if (animate) { main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); }
}
function go(t) {
  if (t === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (SUBVIEWS.includes(t)) { if (!SUBVIEWS.includes(tab)) prevTab = tab; }
  else prevTab = 'home';
  tab = t;
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  window.scrollTo(0, 0);
  render();
}

// Clics de los módulos: data-goal-add="id" → goalAdd(id), etc.
const CLICKS = { ...goalClicks, ...debtClicks, ...wealthClicks,
  quick: id => addQuick(id),
  wrapped: v => { const [y, m] = v.split('-').map(Number); openWrapped(y, m); },
  day: iso => {
    selDay = selDay === iso ? null : iso;
    main.querySelectorAll('.hm-cell').forEach(c => c.classList.toggle('sel', c.dataset.day === selDay));
    $('dayDetail').innerHTML = selDay ? dayDetail(monthTx(), selDay) : '<p class="hint" style="margin:10px 0 0">Toca un día para ver lo que gastaste</p>';
  } };
const kebab = k => 'data-' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
const CLICK_SEL = Object.keys(CLICKS).map(k => `[${kebab(k)}]`).join(',');

main.addEventListener('click', e => {
  const el = e.target.closest(CLICK_SEL + ',[data-m],[data-go],[data-id],[data-filter],[data-stype],[data-action],[data-slice],[data-sub],[data-pay],[data-back]');
  if (!el) return;
  const d = el.dataset;
  const k = Object.keys(CLICKS).find(k => k in d);
  if (k) CLICKS[k](d[k]);
  else if (d.pay) paySub(d.pay);
  else if (d.sub) openSub(store.state.subs.find(s => s.id === d.sub));
  else if ('back' in d) go(prevTab);
  else if (d.m) { view = ym(view.y, view.m + Number(d.m)); selDay = null; render(false); }
  else if (d.go) go(d.go);
  else if (d.id) openTx(store.state.tx.find(t => t.id === d.id));
  else if (d.filter) { txFilter = d.filter; main.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('on', b === el)); renderTxList(); }
  else if (d.stype) { statsType = d.stype; render(false); }
  else if (d.slice) { const i = Number(d.slice); donut && donut.select(donut.sel === i ? -1 : i); }
  else if (d.action) action(d.action);
});
main.addEventListener('input', e => { if (e.target.id === 'search') { search = e.target.value; renderTxList(); } });

function action(a) {
  if (a === 'expense' || a === 'income') openTx(null, a);
  else if (a === 'budget') openBudget();
  else if (a === 'csv') exportCsv();
  else if (a === 'backup') {
    download(`gastos-copia-${isoDate(new Date())}.json`, JSON.stringify(store.state), 'application/json');
    store.state.lastBackup = isoDate(new Date()); store.save(); render(false);
  }
  else if (a === 'restore') $('restoreFile').click();
  else if (a === 'newSub') openSub(null);
  else if (a === 'newIncome') openSub(null, true);
  else if (a === 'backupLater') { store.state.backupSnooze = isoDate(new Date()); store.save(); render(false); }
  else if (a === 'goSubs') go('subs');
  else if (a === 'goGoals') go('goals');
  else if (a === 'goDebts') go('debts');
  else if (a === 'goWealth') go('wealth');
  else if (a === 'newAccount') openAccount(null);
  else if (a === 'newGoal') openGoal(null);
  else if (a === 'newDebt') openDebt(null);
  else if (a === 'quickEdit') openQuick();
  else if (a === 'catBudgets') openCatBudgets();
  else if (a === 'calAll') openIcs(ics(store.state.subs.map(s => subEvent(s, fmt(s.amount)))), 'suscripciones.ics');
  else if (a === 'daily') open($('dailySheet'));
  else if (a === 'lock') toggleLock();
  else if (a === 'lockChange') changePin();
  else if (a === 'bio') toggleBio();
  else if (a === 'wipe') {
    if (!store.state.tx.length) return toast('No hay datos que borrar');
    if (!confirm(`Se borrarán ${store.state.tx.length} movimientos y no se pueden recuperar (salvo con una copia de seguridad). ¿Seguro?`)) return;
    store.state = emptyState(); store.save(); render(); toast('Datos borrados');
  }
}

// ---------- Bloqueo ----------
let canBio = false;
bioAvailable().then(v => { canBio = v; if (tab === 'settings') render(false); });

async function toggleLock() {
  if (lockEnabled()) {
    if (!await confirmPin()) return;
    disableLock(); toast('Bloqueo desactivado');
  } else {
    if (!await setupPin()) return;
    toast('Bloqueo activado');
  }
  render(false);
}
async function changePin() {
  if (!await confirmPin()) return;
  if (await setupPin()) toast('Código cambiado');
}
async function toggleBio() {
  if (bioEnabled()) { bioDisable(); toast('Face ID desactivado'); }
  else {
    try { await bioRegister(); toast('Face ID activado'); }
    catch { toast('No se pudo activar Face ID'); }
  }
  render(false);
}

// ---------- Hojas ----------

// Añadir / editar movimiento
let editing = null, sType = 'expense', sCat = 'comida', sAcc = '';
$('noteField').insertAdjacentHTML('afterbegin', icon('pencil', 16));
$('dateField').insertAdjacentHTML('afterbegin', icon('calendar', 16));

function paintSheet() {
  const sh = $('txSheet');
  sh.dataset.type = sType;
  $('amountSign').textContent = sType === 'income' ? '+' : '−';
  $('typeSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.type === sType));
  $('typeSeg').querySelector('[data-type="transfer"]').hidden = !!editing || payAccounts().length < 2;
  $('catPicker').innerHTML = catsFor(sType).map(c =>
    `<button class="cat ${c.id === sCat ? 'sel' : ''}" data-cat="${c.id}" style="--c:${c.color}"><span class="tx-ic">${icon(c.icon, 22)}</span><span>${c.name}</span></button>`).join('');
  // De qué cuenta sale (o a cuál entra) el dinero, para que el patrimonio se actualice solo
  $('accWrap').hidden = !payAccounts().length;
  $('accPicker').innerHTML = accChips(sAcc);
}
$('accPicker').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  sAcc = b.dataset.acc;
  $('accPicker').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
});
function defaultCat(type) { return store.state.last[type] || (type === 'income' ? 'nomina' : 'comida'); }
$('typeSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.type === sType) return;
  if (b.dataset.type === 'transfer') { const v = $('amountInput').value; close(); setTimeout(() => openTransfer(null, v), 250); return; }
  sType = b.dataset.type; sCat = defaultCat(sType); paintSheet();
});
$('catPicker').addEventListener('click', e => {
  const b = e.target.closest('.cat'); if (!b) return;
  sCat = b.dataset.cat;
  $('catPicker').querySelectorAll('.cat').forEach(x => x.classList.toggle('sel', x === b));
});
// El campo del importe crece con lo que escribes, para que el signo y el € queden pegados
const validate = () => { autosize($('amountInput')); $('saveBtn').disabled = !parseAmount($('amountInput').value); };
$('amountInput').addEventListener('input', validate);
$('budgetInput').addEventListener('input', e => autosize(e.target));

function openTx(tx, type = 'expense') {
  editing = tx || null;
  sType = tx ? tx.type : type;
  sCat = tx ? tx.cat : defaultCat(sType);
  sAcc = tx ? tx.acc || '' : defaultAcc();
  $('amountInput').value = tx ? (tx.amount / 100).toFixed(2).replace('.', ',') : '';
  $('noteInput').value = tx ? tx.note || '' : '';
  $('dateInput').value = tx ? tx.date : (isCurrent() ? isoDate(new Date()) : `${monthKey(view.y, view.m)}-01`);
  $('deleteBtn').hidden = !tx;
  $('saveBtn').textContent = tx ? 'Guardar cambios' : 'Añadir';
  paintSheet(); validate(); open($('txSheet'));
  if (!tx) setTimeout(() => $('amountInput').focus(), 300);
}
$('saveBtn').addEventListener('click', () => {
  const amount = parseAmount($('amountInput').value);
  if (!amount) return;
  const data = { type: sType, amount, cat: sCat, note: $('noteInput').value.trim(), date: $('dateInput').value || isoDate(new Date()), acc: sAcc };
  const before = snapshot(data.date, sType === 'expense' ? sCat : null);
  const prevBal = balOf(sAcc);
  if (editing && editing.type === 'expense' && editing.date.slice(0, 7) === data.date.slice(0, 7)) {
    before.total -= editing.amount;
    if (editing.cat === sCat) before.catTotal -= editing.amount;
  }
  if (editing) Object.assign(editing, data);
  else store.state.tx.push({ id: uid(), created: Date.now(), ...data });
  store.state.last[sType] = sCat;
  if (!editing && payAccounts().length) store.state.wealthOpts.main = sAcc;   // la próxima vez propone la misma cuenta
  const [y, m] = data.date.split('-').map(Number); view = { y, m: m - 1 };
  store.save(); close(); render(false);
  const where = sAcc && accName(sAcc) ? ` · ${sType === 'income' ? 'a' : 'de'} ${accName(sAcc)}` : '';
  toast((editing ? 'Cambios guardados' : sType === 'income' ? 'Ingreso añadido' : 'Gasto añadido') + where);
  if (sType === 'expense' && !checkAccount(sAcc, prevBal)) checkBudgets(data.date, before);
});
$('deleteBtn').addEventListener('click', () => {
  if (!editing || !confirm('¿Eliminar este movimiento?')) return;
  store.state.tx = store.state.tx.filter(t => t !== editing);
  store.save(); close(); render(false); toast('Movimiento eliminado');
});

// Presupuesto
function openBudget() {
  $('budgetInput').value = store.state.budget ? (store.state.budget / 100).toString().replace('.', ',') : '';
  $('budgetClear').hidden = !store.state.budget;
  autosize($('budgetInput'));
  open($('budgetSheet'));
  setTimeout(() => $('budgetInput').focus(), 300);
}
$('budgetSave').addEventListener('click', () => {
  const v = parseAmount($('budgetInput').value);
  if (!v) return;
  store.state.budget = v; store.save(); close(); render(false); toast('Presupuesto guardado');
});
onTotalBudget(openBudget);
$('budgetClear').addEventListener('click', () => { store.state.budget = 0; store.save(); close(); render(false); toast('Presupuesto quitado'); });

// ---------- Suscripciones: ventana de editar ----------
let editingSub = null, subFreq = 'month', subCat = 'subs', remindDays = [1, 0], subAccSel = '', subInc = false;
const DEFAULT_REMIND = { days: [1, 0], time: '09:00' };
function paintSubSheet() {
  $('subSheet').dataset.type = subInc ? 'income' : 'expense';
  $('subKind').querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.k === 'in') === subInc));
  $('subTitle').textContent = editingSub ? (subInc ? 'Editar ingreso fijo' : 'Editar suscripción') : (subInc ? 'Nuevo ingreso fijo' : 'Nueva suscripción');
  $('subName').placeholder = subInc ? 'Nombre: nómina, beca, alquiler que cobras…' : 'Nombre: Claude, Netflix, bono metro…';
  $('subAccLabel').textContent = subInc ? 'Llega a' : 'Se cobra de';
  $('subNextLabel').textContent = subInc ? 'Próximo cobro' : 'Próxima renovación';
  $('subAccWrap').hidden = !payAccounts().length;
  $('subAccPicker').innerHTML = accChips(subAccSel);
  $('freqSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.freq === subFreq));
  $('remindDays').querySelectorAll('button').forEach(b => b.classList.toggle('on', remindDays.includes(Number(b.dataset.d))));
  $('subCats').innerHTML = (subInc ? INC : EXP).map(c =>
    `<button class="cat ${c.id === subCat ? 'sel' : ''}" data-cat="${c.id}" style="--c:${c.color}"><span class="tx-ic">${icon(c.icon, 22)}</span><span>${c.name}</span></button>`).join('');
}
const validateSub = () => {
  autosize($('subAmount'));
  $('subSave').disabled = !($('subName').value.trim() && parseAmount($('subAmount').value) && $('subNext').value);
};
['subName', 'subAmount', 'subNext'].forEach(id => $(id).addEventListener('input', validateSub));
$('subNextField').insertAdjacentHTML('afterbegin', icon('calendar', 16));
$('remindDays').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = Number(b.dataset.d);
  remindDays = remindDays.includes(d) ? remindDays.filter(x => x !== d) : [...remindDays, d].sort((a, z) => z - a);
  paintSubSheet();
});
$('remindTimeField').insertAdjacentHTML('afterbegin', icon('clock', 16));
$('subAccPicker').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  subAccSel = b.dataset.acc;
  $('subAccPicker').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
});
$('subKind').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || (b.dataset.k === 'in') === subInc) return;
  subInc = b.dataset.k === 'in'; subCat = subInc ? 'nomina' : 'subs'; paintSubSheet();
});
$('freqSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { subFreq = b.dataset.freq; paintSubSheet(); } });
$('subCats').addEventListener('click', e => {
  const b = e.target.closest('.cat'); if (!b) return;
  subCat = b.dataset.cat; $('subCats').querySelectorAll('.cat').forEach(x => x.classList.toggle('sel', x === b));
});

function openSub(s, inc = false) {
  editingSub = s || null;
  subInc = s ? !!s.inc : inc;
  subFreq = s ? s.freq : 'month'; subCat = s ? s.cat : subInc ? 'nomina' : 'subs';
  subAccSel = s ? subAcc(s) : defaultAcc();
  const r = (s && s.remind) || DEFAULT_REMIND;
  remindDays = [...r.days]; $('remindTime').value = r.time;
  $('subName').value = s ? s.name : '';
  $('subAmount').value = s ? (s.amount / 100).toFixed(2).replace('.', ',') : '';
  $('subNext').value = s ? s.next : isoDate(new Date());
  $('subSave').textContent = s ? 'Guardar cambios' : 'Añadir';
  $('subCal').hidden = !s; $('subDelete').hidden = !s;
  $('subCal').innerHTML = `${icon('calPlus', 18)} Añadir aviso al Calendario`;
  $('subCal').className = 'btn cal';
  paintSubSheet(); validateSub(); open($('subSheet'));
  if (!s) setTimeout(() => $('subName').focus(), 300);
}
$('subSave').addEventListener('click', async () => {
  const data = { name: $('subName').value.trim(), amount: parseAmount($('subAmount').value), freq: subFreq, cat: subCat, next: $('subNext').value, acc: subAccSel, inc: subInc };
  if (!data.name || !data.amount || !data.next) return;
  data.day = Number(data.next.slice(8, 10));
  const oldRemind = editingSub && JSON.stringify(editingSub.remind || DEFAULT_REMIND);
  data.remind = { days: [...remindDays], time: $('remindTime').value || '09:00' };
  let sub = editingSub;
  if (sub) Object.assign(sub, data);
  else { sub = { id: 's' + Date.now().toString(36), ...data }; store.state.subs.push(sub); }
  store.save(); close(); render(false);
  const shortIn = shortSubs()[sub.id];
  if (shortIn) await modal({ ic: 'alert', color: '#ffb547', title: `No te llega en ${shortIn}`,
    text: `Con lo que tienes ahora en ${shortIn} no cubres lo que se cobra de ${sub.name} (${fmt(sub.amount)}) en los próximos 30 días, contando tus otros pagos de esa cuenta. Te aviso en Inicio hasta que lo soluciones.` });
  const changed = editingSub && oldRemind !== JSON.stringify(sub.remind);
  if (!sub.remind.days.length) { toast(editingSub ? 'Cambios guardados' : (sub.inc ? 'Ingreso fijo añadido' : 'Suscripción añadida') + ' (sin aviso)'); return; }
  if (!editingSub || changed) {
    const add = await modal({ ic: 'bell', color: '#7c5cff',
      title: editingSub ? '¿Actualizo el aviso?' : sub.inc ? '¿Te aviso cuando lo cobres?' : '¿Te aviso cuando se renueve?',
      text: `${sub.name}: te llegará una notificación ${remindText(sub.remind)}.` +
        (editingSub ? ' En el Calendario borra el aviso antiguo para que no te llegue dos veces.' : ''),
      buttons: [{ label: 'Sí, añadir al Calendario', value: true, primary: true }, { label: 'Ahora no', value: false }] });
    if (add) openIcs(ics([subEvent(sub, fmt(sub.amount))]), `${sub.name}.ics`);
    else toast(editingSub ? 'Cambios guardados' : sub.inc ? 'Ingreso fijo añadido' : 'Suscripción añadida');
  } else toast('Cambios guardados');
});
$('subCal').addEventListener('click', () => { if (editingSub) openIcs(ics([subEvent(editingSub, fmt(editingSub.amount))]), `${editingSub.name}.ics`); });
$('subDelete').addEventListener('click', () => {
  if (!editingSub || !confirm(`¿Eliminar ${editingSub.name}? Si lo añadiste al Calendario, bórralo también allí.`)) return;
  store.state.subs = store.state.subs.filter(s => s !== editingSub);
  store.save(); close(); render(false); toast('Suscripción eliminada');
});

// "el mismo día y 1 día antes a las 09:00"
function remindText(r) {
  const label = d => (d === 0 ? 'el mismo día' : d === 7 ? '1 semana antes' : d === 1 ? '1 día antes' : `${d} días antes`);
  const parts = [...r.days].sort((a, b) => a - b).map(label);
  const list = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1] : parts[0];
  return `${list} a las ${r.time}`;
}

// Marcar como pagado: apunta el gasto y pasa a la siguiente fecha
// (o como recibido, si es un ingreso fijo)
function paySub(id) {
  const s = store.state.subs.find(x => x.id === id); if (!s) return;
  const date = s.next > isoDate(new Date()) ? isoDate(new Date()) : s.next;
  const before = s.inc ? null : snapshot(date, s.cat), acc = subAcc(s), prev = balOf(acc);
  store.state.tx.push({ id: uid(), created: Date.now(),
    type: s.inc ? 'income' : 'expense', amount: s.amount, cat: s.cat, note: s.name, date, acc });
  s.next = addFreq(s.next, s.freq, s.day);
  store.save(); render(false);
  toast(`${s.name} ${s.inc ? 'recibido' : 'apuntado'} · próximo el ${dayLabel(s.next)}`);
  if (!s.inc && !checkAccount(acc, prev)) checkBudgets(date, before);
}

// ---------- Recordatorio diario ----------
$('dailySave').innerHTML = `${icon('calPlus', 18)} Añadir al Calendario`;
$('dailySave').style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px';
$('dailySave').addEventListener('click', () => {
  openIcs(ics([dailyEvent($('dailyTime').value || '21:00')]), 'recordatorio-gastos.ics');
  close();
});

// ---------- Exportar / copias ----------
function download(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// Un concepto que empiece por = + - @ Excel lo ejecutaría como fórmula: se marca como texto
const csvText = v => (/^[=+\-@\t\r]/.test(v) ? "'" + v : v);
function exportCsv() {
  const rows = [['Fecha', 'Tipo', 'Categoría', 'Concepto', 'Importe']].concat(
    [...store.state.tx].sort((a, b) => a.date.localeCompare(b.date)).map(t => [
      t.date, t.type === 'income' ? 'Ingreso' : 'Gasto', catOf(t).name, csvText(t.note || ''),
      ((t.type === 'income' ? 1 : -1) * t.amount / 100).toFixed(2).replace('.', ',')]));
  const csv = '﻿' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  download(`movimientos-${isoDate(new Date())}.csv`, csv, 'text/csv');
}
$('restoreFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const s = normalize(JSON.parse(await f.text()));
    if (!s) throw 0;
    if (!confirm(`La copia tiene ${s.tx.length} movimientos. Se reemplazarán los que tienes ahora. ¿Continuar?`)) return;
    store.state = s; store.save(); render(); toast('Copia restaurada');
  } catch { alert('Ese archivo no es una copia válida.'); }
});

// ---------- Animaciones ----------
function countUps() {
  main.querySelectorAll('[data-count]').forEach(el => {
    const to = Number(el.dataset.count), t0 = performance.now();
    const f = n => {
      const t = Math.min(1, (n - t0) / 800), e = 1 - Math.pow(1 - t, 3);
      el.innerHTML = fmtBig(Math.round(to * e));
      if (t < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
}

// ---------- Inicio de la app ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
document.querySelector('[data-tab="home"]').classList.add('on');
// Si hay código, primero la pantalla de bloqueo; las animaciones arrancan al entrar
initLock().then(() => render());

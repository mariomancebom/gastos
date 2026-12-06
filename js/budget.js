// Presupuestos: total del mes y por categoría, con avisos al llegar al 80 % y al pasarte.
import { icon } from './icons.js';
import { store, fmt, EXP, catOf, monthTxOf, sums, parseAmount, toInput } from './store.js';
import { $, makeSheet, open, close, toast, modal, rerender } from './ui.js';

const monthOf = date => { const [y, m] = date.split('-').map(Number); return monthTxOf(y, m - 1); };
const catSpent = (list, cat) => list.reduce((s, t) => s + (t.type === 'expense' && t.cat === cat ? t.amount : 0), 0);
const catName = id => catOf({ cat: id, type: 'expense' }).name;

// Foto de cómo estaba el mes antes de apuntar un gasto
export function snapshot(date, cat) {
  const list = monthOf(date);
  return { total: sums(list).exp, cat, catTotal: cat ? catSpent(list, cat) : 0 };
}

// Avisa si el gasto que acabas de apuntar cruza el 80 % o el 100 % (del total o de su categoría)
export function checkBudgets(date, before) {
  const list = monthOf(date), alerts = [];
  const b = store.state.budget, after = sums(list).exp;
  if (b) {
    if (before.total < b && after >= b) alerts.push({ lvl: 2, ic: 'alert', color: '#ff5c6c', title: 'Has superado tu presupuesto',
      text: `Llevas ${fmt(after)} este mes, ${fmt(after - b)} por encima de los ${fmt(b)} que te pusiste.` });
    else if (before.total < b * 0.8 && after >= b * 0.8) alerts.push({ lvl: 1, ic: 'alert', color: '#ffb547', title: `Llevas el ${Math.round(after / b * 100)} % del presupuesto`,
      text: `Te quedan ${fmt(b - after)} para el resto del mes. ¡Ojo con los caprichos!` });
  }
  const cb = before.cat && store.state.catBudgets[before.cat];
  if (cb) {
    const ca = catSpent(list, before.cat), n = catName(before.cat);
    if (before.catTotal < cb && ca >= cb) alerts.push({ lvl: 2, ic: 'alert', color: '#ff5c6c', title: `Te has pasado en ${n}`,
      text: `Llevas ${fmt(ca)} en ${n} este mes y tu límite era ${fmt(cb)}.` });
    else if (before.catTotal < cb * 0.8 && ca >= cb * 0.8) alerts.push({ lvl: 1, ic: 'alert', color: '#ffb547', title: `${n}: ${Math.round(ca / cb * 100)} % del límite`,
      text: `Te quedan ${fmt(cb - ca)} en ${n} para este mes.` });
  }
  if (alerts.length) modal(alerts.sort((a, z) => z.lvl - a.lvl)[0]);
}

// ---------- Tarjetas ----------
function bar(spent, limit) {
  const pct = spent / limit * 100;
  const color = pct >= 100 ? 'var(--bad)' : pct >= 80 ? 'var(--warn)' : '';
  return { pct, color, html: `<div class="track"><i style="width:${Math.min(100, pct)}%;${color ? `background:${color};box-shadow:0 0 16px ${color}` : ''}"></i></div>` };
}

export function budgetCard(list) {
  const b = store.state.budget, spent = sums(list).exp;
  const rows = catRows(list);
  if (!b && !rows) return '';
  let html = `<section class="glass card"><div class="card-h"><h2>Presupuesto</h2><button class="link" data-action="catBudgets">Editar</button></div>`;
  if (b) {
    const r = bar(spent, b), left = b - spent;
    html += `<button class="budget-main" data-action="budget">
      <div class="budget-top"><b style="${r.color ? `color:${r.color}` : ''}">${left >= 0 ? fmt(left) : '−' + fmt(-left)}</b><span class="muted sm">${left >= 0 ? 'disponibles' : 'por encima'} de ${fmt(b)} · ${Math.round(r.pct)} %</span></div>
      ${r.html}</button>`;
  }
  if (rows) html += `<div class="cb-rows">${rows}</div>`;
  return html + '</section>';
}

export function catRows(list) {
  const cb = store.state.catBudgets;
  return Object.keys(cb).filter(id => cb[id] > 0)
    .map(id => ({ id, limit: cb[id], spent: catSpent(list, id) }))
    .sort((a, z) => z.spent / z.limit - a.spent / a.limit)
    .map(({ id, limit, spent }) => {
      const c = catOf({ cat: id, type: 'expense' }), r = bar(spent, limit);
      return `<div class="cb-row">
        <span class="tx-ic" style="--c:${c.color}">${icon(c.icon, 16)}</span>
        <div class="cb-main"><div class="cb-top"><span>${c.name}</span><span class="${r.pct >= 100 ? 'bad' : r.pct >= 80 ? 'warn' : ''}">${fmt(spent)} <small>/ ${fmt(limit)}</small></span></div>${r.html}</div>
      </div>`;
    }).join('');
}

// ---------- Editar límites por categoría ----------
const sheet = makeSheet('catBudgetSheet', `
  <h3>Presupuesto por categoría</h3>
  <p class="muted sm center">Pon un límite al mes en las categorías que quieras controlar. Déjalo vacío para no tener límite.</p>
  <div class="cb-edit" id="cbList"></div>
  <button class="btn primary" id="cbSave">Guardar</button>
  <button class="btn ghost" id="cbTotal">${icon('target', 18)} Presupuesto total del mes</button>`);
$('cbTotal').style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px';

export function openCatBudgets() {
  const cb = store.state.catBudgets;
  $('cbList').innerHTML = EXP.map(c => `<label class="cb-edit-row">
    <span class="tx-ic" style="--c:${c.color}">${icon(c.icon, 18)}</span><span class="grow">${c.name}</span>
    <input data-cat="${c.id}" inputmode="decimal" placeholder="Sin límite" value="${cb[c.id] ? toInput(cb[c.id]) : ''}" autocomplete="off"><span class="cur-sm">€</span></label>`).join('');
  open(sheet);
}
$('cbSave').addEventListener('click', () => {
  const out = {};
  $('cbList').querySelectorAll('input').forEach(i => { const v = parseAmount(i.value); if (v) out[i.dataset.cat] = v; });
  store.state.catBudgets = out; store.save(); close(); rerender();
  toast(Object.keys(out).length ? 'Límites guardados' : 'Límites quitados');
});
export const onTotalBudget = f => $('cbTotal').addEventListener('click', () => { close(); setTimeout(f, 250); });

// Gastos rápidos: botones con tus gastos habituales para apuntarlos con un toque.
import { icon } from './icons.js';
import { store, fmt, esc, EXP, catOf, parseAmount, uid, today, toInput } from './store.js';
import { $, makeSheet, open, close, toast, rerender, autosize, catGrid, pickCat } from './ui.js';
import { snapshot, checkBudgets } from './budget.js';
import { defaultAcc } from './wealth.js';

// ---------- Fila de Inicio ----------
export function quickRow() {
  const q = store.state.quick;
  return `<section class="quick">
    <div class="card-h"><h2>Gastos rápidos</h2><button class="link" data-action="quickEdit">${q.length ? 'Editar' : 'Configurar'}</button></div>
    <div class="qscroll">
      ${q.map(x => { const c = catOf({ cat: x.cat, type: 'expense' }); return `
        <button class="qchip" data-quick="${x.id}" style="--c:${c.color}">
          <span class="tx-ic">${icon(c.icon, 17)}</span><span class="qtext"><b>${esc(x.name)}</b><small>${fmt(x.amount)}</small></span>
        </button>`; }).join('')}
      ${q.length ? '' : `<button class="qchip ghost" data-action="quickEdit"><span class="tx-ic" style="--c:#8b8b98">${icon('plus', 17)}</span><span class="qtext"><b>Crea tus gastos habituales</b><small>Café, menú, gasolina… y apúntalos con un toque</small></span></button>`}
    </div></section>`;
}

// Apuntar al instante (con opción de deshacer)
export function addQuick(id) {
  const x = store.state.quick.find(q => q.id === id); if (!x) return;
  const date = today(), before = snapshot(date, x.cat);
  const tx = { id: uid(), created: Date.now(), type: 'expense', amount: x.amount, cat: x.cat, note: x.name, date, acc: defaultAcc() };
  store.state.tx.push(tx); store.save(); rerender();
  toast(`${x.name} · −${fmt(x.amount)}`, { icon: 'check', undo: () => { store.state.tx = store.state.tx.filter(t => t !== tx); store.save(); rerender(); } });
  checkBudgets(date, before);
}

// ---------- Configurar ----------
const sheet = makeSheet('quickSheet', `
  <h3>Gastos rápidos</h3>
  <p class="muted sm center">Tócalos en Inicio y se apuntan al instante con la fecha de hoy</p>
  <div id="qList"></div>
  <div id="qSuggest"></div>
  <div class="field-label">Nuevo gasto rápido</div>
  <div class="fields">
    <label class="field"><input id="qName" placeholder="Nombre (Café)" maxlength="24" autocomplete="off"></label>
    <label class="field"><input id="qAmount" inputmode="decimal" placeholder="Importe €" autocomplete="off"></label>
  </div>
  <div class="cats" id="qCats"></div>
  <button class="btn primary" id="qAdd" disabled>Añadir</button>`);
let qCat = 'comida';
pickCat($('qCats'), id => { qCat = id; });
const validate = () => { $('qAdd').disabled = !($('qName').value.trim() && parseAmount($('qAmount').value)); };
['qName', 'qAmount'].forEach(id => $(id).addEventListener('input', validate));

// Sugerencias: lo que más repites en tu historial
function suggestions() {
  const have = new Set(store.state.quick.map(q => `${q.name.toLowerCase()}|${q.amount}`));
  const count = {};
  store.state.tx.filter(t => t.type === 'expense' && t.note).forEach(t => {
    const k = `${t.note.toLowerCase()}|${t.amount}`;
    if (have.has(k)) return;
    (count[k] = count[k] || { n: 0, t }).n++;
  });
  return Object.values(count).filter(x => x.n >= 2).sort((a, z) => z.n - a.n).slice(0, 4).map(x => x.t);
}

function paint() {
  const q = store.state.quick;
  $('qList').innerHTML = q.length ? `<div class="glass list-card">${q.map(x => { const c = catOf({ cat: x.cat, type: 'expense' }); return `
    <div class="q-edit-row"><span class="tx-ic" style="--c:${c.color}">${icon(c.icon, 18)}</span>
      <span class="grow"><b>${esc(x.name)}</b><small>${c.name}</small></span><b>${fmt(x.amount)}</b>
      <button class="ib del" data-del="${x.id}" aria-label="Quitar">${icon('x', 16)}</button></div>`; }).join('')}</div>` : '';
  const sg = suggestions();
  $('qSuggest').innerHTML = sg.length ? `<div class="field-label">Sugerencias según lo que más repites</div><div class="chips-pick">${sg.map((t, i) =>
    `<button data-sg="${i}">${icon('plus', 14, 2.4)} ${esc(t.note)} · ${fmt(t.amount)}</button>`).join('')}</div>` : '';
  $('qSuggest').querySelectorAll('[data-sg]').forEach(b => b.addEventListener('click', () => {
    const t = sg[Number(b.dataset.sg)];
    store.state.quick.push({ id: uid(), name: t.note, amount: t.amount, cat: t.cat });
    store.save(); paint(); rerender();
  }));
  $('qCats').innerHTML = catGrid(EXP, qCat);
}
$('qList').addEventListener('click', e => {
  const b = e.target.closest('[data-del]'); if (!b) return;
  store.state.quick = store.state.quick.filter(q => q.id !== b.dataset.del);
  store.save(); paint(); rerender();
});
$('qAdd').addEventListener('click', () => {
  const name = $('qName').value.trim(), amount = parseAmount($('qAmount').value);
  if (!name || !amount) return;
  store.state.quick.push({ id: uid(), name, amount, cat: qCat });
  store.save(); $('qName').value = ''; $('qAmount').value = ''; validate(); paint(); rerender();
  toast(`${name} añadido a gastos rápidos`);
});

export function openQuick() { qCat = 'comida'; paint(); validate(); open(sheet); }

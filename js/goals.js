// Huchas: metas de ahorro con anillo de progreso, aportaciones y fecha estimada.
import { icon } from './icons.js';
import { store, fmt, esc, parseAmount, uid, today, toInput, monthOnly } from './store.js';
import { ring } from './charts.js';
import { $, makeSheet, open, close, toast, modal, autosize, empty, rerender, confetti, go } from './ui.js';

const ICONS = ['piggy', 'plane', 'home', 'car', 'laptop', 'gift', 'heart', 'sparkles', 'wallet', 'book', 'shirt'];
export const COLORS = [['#7c5cff', '#22d3ee'], ['#2ee6a6', '#14b8a6'], ['#ff5c8a', '#ffb547'], ['#3d8bff', '#7c5cff'], ['#ffb547', '#ff6b6b'], ['#c084fc', '#ff5c8a']];
const colorOf = g => COLORS[g.color % COLORS.length];
const pctOf = g => (g.target ? Math.min(100, g.saved / g.target * 100) : 0);

// Fecha estimada según lo que has ido metiendo los últimos 90 días, o lo que necesitas al mes si pusiste fecha límite
function forecast(g) {
  const left = g.target - g.saved;
  if (left <= 0) return '¡Conseguida!';
  if (g.deadline) {
    const [y, m] = g.deadline.split('-').map(Number), n = new Date();
    const months = Math.max(1, (y - n.getFullYear()) * 12 + (m - 1 - n.getMonth()));
    return `Necesitas ${fmt(Math.ceil(left / months))} al mes para llegar a tiempo`;
  }
  const since = Date.now() - 90 * 864e5;
  const recent = (g.log || []).filter(l => new Date(l.date).getTime() >= since).reduce((s, l) => s + l.amount, 0);
  if (recent <= 0) return 'Mete dinero para ver cuándo lo consigues';
  const perMonth = recent / 3, months = Math.ceil(left / perMonth);
  const d = new Date(); d.setMonth(d.getMonth() + months);
  return `A este ritmo, lo consigues en ${monthOnly(d.getFullYear(), d.getMonth())} de ${d.getFullYear()}`;
}

// ---------- Tarjeta en Inicio ----------
export function goalsCard() {
  const goals = store.state.goals;
  if (!goals.length) return `<section class="glass card"><div class="card-h"><h2>Huchas</h2></div>
    <button class="cta" data-action="newGoal">${icon('piggy', 20)}<span>Crea una hucha para ahorrar para un viaje, un móvil, un capricho…</span></button></section>`;
  return `<section class="glass card"><div class="card-h"><h2>Huchas</h2><button class="link" data-go="goals">Ver todas</button></div>
    <div class="goal-scroll">${goals.map(g => `
      <button class="goal-mini" data-goal="${g.id}">
        <div class="ring3d sm">${ring(pctOf(g), { size: 74, stroke: 8, colors: colorOf(g) })}<span class="ring-ic" style="color:${colorOf(g)[0]}">${icon(g.icon, 20)}</span></div>
        <b>${esc(g.name)}</b><small>${fmt(g.saved)}</small><small class="dim">de ${fmt(g.target)}</small>
      </button>`).join('')}
      <button class="goal-mini add" data-action="newGoal"><span class="add-ic">${icon('plus', 24)}</span><b>Nueva</b></button>
    </div></section>`;
}

// ---------- Pantalla de huchas ----------
export function renderGoals(main) {
  const goals = store.state.goals;
  const saved = goals.reduce((s, g) => s + g.saved, 0), target = goals.reduce((s, g) => s + g.target, 0);
  main.innerHTML = `
  <header class="top with-back">
    <button class="ib" data-back aria-label="Volver">${icon('chevL', 20)}</button>
    <h1>Huchas</h1>
    <button class="ib" data-action="newGoal" aria-label="Nueva hucha">${icon('plus', 20)}</button>
  </header>
  <section class="sub-hero goals-hero">
    <div><small>Ahorrado</small><b>${fmt(saved)}</b></div>
    <div><small>Objetivo total</small><b>${fmt(target)}</b></div>
  </section>
  ${goals.length ? goals.map(g => {
    const p = pctOf(g), c = colorOf(g);
    return `<section class="glass card goal-card" style="--g1:${c[0]};--g2:${c[1]}">
      <button class="goal-head" data-goal-edit="${g.id}">
        <div class="ring3d">${ring(p, { size: 118, stroke: 12, colors: c })}<span class="ring-center"><b>${Math.floor(p)}%</b></span></div>
        <div class="goal-info">
          <span class="goal-name">${icon(g.icon, 18)}${esc(g.name)}</span>
          <b class="goal-saved">${fmt(g.saved)}</b>
          <small>de ${fmt(g.target)}${g.deadline ? ' · para ' + g.deadline.split('-').reverse().slice(0, 2).join('/') : ''}</small>
          <small class="goal-eta">${forecast(g)}</small>
        </div>
      </button>
      <div class="goal-btns">
        <button class="btn primary sm-btn" data-goal-add="${g.id}">${icon('plus', 18, 2.4)}Añadir</button>
        <button class="btn ghost sm-btn" data-goal-out="${g.id}">${icon('minus', 18, 2.4)}Retirar</button>
      </div>
    </section>`;
  }).join('') : `<section class="glass card">${empty('Aún no tienes huchas.<br>Pulsa + para crear la primera.', 'piggy')}</section>`}
  <p class="about">Las huchas son dinero que apartas para tus metas.<br>No cuentan como gasto en tu balance.</p>`;
}

// ---------- Crear / editar hucha ----------
const sheet = makeSheet('goalSheet', `
  <h3 id="gTitle">Nueva hucha</h3>
  <label class="field wide"><input id="gName" placeholder="Nombre: Viaje a Japón, iPhone nuevo…" maxlength="40" autocomplete="off"></label>
  <div class="field-label">¿Cuánto quieres ahorrar?</div>
  <div class="amount-wrap"><input id="gTarget" class="amt-in" inputmode="decimal" placeholder="0" autocomplete="off"><span class="cur">€</span></div>
  <div class="field-label">Icono</div>
  <div class="icon-pick" id="gIcons"></div>
  <div class="field-label">Color</div>
  <div class="color-pick" id="gColors"></div>
  <div class="field-label">Fecha límite (opcional)</div>
  <label class="field wide" id="gDateField"><input id="gDeadline" type="date"></label>
  <button class="btn primary" id="gSave" disabled>Crear hucha</button>
  <button class="btn danger" id="gDelete" hidden>Eliminar hucha</button>`);
let editing = null, gIcon = 'piggy', gColor = 0;
$('gDateField').insertAdjacentHTML('afterbegin', icon('calendar', 16));

function paint() {
  $('gIcons').innerHTML = ICONS.map(i => `<button class="${i === gIcon ? 'on' : ''}" data-i="${i}">${icon(i, 22)}</button>`).join('');
  $('gColors').innerHTML = COLORS.map((c, i) => `<button class="${i === gColor ? 'on' : ''}" data-c="${i}" style="background:linear-gradient(135deg,${c[0]},${c[1]})"></button>`).join('');
}
const validate = () => { autosize($('gTarget')); $('gSave').disabled = !($('gName').value.trim() && parseAmount($('gTarget').value)); };
['gName', 'gTarget'].forEach(id => $(id).addEventListener('input', validate));
$('gIcons').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { gIcon = b.dataset.i; paint(); } });
$('gColors').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { gColor = Number(b.dataset.c); paint(); } });

export function openGoal(g) {
  editing = g || null;
  gIcon = g ? g.icon : 'piggy'; gColor = g ? g.color : store.state.goals.length % COLORS.length;
  $('gTitle').textContent = g ? 'Editar hucha' : 'Nueva hucha';
  $('gName').value = g ? g.name : '';
  $('gTarget').value = g ? toInput(g.target) : '';
  $('gDeadline').value = g ? g.deadline || '' : '';
  $('gSave').textContent = g ? 'Guardar cambios' : 'Crear hucha';
  $('gDelete').hidden = !g;
  paint(); validate(); open(sheet);
  if (!g) setTimeout(() => $('gName').focus(), 300);
}
$('gSave').addEventListener('click', () => {
  const data = { name: $('gName').value.trim(), target: parseAmount($('gTarget').value), icon: gIcon, color: gColor, deadline: $('gDeadline').value || '' };
  if (!data.name || !data.target) return;
  if (editing) Object.assign(editing, data);
  else store.state.goals.push({ id: 'g' + uid(), saved: 0, log: [], ...data });
  store.save(); close(); rerender(); toast(editing ? 'Hucha actualizada' : 'Hucha creada');
});
$('gDelete').addEventListener('click', () => {
  if (!editing || !confirm(`¿Eliminar la hucha "${editing.name}"? Tenía ${fmt(editing.saved)} ahorrados.`)) return;
  store.state.goals = store.state.goals.filter(g => g !== editing);
  store.save(); close(); rerender(); toast('Hucha eliminada');
});

// ---------- Meter / sacar dinero ----------
const move = makeSheet('goalMoveSheet', `
  <h3 id="mTitle"></h3>
  <p class="muted sm center" id="mSub"></p>
  <div class="amount-wrap"><span class="sign" id="mSign">+</span><input id="mAmount" class="amt-in" inputmode="decimal" placeholder="0" autocomplete="off"><span class="cur">€</span></div>
  <div class="chips-pick center-chips" id="mQuick">${[10, 20, 50, 100].map(v => `<button data-v="${v}">+${v} €</button>`).join('')}</div>
  <button class="btn primary" id="mSave" disabled>Guardar</button>`);
let moving = null, dir = 1;
$('mAmount').addEventListener('input', () => { autosize($('mAmount')); $('mSave').disabled = !parseAmount($('mAmount').value); });
$('mQuick').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const cur = parseAmount($('mAmount').value) || 0;
  $('mAmount').value = toInput(cur + Number(b.dataset.v) * 100);
  $('mAmount').dispatchEvent(new Event('input'));
});

export function openMove(g, d) {
  moving = g; dir = d;
  $('mTitle').textContent = d > 0 ? `Añadir a ${g.name}` : `Retirar de ${g.name}`;
  $('mSub').textContent = `Tienes ${fmt(g.saved)} de ${fmt(g.target)}`;
  $('mSign').textContent = d > 0 ? '+' : '−';
  move.dataset.type = d > 0 ? 'income' : 'expense';
  $('mAmount').value = ''; autosize($('mAmount')); $('mSave').disabled = true;
  open(move); setTimeout(() => $('mAmount').focus(), 300);
}
$('mSave').addEventListener('click', () => {
  let v = parseAmount($('mAmount').value); if (!v || !moving) return;
  if (dir < 0) v = Math.min(v, moving.saved);
  const wasDone = moving.saved >= moving.target;
  moving.saved += dir * v;
  moving.log = moving.log || [];
  moving.log.push({ date: today(), amount: dir * v });
  store.save(); close(); rerender();
  if (!wasDone && moving.saved >= moving.target) {
    confetti();
    modal({ ic: 'party', color: '#2ee6a6', title: '¡Hucha completada!', text: `Has conseguido ahorrar ${fmt(moving.target)} para ${moving.name}. ¡Enhorabuena!`, buttons: [{ label: '¡Genial!', primary: true }] });
  } else toast(dir > 0 ? `+${fmt(v)} en ${moving.name}` : `−${fmt(v)} de ${moving.name}`, { icon: 'check' });
});

// Clics que maneja este módulo
export const goalClicks = {
  goal: () => go('goals'),
  goalEdit: id => openGoal(store.state.goals.find(g => g.id === id)),
  goalAdd: id => openMove(store.state.goals.find(g => g.id === id), 1),
  goalOut: id => openMove(store.state.goals.find(g => g.id === id), -1),
};

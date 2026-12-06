// Datos de la app: categorías, guardado en el móvil y utilidades de formato.

export const EXP = [
  { id: 'comida',   name: 'Comida',        icon: 'food',      color: '#ff9f43' },
  { id: 'super',    name: 'Súper',         icon: 'cart',      color: '#2ee6a6' },
  { id: 'transp',   name: 'Transporte',    icon: 'car',       color: '#3d8bff' },
  { id: 'ocio',     name: 'Ocio',          icon: 'ticket',    color: '#ff5c8a' },
  { id: 'casa',     name: 'Casa',          icon: 'home',      color: '#a78bfa' },
  { id: 'ropa',     name: 'Ropa',          icon: 'shirt',     color: '#22d3ee' },
  { id: 'salud',    name: 'Salud',         icon: 'heart',     color: '#ff6b6b' },
  { id: 'subs',     name: 'Suscripciones', icon: 'repeat',    color: '#7c5cff' },
  { id: 'regalos',  name: 'Regalos',       icon: 'gift',      color: '#ffb547' },
  { id: 'viajes',   name: 'Viajes',        icon: 'globe',     color: '#14b8a6' },
  { id: 'estudios', name: 'Estudios',      icon: 'book',      color: '#c084fc' },
  { id: 'otros',    name: 'Otros',         icon: 'grid',      color: '#94a3b8' },
];

export const INC = [
  { id: 'nomina',    name: 'Nómina',      icon: 'briefcase',  color: '#2ee6a6' },
  { id: 'freelance', name: 'Freelance',   icon: 'laptop',     color: '#3d8bff' },
  { id: 'ventas',    name: 'Ventas',      icon: 'tag',        color: '#ffb547' },
  { id: 'inversion', name: 'Inversiones', icon: 'trend',      color: '#7c5cff' },
  { id: 'regalo_in', name: 'Regalos',     icon: 'gift',       color: '#ff5c8a' },
  { id: 'otros_in',  name: 'Otros',       icon: 'plusCircle', color: '#94a3b8' },
];

const BY_ID = Object.fromEntries([...EXP, ...INC].map(c => [c.id, c]));
export const catsFor = type => (type === 'income' ? INC : EXP);
export const catOf = t => BY_ID[t.cat] || (t.type === 'income' ? BY_ID.otros_in : BY_ID.otros);

// ---------- Guardado ----------
const KEY = 'gastos.v1';

export function normalize(s) {
  if (!s || !Array.isArray(s.tx)) return null;
  s.tx.forEach(t => { if (!t.type) t.type = 'expense'; });
  s.budget = s.budget || 0;
  s.last = s.last || {};
  s.subs = Array.isArray(s.subs) ? s.subs : [];
  s.goals = Array.isArray(s.goals) ? s.goals : [];       // huchas
  s.quick = Array.isArray(s.quick) ? s.quick : [];       // gastos rápidos
  s.debts = Array.isArray(s.debts) ? s.debts : [];       // deudas con amigos
  s.accounts = Array.isArray(s.accounts) ? s.accounts : [];   // patrimonio: cuentas y bienes
  s.wealthHist = s.wealthHist && typeof s.wealthHist === 'object' ? s.wealthHist : {};  // total por mes
  s.wealthOpts = { goals: false, debts: true, ...(s.wealthOpts || {}) };
  s.catBudgets = s.catBudgets && typeof s.catBudgets === 'object' ? s.catBudgets : {};
  s.seenWrapped = s.seenWrapped || '';
  if (s.lastCat) { s.last.expense = s.lastCat; delete s.lastCat; }
  return s;
}
export const emptyState = () => normalize({ tx: [] });

function load() {
  try { const s = normalize(JSON.parse(localStorage.getItem(KEY))); if (s) return s; } catch {}
  return emptyState();
}

// ---------- Suscripciones y pagos fijos ----------
export const FREQ = { week: 'Semanal', month: 'Mensual', year: 'Anual' };

// Siguiente fecha de cobro. "day" es el día original, para no perderlo en meses cortos (31 → 30 → 31)
export function addFreq(iso, freq, day) {
  const [y, m, d] = iso.split('-').map(Number);
  if (freq === 'week') return isoDate(new Date(y, m - 1, d + 7));
  const tm = new Date(y, m - 1 + (freq === 'year' ? 12 : 1), 1);
  const last = new Date(tm.getFullYear(), tm.getMonth() + 1, 0).getDate();
  return isoDate(new Date(tm.getFullYear(), tm.getMonth(), Math.min(day || d, last)));
}
export function daysUntil(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - today) / 864e5);
}
export const monthlyCost = s => (s.freq === 'week' ? s.amount * 52 / 12 : s.freq === 'year' ? s.amount / 12 : s.amount);

export const store = {
  state: load(),
  save() { localStorage.setItem(KEY, JSON.stringify(this.state)); },
};

// Pide al iPhone que no borre los datos
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- Formato ----------
const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
export const fmt = cents => money.format(cents / 100);
export const fmtSigned = cents => (cents < 0 ? '−' : '') + fmt(Math.abs(cents));
// Importe grande con los céntimos más pequeños, como en las apps de banco
export function fmtBig(cents) {
  const s = fmt(Math.abs(cents));
  const i = s.lastIndexOf(',');
  return `${cents < 0 ? '−' : ''}<span class="int">${s.slice(0, i)}</span><span class="dec">${s.slice(i)}</span>`;
}

export const pad = n => String(n).padStart(2, '0');
export const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
export const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const today = () => isoDate(new Date());
export const toInput = cents => (cents / 100).toFixed(2).replace('.', ',').replace(',00', '');

// ---------- Cálculos por mes ----------
export const monthTxOf = (y, m) => store.state.tx.filter(t => t.date.startsWith(monthKey(y, m)));
export function sums(list) {
  let inc = 0, exp = 0;
  list.forEach(t => (t.type === 'income' ? (inc += t.amount) : (exp += t.amount)));
  return { inc, exp, net: inc - exp };
}
export const newest = list => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
export const monthName = (y, m) => cap(new Date(y, m, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
export const monthOnly = (y, m) => new Date(y, m, 1).toLocaleDateString('es-ES', { month: 'long' });
export const ym = (y, m) => { const d = new Date(y, m, 1); return { y: d.getFullYear(), m: d.getMonth() }; };

export function dayLabel(iso) {
  const t = today(), yest = isoDate(new Date(Date.now() - 864e5));
  if (iso === t) return 'Hoy';
  if (iso === yest) return 'Ayer';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
}
export function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return cap(new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}

export function parseAmount(s) {
  s = String(s).replace(/[€\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

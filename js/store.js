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

// ---------- Validación ----------
// Todo lo que se carga (del móvil o de una copia de seguridad) pasa por aquí: cada campo
// se comprueba y lo que no tiene la forma esperada se corrige o se descarta. Así un archivo
// manipulado no puede colar código en la pantalla ni romper la app.
// (Se define todo aquí dentro porque se ejecuta antes que las utilidades de más abajo.)
const V = {
  str: (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : ''),
  money: v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(n, 1e13)) : 0; },
  signed: v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(-1e13, Math.min(n, 1e13)) : 0; },
  date: (v, def = '') => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : def),
  id: (v, p) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
  one: (v, list, def) => (list.includes(v) ? v : def),
  list: v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : []),
  obj: v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}),
};
const EXP_IDS = EXP.map(c => c.id), INC_IDS = INC.map(c => c.id);
const GOAL_ICONS = ['piggy', 'plane', 'home', 'car', 'laptop', 'gift', 'heart', 'sparkles', 'wallet', 'book', 'shirt'];
const ACCOUNT_KINDS = ['bank', 'cash', 'savings', 'invest', 'crypto', 'property', 'loan'];
const nowIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function normalize(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.tx)) return null;
  const today = nowIso();
  s.tx = V.list(s.tx).map(t => {
    const type = V.one(t.type, ['expense', 'income'], 'expense');
    return { ...t, id: V.id(t.id, 't'), created: V.money(t.created), type, amount: V.money(t.amount),
      cat: V.one(t.cat, type === 'income' ? INC_IDS : EXP_IDS, type === 'income' ? 'otros_in' : 'otros'),
      note: V.str(t.note, 60), date: V.date(t.date, today),
      acc: typeof t.acc === 'string' && /^[\w-]{1,40}$/.test(t.acc) ? t.acc : '' };   // cuenta del patrimonio a la que afecta
  });
  s.budget = V.money(s.budget);
  const last = V.obj(s.last);
  if (s.lastCat) last.expense = s.lastCat;
  delete s.lastCat;
  s.last = {};
  if (EXP_IDS.includes(last.expense)) s.last.expense = last.expense;
  if (INC_IDS.includes(last.income)) s.last.income = last.income;
  s.subs = V.list(s.subs).map(x => {
    const r = V.obj(x.remind);
    const next = V.date(x.next, today);
    return { ...x, id: V.id(x.id, 's'), name: V.str(x.name, 40), amount: V.money(x.amount),
      freq: V.one(x.freq, ['week', 'month', 'year'], 'month'), next,
      inc: x.inc === true,   // ingreso fijo (nómina…) en vez de un pago
      cat: x.inc === true ? V.one(x.cat, INC_IDS, 'nomina') : V.one(x.cat, EXP_IDS, 'subs'),
      acc: typeof x.acc === 'string' && /^[\w-]{0,40}$/.test(x.acc) ? x.acc : null,   // cuenta de la que se cobra (null = la habitual)
      day: Math.min(31, Math.max(1, Math.round(Number(x.day)) || Number(next.slice(8, 10)))),
      remind: { days: (Array.isArray(r.days) ? r.days : [1, 0]).filter(d => [0, 1, 2, 3, 7].includes(d)),
        time: typeof r.time === 'string' && /^\d{2}:\d{2}$/.test(r.time) ? r.time : '09:00' } };
  });
  s.goals = V.list(s.goals).map(g => ({ ...g, id: V.id(g.id, 'g'), name: V.str(g.name, 40), target: V.money(g.target),   // huchas
    saved: V.money(g.saved), icon: V.one(g.icon, GOAL_ICONS, 'sparkles'), color: Math.abs(Math.round(Number(g.color))) % 6 || 0,
    deadline: V.date(g.deadline), log: V.list(g.log).map(l => ({ date: V.date(l.date, today), amount: V.signed(l.amount) })) }));
  s.quick = V.list(s.quick).map(q => ({ ...q, id: V.id(q.id, 'q'), name: V.str(q.name, 40), amount: V.money(q.amount),   // gastos rápidos
    cat: V.one(q.cat, EXP_IDS, 'otros') }));
  s.debts = V.list(s.debts).map(d => ({ ...d, id: V.id(d.id, 'd'), dir: V.one(d.dir, ['in', 'out'], 'in'),   // deudas con amigos
    person: V.str(d.person, 40) || '?', amount: V.money(d.amount), note: V.str(d.note, 60), date: V.date(d.date, today),
    done: V.date(d.done) }));
  s.accounts = V.list(s.accounts).map(a => ({ ...a, id: V.id(a.id, 'a'), name: V.str(a.name, 40),   // patrimonio
    kind: V.one(a.kind, ACCOUNT_KINDS, 'bank'), balance: V.signed(a.balance), updated: V.date(a.updated),
    setAt: V.money(a.setAt) || Date.now() }));   // momento en que escribiste el saldo: los movimientos posteriores lo ajustan
  // Transferencias entre cuentas: mueven dinero sin ser gasto ni ingreso
  const accIds = s.accounts.map(a => a.id);
  const accId = v => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : '');
  s.transfers = V.list(s.transfers).map(t => ({ id: V.id(t.id, 'r'), created: V.money(t.created), date: V.date(t.date, today),
    amount: V.money(t.amount), from: accId(t.from), to: accId(t.to), note: V.str(t.note, 60) })).filter(t => t.amount && t.from && t.to);
  // Correcciones de saldo hechas a mano (para que cuenten en lo que ha variado tu patrimonio)
  s.adjust = V.list(s.adjust).map(a => ({ date: V.date(a.date, today), created: V.money(a.created), acc: accId(a.acc), v: V.signed(a.v) }))
    .filter(a => a.v && accIds.includes(a.acc)).slice(-500);
  s.lastBackup = V.date(s.lastBackup);
  s.backupSnooze = V.date(s.backupSnooze);
  const hist = V.obj(s.wealthHist);
  s.wealthHist = {};
  Object.keys(hist).forEach(k => { if (/^\d{4}-\d{2}$/.test(k)) s.wealthHist[k] = V.signed(hist[k]); });
  const wo = V.obj(s.wealthOpts);
  s.wealthOpts = { goals: wo.goals === true, debts: wo.debts !== false, main: typeof wo.main === 'string' ? V.str(wo.main, 40) : null };
  const cb = V.obj(s.catBudgets);
  s.catBudgets = {};
  Object.keys(cb).forEach(k => { if (EXP_IDS.includes(k) && V.money(cb[k])) s.catBudgets[k] = V.money(cb[k]); });
  s.seenWrapped = typeof s.seenWrapped === 'string' && /^\d{4}-\d{1,2}$/.test(s.seenWrapped) ? s.seenWrapped : '';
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

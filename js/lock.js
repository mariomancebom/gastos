// Pantalla de bloqueo: código de 4 cifras y Face ID opcional.
// Ojo: protege la app frente a quien coja tu móvil; los datos no van cifrados.
import { icon } from './icons.js';

const KEY = 'gastos.lock';
const LEN = 4, MAX_TRIES = 5, WAIT_MS = 30000, RELOCK_MS = 30000;

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const write = v => (v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY));
export const lockEnabled = () => !!(read() && read().hash);
export const bioEnabled = () => !!(read() && read().bio);

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
// Formato antiguo (un solo SHA-256): se mantiene solo para poder actualizar códigos ya creados
async function legacyHash(pin, salt) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`)));
}
// PBKDF2 con muchas vueltas: cada intento cuesta tiempo, así probar las 10.000 combinaciones
// de un código de 4 cifras pasa de ser instantáneo a llevar mucho más
const ITER = 300000;
async function hash(pin, salt, iter = ITER) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iter }, key, 256));
}
const checkPin = (pin, s) => (s.kdf === 'pbkdf2' ? hash(pin, s.salt, s.iter || ITER) : legacyHash(pin, s.salt));
const newSecret = async pin => { const salt = toB64(rand(16)); return { salt, kdf: 'pbkdf2', iter: ITER, hash: await hash(pin, salt) }; };
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// ---------- Face ID (WebAuthn con el sensor del propio iPhone) ----------
export async function bioAvailable() {
  try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
  catch { return false; }
}
export async function bioRegister() {
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: rand(32), rp: { name: 'Gastos' },
    user: { id: rand(16), name: 'Gastos', displayName: 'Gastos' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    timeout: 60000,
  } });
  const s = read(); s.bio = toB64(cred.rawId); write(s);
}
export function bioDisable() { const s = read(); if (s) { delete s.bio; write(s); } }
async function bioVerify() {
  const s = read();
  await navigator.credentials.get({ publicKey: {
    challenge: rand(32), allowCredentials: [{ type: 'public-key', id: fromB64(s.bio) }],
    userVerification: 'required', timeout: 60000,
  } });
}

// ---------- Interfaz ----------
let el, dotsEl, titleEl, subEl, bioBtn, forgotBtn, cancelBtn;
let entry = '', mode = null, step = 0, firstPin = '', resolver = null, busy = false;

function build() {
  el = document.createElement('div');
  el.className = 'lock'; el.hidden = true;
  el.innerHTML = `
    <div class="aurora lock-aurora"><i></i><i></i><i></i></div>
    <div class="lock-top">
      <img class="lock-logo" src="icon-192.png" alt="">
      <h2 id="lockTitle"></h2>
      <p id="lockSub"></p>
      <div class="dots">${'<i></i>'.repeat(LEN)}</div>
    </div>
    <div class="pad">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}
      <button data-k="bio" class="plain" aria-label="Face ID">${faceIdIcon()}</button>
      <button data-k="0">0</button>
      <button data-k="del" class="plain" aria-label="Borrar">${icon('chevL', 30, 1.6)}</button>
    </div>
    <div class="lock-links">
      <button id="lockForgot">¿Has olvidado el código?</button>
      <button id="lockCancel">Cancelar</button>
    </div>`;
  document.body.appendChild(el);
  dotsEl = el.querySelector('.dots'); titleEl = el.querySelector('#lockTitle'); subEl = el.querySelector('#lockSub');
  bioBtn = el.querySelector('[data-k="bio"]'); forgotBtn = el.querySelector('#lockForgot'); cancelBtn = el.querySelector('#lockCancel');

  el.querySelector('.pad').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.k;
    if (k === 'del') { entry = entry.slice(0, -1); paintDots(); }
    else if (k === 'bio') tryBio();
    else press(k);
  });
  document.addEventListener('keydown', e => {
    if (el.hidden) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') { entry = entry.slice(0, -1); paintDots(); }
  });
  forgotBtn.addEventListener('click', forgot);
  cancelBtn.addEventListener('click', () => finish(false));
}

function faceIdIcon() {
  return `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 8V6a3 3 0 0 1 3-3h2M16 3h2a3 3 0 0 1 3 3v2M21 16v2a3 3 0 0 1-3 3h-2M8 21H6a3 3 0 0 1-3-3v-2"/>
    <path d="M9 9v1.5M15 9v1.5M12 9v4.5h-1M9.5 16a4 4 0 0 0 5 0"/></svg>`;
}

function paintDots(state = '') {
  dotsEl.className = 'dots ' + state;
  [...dotsEl.children].forEach((d, i) => d.classList.toggle('on', i < entry.length));
}
function setText(title, sub = '') { titleEl.textContent = title; subEl.textContent = sub; }

function show(m) {
  if (!el) build();
  mode = m; step = 0; entry = ''; firstPin = ''; busy = false;
  const cancelable = m !== 'unlock';
  cancelBtn.hidden = !cancelable;
  forgotBtn.hidden = m === 'setup';
  bioBtn.style.visibility = (m === 'unlock' && bioEnabled()) ? 'visible' : 'hidden';
  if (m === 'setup') setText('Crea tu código', 'Elige 4 cifras para proteger la app');
  else if (m === 'unlock') setText(greeting(), 'Introduce tu código');
  else setText('Introduce tu código actual');
  paintDots(); checkWait();
  el.classList.remove('out'); el.hidden = false;
  document.documentElement.classList.add('locked');
  if (m === 'unlock' && bioEnabled()) setTimeout(tryBio, 350);
}
function greeting() {
  const h = new Date().getHours();
  return h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

function finish(ok) {
  busy = true;
  const done = () => {
    el.hidden = true; document.documentElement.classList.remove('locked');
    const r = resolver; resolver = null; r && r(ok);
  };
  if (ok) { el.classList.add('out'); setTimeout(done, 450); } else done();
}

function fail(msg) {
  busy = true;
  paintDots('err');
  if (navigator.vibrate) navigator.vibrate(120);
  setTimeout(() => { entry = ''; paintDots(); busy = false; if (msg) subEl.textContent = msg; }, 500);
}

async function press(k) {
  if (busy || entry.length >= LEN || checkWait()) return;
  entry += k; paintDots();
  if (entry.length < LEN) return;
  busy = true;
  const s = read();
  if (mode === 'setup') {
    if (step === 0) {
      firstPin = entry; step = 1;
      setTimeout(() => { entry = ''; paintDots(); setText('Repite el código', 'Para confirmar'); busy = false; }, 220);
    } else if (entry === firstPin) {
      write({ ...(s || {}), ...(await newSecret(entry)), tries: 0, until: 0 });
      paintDots('ok'); setTimeout(() => finish(true), 300);
    } else {
      step = 0; firstPin = '';
      fail(); setTimeout(() => setText('Crea tu código', 'Los códigos no coinciden. Prueba otra vez'), 500);
    }
    return;
  }
  // Comprobar código
  if (await checkPin(entry, s) === s.hash) {
    s.tries = 0; s.until = 0;
    if (s.kdf !== 'pbkdf2') Object.assign(s, await newSecret(entry));  // actualiza el formato antiguo
    write(s);
    paintDots('ok'); setTimeout(() => finish(true), 250);
  } else {
    s.tries = (s.tries || 0) + 1;
    if (s.tries >= MAX_TRIES) { s.tries = 0; s.until = Date.now() + WAIT_MS; }
    write(s);
    fail(s.until > Date.now() ? '' : `Código incorrecto · te quedan ${MAX_TRIES - s.tries} intentos`);
    setTimeout(checkWait, 520);
  }
}

// Tras varios fallos, espera unos segundos
let waitTimer;
function checkWait() {
  const s = read();
  const left = s && s.until ? s.until - Date.now() : 0;
  clearTimeout(waitTimer);
  if (left > 0) {
    subEl.textContent = `Demasiados intentos. Espera ${Math.ceil(left / 1000)} s`;
    el.classList.add('waiting');
    waitTimer = setTimeout(checkWait, 1000);
    return true;
  }
  if (el && el.classList.contains('waiting')) { el.classList.remove('waiting'); if (mode === 'unlock') subEl.textContent = 'Introduce tu código'; }
  return false;
}

async function tryBio() {
  if (!bioEnabled() || busy) return;
  try {
    await bioVerify();
    entry = '1'.repeat(LEN); paintDots('ok');
    const s = read(); s.tries = 0; s.until = 0; write(s);
    setTimeout(() => finish(true), 250);
  } catch { /* cancelado: se usa el código */ }
}

function forgot() {
  if (!confirm('Si has olvidado el código, la única forma de entrar es borrar todos los datos de la app (podrás restaurar una copia de seguridad después). ¿Borrar todo?')) return;
  if (!confirm('Se borrarán todos tus movimientos. ¿Seguro?')) return;
  localStorage.removeItem('gastos.v1'); write(null); location.reload();
}

// ---------- API ----------
const ask = m => new Promise(res => { resolver = res; show(m); });
export const unlock = () => ask('unlock');
export const setupPin = () => ask('setup');
export const confirmPin = () => ask('verify');
export const disableLock = () => write(null);

// Bloquea al abrir y al volver a la app tras un rato fuera
export function initLock() {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (lockEnabled() && hiddenAt && Date.now() - hiddenAt > RELOCK_MS && (!el || el.hidden)) unlock();
  });
  return lockEnabled() ? unlock() : Promise.resolve(true);
}

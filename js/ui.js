// Piezas de interfaz compartidas: hojas inferiores, ventanas de aviso, mensajes y confeti.
import { icon } from './icons.js';
import { esc } from './store.js';

export const $ = id => document.getElementById(id);

// ---------- Hojas inferiores ----------
let current = null;
export function open(sheet) {
  if (current && current !== sheet) current.classList.remove('open');
  current = sheet; sheet.classList.add('open'); $('backdrop').classList.add('open');
}
export function close() {
  if (!current) return;
  current.classList.remove('open'); $('backdrop').classList.remove('open');
  document.activeElement && document.activeElement.blur(); current = null;
}
$('backdrop').addEventListener('click', close);

export function makeSheet(id, html) {
  const el = document.createElement('div');
  el.className = 'sheet'; el.id = id;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = '<div class="grab"></div>' + html;
  document.body.appendChild(el);
  return el;
}

// ---------- Ventana de aviso ----------
export function modal({ ic, color, title, text, buttons = [{ label: 'Entendido', primary: true }] }) {
  return new Promise(res => {
    $('modalIc').style.setProperty('--c', color);
    $('modalIc').innerHTML = icon(ic, 30, 2);
    $('modalTitle').textContent = title;
    $('modalText').textContent = text;
    $('modalBtns').innerHTML = buttons.map((b, i) => `<button class="btn ${b.primary ? 'primary' : 'ghost'}" data-i="${i}">${b.label}</button>`).join('');
    $('modalBtns').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      $('modal').hidden = true; res(buttons[b.dataset.i].value);
    };
    $('modal').hidden = false;
  });
}

// ---------- Mensaje arriba (con "Deshacer" opcional) ----------
let tt;
export function toast(msg, opts = {}) {
  const t = $('toast');
  t.innerHTML = icon(opts.icon || 'sparkles', 16) + `<span>${esc(msg)}</span>` + (opts.undo ? '<button class="toast-undo">Deshacer</button>' : '');
  if (opts.undo) t.querySelector('.toast-undo').onclick = () => { opts.undo(); t.classList.remove('show'); };
  t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), opts.undo ? 4500 : 1900);
}

// El campo de importe crece con lo que escribes
export const autosize = el => { el.style.width = Math.max(1, el.value.length || 1) + 0.2 + 'ch'; };
export const empty = (msg, ic = 'wallet') => `<div class="empty">${icon(ic, 34, 1.5)}${msg}</div>`;

// Selector de categorías reutilizable
export const catGrid = (cats, sel) => cats.map(c =>
  `<button class="cat ${c.id === sel ? 'sel' : ''}" data-cat="${c.id}" style="--c:${c.color}"><span class="tx-ic">${icon(c.icon, 22)}</span><span>${c.name}</span></button>`).join('');
export function pickCat(container, onPick) {
  container.addEventListener('click', e => {
    const b = e.target.closest('.cat'); if (!b) return;
    container.querySelectorAll('.cat').forEach(x => x.classList.toggle('sel', x === b));
    onPick(b.dataset.cat);
  });
}

// ---------- Volver a pintar / navegar (lo conecta app.js) ----------
let renderFn = () => {}, goFn = () => {};
export const onRender = f => { renderFn = f; };
export const rerender = (animate = false) => renderFn(animate);
export const onGo = f => { goFn = f; };
export const go = t => goFn(t);

// ---------- Confeti para celebrar ----------
export function confetti() {
  const cv = document.createElement('canvas');
  cv.className = 'confetti'; document.body.appendChild(cv);
  const d = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  cv.width = W * d; cv.height = H * d;
  const ctx = cv.getContext('2d'); ctx.scale(d, d);
  const colors = ['#7c5cff', '#3d8bff', '#22d3ee', '#2ee6a6', '#ffb547', '#ff5c8a', '#ffffff'];
  const ps = Array.from({ length: 170 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.38, vx: (Math.random() - 0.5) * 15, vy: -Math.random() * 17 - 5,
    s: Math.random() * 7 + 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
    c: colors[Math.random() * colors.length | 0], rect: Math.random() < 0.6,
  }));
  const t0 = performance.now(), DUR = 2800;
  const frame = n => {
    const t = n - t0;
    ctx.clearRect(0, 0, W, H);
    ps.forEach(p => {
      p.vy += 0.42; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.globalAlpha = Math.max(0, 1 - t / DUR); ctx.fillStyle = p.c;
      if (p.rect) ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      else { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.6, 0, 7); ctx.fill(); }
      ctx.restore();
    });
    if (t < DUR) requestAnimationFrame(frame); else cv.remove();
  };
  requestAnimationFrame(frame);
}

// Compartir texto (WhatsApp, Mensajes…) o copiarlo si no se puede
export async function shareText(text) {
  if (navigator.share) { try { await navigator.share({ text }); return; } catch { return; } }
  try { await navigator.clipboard.writeText(text); toast('Texto copiado'); } catch { prompt('Copia este texto:', text); }
}

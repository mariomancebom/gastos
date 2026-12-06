// Resumen animado del mes, en historias a pantalla completa (estilo "Wrapped").
import { icon } from './icons.js';
import { store, fmt, fmtBig, esc, catOf, monthTxOf, sums, ym, monthOnly, daysIn, longDate, today } from './store.js';
import { modal, confetti, shareText } from './ui.js';

const DUR = 5200;

function stats(y, m) {
  const list = monthTxOf(y, m), s = sums(list);
  const p = ym(y, m - 1), prev = sums(monthTxOf(p.y, p.m));
  const exp = list.filter(t => t.type === 'expense');
  const byCat = {}, byDay = {}, byNote = {};
  exp.forEach(t => {
    byCat[t.cat] = (byCat[t.cat] || 0) + t.amount;
    byDay[t.date] = (byDay[t.date] || 0) + t.amount;
    if (t.note) { const k = t.note.trim(); byNote[k] = (byNote[k] || 0) + 1; }
  });
  const topCat = Object.entries(byCat).sort((a, z) => z[1] - a[1])[0];
  const topDay = Object.entries(byDay).sort((a, z) => z[1] - a[1])[0];
  const topNote = Object.entries(byNote).sort((a, z) => z[1] - a[1])[0];
  const biggest = [...exp].sort((a, z) => z.amount - a.amount)[0];
  const t = today(), isCur = t.slice(0, 7) === `${y}-${String(m + 1).padStart(2, '0')}`;
  const days = isCur ? Number(t.slice(8, 10)) : daysIn(y, m);
  const zero = days - Object.keys(byDay).length;
  return { list, s, prev, topCat, topDay, topNote, biggest, zero, days, catCount: Object.keys(byCat).length };
}

export function openWrapped(y, m) {
  const st = stats(y, m), name = monthOnly(y, m);
  if (!st.list.length) {
    modal({ ic: 'sparkles', color: '#7c5cff', title: 'Aún no hay resumen', text: `No tienes movimientos en ${name}. Cuando apuntes algunos, aquí verás tu resumen animado.` });
    return;
  }
  store.state.seenWrapped = `${y}-${m}`; store.save();
  const { s, prev } = st;
  const diff = prev.exp ? Math.round((s.exp - prev.exp) / prev.exp * 100) : null;
  const saving = s.inc ? Math.round(s.net / s.inc * 100) : null;
  const tc = st.topCat && catOf({ cat: st.topCat[0], type: 'expense' });

  const slides = [
    { bg: 'w1', html: `<div class="w-kicker">Tu resumen</div><h1 class="w-huge w-grad">${esc(name)}</h1><p class="w-sub">${y}</p>
      <div class="w-orb">${icon('sparkles', 54, 1.6)}</div><p class="w-tap">Toca para empezar</p>` },
    { bg: 'w2', html: `<div class="w-kicker">Este mes gastaste</div><div class="w-num" data-count="${s.exp}">${fmtBig(s.exp)}</div>
      ${diff === null ? '<p class="w-sub">Es tu primer mes con datos. ¡Buen comienzo!</p>'
        : `<div class="w-pill ${diff > 0 ? 'bad' : 'good'}">${icon(diff > 0 ? 'arrowOut' : 'arrowIn', 16, 2.4)} ${Math.abs(diff)} % ${diff > 0 ? 'más' : 'menos'} que el mes anterior</div>`}
      <p class="w-sub">en ${st.list.filter(t => t.type === 'expense').length} gastos</p>` },
    tc && { bg: 'w3', html: `<div class="w-kicker">Donde más gastaste</div>
      <div class="w-cat" style="--c:${tc.color}">${icon(tc.icon, 64, 1.6)}</div>
      <h1 class="w-big">${tc.name}</h1><div class="w-num sm" data-count="${st.topCat[1]}">${fmtBig(st.topCat[1])}</div>
      <p class="w-sub">El ${Math.round(st.topCat[1] / s.exp * 100)} % de todo lo que gastaste</p>` },
    st.topDay && { bg: 'w4', html: `<div class="w-kicker">Tu día más caro</div>
      <div class="w-date"><b>${Number(st.topDay[0].slice(8, 10))}</b><span>${esc(name.slice(0, 3))}</span></div>
      <h1 class="w-big">${longDate(st.topDay[0])}</h1><div class="w-num sm" data-count="${st.topDay[1]}">${fmtBig(st.topDay[1])}</div>` },
    st.biggest && { bg: 'w5', html: `<div class="w-kicker">Tu mayor gasto</div>
      <div class="w-cat" style="--c:${catOf(st.biggest).color}">${icon(catOf(st.biggest).icon, 64, 1.6)}</div>
      <h1 class="w-big">${esc(st.biggest.note || catOf(st.biggest).name)}</h1><div class="w-num sm" data-count="${st.biggest.amount}">${fmtBig(st.biggest.amount)}</div>` },
    { bg: 'w6', html: `<div class="w-kicker">Días sin gastar nada</div><div class="w-num" data-int="${st.zero}">${st.zero}</div>
      <p class="w-sub">${st.zero >= 10 ? '¡Eres una máquina del ahorro!' : st.zero >= 4 ? 'Nada mal. ¿Te animas a superarlo el mes que viene?' : 'Reto para el mes que viene: más días a cero.'}</p>
      ${st.topNote && st.topNote[1] > 1 ? `<div class="w-pill">${icon('repeat', 16, 2.2)} Lo que más repetiste: ${esc(st.topNote[0])} (${st.topNote[1]} veces)</div>` : ''}` },
    { bg: 'w7', html: `<div class="w-kicker">Tu balance</div>
      <div class="w-num ${s.net < 0 ? 'neg' : ''}" data-count="${s.net}">${fmtBig(s.net)}</div>
      <div class="w-split"><div><small>Ingresos</small><b class="good">${fmt(s.inc)}</b></div><div><small>Gastos</small><b>${fmt(s.exp)}</b></div></div>
      <p class="w-sub">${saving === null ? '' : saving >= 20 ? `Ahorraste el ${saving} % de lo que ganaste. ¡Espectacular!` : saving >= 0 ? `Ahorraste el ${saving} % de lo que ganaste.` : 'Este mes gastaste más de lo que entró. ¡A por el siguiente!'}</p>`, party: s.net > 0 },
    { bg: 'w8', final: true, html: `<div class="w-kicker">Así fue tu ${esc(name)}</div>
      <div class="w-grid">
        <div><small>Gastado</small><b>${fmt(s.exp)}</b></div>
        <div><small>Ingresado</small><b class="good">${fmt(s.inc)}</b></div>
        <div><small>Categoría top</small><b>${tc ? tc.name : '—'}</b></div>
        <div><small>Días a cero</small><b>${st.zero}</b></div>
      </div>
      <button class="btn primary w-share">${icon('upload', 18)} Compartir</button>
      <button class="btn ghost w-close">Cerrar</button>` },
  ].filter(Boolean);

  const el = document.createElement('div');
  el.className = 'wrapped';
  el.innerHTML = `
    <div class="w-bars">${slides.map(() => '<i><b></b></i>').join('')}</div>
    <button class="w-x" aria-label="Cerrar">${icon('x', 22)}</button>
    ${slides.map((sl, i) => `<section class="w-slide ${sl.bg}" data-i="${i}"><div class="w-blob"></div><div class="w-blob b2"></div><div class="w-content">${sl.html}</div></section>`).join('')}`;
  document.body.appendChild(el);
  document.documentElement.classList.add('locked-scroll');

  let i = -1, timer, startAt, paused = false, left = DUR;
  const bars = [...el.querySelectorAll('.w-bars b')], secs = [...el.querySelectorAll('.w-slide')];

  function countIn(sec) {
    sec.querySelectorAll('[data-count],[data-int]').forEach(n => {
      const to = Number(n.dataset.count ?? n.dataset.int), isInt = 'int' in n.dataset, t0 = performance.now();
      const f = now => {
        const t = Math.min(1, (now - t0) / 1200), e = 1 - Math.pow(1 - t, 4), v = Math.round(to * e);
        n.innerHTML = isInt ? v : fmtBig(v);
        if (t < 1) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
  }
  function show(n) {
    if (n < 0) n = 0;
    if (n >= slides.length) return;
    i = n;
    secs.forEach((s, k) => s.classList.toggle('on', k === i));
    bars.forEach((b, k) => { b.style.transition = 'none'; b.style.width = k < i ? '100%' : '0%'; });
    countIn(secs[i]);
    if (slides[i].party) setTimeout(confetti, 500);
    clearTimeout(timer);
    if (slides[i].final) { bars[i].style.width = '100%'; return; }
    left = DUR; run();
  }
  function run() {
    const b = bars[i]; startAt = performance.now();
    requestAnimationFrame(() => { b.style.transition = `width ${left}ms linear`; b.style.width = '100%'; });
    timer = setTimeout(() => show(i + 1), left);
  }
  function pause() {
    if (paused || slides[i].final) return; paused = true;
    clearTimeout(timer); left -= performance.now() - startAt;
    const b = bars[i], w = getComputedStyle(b).width; b.style.transition = 'none'; b.style.width = w;
  }
  function resume() { if (!paused) return; paused = false; run(); }
  function closeW() {
    clearTimeout(timer); el.classList.add('out');
    document.documentElement.classList.remove('locked-scroll');
    setTimeout(() => el.remove(), 350);
  }

  let downAt = 0, downX = 0;
  el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; downAt = Date.now(); downX = e.clientX; setTimeout(() => { if (downAt) pause(); }, 200); });
  el.addEventListener('pointerup', e => {
    if (e.target.closest('button') || !downAt) return;
    const held = Date.now() - downAt; downAt = 0;
    if (held > 220) { resume(); return; }
    paused = false;
    downX < innerWidth * 0.3 ? show(i - 1) : show(i + 1);
  });
  el.querySelector('.w-x').addEventListener('click', closeW);
  el.querySelector('.w-close').addEventListener('click', closeW);
  el.querySelector('.w-share').addEventListener('click', () => shareText(
    `Mi ${name} en números:\n· Gastado: ${fmt(s.exp)}\n· Ingresado: ${fmt(s.inc)}\n· Balance: ${fmt(s.net)}\n` +
    (tc ? `· Donde más gasté: ${tc.name}\n` : '') + `· Días sin gastar: ${st.zero}`));

  requestAnimationFrame(() => show(0));
}

// Tarjeta "Tu resumen de noviembre está listo" (primeros días del mes)
export function wrappedBanner() {
  const n = new Date();
  if (n.getDate() > 10) return '';
  const p = ym(n.getFullYear(), n.getMonth() - 1);
  if (store.state.seenWrapped === `${p.y}-${p.m}` || !monthTxOf(p.y, p.m).length) return '';
  return `<button class="wrapped-banner" data-wrapped="${p.y}-${p.m}">
    <span class="wb-ic">${icon('sparkles', 22)}</span>
    <span class="grow"><b>Tu resumen de ${monthOnly(p.y, p.m)} está listo</b><small>Descubre cómo te fue el mes</small></span>
    ${icon('chevR', 18)}</button>`;
}

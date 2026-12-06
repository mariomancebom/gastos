// Calendario de gastos: cada día se ilumina más cuanto más gastaste.
import { icon } from './icons.js';
import { fmt, isoDate, daysIn, longDate, catOf, esc, today } from './store.js';

export function heatmapCard(list, y, m, selected) {
  const n = daysIn(y, m), first = (new Date(y, m, 1).getDay() + 6) % 7;
  const per = new Array(n + 1).fill(0);
  list.forEach(t => { if (t.type === 'expense') per[Number(t.date.slice(8, 10))] += t.amount; });
  const max = Math.max(1, ...per);
  const t = today(), isCur = t.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`);
  const lastDay = isCur ? Number(t.slice(8, 10)) : n;

  let cells = '<span class="hm-pad"></span>'.repeat(first);
  for (let d = 1; d <= n; d++) {
    const iso = isoDate(new Date(y, m, d)), v = per[d], a = v / max, future = isCur && d > lastDay;
    cells += `<button class="hm-cell${iso === t ? ' today' : ''}${iso === selected ? ' sel' : ''}${future ? ' future' : ''}${a > 0.6 ? ' hot' : ''}"
      data-day="${iso}" style="--a:${v ? (0.18 + 0.82 * a).toFixed(2) : 0}"${future ? ' disabled' : ''}><span>${d}</span></button>`;
  }
  const spentDays = per.slice(1, lastDay + 1).filter(v => v > 0);
  const top = per.indexOf(Math.max(...per.slice(1)));
  const zero = lastDay - spentDays.length;

  return `<section class="glass card">
    <div class="card-h"><h2>Calendario de gastos</h2><div class="keys"><span>Menos</span><span class="hm-scale"><i></i><i></i><i></i><i></i></span><span>Más</span></div></div>
    <div class="hm-week">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
    <div class="hm-grid">${cells}</div>
    <div class="tiles hm-stats">
      <div class="tile"><small>Día más caro</small><b>${per[top] ? `${top} · ${fmt(per[top])}` : '—'}</b></div>
      <div class="tile"><small>Días sin gastar</small><b class="good">${zero}</b></div>
    </div>
    <div id="dayDetail">${selected ? dayDetail(list, selected) : '<p class="hint" style="margin:10px 0 0">Toca un día para ver lo que gastaste</p>'}</div>
  </section>`;
}

export function dayDetail(list, iso) {
  const items = list.filter(t => t.date === iso);
  const exp = items.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  return `<div class="day-detail">
    <div class="day-h"><span>${longDate(iso)}</span><span>${exp ? '−' + fmt(exp) : 'Sin gastos'}</span></div>
    ${items.length ? items.map(t => {
      const c = catOf(t), inc = t.type === 'income';
      return `<button class="tx" data-id="${t.id}"><span class="tx-ic" style="--c:${c.color}">${icon(c.icon, 18)}</span>
        <span class="tx-main"><b>${esc(t.note || c.name)}</b><small>${c.name}</small></span>
        <span class="tx-amt ${inc ? 'in' : ''}">${inc ? '+' : '−'}${fmt(t.amount)}</span></button>`;
    }).join('') : '<p class="hint" style="margin:6px 0">Este día no apuntaste nada. ¡Bien hecho!</p>'}
  </div>`;
}

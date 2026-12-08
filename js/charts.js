// Gráficas: anillo 3D (canvas), barras 3D (SVG) y gráfica de área (SVG).

export function shade(hex, amt) {
  const n = parseInt(hex.replace('#', ''), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return `rgb(${r},${g},${b})`;
}

// ---------------------------------------------------------------------------
// Anillo 3D: se gira deslizando el dedo y se toca una parte para destacarla.
// ---------------------------------------------------------------------------
export class Donut3D {
  constructor(canvas, onSelect) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.onSelect = onSelect;
    this.slices = []; this.segs = []; this.sel = -1; this.selAnim = [];
    this.rot = -Math.PI / 2; this.targetRot = this.rot; this.prog = 1; this.t0 = 0;
    this.resize(); this._bind();
    this.ro = new ResizeObserver(() => { this.resize(); this.draw(); });
    this.ro.observe(canvas);
  }
  destroy() { this.dead = true; this.ro.disconnect(); cancelAnimationFrame(this.raf); }
  resize() {
    const r = this.cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    this.W = r.width; this.H = r.height;
    this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  geom() {
    const tilt = 0.55;
    const R = Math.max(10, Math.min(this.W / 2 - 18, (this.H - 30) / (2 * tilt + 0.3)));
    const depth = R * 0.26, r = R * 0.55;
    return { cx: this.W / 2, cy: (this.H - depth) / 2 - 4, R, r, depth, tilt };
  }
  setData(slices) {
    this.slices = slices; this.sel = -1; this.selAnim = slices.map(() => 0);
    this.prog = 0; this.t0 = performance.now();
    this.rot = -Math.PI / 2 - 1.2; this.targetRot = -Math.PI / 2;
    this.onSelect && this.onSelect(-1);
    this._loop();
  }
  select(i) { this.sel = i; this.onSelect && this.onSelect(i); this._loop(); }
  _loop() {
    cancelAnimationFrame(this.raf);
    const step = now => {
      if (this.dead) return;
      let busy = false;
      if (this.prog < 1) {
        const t = Math.min(1, (now - this.t0) / 1100);
        this.prog = 1 - Math.pow(1 - t, 3); busy = true;
      }
      const dr = this.targetRot - this.rot;
      if (!this.dragging && Math.abs(dr) > 0.0005) { this.rot += dr * 0.1; busy = true; }
      this.selAnim = this.selAnim.map((v, i) => {
        const tg = i === this.sel ? 1 : 0, nv = v + (tg - v) * 0.18;
        if (Math.abs(tg - nv) < 0.003) return tg;
        busy = true; return nv;
      });
      this.draw();
      if (busy) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  _bind() {
    const cv = this.cv; let sx = 0, sr = 0, down = false, moved = false;
    cv.addEventListener('pointerdown', e => { down = true; moved = false; sx = e.clientX; sr = this.rot; });
    cv.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 6) { moved = true; this.dragging = true; this.rot = sr + dx * 0.012; this.targetRot = this.rot; this.draw(); }
    });
    cv.addEventListener('pointerup', e => {
      if (!down) return; down = false; this.dragging = false;
      if (!moved) {
        const b = cv.getBoundingClientRect();
        const i = this.hit(e.clientX - b.left, e.clientY - b.top);
        this.select(i === this.sel ? -1 : i);
      }
    });
    cv.addEventListener('pointercancel', () => { down = false; this.dragging = false; });
  }
  hit(x, y) {
    const { cx, cy, R, r, tilt } = this.geom();
    for (const s of [...this.segs].reverse()) {
      const dx = x - cx - s.ox, dy = (y - cy - s.oy) / tilt, d = Math.hypot(dx, dy);
      if (d < r * 0.9 || d > R * 1.05) continue;
      let t = Math.atan2(dy, dx);
      while (t < s.a0) t += 2 * Math.PI;
      while (t > s.a0 + 2 * Math.PI) t -= 2 * Math.PI;
      if (t <= s.a1) return s.i;
    }
    return -1;
  }
  draw() {
    const ctx = this.ctx, { cx, cy, R, r, depth, tilt } = this.geom();
    ctx.clearRect(0, 0, this.W, this.H);

    // Sombra en el suelo
    const sy = cy + depth + R * tilt * 0.15;
    const sg = ctx.createRadialGradient(cx, sy, R * 0.3, cx, sy, R * 1.15);
    sg.addColorStop(0, 'rgba(0,0,0,0.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(cx, sy); ctx.scale(1, tilt); ctx.translate(-cx, -sy);
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, sy, R * 1.15, 0, 2 * Math.PI); ctx.fill(); ctx.restore();

    const P = (a, rad, o, dy = 0) => [cx + o.ox + Math.cos(a) * rad, cy + o.oy + Math.sin(a) * rad * tilt + dy];
    const trace = (a0, a1, rad, o, dy, first) => {
      const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.04));
      for (let k = 0; k <= n; k++) {
        const [x, y] = P(a0 + (a1 - a0) * k / n, rad, o, dy);
        k === 0 && first ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
    };
    const band = (a0, a1, rad, o, fill) => {
      ctx.beginPath(); trace(a0, a1, rad, o, 0, true); trace(a1, a0, rad, o, depth, false);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    const clip = (a0, a1, lo, hi) => {
      const out = [];
      for (let k = -2; k <= 2; k++) {
        const s = Math.max(a0, lo + k * 2 * Math.PI), e = Math.min(a1, hi + k * 2 * Math.PI);
        if (e > s) out.push([s, e]);
      }
      return out;
    };
    const wall = (c, dark) => {
      const g = ctx.createLinearGradient(cx - R, 0, cx + R, 0);
      g.addColorStop(0, shade(c, -0.2 - dark)); g.addColorStop(0.5, shade(c, -0.38 - dark)); g.addColorStop(1, shade(c, -0.62 - dark));
      return g;
    };

    // Sin datos: anillo gris de muestra
    const slices = this.slices.length ? this.slices : [{ value: 1, color: '#2a2a33' }];
    const total = slices.reduce((s, x) => s + x.value, 0);
    const span = 2 * Math.PI * (this.slices.length ? this.prog : 1);
    const gap = slices.length > 1 ? 0.016 : 0;
    let a = this.rot; const segs = [];
    slices.forEach((s, i) => {
      const sw = s.value / total * span, a0 = a + gap, a1 = a + sw - gap; a += sw;
      if (a1 <= a0) return;
      const mid = (a0 + a1) / 2, k = this.selAnim[i] || 0, ex = R * 0.1 * k;
      segs.push({ i, a0, a1, color: s.color, ox: Math.cos(mid) * ex, oy: Math.sin(mid) * ex * tilt - depth * 0.35 * k });
    });
    this.segs = this.slices.length ? segs : [];

    const layer = list => {
      list.forEach(s => clip(s.a0, s.a1, Math.PI, 2 * Math.PI).forEach(([x0, x1]) => band(x0, x1, r, s, wall(s.color, 0.12))));
      list.forEach(s => clip(s.a0, s.a1, 0, Math.PI).forEach(([x0, x1]) => band(x0, x1, R, s, wall(s.color, 0))));
      // Caras de corte entre partes
      list.forEach(s => {
        [[s.a0, Math.cos(s.a0) < 0], [s.a1, Math.cos(s.a1) > 0]].forEach(([ang, vis]) => {
          if (!vis || gap === 0) return;
          const p1 = P(ang, r, s), p2 = P(ang, R, s);
          ctx.beginPath(); ctx.moveTo(...p1); ctx.lineTo(...p2); ctx.lineTo(p2[0], p2[1] + depth); ctx.lineTo(p1[0], p1[1] + depth);
          ctx.closePath(); ctx.fillStyle = shade(s.color, -0.5); ctx.fill();
        });
      });
      // Cara superior
      list.forEach(s => {
        ctx.beginPath(); trace(s.a0, s.a1, R, s, 0, true); trace(s.a1, s.a0, r, s, 0, false); ctx.closePath();
        const g = ctx.createLinearGradient(cx - R, cy - R * tilt, cx + R * 0.6, cy + R * tilt);
        g.addColorStop(0, shade(s.color, 0.45)); g.addColorStop(0.5, s.color); g.addColorStop(1, shade(s.color, -0.12));
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.stroke();
      });
    };
    const selSeg = segs.filter(s => s.i === this.sel && this.slices.length);
    layer(segs.filter(s => !selSeg.includes(s)));
    if (selSeg.length) {
      // Resplandor de la parte elegida
      ctx.save(); ctx.shadowColor = selSeg[0].color; ctx.shadowBlur = 30; layer(selSeg); ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// Barras 3D: ingresos y gastos de varios meses.
// ---------------------------------------------------------------------------
let uid = 0;
export function bars3d(data, { highlight = -1 } = {}) {
  const id = 'b' + (++uid);
  const W = 340, H = 200, top = 22, bottom = 28, left = 6;
  const ch = H - top - bottom;
  const max = Math.max(1, ...data.flatMap(d => [d.inc, d.exp]));
  const gw = (W - left * 2) / data.length, bw = 14, dx = 7, dy = -5;
  const grad = (k, a, b) => `
    <linearGradient id="${id}${k}F" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <linearGradient id="${id}${k}S" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(a, -0.45)}"/><stop offset="1" stop-color="${shade(b, -0.6)}"/></linearGradient>`;
  const bar = (x, v, k, delay) => {
    const h = Math.max(2, v / max * ch), y = top + ch - h;
    const topC = k === 'i' ? '#b6ffe4' : '#d4c8ff';
    return `<g class="bar3d" style="animation-delay:${delay}ms">
      <rect x="${x}" y="${y}" width="${bw}" height="${h}" fill="url(#${id}${k}F)"/>
      <path d="M${x + bw} ${y} l${dx} ${dy} v${h} l${-dx} ${-dy} z" fill="url(#${id}${k}S)"/>
      <path d="M${x} ${y} l${dx} ${dy} h${bw} l${-dx} ${-dy} z" fill="${topC}"/>
    </g>`;
  };
  let grid = '';
  [0.25, 0.5, 0.75, 1].forEach(f => {
    const y = top + ch - ch * f;
    grid += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.06)" stroke-dasharray="3 5"/>`;
  });
  const bars = data.map((d, i) => {
    const gx = left + i * gw + gw / 2;
    const on = i === highlight;
    return bar(gx - bw - 4, d.inc, 'i', i * 70) + bar(gx + 1, d.exp, 'e', i * 70 + 35) +
      `<text x="${gx + 3}" y="${H - 8}" text-anchor="middle" class="ax${on ? ' on' : ''}">${d.label}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
    <defs>${grad('i', '#5ff5c0', '#0f9e72')}${grad('e', '#9d84ff', '#5a3ce6')}</defs>
    ${grid}<line x1="0" x2="${W}" y1="${top + ch}" y2="${top + ch}" stroke="rgba(255,255,255,.12)"/>${bars}
  </svg>`;
}

// ---------------------------------------------------------------------------
// Gráfica de área con línea brillante.
// series: [{ values:[...], color, fill, dashed }]
// ---------------------------------------------------------------------------
function smooth(pts) {
  if (!pts.length) return '';
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1.map(n => n.toFixed(1))} ${c2.map(n => n.toFixed(1))} ${p2.map(n => n.toFixed(1))}`;
  }
  return d;
}

// fit: ajusta la escala a los datos en vez de empezar en 0 (para ver bien variaciones de un total grande)
export function areaChart({ series, w = 340, h = 160, len, pad = 8, axis = null, dot = true, fit = false }) {
  const id = 'a' + (++uid);
  const n = len || Math.max(...series.map(s => s.values.length));
  const all = series.flatMap(s => s.values);
  let max = Math.max(1, ...all), min = Math.min(0, ...all);
  if (fit) {
    const lo = Math.min(...all), hi = Math.max(...all), m = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 1;
    min = lo - m; max = hi + m;
  }
  const bottomPad = axis ? 22 : pad;
  const x = i => pad + (n <= 1 ? 0 : i / (n - 1)) * (w - pad * 2);
  const y = v => pad + (1 - (v - min) / (max - min || 1)) * (h - pad - bottomPad);
  let defs = `<filter id="${id}glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  let body = '';
  if (min < 0) body += `<line x1="${pad}" x2="${w - pad}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.15)" stroke-dasharray="3 4"/>`;
  series.forEach((s, si) => {
    if (!s.values.length) return;
    const pts = s.values.map((v, i) => [x(i), y(v)]);
    const line = smooth(pts);
    if (s.fill) {
      defs += `<linearGradient id="${id}f${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".45"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`;
      const base = h - bottomPad;
      body += `<path class="fade" d="${line} L${pts[pts.length - 1][0].toFixed(1)},${base} L${pts[0][0].toFixed(1)},${base} Z" fill="url(#${id}f${si})"/>`;
    }
    body += `<path class="draw" pathLength="1" d="${line}" fill="none" stroke="${s.color}" stroke-width="${s.dashed ? 1.6 : 2.6}"
      stroke-linecap="round" ${s.dashed ? 'opacity=".5"' : `filter="url(#${id}glow)"`}/>`;
    if (dot && !s.dashed) {
      const [lx, ly] = pts[pts.length - 1];
      body += `<circle class="pulse" cx="${lx}" cy="${ly}" r="9" fill="${s.color}" opacity=".25"/><circle cx="${lx}" cy="${ly}" r="4" fill="#fff" stroke="${s.color}" stroke-width="2"/>`;
    }
  });
  if (axis) axis.forEach(([i, label]) => { body += `<text x="${x(i)}" y="${h - 6}" text-anchor="middle" class="ax">${label}</text>`; });
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs>${body}</svg>`;
}

// ---------------------------------------------------------------------------
// Anillo de progreso con brillo (huchas). Se ve en 3D con el estilo .ring3d
// ---------------------------------------------------------------------------
export function ring(pct, { size = 120, stroke = 12, colors = ['#7c5cff', '#22d3ee'], label = '' } = {}) {
  const id = 'r' + (++uid), r = (size - stroke) / 2 - 4, c = size / 2;
  const p = Math.max(0, Math.min(100, pct));
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient>
      <filter id="${id}f" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${stroke / 3}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${stroke}"/>
    <circle cx="${c}" cy="${c}" r="${r - stroke / 2 - 1}" fill="none" stroke="rgba(255,255,255,.05)" stroke-width="1"/>
    ${p > 0 ? `<circle class="ring-arc" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="url(#${id}g)" stroke-width="${stroke}" stroke-linecap="round"
      pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - p}" style="--off:${100 - p}" transform="rotate(-90 ${c} ${c})" filter="url(#${id}f)"/>` : ''}
    ${label ? `<text x="${c}" y="${c}" text-anchor="middle" dominant-baseline="central" class="ring-label" font-size="${size / 5}">${label}</text>` : ''}
  </svg>`;
}
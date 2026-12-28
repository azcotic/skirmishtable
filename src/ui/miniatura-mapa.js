/**
 * Miniatura de un mapa para elegirlo, con la mesa de pie como en el teléfono (tú abajo o a la izquierda). Si el navegador ya
 * tiene la foto cenital de ese mapa (view3d/foto-cenital.js) usa esa; si no, un plano hecho con los trazados de sus piezas.
 */
import { fineCodes, tableroAPieza } from '../engine/grid.js';
import { FINE_PIECES } from '../data/fine-pieces.js';
import { VOLKUS_PIECES } from '../data/volkus-pieces.js';
import { leerMini } from '../view3d/foto-cenital.js';

const PASO = 0.2, listas = new Map();
// colores por clase del trazado: 1 muro, 2 pesado, 3 ligero, 4 escalón, 5 piso superior
const COLOR = { 1: [214, 178, 116], 2: [128, 112, 86], 3: [104, 124, 96], 4: [92, 84, 70], 5: [70, 98, 138] }, CLASE = { wall: 1, heavy: 2, light: 3, step: 4 }, ORDEN = { 0: 0, 4: 1, 5: 2, 3: 3, 2: 4, 1: 5 };
function claseEn(m, x, y) {
  let mejor = 0;
  for (const p of m.place || []) {
    if (Math.abs(p.x - x) > 9 || Math.abs(p.y - y) > 9) continue;
    const f = FINE_PIECES[p.k], tpl = VOLKUS_PIECES.templates[p.k], [u, v] = tableroAPieza(p, x, y);
    let c = 0;
    if (f) {
      const ix = Math.floor((u - f[1]) / 0.1), iz = Math.floor((v - f[2]) / 0.1);
      if (ix >= 0 && iz >= 0 && ix < f[3] && iz < f[4]) c = fineCodes(p.k)[iz * f[3] + ix] >> 4;
    } else if (tpl && Math.abs(u / p.s - tpl[2]) <= tpl[0] / 2 && Math.abs(v / p.s - tpl[3]) <= tpl[1] / 2) c = CLASE[tpl[4]] || 0;
    if (ORDEN[c] > ORDEN[mejor]) mejor = c;
  }
  return mejor;
}
function plano(m) {
  const W = m.w, nx = Math.round(m.h / PASO), ny = Math.round(W / PASO), c = document.createElement('canvas');
  c.width = nx; c.height = ny;
  const g = c.getContext('2d'), im = g.createImageData(nx, ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {   // de pie: a la derecha crece y; hacia abajo decrece x
    const col = COLOR[claseEn(m, W - (j + 0.5) * PASO, (i + 0.5) * PASO)] || [44, 42, 38], n = (j * nx + i) * 4;
    im.data[n] = col[0]; im.data[n + 1] = col[1]; im.data[n + 2] = col[2]; im.data[n + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c.toDataURL();
}
export function miniaturaDe(k, m) {
  if (!listas.has(k)) {
    listas.set(k, { url: m.place ? plano(m) : '' });
    if (m.models3d) leerMini(m).then(b => {
      if (!b) return;
      const d = listas.get(k); d.url = URL.createObjectURL(b);
      document.querySelectorAll(`img[data-mini="${k}"]`).forEach(i => { i.src = d.url; });
    }).catch(() => {});
  }
  const W = m.w, H = m.h, d = m.dropDepth || 6, u = listas.get(k).url;
  const zonas = m.dropEdge === 'long'
    ? `<rect width="${d}" height="${W}" class="a"/><rect x="${H - d}" width="${d}" height="${W}" class="e"/>`
    : `<rect y="${W - d}" width="${H}" height="${d}" class="a"/><rect width="${H}" height="${d}" class="e"/>`;
  const objs = (m.objectives || []).map(o => `<circle cx="${o.y}" cy="${W - o.x}" r="1.1"/>`).join('');
  return `<span class="mp-mini">${u ? `<img data-mini="${k}" src="${u}" alt="" draggable="false">` : ''}<svg viewBox="0 0 ${H} ${W}" aria-hidden="true">${zonas}${objs}</svg></span>`;
}

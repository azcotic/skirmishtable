/**
 * Miniatura de un mapa para elegirlo, con la mesa de pie como en el teléfono (tú abajo o a la izquierda). Si el navegador ya
 * tiene la foto cenital de ese mapa (view3d/foto-cenital.js) usa esa; si no, un plano hecho con los trazados de sus piezas.
 */
import { fineCodes, tableroAPieza } from '../engine/grid.js';
import { FINE_PIECES } from '../data/fine-pieces.js';
import { VOLKUS_PIECES } from '../data/volkus-pieces.js';
import { leerMini } from '../view3d/foto-cenital.js';

const PASO = 0.2, listas = new Map(), SUELO = [44, 42, 38];
// colores por clase del trazado: 1 muro, 2 pesado, 3 ligero, 4 escalón, 5 piso superior
const COLOR = { 1: [214, 178, 116], 2: [128, 112, 86], 3: [104, 124, 96], 4: [92, 84, 70], 5: [70, 98, 138] }, CLASE = { wall: 1, heavy: 2, light: 3, step: 4 }, ORDEN = { 0: 0, 4: 1, 5: 2, 3: 3, 2: 4, 1: 5 };
const RADIO = 9;   // pulgadas alrededor del centro de una pieza que puede ocupar su trazado
// La clase de cada punto del plano, pieza a pieza: solo se miran los puntos que la rodean. (Mirar todas las piezas en cada punto
// bloqueaba el teléfono unos 3 s al abrir la pantalla del mapa.) El paso al marco de la pieza es lineal: basta sumar al avanzar.
function clases(m, nx, ny) {
  const W = m.w, res = new Uint8Array(nx * ny);
  for (const p of m.place || []) {
    const f = FINE_PIECES[p.k], tpl = VOLKUS_PIECES.templates[p.k];
    if (!f && !tpl) continue;
    const codigos = f && fineCodes(p.k), fija = f ? 0 : CLASE[tpl[4]] || 0;
    const [u0, v0] = tableroAPieza(p, 0, 0), [uy, vy] = tableroAPieza(p, 0, 1), du = uy - u0, dv = vy - v0;
    const i0 = Math.max(0, Math.floor((p.y - RADIO) / PASO)), i1 = Math.min(nx, Math.ceil((p.y + RADIO) / PASO));
    const j0 = Math.max(0, Math.floor((W - p.x - RADIO) / PASO)), j1 = Math.min(ny, Math.ceil((W - p.x + RADIO) / PASO));
    for (let j = j0; j < j1; j++) {   // de pie: a la derecha crece y; hacia abajo decrece x
      const [uj, vj] = tableroAPieza(p, W - (j + 0.5) * PASO, 0);
      for (let i = i0; i < i1; i++) {
        const y = (i + 0.5) * PASO, u = uj + du * y, v = vj + dv * y;
        let c = 0;
        if (f) {
          const ix = Math.floor((u - f[1]) / 0.1), iz = Math.floor((v - f[2]) / 0.1);
          if (ix >= 0 && iz >= 0 && ix < f[3] && iz < f[4]) c = codigos[iz * f[3] + ix] >> 4;
        } else if (Math.abs(u / p.s - tpl[2]) <= tpl[0] / 2 && Math.abs(v / p.s - tpl[3]) <= tpl[1] / 2) c = fija;
        const n = j * nx + i;
        if (ORDEN[c] > ORDEN[res[n]]) res[n] = c;
      }
    }
  }
  return res;
}
function plano(m) {
  const nx = Math.round(m.h / PASO), ny = Math.round(m.w / PASO), c = document.createElement('canvas');
  c.width = nx; c.height = ny;
  const g = c.getContext('2d'), im = g.createImageData(nx, ny), cl = clases(m, nx, ny);
  for (let k = 0; k < cl.length; k++) {
    const col = COLOR[cl[k]] || SUELO, n = k * 4;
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

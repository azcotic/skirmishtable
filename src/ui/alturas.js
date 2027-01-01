/**
 * Las alturas en el mapa 2D: el borde y la placa de cada piso superior (grid LEVELS), la placa de los agentes que están arriba o
 * debajo de un piso, y los letreros del recorrido (cuánto cuesta subir, bajar o cruzar). Todo letrero va en una placa que se
 * endereza entera con el mapa girado (texto y fondo juntos): antes solo giraba el texto y el fondo quedaba como una raya blanca.
 */
import { GRES, LEVELS, floorAt } from '../engine/grid.js';
import { BH, BW } from '../engine/world.js';
import { px } from '../engine/geometry.js';
import { el, lienzo } from './dom.js';
import { pulg } from '../i18n/es.js';

const PLACA = {
  piso:   { fondo: "#0d2638", borde: "#8fd0ff", texto: "#d9f0ff" },
  subir:  { fondo: "#3a2406", borde: "#f0b44a", texto: "#ffe6ae" },
  bajar:  { fondo: "#0d2638", borde: "#8fd0ff", texto: "#d9f0ff" },
  puerta: { fondo: "#3a2406", borde: "#e0a43a", texto: "#ffe6ae" },
  mover:  { fondo: "#10261a", borde: "#7fe0a0", texto: "#e2ffe9" },
  no:     { fondo: "#3a120c", borde: "#ff8a70", texto: "#ffd9d0" },
  // las señales de la campaña (src/pve): por hacer, peligro o meta, ya tuyo, sin nada
  hacer:  { fondo: "#ffd15c", borde: "#1a1004", texto: "#1a1004" },
  meta:   { fondo: "#a81e10", borde: "#ffd0c0", texto: "#ffffff" },
  tuyo:   { fondo: "#12672f", borde: "#a8ffc2", texto: "#ffffff" },
  nada:   { fondo: "#3a4444", borde: "#8b9898", texto: "#d5dede" },
  altura: { fondo: "#15130f", borde: "#8d7a52", texto: "#e9dfc6" },
};
// de pie el mapa se ve a poco más de la mitad de su tamaño: las letras van más grandes para leerse igual
const cuerpo = () => (lienzo.girarTextos ? 19 : innerHeight < 520 ? 22 : 14);   // y con el teléfono acostado, aún más pequeño

// Una placa con texto centrada a (dx, dy) del punto (x, y) del mapa, medidos en la pantalla (dx a la derecha, dy hacia abajo).
// evita: lista de cajas ya ocupadas; si choca con una, la placa baja hasta quedar libre.
export function placa(g, x, y, texto, tipo = "altura", { dx = 0, dy = 0, escala = 1, evita = null, attrs = {} } = {}) {
  const c = PLACA[tipo], f = cuerpo() * escala, w = texto.length * f * 0.56 + f * 0.9, h = f * 1.45;
  // la posición en la pantalla, para no salirse del mapa
  const v = lienzo.girarTextos, W = v ? px(BH) : px(BW), H = v ? px(BW) : px(BH), sx = v ? y : x, sy = v ? px(BW) - x : y;
  if (dx && sx + dx + w / 2 > W - 3) dx = -dx;
  const cx = Math.min(W - w / 2 - 3, Math.max(w / 2 + 3, sx + dx));
  let cy = Math.min(H - h / 2 - 3, Math.max(h / 2 + 3, sy + dy));
  if (evita) {
    for (let i = 0; i < 6 && evita.some(o => Math.abs(o.cx - cx) < (o.w + w) / 2 + 2 && Math.abs(o.cy - cy) < (o.h + h) / 2 + 2); i++) cy += h * 0.6;
    evita.push({ cx, cy, w, h });
  }
  const mx = v ? px(BW) - cy : cx, my = v ? cx : cy;
  const p = el("g", { "pointer-events": "none", transform: `translate(${mx.toFixed(1)} ${my.toFixed(1)})${v ? " rotate(90)" : ""}`, ...attrs }, g);
  el("rect", { x: -w / 2, y: -h / 2, width: w, height: h, rx: 4, fill: c.fondo, "fill-opacity": 0.94, stroke: c.borde, "stroke-width": 1.6 }, p);
  el("text", { x: 0, y: f * 0.35, "text-anchor": "middle", fill: c.texto, "font-family": "'Big Shoulders',sans-serif", "font-size": f, "font-weight": 800, transform: "rotate(0)" }, p).textContent = texto;
  return p;
}

// el contorno de un piso, suavizado: la forma real tiene un escalón por cada celda de 0,1″. Se promedia (radio 0,4″), se recorre
// cada cuadrito de 0,2″ buscando por dónde pasa el borde y se descartan los agujeros pequeños
function contorno(L) {
  const paso = 2, r = 4, w = Math.ceil(L.w / paso) + 5, h = Math.ceil(L.h / paso) + 5, V = new Float32Array(w * h);
  const hay = (i, j) => (i >= 0 && j >= 0 && i < L.w && j < L.h && L.floor[j * L.w + i] ? 1 : 0);
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
    let n = 0; const i = (a - 2) * paso, j = (b - 2) * paso;
    for (let dj = -r; dj < r; dj++) for (let di = -r; di < r; di++) n += hay(i + di, j + dj);
    V[b * w + a] = n / (4 * r * r);
  }
  const U = 0.42, segs = new Map(), X = a => px((L.i0 + (a - 2) * paso) * GRES), Y = b => px((L.j0 + (b - 2) * paso) * GRES);
  const clave = (a, b, v) => `${a},${b},${v}`, punto = {};
  // el cruce del borde en un lado del cuadrito (v: lado vertical)
  const cruce = (a, b, v) => { const p = V[b * w + a], q = V[(v ? (b + 1) * w + a : b * w + a + 1)], t = (U - p) / (q - p), k = clave(a, b, v); punto[k] = v ? [X(a), Y(b + t)] : [X(a + t), Y(b)]; return k; };
  const une = (k1, k2) => { for (const [x, y] of [[k1, k2], [k2, k1]]) { if (!segs.has(x)) segs.set(x, []); segs.get(x).push(y); } };
  for (let b = 0; b < h - 1; b++) for (let a = 0; a < w - 1; a++) {
    const q = [V[b * w + a], V[b * w + a + 1], V[(b + 1) * w + a + 1], V[(b + 1) * w + a]].map(v => v >= U), lados = [];
    if (q[0] !== q[1]) lados.push(cruce(a, b, 0)); if (q[1] !== q[2]) lados.push(cruce(a + 1, b, 1));
    if (q[2] !== q[3]) lados.push(cruce(a, b + 1, 0)); if (q[3] !== q[0]) lados.push(cruce(a, b, 1));
    for (let k = 0; k + 1 < lados.length; k += 2) une(lados[k], lados[k + 1]);
  }
  let d = ""; const visto = new Set();
  for (const ini of segs.keys()) {
    if (visto.has(ini)) continue;
    const lazo = []; let k = ini;
    while (k && !visto.has(k)) { visto.add(k); lazo.push(punto[k]); k = segs.get(k).find(x => !visto.has(x)); }
    const area = Math.abs(lazo.reduce((s, p, n) => { const q = lazo[(n + 1) % lazo.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    if (area < px(1) * px(1)) continue;
    d += "M" + lazo.map(p => p.map(n => n.toFixed(1)).join(" ")).join("L") + "z";
  }
  return d;
}

// la esquina del piso más arriba y a la izquierda en la pantalla, para poner su placa sin tapar el centro
function esquina(L) {
  let mejor = null, punt = Infinity;
  for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) {
    if (L.clear[j * L.w + i] < 0.4) continue;
    const s = lienzo.girarTextos ? j - i : i + j;
    if (s < punt) { punt = s; mejor = [(L.i0 + i + 0.5) * GRES, (L.j0 + j + 0.5) * GRES]; }
  }
  return mejor;
}

// los pisos superiores del mapa (se dibujan con el tablero, debajo de las fichas)
export function dibujarPisos(g) {
  if (!LEVELS.length) return;
  const pat = el("pattern", { id: "alcancearriba", width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, g);
  el("rect", { width: 8, height: 8, fill: "#35c8ff", "fill-opacity": 0.4 }, pat);
  el("line", { x1: 0, y1: 0, x2: 0, y2: 8, stroke: "#c8f3ff", "stroke-width": 3, "stroke-opacity": 0.75 }, pat);
  for (const L of LEVELS) {
    const d = contorno(L);
    el("path", { d, fill: "none", stroke: "#06121c", "stroke-width": 7, "stroke-opacity": 0.6, "stroke-linejoin": "round", "pointer-events": "none" }, g);
    el("path", { d, fill: "none", stroke: "#8fd0ff", "stroke-width": 2.4, "stroke-linejoin": "round", "pointer-events": "none", "data-piso": L.l }, g);
    const e = esquina(L);
    if (e) placa(g, px(e[0]), px(e[1]), `▲ ${pulg(L.z)}`, "piso");
  }
}

// el piso superior que hay encima de un punto de la mesa (o null)
export const pisoSobre = (x, y) => LEVELS.find(L => floorAt(L, x, y)) || null;

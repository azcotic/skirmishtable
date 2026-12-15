/**
 * Emblemas de equipo en pixel art "sucio y oscuro" (src/assets/ui/emb-*.png, 64 x 64). Ilustraciones originales
 * inspiradas en la temática de cada equipo (no son ni calcan sus logos oficiales).
 *
 * Cómo se hacen: cada emblema es una lista de formas (polígonos, círculos, arcos, trazos) con un material; se
 * rasterizan a 64 x 64 con supermuestreo y luego un "sombreador" de pixel art les da volumen y desgaste:
 * bisel por distancia al borde, luz desde arriba a la izquierda, rampa de 5 tonos por material con tramado de
 * Bayer, suciedad, rayones, contorno oscuro y halo para los materiales que brillan.
 * Uso: node scripts/emblemas.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SALIDA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'ui');
const N = 64, SS = 4;

/* ---------- PNG ---------- */
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const trozo = (t, d) => { const T = Buffer.from(t), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(Buffer.concat([T, d]))); return Buffer.concat([l, T, d, c]); };
function png(px, w, h) {
  const f = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(f, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(f, { level: 9 })), trozo('IEND', Buffer.alloc(0))]);
}
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

/* ---------- materiales: rampa de 5 tonos (oscuro -> claro); brilla = emite luz (halo, sin sombra) ---------- */
const M = {
  hierro: ['#08090b', '#16191c', '#262b2f', '#3b4246', '#5e676a'],
  noche: ['#04050b', '#0c1128', '#18224a', '#283a72', '#4d64a0'],
  rojo: ['#3a0503', '#7c0e08', '#c4231a', '#ff5230', '#ffc09a', 1],
  oro: ['#170f04', '#3d2a0e', '#6b4d1b', '#9c7832', '#d4b46c'],
  arcano: ['#03141a', '#09394a', '#137088', '#2cb2cc', '#a8f4ff', 1],
  rosa: ['#1a0418', '#4a0e46', '#8a2a86', '#d062c8', '#ffc0f2', 1],
  hueso: ['#15110a', '#3d3324', '#6c5d45', '#a4926f', '#dacfb0'],
  jade: ['#03120a', '#0c3420', '#1a5e3a', '#358f5e', '#86d0a2'],
  piedra: ['#0b0c09', '#23251e', '#3e4135', '#5f6250', '#8c8c74'],
  oxido: ['#100703', '#341708', '#5f2f12', '#8e4f22', '#bf8346'],
  bilis: ['#0a0e03', '#24300c', '#486014', '#82a028', '#d2ec74', 1],
  sangre: ['#120303', '#360907', '#62120d', '#8f2117', '#b9503a'],
  acero: ['#0a0c0e', '#252a2e', '#4a5157', '#7b848a', '#bcc4c8'],
  madera: ['#0f0803', '#28160a', '#462812', '#684222', '#946a3e'],
  ceramita: ['#050912', '#101d3c', '#1c366c', '#2f5aa0', '#7499d8'],
  pluma: ['#121212', '#363632', '#64645c', '#a2a298', '#e6e6dc'],
  estrella: ['#2a1e04', '#7a5a10', '#d0a030', '#ffe07a', '#fffbe0', 1],
  abismo: ['#020406', '#060c12', '#0c1620', '#16242e', '#22343e'],
  necron: ['#021006', '#063a14', '#0f7a2a', '#3ed860', '#b8ffc8', 1],
};

/* ---------- formas ---------- */
const enPoli = (x, y, p) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d; } return d; };
const poli = (m, p) => ({ m, f: (x, y) => enPoli(x, y, p) });
const espejo = (m, p) => [poli(m, p), poli(m, p.map(([x, y]) => [N - x, y]))];
const circ = (m, cx, cy, r) => ({ m, f: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r });
const elip = (m, cx, cy, rx, ry) => ({ m, f: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 });
const anillo = (m, cx, cy, r1, r2, a0 = -999, a1 = 999) => ({ m, f: (x, y) => { const d = Math.hypot(x - cx, y - cy); if (d < r1 || d > r2) return false; const a = Math.atan2(y - cy, x - cx) * 180 / Math.PI; return a0 <= a1 ? a >= a0 && a <= a1 : a >= a0 || a <= a1; } });
const trazo = (m, x1, y1, x2, y2, w) => ({ m, f: (x, y) => { const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) <= w / 2; } });
const rect = (m, x, y, w, h) => poli(m, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
const quebrada = (m, pts, w) => pts.slice(1).map((p, i) => trazo(m, ...pts[i], ...p, w));

/* ---------- rasterizar: material por píxel (el de la forma de encima en la mayoría de submuestras) ---------- */
function rasterizar(formas) {
  const mat = new Array(N * N).fill(null);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cuenta = new Map();
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = x + (sx + .5) / SS, Y = y + (sy + .5) / SS;
      let m = null;
      for (const s of formas) if (s.f(X, Y)) m = s.m;
      cuenta.set(m, (cuenta.get(m) || 0) + 1);
    }
    let mejor = null, n = 0;
    for (const [m, c] of cuenta) if (c > n) { mejor = m; n = c; }
    mat[y * N + x] = mejor;
  }
  return mat;
}

/* ---------- sombreador ---------- */
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(f => f.map(v => (v + .5) / 16 - .5));
function azar(s) { let a = s >>> 0; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); }
function sombrear(mat, semilla) {
  const r = azar(semilla), px = Buffer.alloc(N * N * 4);
  const en = (x, y) => x >= 0 && y >= 0 && x < N && y < N ? mat[y * N + x] : null;
  // distancia al borde de su región (bisel), hasta 4
  const dist = new Float32Array(N * N).fill(99);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = en(x, y); if (!m) continue;
    let d = 99;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (en(x + dx, y + dy) !== m) d = Math.min(d, Math.hypot(dx, dy));
    dist[y * N + x] = Math.min(d, 4.5);
  }
  const h = (x, y) => en(x, y) ? Math.min(dist[y * N + x], 4) / 4 : 0;
  // suciedad: manchas de baja frecuencia
  const manchas = Array.from({ length: 9 }, () => [r() * N, r() * N, 4 + r() * 9]);
  const sucio = (x, y) => manchas.reduce((a, [cx, cy, rr]) => a + Math.max(0, 1 - Math.hypot(x - cx, y - cy) / rr), 0);
  // rayones claros
  const rayas = Array.from({ length: 7 }, () => { const x = r() * N, y = r() * N, a = r() * Math.PI, l = 3 + r() * 7; return [x, y, x + Math.cos(a) * l, y + Math.sin(a) * l]; });
  const enRaya = (x, y) => rayas.some(([x1, y1, x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < .5; });
  const pon = (x, y, c, a = 255) => { const i = (y * N + x) * 4; [px[i], px[i + 1], px[i + 2]] = hex(c); px[i + 3] = a; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = en(x, y);
    if (!m) continue;
    const rampa = M[m], brilla = rampa[5] === 1, d = dist[y * N + x];
    let t;
    if (brilla) t = 1.6 + Math.min(d, 3) * .7;                       // lo que brilla: más claro hacia dentro
    else {
      const relieve = (h(x - 1, y - 1) - h(x + 1, y + 1)) * 2.2;     // bisel con luz desde arriba a la izquierda
      const global = (1 - (x + y) / (2 * N)) * 1.1 - .35;            // la luz cae desde arriba a la izquierda
      t = 1.5 + relieve + global + (Math.min(d, 3) - 1.5) * .25;
      t -= Math.min(1.2, sucio(x, y) * .8);                          // mugre
      if (enRaya(x, y) && d > 1) t += 1.3;                           // rayón
      t += (r() - .5) * .7;                                          // grano
    }
    t += BAYER[y % 4][x % 4] * 1.1;                                  // tramado
    let k = Math.max(0, Math.min(4, Math.round(t)));
    // contorno: el borde de la figura contra el vacío, el tono más oscuro; contra otro material, un tono menos
    const bordeVacio = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !en(x + dx, y + dy));
    if (bordeVacio && !brilla) k = 0;
    else if (d < 1 && !brilla) k = Math.max(0, k - 1);
    pon(x, y, rampa[k]);
  }
  // contorno exterior negro de 1 px y halo de lo que brilla
  const copia = Buffer.from(px);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (en(x, y)) continue;
    const vecinoFig = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => en(x + dx, y + dy));
    if (vecinoFig) { pon(x, y, '#030303'); continue; }
    let brillo = null, dm = 9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const m = en(x + dx, y + dy); if (m && M[m][5] === 1) { const d = Math.hypot(dx, dy); if (d < dm) { dm = d; brillo = m; } } }
    if (brillo && dm <= 3 && BAYER[y % 4][x % 4] + .5 < 1 - dm / 3.4) pon(x, y, M[brillo][2], 150);
  }
  void copia;
  return px;
}

/* ---------- los emblemas ---------- */
const E = {};
// Garra Némesis: yelmo con púas, ojos rojos y alas de murciélago de hierro azul noche, con relámpagos pálidos
E.gn = [
  ...espejo('noche', [[30, 30], [16, 14], [3, 6], [6, 16], [2, 22], [8, 26], [4, 34], [11, 36], [9, 44], [17, 41], [19, 49], [25, 40], [30, 44]]),
  ...espejo('hierro', [[30, 29], [4, 7], [5, 9], [29, 31]]), ...espejo('hierro', [[29, 33], [3, 23], [4, 25], [28, 35]]), ...espejo('hierro', [[29, 37], [9, 37], [10, 39], [28, 39]]),
  ...espejo('hierro', [[25, 19], [22, 6], [28, 17]]),
  poli('noche', [[23, 17], [41, 17], [45, 30], [42, 46], [32, 54], [22, 46], [19, 30]]),
  poli('hierro', [[26, 40], [38, 40], [36, 50], [32, 52], [28, 50]]),
  rect('acero', 27, 42, 2, 6), rect('acero', 31, 42, 2, 8), rect('acero', 35, 42, 2, 6),
  ...espejo('rojo', [[22, 29], [30, 31], [30, 35], [23, 33]]),
  poli('hierro', [[31, 17], [33, 17], [33, 30], [31, 30]]),
  ...quebrada('arcano', [[12, 12], [16, 17], [13, 19], [18, 25]], 1.2), ...quebrada('arcano', [[52, 12], [48, 17], [51, 19], [46, 25]], 1.2),
];
// Aquelarre Disforme: anillo de oro deslustrado con runas, llama azul disforme con núcleo rosa y un ojo
E.ad = [
  circ('abismo', 32, 32, 28),
  anillo('oro', 32, 32, 25, 30),
  ...Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return rect('abismo', 32 + Math.cos(a) * 27.5 - 1, 32 + Math.sin(a) * 27.5 - 1, 2, 2); }),
  poli('arcano', [[32, 6], [37, 16], [42, 11], [43, 24], [48, 21], [47, 36], [42, 47], [32, 53], [22, 47], [17, 36], [16, 21], [21, 24], [22, 11], [27, 16]]),
  poli('rosa', [[32, 19], [37, 29], [40, 39], [32, 48], [24, 39], [27, 29]]),
  elip('oro', 32, 37, 8, 5), elip('hueso', 32, 37, 6.5, 3.6), circ('rojo', 32, 37, 2.6), rect('abismo', 31.4, 34, 1.2, 6),
];
// Ángeles de la Muerte: alas blancas tras un escudo de ceramita azul abollado, con borde de oro y un galón
E.am = [
  ...espejo('pluma', [[30, 22], [10, 10], [2, 8], [6, 14], [1, 18], [7, 22], [2, 27], [9, 30], [5, 35], [13, 36], [12, 41], [22, 38], [30, 34]]),
  ...espejo('hierro', [[29, 23], [6, 13], [7, 14], [29, 25]]), ...espejo('hierro', [[29, 28], [6, 25], [7, 27], [29, 30]]),
  poli('oro', [[14, 12], [50, 12], [50, 34], [45, 47], [32, 59], [19, 47], [14, 34]]),
  poli('ceramita', [[17, 15], [47, 15], [47, 34], [42.5, 45], [32, 55], [21.5, 45], [17, 34]]),
  poli('pluma', [[20, 40], [32, 25], [44, 40], [40, 44], [32, 34], [24, 44]]),
  circ('hierro', 39, 21, 2.2), circ('hierro', 23, 47, 1.6),
];
// Saurios de Lustria: cielo estrellado, templo escalonado de piedra con escalera de jade y una estrella dorada
E.sl = [
  circ('abismo', 32, 30, 29),
  ...[[12, 14], [50, 12], [8, 30], [56, 28], [20, 6], [44, 22], [16, 24]].map(([x, y]) => circ('estrella', x, y, .9)),
  poli('estrella', [[32, 2], [34.5, 9], [41, 11], [34.5, 13], [32, 20], [29.5, 13], [23, 11], [29.5, 9]]),
  rect('piedra', 5, 52, 54, 9), rect('piedra', 10, 44, 44, 9), rect('piedra', 15, 36, 34, 9), rect('piedra', 20, 29, 24, 8), rect('piedra', 25, 22, 14, 8),
  rect('hierro', 29.5, 24, 5, 6),
  rect('jade', 28, 37, 8, 24), ...[38, 41, 44, 47, 50, 53, 56, 59].map(y => rect('piedra', 28, y, 8, 1)),
  ...quebrada('jade', [[6, 52], [9, 46], [7, 40], [11, 36]], 1.4), ...quebrada('jade', [[58, 52], [55, 47], [57, 42]], 1.4),
];
// Marines de Plaga: campana oxidada y agrietada que gotea bilis, con moscas alrededor
E.mp = [
  circ('oxido', 32, 9, 4), circ('hierro', 32, 9, 1.8),
  poli('oxido', [[22, 14], [42, 14], [44, 24], [45, 36], [49, 44], [15, 44], [19, 36], [20, 24]]),
  rect('oxido', 11, 43, 42, 6), circ('hierro', 32, 51, 4.5),
  ...quebrada('hierro', [[30, 16], [28, 24], [31, 30], [29, 38]], 1.1), ...quebrada('hierro', [[40, 22], [37, 28], [39, 33]], 1),
  ...[[24, 22, 3], [38, 34, 2.6], [26, 38, 2]].map(([x, y, rr]) => circ('bilis', x, y, rr)),
  rect('bilis', 15, 48, 3, 7), circ('bilis', 16.5, 56, 2.2), rect('bilis', 36, 48, 3, 10), circ('bilis', 37.5, 59, 2.4), rect('bilis', 47, 48, 2, 5), circ('bilis', 48, 54, 1.6),
  ...[[9, 16], [54, 22], [50, 8]].flatMap(([x, y]) => [elip('pluma', x - 2.2, y - 2, 2.6, 1.6), elip('pluma', x + 2.2, y - 2, 2.6, 1.6), elip('hierro', x, y, 1.8, 2.6), circ('rojo', x, y - 2, .9)]),
];
// Orkomandos: placa de chatarra remachada con dos rebanadoras cruzadas y colmillos
E.ok = [
  poli('oxido', [[6, 10], [30, 4], [57, 7], [61, 30], [55, 58], [30, 61], [8, 56], [3, 32]]),
  poli('acero', [[30, 4], [57, 7], [61, 30], [44, 26], [34, 14]]),
  ...[[10, 13], [53, 11], [58, 31], [52, 54], [11, 52], [6, 32], [31, 58]].map(([x, y]) => circ('hierro', x, y, 1.7)),
  poli('acero', [[9, 47], [40, 10], [52, 14], [52, 22], [19, 56]]), trazo('madera', 6, 60, 14, 51, 4.5), rect('hierro', 13, 48, 5, 4),
  poli('acero', [[55, 47], [24, 10], [12, 14], [12, 22], [45, 56]]), trazo('madera', 58, 60, 50, 51, 4.5), rect('hierro', 46, 48, 5, 4),
  ...[[45, 13], [19, 13]].map(([x, y]) => circ('hierro', x, y, 1.4)),
  poli('sangre', [[22, 30], [42, 30], [40, 38], [24, 38]]),
  poli('hueso', [[23, 38], [27, 26], [29, 38]]), poli('hueso', [[35, 38], [37, 26], [41, 38]]),
];
// Expoliagores Impíos: cráneo de carnero con cuernos, ojos rojos, sangre y un hacha tosca detrás
E.fg = [
  trazo('madera', 8, 60, 52, 8, 4), poli('piedra', [[46, 2], [62, 8], [58, 22], [50, 16], [44, 12]]),
  anillo('hueso', 15, 22, 7, 14, 90, 300), anillo('hueso', 49, 22, 7, 14, 240, 90),
  circ('hueso', 15, 22, 3), circ('hueso', 49, 22, 3),
  poli('hueso', [[24, 16], [40, 16], [43, 29], [39, 43], [35, 55], [29, 55], [25, 43], [21, 29]]),
  elip('abismo', 27, 28, 3.6, 4.4), elip('abismo', 37, 28, 3.6, 4.4), circ('rojo', 27, 29, 1.4), circ('rojo', 37, 29, 1.4),
  elip('abismo', 32, 41, 2, 3.2),
  ...[29, 31.5, 34].map(x => rect('abismo', x, 50, 1, 4)),
  ...[[25, 20, 1.6], [40, 35, 2], [28, 47, 1.4], [44, 44, 1.2]].map(([x, y, rr]) => circ('sangre', x, y, rr)), rect('sangre', 39.4, 35, 1.4, 7),
];
// Exploradores Lobo: nube de tormenta con un rayo y una cabeza de lobo gris de frente, con ojos amarillos
E.el = [
  circ('abismo', 32, 32, 29),
  ...[[14, 12, 9], [26, 8, 10], [40, 9, 9], [51, 14, 8]].map(([x, y, rr]) => circ('piedra', x, y, rr)),
  ...quebrada('arcano', [[46, 14], [40, 26], [48, 28], [40, 42]], 2.2),
  ...espejo('acero', [[32, 22], [22, 22], [14, 10], [16, 30], [12, 40], [22, 46], [32, 60]]),
  ...espejo('ceramita', [[17, 15], [21, 22], [18, 26]]),
  poli('pluma', [[26, 44], [38, 44], [36, 54], [32, 58], [28, 54]]),
  elip('hierro', 32, 46, 3.4, 2.2),
  ...espejo('estrella', [[21, 31], [28, 33], [27, 35], [22, 34]]),
  ...espejo('hueso', [[27, 53], [28.5, 59], [29.5, 53]]),
];
// Círculo Canóptico: tres nodos verdes unidos por haces (la matriz) alrededor de un obelisco de metal viviente
E.cc = [
  circ('abismo', 32, 32, 29), anillo('acero', 32, 32, 26, 29),
  trazo('necron', 32, 9, 11, 47, 2.2), trazo('necron', 32, 9, 53, 47, 2.2), trazo('necron', 11, 47, 53, 47, 2.2),
  poli('acero', [[32, 13], [40, 30], [32, 52], [24, 30]]), poli('hierro', [[32, 18], [36.5, 30], [32, 45], [27.5, 30]]),
  elip('necron', 32, 30, 3, 4.5),
  ...[[32, 9], [11, 47], [53, 47]].flatMap(([x, y]) => [circ('hierro', x, y, 5.5), circ('necron', x, y, 3.4)]),
];

fs.mkdirSync(SALIDA, { recursive: true });
let semilla = 11;
for (const [k, formas] of Object.entries(E)) {
  fs.writeFileSync(path.join(SALIDA, `emb-${k}.png`), png(sombrear(rasterizar(formas), semilla++ * 97), N, N));
  console.log(`emb-${k}.png`);
}

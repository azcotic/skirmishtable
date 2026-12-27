/**
 * Motor de pixel art "sucio y oscuro" que comparten emblemas.mjs (equipos) y ardides-sprites.mjs (habilidades): formas
 * con un material, rasterizadas con supermuestreo y pasadas por un sombreador (bisel, mugre, rayones, tramado de Bayer,
 * contorno y halo). motor(N) devuelve las formas y el sombreador para un lienzo de N x N.
 */
import zlib from 'node:zlib';

const SS = 4;
/* ---------- PNG ---------- */
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const trozo = (t, d) => { const T = Buffer.from(t), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(Buffer.concat([T, d]))); return Buffer.concat([l, T, d, c]); };
export function png(px, w, h) {
  const f = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(f, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ih), trozo('IDAT', zlib.deflateSync(f, { level: 9 })), trozo('IEND', Buffer.alloc(0))]);
}
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

/* ---------- materiales: rampa de 5 tonos (oscuro -> claro); brilla = emite luz (halo, sin sombra) ---------- */
export const M = {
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

export function motor(N) {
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
return { poli, espejo, circ, elip, anillo, trazo, rect, quebrada, rasterizar, sombrear };
}

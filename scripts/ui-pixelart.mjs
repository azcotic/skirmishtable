/**
 * Genera el pixel art de la interfaz (src/assets/ui/*.png): marco de panel de acero oxidado (para border-image),
 * baldosa de suelo isométrica, pedestal (normal y seleccionado) e iconos. Todo se dibuja aquí píxel a píxel con
 * código propio, inspirado en el estilo que eligió el usuario (no se copia ni se recorta ninguna imagen ajena), así
 * que el resultado es arte nuestro y se puede regenerar: `node scripts/ui-pixelart.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SALIDA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'ui');

/* ---------- PNG mínimo (RGBA, sin dependencias) ---------- */
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function trozo(tipo, datos) {
  const t = Buffer.from(tipo), l = Buffer.alloc(4), c = Buffer.alloc(4);
  l.writeUInt32BE(datos.length); c.writeUInt32BE(crc32(Buffer.concat([t, datos])));
  return Buffer.concat([l, t, datos, c]);
}
function png(img) {
  const { w, h, px } = img, filas = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { filas[y * (w * 4 + 1)] = 0; px.copy(filas, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ihdr), trozo('IDAT', zlib.deflateSync(filas, { level: 9 })), trozo('IEND', Buffer.alloc(0))]);
}

/* ---------- lienzo ---------- */
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255, 255]; };
function lienzo(w, h) {
  const px = Buffer.alloc(w * h * 4);
  const pon = (x, y, col, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h || !col) return;
    const [r, g, b] = typeof col === 'string' ? hex(col) : col, i = (y * w + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  };
  const toma = (x, y) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
  return { w, h, px, pon, toma };
}
// azar con semilla: el óxido y el desgaste salen siempre igual
function azar(semilla) { let s = semilla >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* ---------- paleta (sacada a ojo de la referencia del usuario) ---------- */
const P = {
  contorno: '#121616', acero0: '#2c3232', acero1: '#4a5150', acero2: '#69716e', acero3: '#8e9590', brillo: '#b9beb4',
  oxido0: '#4a2a1a', oxido1: '#6e3f24', oxido2: '#925a32',
  suelo0: '#0b1516', suelo1: '#13221f', suelo2: '#1a2e2a', suelo3: '#27413b', junta: '#070d0e',
  ped0: '#232c2b', ped1: '#34403d', ped2: '#48554f', ped3: '#5f6e66', ped4: '#7d8c82',
  verde0: '#1f6a42', verde1: '#36a165', verde2: '#6fdc96', verde3: '#b8f5cb',
  oro0: '#6a4a1a', oro1: '#b8863a', oro2: '#e9c27a', oro3: '#fff0b8',
  naranja: '#e8743a', naranja2: '#ff9a5a', tostado: '#d9b58a', tostado2: '#8a6a44',
};

/* ---------- marco de panel: 9 partes, borde de 4 px ---------- */
// 8 + 32 + 8 de ancho y alto (border-image-slice: 8): banda de 5 px y placas de esquina de 8 x 8 en bisel con remache.
// El tramo central se repite (round) y no lleva placas, solo óxido y desgaste.
function marco() {
  const B = 5, C = 8, N = C * 2 + 32, c = lienzo(N, N), r = azar(7);
  const banda = [P.contorno, P.acero3, P.acero2, P.acero1, "#0a0f10"];   // de fuera hacia dentro
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.min(x, y, N - 1 - x, N - 1 - y);   // distancia al borde
    if (d >= B) continue;                              // el centro queda transparente
    let col = banda[d];
    if (d === 1 && (y >= N - 2 || x >= N - 2)) col = P.acero2;          // sombra abajo y a la derecha
    if (d === 2 || d === 3) { const v = r(); if (v < .12) col = P.oxido1; else if (v < .19) col = P.oxido2; else if (v < .25) col = P.oxido0; else if (v < .3) col = P.acero0; }
    c.pon(x, y, col);
  }
  for (const [ex, ey] of [[0, 0], [N - C, 0], [0, N - C], [N - C, N - C]]) {
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      const lx = ex === 0 ? x : C - 1 - x, ly = ey === 0 ? y : C - 1 - y;   // desde la esquina exterior
      const i = ((ey + y) * N + ex + x) * 4;
      if (lx + ly < 2) { c.px.fill(0, i, i + 4); continue; }               // bisel
      if (lx + ly === 2 || lx === C - 1 || ly === C - 1) { c.pon(ex + x, ey + y, P.contorno); continue; }
      let col = lx + ly < 5 ? P.brillo : lx + ly < 8 ? P.acero3 : P.acero2;
      if (r() < .12) col = P.oxido2;
      c.pon(ex + x, ey + y, col);
    }
    const rx = ex === 0 ? 3 : N - 5, ry = ey === 0 ? 3 : N - 5;   // remache de 2 x 2
    c.pon(rx, ry, P.brillo); c.pon(rx + 1, ry, P.acero2); c.pon(rx, ry + 1, P.acero2); c.pon(rx + 1, ry + 1, P.contorno);
  }
  return c;
}

/* ---------- baldosa de suelo isométrica (se repite sin costuras) ---------- */
function suelo() {
  const W = 48, H = 24, c = lienzo(W, H), r = azar(3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // rombos de W x H: u y v crecen en diagonal; las juntas están donde u o v son enteros
    const u = (x / W + y / H) % 1, v = (x / W - y / H + 1) % 1;
    const du = Math.min(u, 1 - u) * W, dv = Math.min(v, 1 - v) * W, d = Math.min(du, dv);
    let col;
    if (d < .9) col = P.junta;
    else if (d < 2) col = (du === d ? u < .5 : v > .5) ? P.suelo3 : P.suelo0;   // bisel: luz arriba, sombra abajo
    else col = r() < .06 ? P.suelo2 : P.suelo1;
    c.pon(x, y, col);
  }
  for (const [x, y] of [[W / 2, 4], [W / 2, H - 5], [6, H / 2], [W - 7, H / 2]]) { c.pon(x, y, P.suelo3); c.pon(x + 1, y + 1, P.junta); }
  return c;
}

/* ---------- pedestal isométrico (normal y seleccionado) ---------- */
function pedestal(sel) {
  const W = 52, TOP = 26, LADO = 12, MARGEN = 4, H = TOP + LADO + MARGEN * 2, c = lienzo(W, H);
  const cx = W / 2, top0 = MARGEN, mitad = TOP / 2, a = (W - 2 * MARGEN) / 2;
  const enRombo = (x, y, cy, ax, ay) => Math.abs(x + .5 - cx) / ax + Math.abs(y + .5 - cy) / ay <= 1;
  // aro dorado en el suelo (solo el seleccionado)
  if (sel) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cy = top0 + mitad + LADO, k = Math.abs(x + .5 - cx) / (a + 3.5) + Math.abs(y + .5 - cy) / (mitad + 2);
    if (k <= 1 && k > .86) c.pon(x, y, k > .95 ? P.oro1 : P.oro2, k > .95 ? 200 : 255);
  }
  // caras laterales
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cyArriba = top0 + mitad;
    if (!(enRombo(x, y, cyArriba + LADO, a, mitad) || (y >= cyArriba && y <= cyArriba + LADO && Math.abs(x + .5 - cx) <= a))) continue;
    if (enRombo(x, y, cyArriba, a, mitad)) continue;   // la tapa va después
    const izq = x < cx;
    let col = izq ? P.ped2 : P.ped1;
    const borde = Math.abs(x + .5 - cx) < 1;            // arista frontal
    if (borde) col = P.ped3;
    c.pon(x, y, col);
  }
  // paneles y remaches de las caras
  for (let k = 0; k < 2; k++) {
    const lado = k ? 1 : -1;
    for (let t = 4; t < a - 3; t++) {
      const x = Math.round(cx + lado * t), yb = top0 + mitad + Math.round(mitad * (1 - t / a));
      c.pon(x, yb + 3, P.ped0); c.pon(x, yb + LADO - 2, P.ped0);
      if (t === 6 || t === Math.floor(a - 6)) { c.pon(x, yb + 5, P.ped4); c.pon(x, yb + LADO - 4, P.ped4); }
    }
  }
  // tapa
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cy = top0 + mitad;
    if (!enRombo(x, y, cy, a, mitad)) continue;
    const k = Math.abs(x + .5 - cx) / a + Math.abs(y + .5 - cy) / mitad;
    let col;
    if (sel) col = k > .9 ? P.verde3 : k > .78 ? P.verde1 : k < .35 ? P.verde3 : k < .6 ? P.verde2 : P.verde1;
    else col = k > .9 ? P.ped4 : k > .8 ? P.ped2 : (y < cy ? P.ped3 : P.ped2);
    // rejilla de la tapa
    if (!sel && k <= .8 && ((x + 2 * y) % 8 === 0 || (x - 2 * y + 400) % 8 === 0)) col = P.ped1;
    c.pon(x, y, col);
  }
  // contorno exterior oscuro
  const copia = Buffer.from(c.px);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (copia[(y * W + x) * 4 + 3]) continue;
    const vecino = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < W && Y < H && copia[(Y * W + X) * 4 + 3] === 255; });
    if (vecino && !sel) c.pon(x, y, P.contorno, 200);
  }
  return c;
}

/* ---------- iconos de 12 x 12 (a partir de dibujos en texto) ---------- */
function icono(dibujo, colores) {
  const filas = dibujo.trim().split('\n').map(f => f.trim());
  const c = lienzo(filas[0].length, filas.length);
  filas.forEach((f, y) => [...f].forEach((ch, x) => { if (colores[ch]) c.pon(x, y, colores[ch]); }));
  return c;
}
const ICONOS = {
  mov: [`
............
.oooooooooo.
.oOOOOOOOOo.
..oOOOOOOo..
..oOOOOOOo..
...oOOOOo...
...oOOOOo...
....oOOo....
....oOOo....
.....oo.....
............
............`, { o: P.oro0, O: P.naranja }],
  salv: [`
............
......oooo..
.......oOo..
......oOOo..
.....oOOoo..
....oOOo.o..
...oOOo.....
..oOOo......
.oOOo.......
.ooo........
............
............`, { o: P.oro0, O: P.naranja }],
  heridas: [`
............
.oooooooooo.
.oOOOOOOOOo.
.oOoOOOOoOo.
.oOoOOOOoOo.
.oOoOOOOoOo.
.oOoOOOOoOo.
..oOoOOoOo..
...oOOOOo...
....oOOo....
.....oo.....
............`, { o: P.oro0, O: P.naranja }],
  lpa: [`
.....oo.....
.....oo.....
....oOOo....
....oOOo....
...oOOOOo...
...oOOOOo...
..oOOOOOOo..
..oOOOOOOo..
..oOOOOOOo..
...oOOOOo...
....oooo....
............`, { o: P.oro0, O: P.naranja2 }],
  espada: [`
..........oo
.........oTo
........oTo.
.......oTo..
......oTo...
.....oTo....
..o.oTo.....
...oTo......
...oo.......
..ooo.o.....
.oo.........
oo..........`, { o: P.tostado2, T: P.tostado }],
  pistola: [`
............
............
.oooooooooo.
oTTTTTTTTTTo
oTTTTTTTTTo.
.ooooTTooo..
....oTTo....
....oTTo....
...oTTo.....
...oTTo.....
...ooo......
............`, { o: P.tostado2, T: P.tostado }],
  habilidad: [`
.....oo.....
.....GG.....
....oGGo....
oooooGGooooo
.oGGGGGGGGo.
..oGGGGGGo..
...oGGGGo...
...oGGGGo...
..oGGooGGo..
..oGo..oGo..
.oo......oo.
............`, { o: P.verde0, G: P.verde2 }],
  granada: [`
.....oo.....
....oTTo....
...oo..o....
..oGGGGGo...
.oGgGgGgGo..
.oGGGGGGGo..
.oGgGgGgGo..
.oGGGGGGGo..
.oGgGgGgGo..
..oGGGGGo...
...ooooo....
............`, { o: "#1c2a18", G: "#6f8a3a", g: "#4a6226", T: P.tostado }],
  caja: [`
............
.oooooooooo.
.oTTTTTTTTo.
.oTtTTTTtTo.
.oooooooooo.
.oTTTTTTTTo.
.oTtTTTTtTo.
.oTTToOTTTo.
.oTtToOTtTo.
.oTTTTTTTTo.
.oooooooooo.
............`, { o: P.tostado2, T: P.tostado, t: "#b8925e", O: P.oro1 }],
  faccion: [`
.o..........
.oRRRRRRRR..
.oRRYRRYRR..
.oRRRYYRRR..
.oRRRYYRRR..
.oRRYRRYRR..
.oRRRRRRRR..
.oRR.RR.RR..
.oR...R..R..
.o..........
.o..........
ooo.........`, { o: P.tostado2, R: "#9a3a2a", Y: P.oro2 }],
  libro: [`
............
.ooooo.ooooo
oPPPPPoPPPPo
oPllPPoPllPo
oPPPPPoPPPPo
oPllPPoPllPo
oPPPPPoPPPPo
oPllPPoPllPo
oPPPPPoPPPPo
oooooRoRoooo
.oCCCCoCCCCo
..oooooooo..`, { o: P.oro0, P: "#efe2bf", l: P.tostado2, R: "#9a3a2a", C: P.oro1 }],
  check: [`
............
.oooooooooo.
.o........o.
.o.......Oo.
.o......OOo.
.oO....OO.o.
.oOO..OO..o.
.o.OOOO...o.
.o..OO....o.
.o........o.
.oooooooooo.
............`, { o: P.oro1, O: P.oro3 }],
};

/* ---------- botón de metal: 16 x 16, borde de 4 px (border-image-slice: 4) ---------- */
function boton(oro) {
  const N = 16, B = 4, c = lienzo(N, N), r = azar(oro ? 5 : 9);
  const base = oro ? [P.contorno, '#ffd77a', '#c9a050', '#6a4a1a'] : [P.contorno, '#a8855a', '#6e5636', '#241a10'];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.min(x, y, N - 1 - x, N - 1 - y);
    if (d >= B) continue;
    if (d === 0 && ((x < 1 || x > N - 2) && (y < 1 || y > N - 2))) continue;   // esquina cortada
    let col = base[d];
    const sombra = x > y && (N - 1 - x) < (N - 1 - y) ? false : (N - 1 - y < d + 1 || N - 1 - x < d + 1);
    if (d === 1 && (y >= N - 2 || x >= N - 2)) col = oro ? '#c9a050' : '#6e5636';     // luz arriba, sombra abajo
    if (d === 1 && (y < 2 || x < 2) && !oro) col = '#b08f60';
    if (d >= 2 && r() < .22) col = oro ? '#e9c27a' : P.oxido1;                        // óxido
    void sombra;
    c.pon(x, y, col);
  }
  // remaches en las esquinas
  for (const [x, y] of [[2, 2], [N - 3, 2], [2, N - 3], [N - 3, N - 3]]) c.pon(x, y, oro ? '#fff0b8' : P.brillo);
  return c;
}

/* ---------- adornos de alta resolución: calavera, alas de plumas y águila de dos cabezas ---------- */
// Se dibujan con formas (cápsulas y elipses) sombreadas por la luz, en el orden del pintor, con contorno oscuro entre capas.
const PAL = {
  acero: ['#d5d9cf', '#a9afa8', '#7d8681', '#59615e', '#3b4343'],     // de la luz a la sombra
  oro: ['#fff0b8', '#e9c27a', '#c99a45', '#8f6a2a', '#5a3f16'],
  hueso: ['#f6e6c4', '#e0c291', '#b9966a', '#8a6a44', '#5e4630'],
};
const mezcla = (r, k) => (r() < k);
// elige un tono de la paleta según la luz (0 = claro .. 1 = oscuro), con trama de puntos en los límites
function tono(pal, luz, r) {
  const x = Math.max(0, Math.min(.999, luz)) * (pal.length - 1), i = Math.floor(x), f = x - i;
  return pal[Math.min(pal.length - 1, i + (f > .55 && r() < (f - .45) * 1.6 ? 1 : 0))];
}
function capsula(c, ax, ay, bx, by, ra, rb, pal, r, opciones = {}) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, nx = -dy / Math.sqrt(L2), ny = dx / Math.sqrt(L2);
  const R = Math.max(ra, rb) + 2;
  for (let y = Math.floor(Math.min(ay, by) - R); y <= Math.ceil(Math.max(ay, by) + R); y++)
    for (let x = Math.floor(Math.min(ax, bx) - R); x <= Math.ceil(Math.max(ax, bx) + R); x++) {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), px = ax + dx * t, py = ay + dy * t;
      const d = Math.hypot(x - px, y - py), rad = ra + (rb - ra) * t;
      if (d > rad + 1) continue;
      if (d > rad) { c.pon(x, y, P.contorno); continue; }
      const s = ((x - px) * nx + (y - py) * ny) / Math.max(rad, .5);   // -1 un borde, +1 el otro
      let luz = .5 + s * (opciones.luz ?? .5) + (opciones.alo ? t * .25 : 0);
      if (opciones.nervio && Math.abs(s) < .16) luz -= .22;
      c.pon(x, y, tono(pal, luz + (r() - .5) * .08, r));
    }
}
function elipse(c, cx, cy, rx, ry, pal, r, luzx = -.5, luzy = -.7, contorno = true) {
  for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
    const u = (x + .5 - cx) / rx, v = (y + .5 - cy) / ry, q = u * u + v * v;
    if (q > 1) { if (contorno && q <= (1 + 2.2 / Math.min(rx, ry)) ** 2) c.pon(x, y, P.contorno); continue; }
    c.pon(x, y, tono(pal, .5 + (u * luzx + v * luzy) * .62 + (r() - .5) * .08, r));
  }
}
const rectRedondo = (c, x0, y0, x1, y1, pal, r) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) c.pon(x, y, tono(pal, .35 + (x - x0) / (x1 - x0 + 1) * .4 + (r() - .5) * .08, r)); };

// Calavera de frente: cráneo, pómulos, cuencas, nariz y dientes. `tam` es el alto en píxeles (26 = completa).
function calaveraHD(tam = 26) {
  const k = tam / 26, c = lienzo(tam, tam), r = azar(21), X = v => v * k;
  elipse(c, X(13), X(11), X(11), X(10), PAL.hueso, r);                        // cráneo
  for (let y = Math.round(X(15)); y <= Math.round(X(23)); y++) for (let x = Math.round(X(6)); x <= Math.round(X(20)); x++) {   // mandíbula
    const e = Math.abs(x - X(13)) / X(7.5);
    if (y > X(22) - e * e * X(3)) { if (y <= X(23) + 0) c.pon(x, y, P.contorno); continue; }
    c.pon(x, y, tono(PAL.hueso, .3 + (x - X(6)) / X(15) * .5 + (r() - .5) * .08, r));
  }
  elipse(c, X(8.6), X(12.2), X(3.3), X(3.8), ['#0a0d0d', '#0a0d0d', '#141a1a'], r, 0, 0, false);   // cuencas
  elipse(c, X(17.4), X(12.2), X(3.3), X(3.8), ['#0a0d0d', '#0a0d0d', '#141a1a'], r, 0, 0, false);
  for (let i = 0; i < Math.round(X(4)); i++) { const y = Math.round(X(15.5)) + i, w = Math.max(1, Math.round(X(2.2) - i * .5)); for (let x = -w + 1; x < w; x++) c.pon(Math.round(X(13)) + x, y, '#0a0d0d'); }   // nariz
  const dy0 = Math.round(X(19.2));
  for (let x = Math.round(X(8)); x <= Math.round(X(18)); x++) { c.pon(x, dy0, PAL.hueso[0]); c.pon(x, dy0 + 1, PAL.hueso[1]); if ((x - Math.round(X(8))) % Math.max(2, Math.round(X(2.5))) === 0) { c.pon(x, dy0, P.contorno); c.pon(x, dy0 + 1, P.contorno); } }
  c.pon(Math.round(X(6)), Math.round(X(7)), PAL.hueso[3]); c.pon(Math.round(X(7)), Math.round(X(8)), PAL.hueso[3]);   // grieta
  return c;
}

// Ala derecha (la raíz a la izquierda): plumas primarias en abanico, cobertoras doradas y hueso del borde de ataque.
function alaHD(esc = 1) {
  const W = Math.round(68 * esc), H = Math.round(54 * esc), c = lienzo(W, H), r = azar(31), rx = 2, ry = Math.round(24 * esc), n = Math.max(5, Math.round(12 * esc));
  const largo = i => (66 - i * (30 / (n - 1)) * (12 / n) * 1.1) * esc, ang = i => (-22 + i * (66 / (n - 1))) * Math.PI / 180;
  for (let i = n - 1; i >= 0; i--) {                                        // primarias: la de abajo queda detrás
    const a = ang(i), l = largo(i);
    capsula(c, rx, ry, rx + Math.cos(a) * l, ry + Math.sin(a) * l, 7.2 * esc, 2.4 * esc, PAL.acero, r, { luz: .55, nervio: true, alo: true });
  }
  for (let i = Math.round(n * .8) - 1; i >= 0; i--) {                       // cobertoras: más cortas, con filo dorado
    const a = ang(i * (n - 1) / Math.max(1, Math.round(n * .8) - 1)), l = (34 - i * 1.6) * esc;
    capsula(c, rx, ry, rx + Math.cos(a) * l, ry + Math.sin(a) * l, 5.6 * esc, 2 * esc, i < 3 ? PAL.oro : PAL.acero, r, { luz: .55, nervio: i >= 3, alo: true });
  }
  const a0 = ang(0), l0 = largo(0) * .9;                                    // hueso del ala
  capsula(c, rx, ry, rx + Math.cos(a0) * l0, ry + Math.sin(a0) * l0 - 6 * esc, 1.5 * esc, .9 * esc, PAL.oro, r, { luz: .6 });
  return c;
}
// Águila de dos cabezas, de frente: cuerpo, cola, dos cuellos con pico y ojo, y una gema en el pecho.
function aguilaHD() {
  const W = 48, H = 54, cx = W / 2, c = lienzo(W, H), r = azar(41);
  for (let i = 0; i < 5; i++) { const a = (62 + i * 14) * Math.PI / 180; capsula(c, cx, 34, cx + Math.cos(a) * 17, 34 + Math.sin(a) * 17, 3.2, 1.4, PAL.oro, r, { luz: .5, nervio: true }); }   // cola
  elipse(c, cx, 29, 12, 17, PAL.oro, r);                                    // cuerpo
  for (let y = 18; y < 42; y += 3) for (let x = cx - 8; x <= cx + 8; x++) { const q = Math.pow((x + .5 - cx) / 9, 2) + Math.pow((y - 28) / 14, 2); if (q < .8 && ((x + y / 3) % 4 === 0)) c.pon(x, y, PAL.oro[3]); }   // plumas del pecho
  for (const lado of [-1, 1]) {
    capsula(c, cx + lado * 3, 19, cx + lado * 11, 12, 4.6, 3.6, PAL.oro, r, { luz: .55 });                // cuello
    elipse(c, cx + lado * 13, 10, 6.4, 6, PAL.oro, r, -.5 * lado, -.7);                                  // cabeza
    capsula(c, cx + lado * 17, 10, cx + lado * 21.5, 11.5, 3.2, 2, ['#fff0b8', '#e9c27a', '#c99a45'], r, { luz: .5 }); capsula(c, cx + lado * 21, 11.5, cx + lado * 20, 16.5, 2.2, .5, ['#fff0b8', '#e9c27a', '#c99a45'], r, { luz: .5 });   // pico
    c.pon(Math.round(cx + lado * 13), 9, '#0a0d0d'); c.pon(Math.round(cx + lado * 14), 9, '#fff0b8');   // ojo
    capsula(c, cx + lado * 11, 5, cx + lado * 13, 2, 1.6, .9, PAL.oro, r, { luz: .5 });                  // cresta
  }
  elipse(c, cx, 25, 2.4, 3.2, ['#b8f5cb', '#6fdc96', '#36a165', '#1f6a42'], r, -.5, -.7);                 // gema
  return c;
}
const copiaPx = (c, src, ox, oy, espejo = false) => { for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const i = (y * src.w + (espejo ? src.w - 1 - x : x)) * 4; if (src.px[i + 3]) c.pon(ox + x, oy + y, [src.px[i], src.px[i + 1], src.px[i + 2]], src.px[i + 3]); } };
// Emblema del borde superior: calavera · ala · águila · ala · calavera.
function emblema() {
  const A = alaHD(1), E = aguilaHD(), K = calaveraHD(26), W = K.w + 3 + A.w + E.w - 4 + A.w + 3 + K.w, H = 56, c = lienzo(W, H);
  let x = 0; copiaPx(c, K, x, 14); x += K.w + 3;
  copiaPx(c, A, x, 2, true); x += A.w - 2;
  copiaPx(c, E, x, 1); x += E.w - 2;
  copiaPx(c, A, x, 2); x += A.w + 3;
  copiaPx(c, K, x, 14);
  return c;
}
// Alas con calavera para diálogos y medallones: calavera central y dos alas más cortas.
function alas() {
  const A = alaHD(.55), K = calaveraHD(26), W = A.w * 2 + K.w - 2, H = 32, c = lienzo(W, H);
  copiaPx(c, A, 0, 1, true); copiaPx(c, A, A.w + K.w - 2, 1); copiaPx(c, K, A.w - 1, 2);
  return c;
}

// (los emblemas de equipo están en scripts/emblemas.mjs)

fs.mkdirSync(SALIDA, { recursive: true });
const escribir = (nombre, img) => { fs.writeFileSync(path.join(SALIDA, nombre), png(img)); console.log(nombre, `${img.w}x${img.h}`); };
escribir('marco.png', marco());
escribir('suelo.png', suelo());
escribir('pedestal.png', pedestal(false));
escribir('pedestal-sel.png', pedestal(true));
escribir('calavera.png', calaveraHD(26));
escribir('calavera-s.png', calaveraHD(16));
escribir('alas.png', alas());
escribir('emblema.png', emblema());
escribir('boton.png', boton(false));
escribir('boton-oro.png', boton(true));
for (const [n, [d, col]] of Object.entries(ICONOS)) escribir(`ic-${n}.png`, icono(d, col));

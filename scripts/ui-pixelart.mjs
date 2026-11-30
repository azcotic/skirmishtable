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

// (los emblemas de equipo están en scripts/emblemas.mjs)

fs.mkdirSync(SALIDA, { recursive: true });
const escribir = (nombre, img) => { fs.writeFileSync(path.join(SALIDA, nombre), png(img)); console.log(nombre, `${img.w}x${img.h}`); };
escribir('marco.png', marco());
escribir('suelo.png', suelo());
escribir('pedestal.png', pedestal(false));
escribir('pedestal-sel.png', pedestal(true));
for (const [n, [d, col]] of Object.entries(ICONOS)) escribir(`ic-${n}.png`, icono(d, col));

/**
 * Sprites de las habilidades en pixel art (src/assets/ui/ardides.png, una sola hoja) y su índice (src/data/ardides-sprites.js).
 * Dibujo propio: cada habilidad combina dos o tres motivos (yelmo, bólter, llama, reloj...) sobre el fondo de su facción.
 *
 * Las habilidades que comparten varias facciones (COMUNES: Astartes, Fisiología transhumana...) son un solo dibujo que recibe
 * la paleta: mismo icono, distintos colores y fondo. Las propias de cada comando van en S.
 * Añadir una facción: su paleta y su fondo en P, y sus habilidades en S (por nombre del ardid o regla, o id de la acción).
 * Uso: node scripts/ardides-sprites.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { M, motor, png } from './pixelart-motor.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = 48, U = N / 64, COLS = 8;       // los motivos se dibujan en una rejilla de 64 y se reducen a 48
const K = motor(N);
const { poli, circ, elip, anillo, trazo, rect, quebrada } = K;
const O = 'abismo';

/* ---------- paletas: a = armadura, b = adorno, g = lo que brilla, f = fondo [material, dibujo] ---------- */
const P = {
  am: { a: 'ceramita', b: 'oro', g: 'estrella', p: 'pluma', f: ['noche', 'rayos'] },        // Ángeles de la Muerte
  gn: { a: 'noche', b: 'hierro', g: 'rojo', p: 'acero', f: ['hierro', 'relampagos'] },      // Garra Némesis
  mp: { a: 'jade', b: 'oxido', g: 'bilis', p: 'hueso', f: ['oxido', 'pustulas'] },          // Marines de Plaga
  cg: { a: 'acero', b: 'oro', g: 'arcano', p: 'pluma', f: ['ceramita', 'circulos'] },       // Caballeros Grises
  el: { a: 'piedra', b: 'ceramita', g: 'estrella', p: 'pluma', f: ['acero', 'ventisca'] },  // Exploradores Lobo
  ad: { a: 'arcano', b: 'oro', g: 'rosa', p: 'hueso', f: ['noche', 'llamas'] },             // Aquelarre Disforme
};

/* ---------- motivos (rejilla de 64, centrados) ---------- */
const esp = (m, p) => [poli(m, p), poli(m, p.map(([x, y]) => [64 - x, y]))];
// mover (x, y), escalar (s), girar (r, grados) y reflejar (e) un motivo alrededor del centro
const t = (formas, { x = 0, y = 0, s = 1, r = 0, e = false } = {}) => {
  const a = -r * Math.PI / 180, c = Math.cos(a), n = Math.sin(a);
  return formas.flat(9).map(({ m, f }) => ({ m, f: (X, Y) => { const u = (X - 32 - x) / s, v = (Y - 32 - y) / s, p = u * c - v * n, q = u * n + v * c; return f(32 + (e ? -p : p), 32 + q); } }));
};
// yelmo de marine: cúpula, visor inclinado, rejilla y tomas de aire
const yelmo = (m, o, b) => [poli(m, [[32, 3], [46, 8], [54, 24], [53, 42], [44, 58], [20, 58], [11, 42], [10, 24], [18, 8]]), rect(b, 29.5, 4, 5, 22),
  ...esp(O, [[13, 25], [31, 29], [31, 37], [17, 35]]), ...esp(o, [[16, 28], [28, 31], [28, 34], [18, 33]]),
  poli(b, [[23, 40], [41, 40], [45, 57], [19, 57]]), ...[25, 30, 35].map(x => rect(O, x, 44, 3, 11)), circ(b, 13, 46, 5), circ(b, 51, 46, 5), circ(O, 13, 46, 2.2), circ(O, 51, 46, 2.2)];
const calavera = (m, o) => [circ(m, 32, 26, 18), poli(m, [[20, 36], [44, 36], [41, 54], [23, 54]]), elip(O, 24.5, 28, 5.5, 6), elip(O, 39.5, 28, 5.5, 6), circ(o, 25, 29, 2.6), circ(o, 39, 29, 2.6), poli(O, [[32, 34], [35.5, 41], [28.5, 41]]), ...[26.5, 31, 35.5].map(x => rect(O, x, 47, 1.8, 7))];
const espada = (h, g) => [poli(h, [[32, 1], [38, 9], [37, 43], [27, 43], [26, 9]]), rect(O, 31, 10, 2, 30), rect(g, 18, 42, 28, 6), rect('madera', 29, 48, 6, 9), circ(g, 32, 59, 4)];
// espada sierra: dientes y carcasa
const sierra = (h, c, g) => [...Array.from({ length: 7 }, (_, i) => [poli(h, [[22, 4 + i * 5.6], [15, 7 + i * 5.6], [22, 9.5 + i * 5.6]]), poli(h, [[42, 4 + i * 5.6], [49, 7 + i * 5.6], [42, 9.5 + i * 5.6]])]).flat(), poli(c, [[25, 2], [39, 2], [43, 8], [43, 42], [21, 42], [21, 8]]), rect(O, 29, 8, 6, 30), rect(g, 17, 41, 30, 6), rect('madera', 28, 47, 8, 14)];
const bolter = (m, b) => [poli(m, [[3, 16], [47, 16], [47, 12], [61, 12], [61, 30], [47, 30], [46, 37], [3, 37]]), rect(b, 8, 21, 28, 4), circ(b, 41, 26, 3.4), poli(m, [[7, 37], [20, 37], [16, 56], [4, 56]]), poli(b, [[25, 37], [39, 37], [42, 59], [29, 59]]), rect(O, 56, 18, 5, 5)];
const alas = m => esp(m, [[30, 28], [14, 8], [1, 6], [4, 14], [-1, 19], [6, 24], [1, 31], [9, 34], [7, 41], [16, 41], [17, 48], [30, 42]]);
const rayo = m => [poli(m, [[38, 1], [13, 36], [28, 36], [21, 63], [52, 25], [36, 25], [47, 1]])];
const llama = (a, b) => [poli(a, [[32, 1], [41, 15], [49, 9], [56, 30], [53, 49], [42, 62], [22, 62], [11, 49], [8, 30], [17, 18], [22, 27]]), poli(b, [[33, 25], [41, 39], [42, 50], [34, 60], [25, 57], [22, 47], [28, 40]])];
const corazon = m => [circ(m, 20, 22, 14), circ(m, 44, 22, 14), poli(m, [[7, 27], [57, 27], [32, 61]])];
const galones = (m, n) => Array.from({ length: n }, (_, i) => poli(m, [[8, 28 + i * 14], [32, 8 + i * 14], [56, 28 + i * 14], [56, 37 + i * 14], [32, 17 + i * 14], [8, 37 + i * 14]]));
const flecha = m => [poli(m, [[32, 3], [56, 29], [42, 29], [42, 61], [22, 61], [22, 29], [8, 29]])];
const mira = m => [anillo(m, 32, 32, 18, 23.5), rect(m, 29.7, 0, 4.6, 20), rect(m, 29.7, 44, 4.6, 20), rect(m, 0, 29.7, 20, 4.6), rect(m, 44, 29.7, 20, 4.6), circ(m, 32, 32, 4)];
const libro = (m, b, g) => [poli(m, [[2, 12], [31, 17], [31, 61], [2, 54]]), poli(m, [[62, 12], [33, 17], [33, 61], [62, 54]]), poli('hueso', [[6, 9], [31, 14], [31, 54], [6, 48]]), poli('hueso', [[58, 9], [33, 14], [33, 54], [58, 48]]), ...[20, 28, 36].flatMap(y => [trazo(g, 11, y, 26, y + 3, 2.4), trazo(g, 38, y + 3, 53, y, 2.4)]), rect(b, 30, 12, 4, 49)];
const engranaje = m => [...Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return trazo(m, 32, 32, 32 + Math.cos(a) * 28, 32 + Math.sin(a) * 28, 11); }), circ(m, 32, 32, 21), circ(O, 32, 32, 10)];
const hombrera = (m, b) => [poli(b, [[2, 42], [6, 18], [23, 4], [45, 5], [60, 20], [63, 42], [53, 53], [11, 53]]), poli(m, [[9, 40], [12, 21], [26, 10], [43, 11], [54, 23], [56, 40], [49, 46], [15, 46]])];
const puno = (m, b) => [rect(b, 17, 47, 30, 14), poli(m, [[10, 15], [54, 15], [57, 38], [48, 49], [16, 49], [8, 38]]), ...[20.5, 31, 41.5].map(x => rect(O, x, 15, 2.4, 15)), poli(m, [[8, 32], [36, 32], [40, 42], [11, 43]]), trazo(O, 10, 31.5, 36, 31.5, 2)];
const escudo = (m, b) => [poli(b, [[8, 6], [56, 6], [56, 32], [48, 51], [32, 63], [16, 51], [8, 32]]), poli(m, [[13, 11], [51, 11], [51, 32], [44, 47], [32, 57], [20, 47], [13, 32]])];
const bota = (m, b) => [poli(m, [[16, 3], [39, 3], [39, 33], [56, 42], [60, 55], [12, 55], [16, 33]]), rect(b, 14, 5, 27, 7), rect(b, 10, 54, 51, 7), rect(O, 16, 23, 23, 2.4)];
const granada = (m, b) => [circ(m, 32, 39, 21), rect(b, 25, 8, 14, 13), trazo(b, 37, 10, 55, 24, 4.4), rect(O, 13, 37, 38, 3), rect(O, 30.5, 20, 3, 38), rect(O, 14, 46, 36, 2.4)];
const estrella = (m, n = 5, r1 = 30, r2 = 12) => [poli(m, Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? r2 : r1; return [32 + Math.cos(a) * r, 32 + Math.sin(a) * r]; }))];
const muro = m => [[3, 6, 27, 15], [33, 6, 28, 15], [3, 24, 14, 15], [20, 24, 27, 15], [50, 24, 11, 15], [3, 42, 27, 15], [33, 42, 28, 15]].map(([x, y, w, h]) => rect(m, x, y, w, h));
const capucha = (m, o) => [poli(m, [[32, 1], [51, 15], [60, 62], [4, 62], [13, 15]]), poli(O, [[32, 13], [44, 24], [46, 43], [32, 54], [18, 43], [20, 24]]), poli(o, [[22, 31], [30, 33], [29, 36], [23, 35]]), poli(o, [[42, 31], [34, 33], [35, 36], [41, 35]])];
const laurel = m => [0, 1, 2, 3, 4].flatMap(i => { const a = (196 + i * 20) * Math.PI / 180, x = 32 + Math.cos(a) * 27, y = 32 - Math.sin(a) * 27; return [elip(m, x, y, 6, 4.4), elip(m, 64 - x, y, 6, 4.4)]; });
const cruz = m => [rect(m, 23, 3, 18, 58), rect(m, 5, 21, 54, 17)];
const rosario = (m, b) => [...Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return circ(m, 32 + Math.cos(a) * 25, 32 + Math.sin(a) * 25, 4); }), ...t(cruz(b), { s: .55 })];
const estela = (m, xs = [16, 30, 44]) => xs.map((y, i) => trazo(m, 1, y, 15 + (i % 2) * 5, y, 4.4));
const taladro = (m, b) => [poli(m, [[32, 62], [14, 24], [50, 24]]), ...[30, 39, 48].map((y, i) => trazo(O, 18 + i * 4, y, 46 - i * 4, y + 5, 2.4)), rect(b, 12, 8, 40, 17)];

/* ---------- habilidades compartidas: (paleta) => formas ---------- */
const COMUNES = {
  Astartes: c => [t(alas(c.p), { y: -3, s: 1 }), t(yelmo(c.a, c.g, c.b), { y: 5, s: .8 })],
  'Fisiología transhumana': c => [t(corazon('sangre'), { x: -8, y: 1, s: .82 }), t(corazon(c.a), { x: 12, y: 7, s: .66 }), t(rayo(c.g), { x: -8, y: 3, s: .4 })],
  'Y no conocerán el miedo': c => [t(laurel(c.b), { s: 1.05 }), t(yelmo(c.a, c.g, c.b), { y: -1, s: .74 })],
};
COMUNES.granadaHumo = c => [t([circ('piedra', 16, 30, 13), circ('piedra', 34, 18, 16), circ('piedra', 50, 32, 12), rect('piedra', 16, 30, 34, 13)], { y: -3, s: 1.05 }), t(granada(c.a, c.b), { y: 12, s: .62 })];
COMUNES.granadaAturdidora = c => [t(estrella(c.g, 10, 32, 17), {}), t(granada('hierro', c.b), { s: .66 })];
// quién tiene cada compartida (y su paleta)
const REPARTO = { Astartes: ['am', 'gn', 'mp', 'cg', 'el', 'ad'], 'Fisiología transhumana': ['am', 'cg', 'el'], 'Y no conocerán el miedo': ['am', 'cg'],
  granadaHumo: Object.keys(P), granadaAturdidora: Object.keys(P) };

/* ---------- habilidades propias ---------- */
const { a, b, g, p } = P.am;
const S = {
  am: {
    // ardides de estrategia
    'Doctrina de combate': [t(libro(a, b, 'sangre'), { y: 7, s: .95 }), t(espada('acero', b), { y: -5, s: .82 })],
    'Tácticas flexibles': [t(galones(b, 3), { x: -11, y: -1, s: .74 }), t(flecha(p), { x: 14, y: -12, s: .5 }), t(flecha('sangre'), { x: 14, y: 14, r: 180, s: .5 })],
    Indomitus: [t(alas(p), { y: -8, s: .95 }), t(espada('acero', b), { r: 180, y: 4, s: .95 }), t(calavera(b, g), { y: -9, s: .46 })],
    // ardides de tiroteo
    'Ajustar doctrina': [t(engranaje(b), {}), t(espada('acero', 'sangre'), { r: 42, s: .98 })],
    'Asalto de choque': [t(estrella(g, 9, 31, 17), { x: 9, y: -9, s: .82 }), t(puno(a, b), { x: -4, y: 6, r: 24, s: .84 })],
    'Ira de venganza': [t(llama('rojo', g), {}), t(calavera(p, 'rojo'), { y: 10, s: .66 })],
    // doctrinas
    devastadora: [t(bolter('hierro', b), { x: -3, y: 5, s: .9 }), t(estrella(g, 8, 30, 14), { x: 21, y: -10, s: .42 })],
    tactica: [t(escudo(a, b), {}), t(flecha(g), { y: -3, s: .56 })],
    asalto: [t(sierra('acero', a, b), { r: -38, x: -3, s: .95 }), t(sierra('acero', 'sangre', b), { r: 38, x: 3, s: .95 })],
    // tácticas de capítulo
    agresivos: [t(sierra('acero', 'sangre', b), { r: 40, s: 1.05 }), ...[[12, 14, 3], [18, 24, 2], [9, 27, 2.2], [24, 10, 1.8]].map(([x, y, r]) => circ('rojo', x, y, r))],
    duelistas: [t(espada('acero', b), { r: 42, s: 1.02 }), t(espada('acero', b), { r: -42, s: 1.02 }), t(estrella(g, 4, 28, 6), { y: -9, s: .42 })],
    resueltos: [t(rosario(b, a), {})],
    sigilosos: [t(capucha(a, g), {})],
    moviles: [t(bota(a, b), { x: 7, s: .84 }), ...estela(g)],
    robustos: [t(hombrera(a, b), { y: -1 }), t(calavera(p, O), { y: -4, s: .48 })],
    tiradores: [t(bolter('hierro', a), { y: 10, s: .82 }), t(mira('rojo'), { x: 6, y: -8, s: .74 })],
    asedios: [t(muro('piedra'), {}), t(taladro('acero', b), { s: .8, y: 2 })],
    // reglas de cada agente
    'Líder heroico': [t(laurel(b), { s: 1.05 }), t(estrella(g, 5, 30, 13), { y: -2, s: .72 })],
    'Aura de hierro': [t([anillo(g, 32, 32, 27, 30.5), anillo(b, 32, 32, 20, 23)], {}), t(cruz('hierro'), { s: .52 })],
    'Guerra según las doctrinas': [t(libro('sangre', b, a), { y: 4, s: .98 }), t(galones(b, 2), { y: -6, s: .5 })],
    'Veterano del Capítulo': [t(yelmo(a, 'rojo', p), { y: 3, s: .86 }), t(laurel(b), { y: 6, s: 1.02 })],
    Granadero: [t(granada('sangre', b), { x: -11, y: 5, s: .72 }), t(granada('hierro', b), { x: 12, y: -4, s: .66 })],
    'Capa de camuflaje': [t(capucha('jade', g), { x: -7, s: .9 }), t(bolter('hierro', 'piedra'), { x: 9, y: 16, r: -14, s: .6 })],
    optica: [t([poli('hueso', [[1, 32], [16, 17], [32, 12], [48, 17], [63, 32], [48, 47], [32, 52], [16, 47]]), circ(a, 32, 32, 15)], {}), t(mira(g), { s: .56 })],
  },
};
for (const [n, eqs] of Object.entries(REPARTO)) for (const e of eqs) (S[e] ??= {})[n] = COMUNES[n](P[e]);

/* ---------- el fondo de cada facción: tono 0 (oscuro) a 3 de la rampa de su material, con tramado ---------- */
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(f => f.map(v => (v + .5) / 16 - .5));
const DIBUJO = {
  rayos: (x, y) => { const q = Math.atan2(y - 30, x - 32) / Math.PI * 9; return Math.floor(q + 18) % 2 ? .55 : 0; },
  relampagos: (x, y) => (Math.abs(x - 12 - Math.abs(y % 16 - 8)) < 1.6 || Math.abs(x - 46 - Math.abs((y + 6) % 14 - 7)) < 1.6 ? 1.5 : 0),
  pustulas: (x, y) => [[10, 12, 6], [52, 10, 5], [56, 40, 7], [8, 46, 7], [30, 6, 4], [38, 58, 5]].reduce((v, [cx, cy, r]) => { const d = Math.hypot(x - cx, y - cy); return d < r - 2 ? 1.3 : d < r ? -.8 : v; }, 0),
  circulos: (x, y) => { const d = Math.hypot(x - 32, y - 32); return Math.abs(d - 28) < 1.3 || Math.abs(d - 23) < .9 ? 1.3 : 0; },
  ventisca: (x, y) => ((x * 2 + y * 3) % 26 < 3 ? 1.2 : 0),
  llamas: (x, y) => (y > 44 + Math.sin(x / 4) * 7 + Math.sin(x / 9) * 4 ? 1.2 : 0),
};
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
function fondo(eq) {
  const [mat, dib] = P[eq].f, rampa = M[mat], marco = M[P[eq].b], px = Buffer.alloc(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x + .5) / U, Y = (y + .5) / U, d = Math.min(x, y, N - 1 - x, N - 1 - y);
    let c;
    if (d === 0) c = '#030303';
    else if (d === 1) c = marco[x === 1 || y === 1 ? 4 : 2];            // canto de metal con luz desde arriba a la izquierda
    else if (d === 2) c = marco[x === 2 || y === 2 ? 2 : 1];
    else if (d === 3) c = '#030303';
    else {
      const luz = 2.1 - Math.hypot(X - 32, Y - 30) / 17 + DIBUJO[dib](X, Y) + BAYER[y % 4][x % 4] * 1.3;
      c = rampa[Math.max(0, Math.min(3, Math.round(luz)))];
    }
    const i = (y * N + x) * 4; [px[i], px[i + 1], px[i + 2]] = rgb(c); px[i + 3] = 255;
  }
  return px;
}

/* ---------- hoja e índice ---------- */
const MARGEN = .8;            // la figura deja sitio al canto
const F = f => ({ m: f.m, f: (x, y) => f.f((x / U - 32) / MARGEN + 32, (y / U - 32) / MARGEN + 32) });
const lista = Object.entries(S).flatMap(([eq, o]) => Object.entries(o).map(([n, f]) => ({ eq, n, f: f.flat(9).map(F) })));
const filas = Math.ceil(lista.length / COLS), W = COLS * N, H = filas * N, hoja = Buffer.alloc(W * H * 4), indice = {}, vistos = new Map();
lista.forEach(({ eq, n, f }, i) => {
  const mat = K.rasterizar(f), firma = mat.join();
  if (vistos.has(firma)) throw new Error(`${eq}/${n} sale igual que ${vistos.get(firma)}`);
  vistos.set(firma, `${eq}/${n}`);
  const fig = K.sombrear(mat, (i + 5) * 131), px = fondo(eq);
  for (let k = 0; k < N * N; k++) { const al = fig[k * 4 + 3] / 255; if (al) for (let j = 0; j < 3; j++) px[k * 4 + j] = Math.round(Math.min(255, fig[k * 4 + j] * 1.22 + 7) * al + px[k * 4 + j] * (1 - al)); }
  const cx = (i % COLS) * N, cy = Math.floor(i / COLS) * N;
  for (let y = 0; y < N; y++) px.copy(hoja, ((cy + y) * W + cx) * 4, y * N * 4, (y + 1) * N * 4);
  (indice[eq] ??= {})[n] = i;
});
fs.writeFileSync(path.join(RAIZ, 'src/assets/ui/ardides.png'), png(hoja, W, H));
fs.writeFileSync(path.join(RAIZ, 'src/data/ardides-sprites.js'), `// Generado por scripts/ardides-sprites.mjs: el lugar de cada sprite en src/assets/ui/ardides.png (no editar a mano).
export const COLUMNAS = ${COLS}, FILAS = ${filas};
export const SPRITES = ${JSON.stringify(indice, null, 1)};
`);
console.log(lista.length, 'sprites ·', W, 'x', H, '·', Math.round(fs.statSync(path.join(RAIZ, 'src/assets/ui/ardides.png')).size / 1024), 'KB');

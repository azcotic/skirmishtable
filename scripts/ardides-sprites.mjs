/**
 * Iconos de las habilidades (src/assets/ui/ardides.webp, una sola hoja) y su índice (src/data/ardides-sprites.js).
 * Dibujo propio: cada habilidad combina dos o tres motivos (yelmo, bólter, llama, reloj...) sobre el fondo de su facción.
 *
 * Las habilidades que comparten varias facciones (COMUNES: Astartes, Fisiología transhumana...) son un solo dibujo que recibe
 * la paleta: mismo icono, distintos colores y fondo. Las propias de cada comando van en S.
 * Añadir una facción: su paleta y su fondo en P, y sus habilidades en S (por nombre del ardid o regla, o id de la acción).
 * Acabado (a gusto del usuario): icono de habilidad de fantasía «pintado»: un primer plano que llena el cuadro, sin contorno
 * negro, con pinceladas, sombras frías y luces cálidas, contraluz del color de la facción y un fondo encendido detrás.
 * Uso: node scripts/ardides-sprites.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { M, motor, png } from './pixelart-motor.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = 128, U = N / 64, COLS = 8;       // los motivos se dibujan en una rejilla de 64 y se amplían a 128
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
const bolter = (m, b) => [rect('acero', 46, 17, 15, 9), rect(O, 57, 19, 5, 5), poli(m, [[2, 15], [44, 15], [50, 19], [50, 30], [44, 37], [2, 37]]), poli(b, [[5, 18], [42, 18], [46, 21], [5, 21]]), rect('acero', 14, 10, 22, 4), rect('acero', 17, 13, 3, 4), rect('acero', 30, 13, 3, 4),
  rect(O, 27, 24, 13, 4), rect('oro', 28, 25, 10, 2), circ('oro', 10, 28, 3.6), poli(m, [[4, 37], [18, 37], [14, 58], [1, 58]]), trazo(O, 5, 44, 15, 44, 1.6), trazo(O, 4, 50, 14, 50, 1.6), poli(b, [[25, 37], [39, 37], [44, 61], [31, 62]]), trazo(O, 28, 45, 40, 44, 1.6), trazo(O, 30, 53, 42, 52, 1.6), anillo(m, 21.5, 40, 3.4, 5.6)];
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
const bota = (m, b) => [poli(m, [[16, 3], [39, 3], [38, 31], [50, 37], [58, 44], [61, 55], [11, 55], [13, 40], [18, 31]]), elip(b, 28, 19, 8, 9), poli(m, [[40, 36], [52, 40], [58, 48], [44, 47]]), rect(b, 14, 5, 27, 7), rect(b, 10, 54, 51, 7), rect(O, 16, 23, 23, 2.4)];
const granada = (m, b) => [circ(m, 32, 39, 21), rect(b, 25, 8, 14, 13), trazo(b, 37, 10, 55, 24, 4.4), rect(O, 13, 37, 38, 3), rect(O, 30.5, 20, 3, 38), rect(O, 14, 46, 36, 2.4)];
const estrella = (m, n = 5, r1 = 30, r2 = 12) => [poli(m, Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? r2 : r1; return [32 + Math.cos(a) * r, 32 + Math.sin(a) * r]; }))];
const muro = m => [[3, 6, 27, 15], [33, 6, 28, 15], [3, 24, 14, 15], [20, 24, 27, 15], [50, 24, 11, 15], [3, 42, 27, 15], [33, 42, 28, 15]].map(([x, y, w, h]) => rect(m, x, y, w, h));
const capucha = (m, o) => [poli(m, [[32, 1], [51, 15], [60, 62], [4, 62], [13, 15]]), poli(O, [[32, 13], [44, 24], [46, 43], [32, 54], [18, 43], [20, 24]]), poli(o, [[22, 31], [30, 33], [29, 36], [23, 35]]), poli(o, [[42, 31], [34, 33], [35, 36], [41, 35]])];
// corona de laurel: un tallo a cada lado y hojas en punta, por fuera y por dentro
const laurel = m => [-1, 1].flatMap(l => { const R0 = 26, pos = (g, r = R0) => { const a = g * Math.PI / 180; return [32 + l * Math.sin(a) * r, 33 + Math.cos(a) * r]; };
  const tallo = quebrada(m, [4, 30, 56, 82, 108, 126].map(g => pos(g)), 2);
  const hojas = [12, 32, 52, 72, 92, 112].flatMap((g, i) => [7.5, -6.5].map(sal => { const [x, y] = pos(g), [px2, py2] = pos(g + 24, R0 + sal), dx = px2 - x, dy = py2 - y, n = Math.hypot(dx, dy), ox = -dy / n * 3.6, oy = dx / n * 3.6, cx = x + dx * .5, cy = y + dy * .5; return poli(m, [[x, y], [cx + ox, cy + oy], [px2, py2], [cx - ox, cy - oy]]); }));
  return [...tallo, ...hojas]; });
// humo: bocanadas de dos tonos, las de delante más claras
const humo = () => [[14, 34, 11], [50, 32, 12], [31, 16, 13], [44, 17, 10], [19, 20, 10]].map(([x, y, r]) => circ('acero', x, y, r)).concat([[23, 32, 12], [40, 34, 12], [31, 24, 10], [12, 41, 7], [53, 42, 7]].map(([x, y, r]) => circ('pluma', x, y, r)));
const cruz = m => [rect(m, 23, 3, 18, 58), rect(m, 5, 21, 54, 17)];
const rosario = (m, b) => [...Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return circ(m, 32 + Math.cos(a) * 25, 32 + Math.sin(a) * 25, 4); }), ...t(cruz(b), { s: .55 })];
const estela = (m, xs = [16, 30, 44]) => xs.map((y, i) => trazo(m, 1, y, 15 + (i % 2) * 5, y, 4.4));
const taladro = (m, b) => [poli(m, [[32, 62], [14, 24], [50, 24]]), ...[30, 39, 48].map((y, i) => trazo(O, 18 + i * 4, y, 46 - i * 4, y + 5, 2.4)), rect(b, 12, 8, 40, 17)];

/* ---------- habilidades compartidas: (paleta) => formas ---------- */
const COMUNES = {
  Astartes: c => [t(alas(c.p), { y: -6, s: 1.12 }), t(yelmo(c.a, c.g, c.b), { y: 5, s: 1 })],
  'Fisiología transhumana': c => [t(corazon('sangre'), { x: -8, y: 1, s: .82 }), t(corazon(c.a), { x: 12, y: 7, s: .66 }), t(rayo(c.g), { x: -8, y: 3, s: .4 })],
  'Y no conocerán el miedo': c => [t(laurel(c.b), { s: 1.04 }), t(yelmo(c.a, c.g, c.b), { y: -1, s: .8 })],
};
COMUNES.granadaHumo = c => [t(humo(), { y: -3, s: 1.08 }), t(granada(c.a, c.b), { y: 12, s: .66 })];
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
    devastadora: [t(estrella(g, 9, 31, 12), { x: 20, y: -16, s: .8 }), t(bolter('hierro', b), { x: -5, y: 5, r: -24, s: 1.05 })],
    tactica: [t(escudo(a, b), { r: -10, s: 1.02 }), t(flecha(g), { x: 1, y: -3, r: -10, s: .56 })],
    asalto: [t(sierra('acero', a, b), { r: -38, x: -3, s: .95 }), t(sierra('acero', 'sangre', b), { r: 38, x: 3, s: .95 })],
    // tácticas de capítulo
    agresivos: [t(sierra('acero', 'sangre', b), { r: 40, s: 1.05 }), ...[[12, 14, 3], [18, 24, 2], [9, 27, 2.2], [24, 10, 1.8]].map(([x, y, r]) => circ('rojo', x, y, r))],
    duelistas: [t(espada('acero', b), { r: 42, s: 1.02 }), t(espada('acero', b), { r: -42, s: 1.02 }), t(estrella(g, 4, 28, 6), { y: -9, s: .42 })],
    resueltos: [t(rosario(b, a), {})],
    sigilosos: [t(capucha(a, g), { y: 4, s: 1.12 })],
    moviles: [t(bota(a, b), { x: 7, s: .84 }), ...estela(g)],
    robustos: [t(hombrera(a, b), { y: -1 }), t(calavera(p, O), { y: -4, s: .48 })],
    tiradores: [t(bolter('hierro', a), { y: 10, s: .82 }), t(mira('rojo'), { x: 6, y: -8, s: .74 })],
    asedios: [t(muro('piedra'), {}), t(taladro('acero', b), { s: .8, y: 2 })],
    // reglas de cada agente
    'Líder heroico': [t(laurel(b), { s: 1.05 }), t(estrella(g, 5, 30, 13), { y: -2, s: .72 })],
    'Aura de hierro': [t([anillo(g, 32, 32, 27, 30.5), anillo(b, 32, 32, 20, 23)], {}), t(cruz('hierro'), { s: .52 })],
    'Guerra según las doctrinas': [t(libro('sangre', b, a), { y: 4, s: .98 }), t(galones(b, 2), { y: -6, s: .5 })],
    'Veterano del Capítulo': [t(yelmo(a, 'rojo', p), { y: 1, s: .9 }), t(laurel(b), { y: 6, s: 1.02 })],
    Granadero: [t(granada('sangre', b), { x: -11, y: 5, s: .72 }), t(granada('hierro', b), { x: 12, y: -4, s: .66 })],
    'Capa de camuflaje': [t(capucha('jade', g), { x: -4, y: 3, s: 1.08 }), t(bolter('hierro', 'piedra'), { x: 10, y: 18, r: -24, s: .74 })],
    optica: [t([poli('hueso', [[1, 32], [16, 17], [32, 12], [48, 17], [63, 32], [48, 47], [32, 52], [16, 47]]), circ(a, 32, 32, 15)], {}), t(mira(g), { s: .56 })],
  },
};
for (const [n, eqs] of Object.entries(REPARTO)) for (const e of eqs) (S[e] ??= {})[n] = COMUNES[n](P[e]);

/* ---------- color ---------- */
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const RGB = Object.fromEntries(Object.entries(M).map(([k, r]) => [k, r.slice(0, 5).map(rgb)]));
const mezcla = (p, q, f) => p.map((v, k) => v + (q[k] - v) * f);
const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const tono = (mat, v) => { const q = lim(v, 0, 4), i = Math.min(3, Math.floor(q)), r = RGB[mat]; return mezcla(r[i], r[i + 1], q - i); };
// más saturado y con más contraste, como una ilustración
const graduar = c => { const g = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map(v => { const x = lim((g + (v - g) * 1.3) / 255); return 255 * (x * .45 + (x * x * (3 - 2 * x)) * .55) * 1.12; }); };

/* ---------- ruido y pinceladas ---------- */
const azar2 = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const ruido = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (azar2(i, j, z) * (1 - a) + azar2(i + 1, j, z) * a) * (1 - b) + (azar2(i, j + 1, z) * (1 - a) + azar2(i + 1, j + 1, z) * a) * b; };
const fbm = (x, y, z) => ruido(x, y, z) * .5 + ruido(x * 2.1, y * 2.1, z + 7) * .3 + ruido(x * 4.3, y * 4.3, z + 13) * .2;
// trazo de pincel: ruido estirado en una dirección que va cambiando
const pincel = (x, y, z) => { const a = .9 + fbm(x / 40, y / 40, z) * 1.6, c = Math.cos(a), n = Math.sin(a); return fbm((x * c + y * n) / 16, (-x * n + y * c) / 3.4, z + 3) - .5; };

/* ---------- la figura ---------- */
const SS = 3, BISEL = 15;
const METAL = new Set(['acero', 'oro', 'hierro', 'ceramita', 'oxido', 'jade', 'noche']);
function figura(formas) {
  const mat = new Array(N * N).fill(null), cob = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cuenta = new Map(); let llenos = 0;
    for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) {
      let m = null; const X = x + (b + .5) / SS, Y = y + (a + .5) / SS;
      for (let q = formas.length - 1; q >= 0; q--) if (formas[q].f(X, Y)) { m = formas[q].m; break; }
      if (m) { llenos++; cuenta.set(m, (cuenta.get(m) || 0) + 1); }
    }
    let n = 0; for (const [m, c] of cuenta) if (c > n) { n = c; mat[y * N + x] = m; }
    cob[y * N + x] = llenos / (SS * SS);
  }
  return { mat, cob };
}
// desenfoque gaussiano (dos pasadas) de un mapa de N x N
function difuminar(m, r) {
  const k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (r * r * .32)); k.push(v); t += v; }
  const pasa = (src, dx, dy) => { const o = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0; for (let i = -r; i <= r; i++) { const X = lim(x + dx * i, 0, N - 1), Y = lim(y + dy * i, 0, N - 1); a += src[Y * N + X] * k[i + r]; } o[y * N + x] = a / t; } return o; };
  return pasa(pasa(m, 1, 0), 0, 1);
}
// distancia al borde de la región de cada material (transformada en dos barridos)
function distancias(mat) {
  const d = new Float32Array(N * N).fill(999), at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? undefined : mat[y * N + x]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const m = at(x, y); if (!m || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const q = at(x + a, y + b); return q !== undefined && q !== m; })) d[y * N + x] = m ? .5 : 0; }
  const ve = (x, y, l) => { let v = d[y * N + x]; for (const [a, b, c] of l) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < N && Y < N) v = Math.min(v, d[Y * N + X] + c); } d[y * N + x] = v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) ve(x, y, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.41], [1, -1, 1.41]]);
  for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) ve(x, y, [[1, 0, 1], [0, 1, 1], [1, 1, 1.41], [-1, 1, 1.41]]);
  return d;
}

/* ---------- pintar un icono: fondo encendido, sombra, figura y resplandores ---------- */
const suave = (d, a) => lim(1 - Math.abs(d) / a);
const DIBUJO = {   // el motivo del fondo de cada facción (rejilla de 64), 0 a 1
  rayos: (x, y) => { const q = Math.atan2(y - 30, x - 32) / Math.PI * 8; return lim(.5 + Math.sin(q * Math.PI) * 1.2) * .8; },
  relampagos: (x, y) => suave(x - 10 - Math.abs(((y + 40) % 18) - 9), 2) + suave(x - 45 - Math.abs(((y + 47) % 16) - 8), 2),
  pustulas: (x, y) => [[9, 12, 9], [55, 9, 8], [57, 44, 10], [7, 48, 9], [31, 4, 6], [38, 60, 7]].reduce((v, [cx, cy, r]) => Math.max(v, lim(1 - Math.hypot(x - cx, y - cy) / r)), 0),
  circulos: (x, y) => { const d = Math.hypot(x - 32, y - 32); return suave(d - 28, 1.6) + suave(d - 21, 1.1) * .7; },
  ventisca: (x, y) => suave(((x * 2 + y * 3 + 200) % 22) - 11, 3) * .8,
  llamas: (x, y) => lim((y - 40 - Math.sin(x / 4) * 8 - Math.sin(x / 9) * 5) / 14),
};
function icono(formas, eq, z) {
  const { mat, cob } = figura(formas), pal = P[eq], [mf, dib] = pal.f, px = Buffer.alloc(N * N * 4), lienzo = new Array(N * N);
  const en = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? mat[y * N + x] : null);
  const luzC = RGB[pal.g], halo = RGB[pal.a];
  const lleno = Float32Array.from(mat, m => (m ? 1 : 0)), sombra = difuminar(lleno, 10);
  // fondo: noche del color de la facción, encendida detrás de la figura, con pinceladas y su motivo
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x + .5) / U, Y = (y + .5) / U, r = Math.hypot(X - 34, Y - 30) / 40, p = pincel(x, y, z);
    let c = tono(mf, 2.7 - r * 2.3 + p * 1.7);
    c = mezcla(c, halo[3], lim(.62 - r * .75 + p * .45) * .8);
    c = mezcla(c, luzC[2], lim(DIBUJO[dib](X + p * 5, Y + p * 5) * (.42 - r * .16)));
    c = mezcla(c, luzC[3], lim(.32 - r * .75) * .75);
    lienzo[y * N + x] = c;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {            // sombra que despega la figura
    const v = sombra[lim(y - 5, 0, N - 1) * N + lim(x - 4, 0, N - 1)];
    lienzo[y * N + x] = mezcla(lienzo[y * N + x], mezcla(RGB[mf][0], [0, 0, 6], .5), lim(v * 1.1) * .8);
  }
  // relieve
  const d = distancias(mat), alto = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) if (mat[i]) alto[i] = Math.sqrt(1 - (1 - Math.min(d[i], BISEL) / BISEL) ** 2);
  const liso = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const m = en(x, y); if (!m) continue; let a = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (en(x + dx, y + dy) === m) { a += alto[(y + dy) * N + x + dx]; n++; } liso[y * N + x] = a / n; }
  const h = (x, y, m, o) => (x < 0 || y < 0 || x >= N || y >= N ? o : en(x, y) === m ? liso[y * N + x] : 0);
  const emite = new Float32Array(N * N); let colorLuz = null;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const m = en(x, y); if (!m) continue;
    const i = y * N + x, a = liso[i], brilla = M[m][5] === 1, p = pincel(x * 1.15, y * 1.15, z + 31), g = fbm(x / 5, y / 5, z + 51) - .5;
    const gx = h(x + 1, y, m, a) - h(x - 1, y, m, a), gy = h(x, y + 1, m, a) - h(x, y - 1, m, a), l = Math.hypot(gx, gy, .2);
    let c;
    if (brilla) { c = mezcla(tono(m, 2 + a * 2 + p * 1.1), [255, 255, 245], lim(a * 1.35 - .62) * .75); emite[i] = 1; colorLuz ??= m; }
    else if (m === O) c = mezcla([5, 7, 12], RGB[mf][2], lim(a * .3 + p * .5));
    else {
      const dif = (gx * .6 + gy * .72 + .2 * .62) / l, contra = lim((-gx * .75 - gy * .5) / l - .1);
      const caida = 1 - (x * .35 + y * .65) / N;                                     // lo de abajo se hunde en la sombra
      let v = .85 + dif * 1.75 + caida * 1.15 + p * 1.25 + g * .55;
      if (METAL.has(m)) v += lim(dif - .8) * 7 + (fbm((x + y) / 9, (x - y) / 30, z + 71) > .63 ? .55 : 0);
      c = tono(m, v);
      c = mezcla(c, [18, 12, 58], lim(1.35 - v) * .42);                             // sombras frías
      c = mezcla(c, [255, 238, 196], lim(v - 3.25) * .5);                           // luces cálidas
      c = mezcla(c, luzC[3], contra * .62);                                         // contraluz del color de la facción
      const roce = (en(x - 2, y) !== m || en(x, y - 2) !== m) && x > 2 && y > 2;     // canto gastado que coge la luz
      if (roce) c = mezcla(c, RGB[m][4], .35 + p * .5);
    }
    lienzo[i] = mezcla(lienzo[i], c, cob[i]);
  }
  // lo que emite luz baña lo que tiene alrededor
  if (colorLuz) { const cerca = difuminar(emite, 7), lejos = difuminar(emite, 20), q = RGB[colorLuz][3]; for (let i = 0; i < N * N; i++) { const v = emite[i] ? .12 : cerca[i] * .75 + lejos[i] * .6; lienzo[i] = lienzo[i].map((w, k) => w + (255 - w) * lim(q[k] / 255 * v)); } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, b = Math.min(x, y, N - 1 - x, N - 1 - y), claro = Math.min(x, y) <= Math.min(N - 1 - x, N - 1 - y);
    let c = graduar(lienzo[i]);
    c = c.map(v => v * (1 - lim(Math.hypot(x / N - .5, y / N - .5) * 1.5 - .5) * .75));  // viñeta
    if (b < 4) c = tono(pal.b, [claro ? 2.6 : 1.2, claro ? 3.9 : 2.2, claro ? 2.8 : 1.6, claro ? 1.2 : 2.6][b]);
    else if (b < 8) c = c.map(v => v * (.45 + (b - 4) * .14));                       // el marco hunde el dibujo
    for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.round(lim(c[k], 0, 255));
    px[i * 4 + 3] = 255;
  }
  return { px, firma: mat.join() };
}

/* ---------- hoja e índice ---------- */
const MARGEN = 1.04;           // la figura deja sitio al canto
const F = f => ({ m: f.m, f: (x, y) => f.f((x / U - 32) / MARGEN + 32, (y / U - 32) / MARGEN + 32) });
const lista = Object.entries(S).flatMap(([eq, o]) => Object.entries(o).map(([n, f]) => ({ eq, n, f: f.flat(9).map(F) })));
const filas = Math.ceil(lista.length / COLS), W = COLS * N, H = filas * N, hoja = Buffer.alloc(W * H * 4), indice = {}, vistos = new Map();
lista.forEach(({ eq, n, f }, i) => {
  const { px, firma } = icono(f, eq, (i + 3) * 17);
  if (vistos.has(firma)) throw new Error(`${eq}/${n} sale igual que ${vistos.get(firma)}`);
  vistos.set(firma, `${eq}/${n}`);
  const cx = (i % COLS) * N, cy = Math.floor(i / COLS) * N;
  for (let y = 0; y < N; y++) px.copy(hoja, ((cy + y) * W + cx) * 4, y * N * 4, (y + 1) * N * 4);
  (indice[eq] ??= {})[n] = i;
});
// la hoja va incrustada en la página: se guarda en WebP (la quinta parte que en PNG), convertida por el Chromium de las pruebas
const nav = await chromium.launch(), pag = await nav.newPage();
const webp = await pag.evaluate(async u => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/webp', .84); }, 'data:image/png;base64,' + png(hoja, W, H).toString('base64'));
await nav.close();
fs.writeFileSync(path.join(RAIZ, 'src/assets/ui/ardides.webp'), Buffer.from(webp.split(',')[1], 'base64'));
fs.writeFileSync(path.join(RAIZ, 'src/data/ardides-sprites.js'), `// Generado por scripts/ardides-sprites.mjs: el lugar de cada sprite en src/assets/ui/ardides.webp (no editar a mano).
export const COLUMNAS = ${COLS}, FILAS = ${filas};
export const SPRITES = ${JSON.stringify(indice, null, 1)};
`);
console.log(lista.length, 'sprites ·', W, 'x', H, '·', Math.round(fs.statSync(path.join(RAIZ, 'src/assets/ui/ardides.webp')).size / 1024), 'KB');

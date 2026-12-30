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
import { fileURLToPath } from 'node:url';
import { motor, png } from './pixelart-motor.mjs';

const SALIDA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'ui');
const N = 64;

const { poli, espejo, circ, elip, anillo, trazo, rect, quebrada, rasterizar, sombrear } = motor(N);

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
// Mandrágoras: luna creciente tras una figura encapuchada de sombra, con ojos y llamas de fuego frío
E.md = [
  circ('abismo', 32, 32, 30), anillo('arcano', 34, 26, 17, 24, 150, 20),
  ...espejo('noche', [[32, 6], [22, 12], [15, 26], [17, 40], [8, 52], [6, 62], [32, 62]]),
  ...espejo('abismo', [[32, 15], [25, 20], [22, 31], [26, 44], [32, 50]]),
  ...espejo('arcano', [[23.5, 27], [30, 31], [29.5, 34.5], [24.5, 32]]),
  ...espejo('arcano', [[13, 60], [11, 50], [15, 53], [15, 42], [20, 50], [21, 60]]),
  ...espejo('hierro', [[27, 40], [28.5, 46], [30, 40]]),
];

// Aguijones Alados Véspid: insecto de caza de frente, alas tendidas, tórax acorazado, ojos y aguijón que brillan
E.av = [
  circ('abismo', 32, 32, 29),
  ...espejo('acero', [[29, 26], [14, 7], [3, 9], [1, 17], [9, 25], [28, 32]]), ...espejo('hierro', [[28, 28], [6, 12], [7, 15], [27, 31]]),
  ...espejo('acero', [[28, 33], [9, 30], [3, 37], [8, 43], [28, 38]]), ...espejo('hierro', [[27, 35], [8, 36], [9, 38], [27, 37]]),
  ...espejo('hierro', [[29, 15], [22, 3], [24, 2], [31, 13]]),
  poli('oro', [[32, 60], [27, 48], [25, 38], [28, 28], [36, 28], [39, 38], [37, 48]]),
  rect('abismo', 26, 36, 12, 2), rect('abismo', 26.5, 42, 11, 2), rect('abismo', 28, 48, 8, 2),
  poli('oro', [[32, 30], [23, 21], [25, 13], [32, 10], [39, 13], [41, 21]]),
  ...espejo('rojo', [[30, 22], [24, 20], [25.5, 15.5], [30, 18]]),
];

// Mántifex: cresta de quitina con guadañas que se cierran, fauces de agujas y ojos que brillan, saliendo de la tierra
E.mx = [
  circ('abismo', 32, 32, 29),
  ...espejo('hueso', [[27, 34], [12, 26], [5, 12], [8, 7], [13, 19], [28, 28]]), ...espejo('hueso', [[27, 40], [10, 40], [3, 30], [5, 25], [13, 34], [28, 34]]),
  ...espejo('rosa', [[31, 4], [24, 9], [20, 20], [22, 33], [27, 42], [31, 45]]),
  ...espejo('abismo', [[31, 8], [28, 12], [27, 22], [31, 26]]),
  ...espejo('rojo', [[29, 29], [23, 25], [23, 28], [28, 32]]),
  ...espejo('hueso', [[31, 36], [28, 35], [29, 44]]), ...espejo('hueso', [[27, 36], [24.5, 35], [26, 42]]),
  ...espejo('piedra', [[31, 50], [20, 47], [8, 52], [14, 58], [31, 61]]),
];

// Legión de los Condenados: calavera con yelmo roto envuelta en llamas, sobre dos huesos
E.lc = [
  circ('abismo', 32, 32, 29),
  poli('rojo', [[32, 1], [37, 12], [43, 6], [45, 17], [54, 14], [52, 26], [60, 28], [55, 40], [57, 50], [46, 52], [32, 58], [18, 52], [7, 50], [9, 40], [4, 28], [12, 26], [10, 14], [19, 17], [21, 6], [27, 12]]),
  poli('oro', [[32, 8], [36, 17], [42, 13], [44, 23], [51, 22], [49, 34], [52, 42], [42, 48], [32, 53], [22, 48], [12, 42], [15, 34], [13, 22], [20, 23], [22, 13], [28, 17]]),
  ...espejo('hueso', [[32, 16], [22, 18], [16, 27], [17, 37], [22, 42], [24, 50], [32, 52]]),
  ...espejo('abismo', [[29, 30], [20, 28], [20, 35], [26, 38], [30, 35]]),
  ...espejo('rojo', [[27, 31], [23, 31], [23, 34], [27, 34]]),
  ...espejo('abismo', [[31.5, 37], [29, 42], [31.5, 43]]),
  rect('abismo', 26, 46, 12, 1.4), rect('abismo', 28.4, 44, 1.2, 7), rect('abismo', 31.4, 44, 1.2, 7), rect('abismo', 34.4, 44, 1.2, 7),
];
// Peña de Noblez: mandíbula de hierro con colmillos y casco con cuernos, dos rebanadoras cruzadas detrás
E.nz = [
  circ('abismo', 32, 32, 29),
  ...espejo('acero', [[30, 40], [8, 8], [3, 14], [6, 22], [26, 46]]), ...espejo('hierro', [[20, 50], [27, 42], [30, 46], [23, 55]]),
  ...espejo('hueso', [[22, 20], [10, 14], [6, 3], [15, 9], [26, 14]]),
  ...espejo('hierro', [[32, 10], [23, 12], [18, 21], [18, 28], [32, 28]]),
  ...espejo('oro', [[32, 24], [17, 25], [17, 29], [32, 29]]),
  ...espejo('noche', [[32, 28], [20, 28], [20, 36], [32, 38]]),
  ...espejo('rojo', [[29, 34], [22, 30], [22, 33], [28, 36]]),
  ...espejo('hierro', [[32, 40], [16, 36], [15, 48], [22, 57], [32, 59]]),
  ...espejo('hueso', [[25, 48], [18, 46], [20, 33]]), ...espejo('hueso', [[31, 47], [27, 47], [29, 40]]),
];

fs.mkdirSync(SALIDA, { recursive: true });
let semilla = 11;
for (const [k, formas] of Object.entries(E)) {
  fs.writeFileSync(path.join(SALIDA, `emb-${k}.png`), png(sombrear(rasterizar(formas), semilla++ * 97), N, N));
  console.log(`emb-${k}.png`);
}

/**
 * Los mapas de la campaña del Red Terror: las mismas piezas de Volkus, colocadas como en las misiones oficiales. Cada pieza es
 * [clave, x, y, giro, escala] en pulgadas de la mesa (30 × 22, tu borde a la izquierda). Solo posiciones; las medidas del
 * terreno salen de fine-pieces.js y volkus-pieces.js, como en los demás mapas.
 *
 * zonas: tu zona de descenso (`mas`: otros rectángulos que la completan) y las de los ANJ (se numeran en la misión) · bordeSalida: x por
 * donde se escapa · objetivos: [x, y] de cada marcador.
 */
const P = { A: ['31A59AADFE3AB5A2', 1.02], B: ['CBEB9D46D0A30182', 1], C: ['329CEBBDF7CA55AE', 1.13], D: ['4D2F38A31D165FA8', 1.13],
  E: ['5B84E393C179222E', 1.18], F: ['7EAB718986CB6FCE', 1.25], G: ['D89DFA2BC6FAF24E', 1.15], H: ['D516D672AD00F4E9', 1.1],
  I: ['5F6869039198593C', 1.15], J: ['7800BDC2BED78D48', 1.15], K: ['FC33155AB0F2D38C', 1.15], L: ['E6D612B8D6752812', 1.1],
  M: ['469DF7AB2CD02822', 1], N: ['F8E4285F7033E562', 1] };
const SUPERFICIE = ['06EC984208223D38', 0, 0, 0, 0.83, -9.52, 0, 0, 1, 0.61];
// al formato de los trazados de Volkus (posiciones de TTS), para que la mesa 3D los monte igual
const items = piezas => [SUPERFICIE, ...Object.entries(piezas).map(([l, [x, y, a]]) => { const [k, s] = P[l]; return [k, +(x - 15).toFixed(3), +(11 - y).toFixed(3), 180 - a, s, 0.96, 0, 0, s, s]; })];

export const MAPAS_PVE = {
  devlan3: { nick: 'Devlan 3', name: 'Devlan · 3', items: items({
    A: [20.85, 15.95, 0], B: [6, 5.95, 270], C: [10.4, 16.6, 0], D: [19, 5.4, 0], E: [3.5, 17.1, 90], F: [23.4, 3, 180],
    G: [27.5, 9.55, 90], H: [14.45, 10.7, 90], I: [15.1, 18.3, 90], J: [27.65, 18.85, 90], K: [14.97, 1.95, 90],
    L: [2.95, 4.2, 90], M: [22.4, 18.85, 0], N: [7.5, 2.45, 90] }),
    zonas: { tuya: { x: 0, y: 0, w: 2, h: 22 }, anj: [{ x: 15, y: 0, w: 13, h: 3 }, { x: 28, y: 0, w: 2, h: 22 }, { x: 15, y: 19, w: 13, h: 3 }] },
    bordeSalida: 30 },
  devlan4: { nick: 'Devlan 4', name: 'Devlan · 4', items: items({
    A: [26.85, 3.98, 0], B: [15, 11.02, 180], C: [24.65, 17, 180], D: [3.38, 8.05, 90], E: [4.49, 18.98, 270], G: [22.5, 11.02, 0],
    H: [15.05, 4.1, 0], I: [14.98, 17.4, 0], J: [16.37, 11, 90], K: [26.96, 14.64, 0], L: [17, 8.23, 0], M: [28.4, 6.9, 0], N: [18.55, 12.6, 0] }),
    zonas: { tuya: { x: 0, y: 16, w: 5.9, h: 6 }, anj: [{ x: 24, y: 0, w: 6, h: 8 }] },
    objetivos: [[14.98, 2.83], [3.79, 5.23], [26.8, 5.23], [14.98, 11], [14.98, 19.25], [27.2, 16.2]] },
  devlan5: { nick: 'Devlan 5', name: 'Devlan · 5', items: items({
    A: [8.08, 2.94, 270], B: [26, 14.07, 180], C: [5.54, 15.1, 180], D: [19.98, 2.37, 0], E: [11.17, 16.6, 180], F: [13.4, 10.45, 180],
    G: [1.54, 10.5, 0], H: [9.3, 13.7, 135], I: [16, 20.2, 90], J: [18.36, 15.27, 90], K: [19.06, 7.63, 0], L: [28.06, 11.2, 0],
    M: [5.25, 4.4, 90], N: [29.6, 15.6, 0] }),
    zonas: { tuya: { x: 0, y: 11, w: 4, h: 11, mas: [{ x: 0, y: 18, w: 15, h: 4 }] }, anj: [{ x: 4, y: 0, w: 8, h: 6 }, { x: 18, y: 0, w: 8, h: 5 }, { x: 22, y: 10, w: 8, h: 8 }] } },
  devlan7: { nick: 'Devlan 7', name: 'Devlan · 7', items: items({
    A: [14.86, 11.08, 90], C: [26.56, 5.64, 90], D: [3.97, 6.65, 180], E: [26.95, 12.45, 0], F: [3.45, 11.92, 180], G: [7.5, 17.5, 0],
    H: [22.65, 17.55, 0], I: [15, 18, 0], J: [13.73, 4.4, 0], K: [16, 4.42, 0], M: [17.65, 9.6, 270] }),
    // la cuarta zona es el foso donde se esconde el Red Terror
    zonas: { tuya: { x: 0, y: 18, w: 30, h: 4, mas: [{ x: 0, y: 11, w: 6, h: 11 }, { x: 24, y: 11, w: 6, h: 11 }] }, anj: [{ x: 0, y: 0, w: 6, h: 4 }, { x: 12, y: 0, w: 6, h: 4 }, { x: 24, y: 0, w: 6, h: 4 }, { x: 11, y: 8, w: 8, h: 6 }] } },
  devlan8: { nick: 'Devlan 8', name: 'Devlan · 8', items: items({
    B: [3.95, 10.95, 0], C: [15.31, 18.52, 0], D: [14.28, 4, 90], E: [24.49, 19.32, 270], F: [25, 2.13, 90], G: [25.5, 12.45, 90],
    H: [25.5, 9.6, 90], I: [13.96, 10.97, 90], J: [21.35, 7.77, 90], K: [19.37, 13, 90], L: [1.96, 13.73, 0], N: [2.5, 6.35, 0] }),
    zonas: { tuya: { x: 0, y: 0, w: 13, h: 22 }, anj: [{ x: 26, y: 0, w: 4, h: 6 }, { x: 26, y: 8, w: 4, h: 6 }, { x: 26, y: 16, w: 4, h: 6 }] } },
  // tu zona, en el centro: dos fortalezas pegadas; los ANJ llegan por todo el borde
  devlan9: { nick: 'Devlan 9', name: 'Devlan · 9', items: items({
    A: [18.86, 10.87, 0], B: [11.97, 10.99, 180], E: [23, 16.53, 180], F: [23.44, 4.96, 180], G: [4.49, 16.47, 90], H: [5.37, 4.49, 0],
    I: [15, 2.95, 0], J: [4.36, 10.95, 90], K: [14.98, 17.57, 0], L: [14, 8.21, 0], M: [20.56, 14, 0], N: [15.5, 12.6, 0] }),
    zonas: { tuya: { x: 8, y: 7, w: 14, h: 8, territorio: { x: 4, y: 4, w: 22, h: 14 } }, anj: [{ x: 0, y: 0, w: 15, h: 4 }, { x: 15, y: 0, w: 15, h: 4 }, { x: 26, y: 4, w: 4, h: 14 }, { x: 15, y: 18, w: 15, h: 4 }, { x: 0, y: 18, w: 15, h: 4 }, { x: 0, y: 4, w: 4, h: 14 }] } },
};

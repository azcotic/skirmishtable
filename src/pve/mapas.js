/**
 * Los mapas de la campaña del Red Terror: las mismas piezas de Volkus, colocadas como en las misiones oficiales. Cada pieza es
 * [clave, x, y, giro, escala] en pulgadas de la mesa (30 × 22, tu borde a la izquierda). Solo posiciones; las medidas del
 * terreno salen de fine-pieces.js y volkus-pieces.js, como en los demás mapas.
 *
 * zonas: tu zona de descenso y las de los ANJ (se numeran en la misión) · bordeSalida: x por donde se escapa.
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
};

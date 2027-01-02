/**
 * Puertas de los edificios de Kill Zone Volkus (las 2 Fortalezas y las 2 Ruinas grandes).
 *
 * En la mesa esas puertas están cerradas, pero para las reglas son terreno ACCESIBLE: un agente
 * las atraviesa directo pagando 1″ más, y para la visión cuentan como terreno pesado. El trazado
 * de los escaneos (FINE_PIECES) solo guarda clase y altura de cada celda, sin distinguir una
 * puerta de un muro, así que las puertas se marcan aparte, por posición.
 *
 * PUERTAS_PIEZA[clave de pieza] = lista de rectángulos [x0, z0, x1, z1] en el MARCO DEL TRAZADO de
 * esa pieza (el mismo de su raster en fine-pieces.js: pulgadas a la escala típica s0, origen en el
 * origen del modelo). Solo se marcan las celdas de muro de esa pieza que caen dentro; el resto del
 * rectángulo se ignora, así que conviene pasarse un poco de ancho (la peana ha de caber).
 *
 * Piezas (ver volkus-pieces.js, names): Fortaleza = CBEB9D46D0A30182 y 31A59AADFE3AB5A2;
 * Ruina grande = 329CEBBDF7CA55AE y 4D2F38A31D165FA8. También la ruina grande de Armageddon (armageddon-pieces.js).
 *
 * Estado: calibradas a mano por el usuario con el editor de puertas (?editor=puertas), una puerta por pieza.
 *
 * Alternativa por mapa: un mapa puede traer `puertas: [[x0, y0, x1, y1], ...]` en coordenadas de
 * la mesa (pulgadas); world.js lo aplica con marcarAccesible() tras componer el terreno.
 */
export const PUERTAS_PIEZA = {
  "4D2F38A31D165FA8": [[-1.007, 1.922, 0.326, 2.255]],
  "329CEBBDF7CA55AE": [[-0.68, -2.592, 0.423, -2.285]],
  "CBEB9D46D0A30182": [[3.439, -0.545, 4.022, 0.756]],
  "31A59AADFE3AB5A2": [[0.175, -3.92, 1.611, -3.356]],
  "C1BE7616F8B69F6C": [[-3.55, -1.25, -2.65, -0.1]],   // Armageddon: la puerta roja de la ruina grande
};

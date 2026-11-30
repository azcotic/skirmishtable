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
 * Ruina grande = 329CEBBDF7CA55AE y 4D2F38A31D165FA8.
 *
 * Estado: PENDIENTE DE CALIBRAR. Las mallas de TTS no están en el repositorio y el raster no
 * distingue las puertas, así que la tabla va vacía hasta medirlas sobre la pieza (herramienta:
 * tools/, o `MAP.puertas` abajo para marcarlas ya sobre una mesa concreta).
 *
 * Alternativa por mapa: un mapa puede traer `puertas: [[x0, y0, x1, y1], ...]` en coordenadas de
 * la mesa (pulgadas); world.js lo aplica con marcarAccesible() tras componer el terreno.
 */
export const PUERTAS_PIEZA = {
  CBEB9D46D0A30182: [],
  "31A59AADFE3AB5A2": [],
  "329CEBBDF7CA55AE": [],
  "4D2F38A31D165FA8": [],
};

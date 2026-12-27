/**
 * El sprite de una habilidad (ardid, regla de agente, táctica o acción única): src/assets/ui/ardides.webp, una sola hoja que
 * genera scripts/ardides-sprites.mjs. El mismo icono cambia de colores y de fondo según la facción.
 * Las que aún no tienen dibujo llevan el emblema de su comando en el mismo marco (.sprite.sin en src/ardides.css).
 */
import { COLUMNAS, FILAS, SPRITES } from '../data/ardides-sprites.js';
import { emblemaDe } from './facciones.js';

const CLAVE = { '2591533422': 'cg' };   // Caballeros Grises: sin emblema propio todavía
const claveDe = idComando => CLAVE[idComando] || emblemaDe(idComando);
const indice = (id, idComando) => (SPRITES[claveDe(idComando)] || {})[id];

export const haySprite = (id, idComando) => indice(id, idComando) !== undefined;
// id: nombre oficial del ardid o la regla, o id de la acción, táctica o doctrina
export function sprite(id, idComando, clase = '') {
  const i = indice(id, idComando), e = emblemaDe(idComando);
  if (i === undefined) return `<span class="sprite sin ${clase}" aria-hidden="true"><i class="${e ? `emb-${e}` : ''}"></i></span>`;
  const x = (i % COLUMNAS) / (COLUMNAS - 1) * 100, y = Math.floor(i / COLUMNAS) / (FILAS - 1) * 100;
  return `<span class="sprite ${clase}" aria-hidden="true" style="background-size:${COLUMNAS * 100}% ${FILAS * 100}%;background-position:${x.toFixed(3)}% ${y.toFixed(3)}%"></span>`;
}

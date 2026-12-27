/**
 * El sprite de una habilidad (ardid, regla de agente, táctica o acción única): public/iconos/<facción>.webp, una hoja por facción que
 * genera scripts/ardides-sprites.mjs. El mismo icono cambia de colores y de fondo según la facción.
 * Las que aún no tienen dibujo llevan el emblema de su comando en el mismo marco (.sprite.sin en src/ardides.css).
 */
import { COLUMNAS, HOJAS, SPRITES } from '../data/ardides-sprites.js';
import { emblemaDe } from './facciones.js';

const CLAVE = { '2591533422': 'cg' };   // Caballeros Grises: sin emblema propio todavía
const claveDe = idComando => CLAVE[idComando] || emblemaDe(idComando);
// sin el costo ni el asterisco de las reglas de agente: «Tañido de gong (1 PA)», «Cazacabezas*»
export const nombreBase = id => String(id).replace(/\s*\([^)]*\)\s*$/, '').replace(/\*$/, '').trim();
const indice = (id, idComando) => { const s = SPRITES[claveDe(idComando)] || {}; return s[id] ?? s[nombreBase(id)]; };

export const haySprite = (id, idComando) => indice(id, idComando) !== undefined;
// id: nombre oficial del ardid o la regla, o id de la acción, táctica o doctrina
export function sprite(id, idComando, clase = '') {
  const i = indice(id, idComando), e = emblemaDe(idComando);
  if (i === undefined) return `<span class="sprite sin ${clase}" aria-hidden="true"><i class="${e ? `emb-${e}` : ''}"></i></span>`;
  const { url, filas } = HOJAS[claveDe(idComando)];
  const x = (i % COLUMNAS) / (COLUMNAS - 1) * 100, y = filas > 1 ? Math.floor(i / COLUMNAS) / (filas - 1) * 100 : 0;
  return `<span class="sprite ${clase}" aria-hidden="true" style="background-image:url('${url}');background-size:${COLUMNAS * 100}% ${filas * 100}%;background-position:${x.toFixed(3)}% ${y.toFixed(3)}%"></span>`;
}

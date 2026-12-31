/**
 * El sprite de una habilidad (ardid, regla de agente, táctica o acción única): un solo <span> con dos imágenes de fondo que genera
 * scripts/ardides-sprites.mjs. Encima, la silueta (public/iconos/<facción>.webp, o comunes.webp si la comparten varias); debajo, el
 * camuflaje de la facción (fondo-<facción>.webp), del que cada icono enseña siempre el mismo trozo. El canto lo pone src/ardides.css.
 * Las que aún no tienen dibujo llevan el emblema de su comando en el mismo marco (.sprite.sin en src/ardides.css).
 */
import { CELDAS, COLUMNAS, FONDOS, HOJAS, SPRITES } from '../data/ardides-sprites.js';
import { emblemaDe } from './facciones.js';
import { T } from '../i18n/es.js';

const CLAVE = { '2591533422': 'cg', 'pve.terror': 'mx' };   // Caballeros Grises: sin emblema propio; el Red Terror y los suyos, con el fondo tiránido
const claveDe = idComando => CLAVE[idComando] || emblemaDe(idComando);
// sin el costo ni el asterisco de las reglas de agente: «Tañido de gong (1 PA)», «Cazacabezas*»
export const nombreBase = id => String(id).replace(/\s*\([^)]*\)\s*$/, '').replace(/\*$/, '').trim();
// { hoja, i }: primero el dibujo de la facción y, si no tiene, el común
function lugar(id, idComando) {
  const f = claveDe(idComando);
  if (!FONDOS[f]) return null;
  const objeto = Object.keys(T.equipo.nombre).filter(k => T.equipo.nombre[k] === id);      // un objeto del equipo, por su nombre
  for (const hoja of [f, 'comunes']) for (const n of [id, nombreBase(id), ...objeto, ...(T.unicas[id] && T.unicas[id].nombre ? [T.unicas[id].nombre] : [])]) { const i = (SPRITES[hoja] || {})[n]; if (i !== undefined) return { hoja, i }; }
  return null;
}
// El dibujo de un arma por su nombre sin el modo, o '' si no tiene: primero el de su comando y, si no, el que comparten varios
// suelta: solo la silueta, sin el camuflaje (en los botones)
export function spriteArma(nombre, idComando, suelta) {
  const f = claveDe(idComando), n = 'w/' + nombre, hoja = [f, 'armas'].find(h => (SPRITES[h] || {})[n] !== undefined);
  return hoja && FONDOS[f] ? pinta(hoja, SPRITES[hoja][n], f, 'de-arma' + (suelta ? ' suelta' : ''), suelta) : '';
}
const pct = v => +(v * 100).toFixed(2) + '%';
// El trozo de camuflaje del icono i: una celda distinta de la de sus vecinos, algo corrida para que no se repita igual
function trozo(i) {
  const n = CELDAS * CELDAS, k = i * 7 % n, corre = m => (i * m % 1 - .5) * .3;
  return `${pct((k % CELDAS + corre(.618)) / (CELDAS - 1))} ${pct((Math.floor(k / CELDAS) + corre(.755)) / (CELDAS - 1))}`;
}

// Un dibujo suelto (svg) sobre el camuflaje del comando, con el mismo marco que los demás
export const spriteDibujo = (svg, idComando) => { const f = FONDOS[claveDe(idComando)];
  return `<span class="sprite dibujo" aria-hidden="true" style="background-image:var(--sp-borde)${f ? `,url('${f}')` : ''};background-size:100% 100%,${CELDAS * 100}% ${CELDAS * 100}%">${svg}</span>`; };

export const haySprite = (id, idComando) => !!lugar(id, idComando);
// id: nombre oficial del ardid o la regla, o id de la acción, táctica o doctrina
export function sprite(id, idComando, clase = '') {
  const s = lugar(id, idComando);
  if (!s) { const e = emblemaDe(idComando); return `<span class="sprite sin ${clase}" aria-hidden="true"><i class="${e ? `emb-${e}` : ''}"></i></span>`; }
  return pinta(s.hoja, s.i, claveDe(idComando), clase);
}
function pinta(hoja, i, f, clase, suelta) {
  const { url, filas } = HOJAS[hoja], x = i % COLUMNAS / (COLUMNAS - 1), y = filas > 1 ? Math.floor(i / COLUMNAS) / (filas - 1) : 0;
  if (suelta) return `<span class="sprite ${clase}" aria-hidden="true" style="background-image:url('${url}');background-size:${COLUMNAS * 100}% ${filas * 100}%;background-position:${pct(x)} ${pct(y)}"></span>`;
  return `<span class="sprite ${clase}" aria-hidden="true" style="background-image:url('${url}'),var(--sp-borde),url('${FONDOS[f]}');` +
    `background-size:${COLUMNAS * 100}% ${filas * 100}%,100% 100%,${CELDAS * 100}% ${CELDAS * 100}%;background-position:${pct(x)} ${pct(y)},0 0,${trozo(hoja === 'comunes' || hoja === 'armas' ? i + 5 : i)}"></span>`;
}

/**
 * Precarga del menú de equipos: mientras el jugador mira la portada, en ratos libres, deja listo lo que ese menú va a enseñar.
 *  1. logos y retratos de los comandos (enlaces de battlekit): bajados, decodificados y retenidos en memoria, así que un <img>
 *     con el mismo enlace sale pintado desde el primer cuadro, tenga el diseño que tenga el menú;
 *  2. los planos de los mapas (pantalla «Modo de juego»), que se dibujan en el teléfono: uno por rato libre;
 *  3. las miniaturas de facción que este navegador ya tenía guardadas (no baja ningún modelo).
 * Con ahorro de datos o red lenta no baja nada (solo hace 2 y 3). En cuanto empieza una partida se detiene: la red es de sus modelos.
 * Los enlaces no se copian a la Cache API: battlekit no da CORS y Chrome cobra unos 9 MB de cuota por cada respuesta opaca (180 MB
 * por 1 MB de imágenes). La caché HTTP del navegador ya las conserva entre visitas (docs/OPTIMIZACION.md).
 */
import { logoDe, retratoCirculoDe } from '../data/battlekit.js';
import { MAPS } from '../engine/world.js';
import { conexionLenta, retratoDeFaccionEnCache } from '../view3d/retratos.js';
import { descargasEnPausa } from '../view3d/units.js';
import { cargarRetrato, facciones } from './facciones.js';
import { miniaturaDe } from './miniatura-mapa.js';
import { mapasOfrecidos } from './modomapa.js';

const A_LA_VEZ = 4;
const retenidas = new Map();   // enlace -> Image: mientras exista, el navegador no suelta la imagen
const enInicio = () => descargasEnPausa();   // verdadero con las pantallas de inicio abiertas; falso al jugar
const reposo = () => new Promise(ok => typeof requestIdleCallback === 'function' ? requestIdleCallback(() => ok(), { timeout: 3000 }) : setTimeout(ok, 200));

// Baja y decodifica las imágenes, de pocas en pocas y con prioridad baja. La que falla se olvida: el menú la pedirá por su cuenta.
export async function precargarImagenes(urls, seguir = () => true) {
  const cola = [...new Set(urls)].filter(u => u && !retenidas.has(u));
  const una = async () => {
    while (cola.length && seguir()) {
      const url = cola.shift(), im = new Image();
      im.fetchPriority = 'low'; im.decoding = 'async'; im.src = url;
      retenidas.set(url, im);
      try { await im.decode(); } catch (e) { retenidas.delete(url); }
    }
  };
  await Promise.all(Array.from({ length: A_LA_VEZ }, una));
}
// Los enlaces de todos los comandos, empezando por el que saldrá en el centro y sus vecinos
function insignias(primero) {
  const l = facciones(), n = l.length, c = Math.max(0, l.indexOf(primero)), lejos = k => Math.min((k - c + n) % n, (c - k + n) % n);
  return l.map((id, k) => [id, lejos(k)]).sort((a, b) => a[1] - b[1]).flatMap(([id]) => [logoDe(id), retratoCirculoDe(id)]);
}

let hecha = false;
// Se llama al abrir la portada; primero: el comando que el menú mostrará en el centro. Solo trabaja una vez por visita.
export async function precargarMenu(primero) {
  if (hecha || typeof Image === 'undefined') return;
  hecha = true;
  try {
    if (document.readyState !== 'complete') await new Promise(ok => window.addEventListener('load', ok, { once: true }));
    await reposo();
    const bajando = conexionLenta() ? null : precargarImagenes(insignias(primero), enInicio);
    for (const [k] of mapasOfrecidos()) { await reposo(); if (!enInicio()) break; miniaturaDe(k, MAPS[k]); }
    await bajando;
    for (const id of facciones()) {
      if (!enInicio()) break;
      if (await retratoDeFaccionEnCache(id)) await cargarRetrato(id);
    }
    if (!enInicio()) hecha = false;   // empezó una partida: lo que falte, la próxima vez que se abra la portada
  } catch (e) { console.warn('SkirmishTable: precarga del menú:', e); }
}
// La miniatura 3D del comando del centro (2-4 MB la primera vez): solo cuando el jugador ya va camino del menú de equipos.
export async function precargarFigura(id) { await reposo(); if (!conexionLenta() && enInicio()) cargarRetrato(id); }

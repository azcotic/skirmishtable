/**
 * Pantalla de inicio (docs/PLAN-2.0.md §2.1): entrar a jugar en un toque. Acción primaria «Jugar» con lo que se va a
 * jugar a la vista (los dos comandos con su emblema, el mapa y el despliegue); debajo, las secundarias: Continuar
 * partida (si hay una), Jugar con un amigo, Personalizar (el flujo completo de siempre) y Aprender (pronto).
 *
 * «Jugar» repite la última partida que empezaste (comandos, agentes, mapa, modo y opciones), guardada en este
 * navegador; la primera vez, dos comandos recomendados contra la computadora. Aquí solo hay marcado y la memoria de
 * la última elección: las acciones las resuelve src/ui/inicio.js (data-a="jugar" | "continuar-partida" | ...).
 */
import { T } from '../i18n/es.js';
import { MAPS } from '../engine/world.js';
import { comandoPorId } from '../data/teams/index.js';
import { emblemaDe } from './facciones.js';
import { version } from '../../package.json';   // la versión publicada: se cambia solo ahí

const CLAVE = 'skirmishtable.ultima';
const V = 1;
// la primera vez: Ángeles de la Muerte (dificultad baja, versátiles) contra Expoliagores Impíos (la computadora)
export const RAPIDA = { tuyo: '2272196183', rival: '3464059773' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// La última elección guardada (la `eleccion` de inicio.js), o null si no hay o ya no sirve (comando o mapa que ya no existe)
export function leerUltima() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    const e = s && s.v === V && s.eleccion;
    if (!e || !['ia', 'solo', 'linea'].includes(e.modo) || !Array.isArray(e.comando) || !Array.isArray(e.plantilla)) return null;
    if (![0, 1].every(k => comandoPorId(e.comando[k]) && Array.isArray(e.plantilla[k]) && e.plantilla[k].length)) return null;
    if (e.mapa && !MAPS[e.mapa]) return null;
    return e;
  } catch (err) { return null; }
}
export function guardarUltima(eleccion) {
  try { localStorage.setItem(CLAVE, JSON.stringify({ v: V, eleccion })); } catch (err) { /* ventana privada o sin espacio */ }
}

const icono = n => `<span class="pt-ico pt-${n}" aria-hidden="true"></span>`;
const bando = (id, quien) => {
  const c = comandoPorId(id), e = emblemaDe(id);
  return `<span class="pt-bando"><span class="pt-emb${e ? ` emb-${e}` : ''}" aria-hidden="true"></span>` +
    `<b>${esc(c ? c.nombre : id)}</b><small>${quien}</small></span>`;
};

// { cuerpo } de la pantalla. e: la elección que repite «Jugar»; propia: si es la última del jugador (no la recomendada);
// hayPartida: muestra «Continuar partida»
export function pantallaPortada(e, { propia = false, hayPartida = false } = {}) {
  const P = T.portada, nombre = id => (comandoPorId(id) || {}).nombre || id;
  const mapa = e.mapa && MAPS[e.mapa] ? MAPS[e.mapa].name : '';
  const rival = e.modo === 'ia' ? P.computadora : e.modo === 'linea' ? P.amigoLinea : P.amigoAqui;
  const titulo = e.modo === 'ia' ? P.jugarIA : e.modo === 'linea' ? P.jugarLinea : P.jugarSolo;
  const detalle = [mapa, e.despliegue === 'azar' ? P.despliegueAzar : P.despliegueTurnos].filter(Boolean).join(' · ');
  const sec = (a, ico, t, d, extra = '') => `<button class="pt-sec" data-a="${a}"${extra}>${icono(ico)}<span class="pt-sec-t"><b>${t}</b><span>${d}</span></span>${/disabled/.test(extra) ? `<i class="pt-pronto">${P.pronto}</i>` : ''}</button>`;
  return {
    cuerpo: `<div class="pt">
      <div class="pt-cab"><span class="pt-emblema" aria-hidden="true"></span>
        <h1 class="pt-marca">Skirmish<b>Table</b></h1><p class="pt-sub">${P.sub}</p><p class="pt-version">${P.version(version)}</p></div>
      <section class="pt-jugar marco" aria-label="${P.queJuegas}">
        <p class="pt-origen">${propia ? P.ultima : P.recomendados}</p>
        <button class="pt-boton" data-a="jugar" aria-label="${esc(`${titulo}: ${P.contra(nombre(e.comando[0]), nombre(e.comando[1]))}`)}">
          <span class="pt-duelo">${bando(e.comando[0], P.tu)}<span class="pt-vs" aria-hidden="true">${P.vs}</span>${bando(e.comando[1], rival)}</span>
          <span class="pt-accion">${titulo}</span>
        </button>
        <div class="pt-detalle"><span>${esc(detalle)}</span><button class="pt-cambiar" data-a="personalizar" title="${P.cambiarTitulo}">${P.cambiar}</button></div>
      </section>
      <nav class="pt-lista" aria-label="${P.masOpciones}">
        ${hayPartida ? sec('continuar-partida', 'ic-mov', P.continuar, P.continuarDesc, ' data-continuar') : ''}
        ${sec('amigo', 'ic-espada', P.amigo, P.amigoDesc)}
        ${sec('personalizar', 'ic-faccion', P.personalizar, P.personalizarDesc)}
        ${sec('aprender', 'ic-libro', P.aprender, P.aprenderDesc, ' disabled')}
      </nav>
    </div>`,
  };
}

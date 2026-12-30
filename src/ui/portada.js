/**
 * Pantalla de inicio. De arriba abajo: el tutorial (mientras esté pendiente), lo principal (Reanudar si hay una partida a medias; si no, Nueva
 * partida) y las secundarias: Nueva partida, Partida rápida (repite la última, o la recomendada la primera vez), Jugar con un amigo y, para
 * quien ya terminó el tutorial o dijo que sabe jugar, Aprender al final. La primera vez pregunta si quiere aprender.
 *
 * Aquí solo hay marcado y la memoria de la última elección: las acciones las resuelve src/ui/inicio.js (data-a="personalizar" | ...).
 */
import { T } from '../i18n/es.js';
import { MAPS } from '../engine/world.js';
import { comandoPorId } from '../data/teams/index.js';
import { emblemaDe } from './facciones.js';
import { nombreMapa } from './modomapa.js';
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

// { cuerpo } de la pantalla. e: la elección que repite «Partida rápida»; propia: si es la última del jugador (no la recomendada);
// partida: la que está a medias ({ comando, mapa, tp, pv }) o null; tutorial: estadoTutorial() de aprender.js.
// Lo primero es el tutorial mientras no lo termine ni diga que ya sabe jugar; lo principal, Reanudar si hay partida y, si no, Nueva partida.
export function pantallaPortada(e, { propia = false, partida = null, tutorial = null } = {}) {
  const P = T.portada, nombre = id => (comandoPorId(id) || {}).nombre || id, t = tutorial;
  const rival = m => m === 'ia' ? P.computadora : m === 'linea' ? P.amigoLinea : m === 'pve' ? P.computadora : P.amigoAqui;
  const sec = (a, ico, titulo, d, cls = '') => `<button class="pt-sec${cls}" data-a="${a}">${icono(ico)}<span class="pt-sec-t"><b>${titulo}</b><span>${d}</span></span></button>`;
  const principal = (a, titulo, dentro) => `<section class="pt-jugar marco"><button class="pt-boton" data-a="${a}">${dentro}<span class="pt-accion">${titulo}</span></button></section>`;
  const con = partida && partida.comando && partida.comando.every(Boolean) ? partida : null;
  const reanudar = partida && principal('continuar-partida', P.reanudar, !con ? '' :
    `<span class="pt-duelo">${bando(con.comando[0], P.tu)}<span class="pt-vs" aria-hidden="true">${P.vs}</span>${bando(con.comando[1], rival(con.modo))}</span>` +
    `<span class="pt-marca-pi">${esc([P.vaPor(con.tp), con.pv ? P.marcador(con.pv[0], con.pv[1]) : '', con.mapa && MAPS[con.mapa] ? nombreMapa(con.mapa) : ''].filter(Boolean).join(' · '))}</span>`);
  const aprender = !t ? '' : t.pendiente
    ? sec('aprender', 'ic-libro', t.hechas ? P.seguirTutorial : P.aprender, t.hechas ? P.tutorialVa(t.hechas, t.total) : P.aprenderDesc, ' pt-tutorial')
    : sec('aprender', 'ic-libro', P.aprender, P.repasar);
  return {
    cuerpo: `<div class="pt">
      <div class="pt-cab"><span class="pt-emblema" aria-hidden="true"></span>
        <h1 class="pt-marca">Skirmish<b>Table</b></h1><p class="pt-sub">${P.sub}</p><p class="pt-version">${P.version(version)}</p></div>
      <div class="pt-principal">${t && t.pendiente ? aprender : ''}${reanudar || principal('personalizar', P.nueva, `<span class="pt-nueva">${P.nuevaDesc}</span>`)}</div>
      <nav class="pt-lista" aria-label="${P.masOpciones}">
        ${reanudar ? sec('personalizar', 'ic-faccion', P.nueva, P.nuevaReemplaza) : ''}
        ${sec('campana', 'ic-terror', T.campana.portada, T.campana.portadaDesc, ' pt-campana')}
        ${sec('jugar', 'ic-mov', P.rapida, esc(`${propia ? P.rapidaUltima : P.rapidaRecomendada}: ${P.contra(nombre(e.comando[0]), nombre(e.comando[1]))}`))}
        ${sec('amigo', 'ic-espada', P.amigo, P.amigoDesc)}
        ${t && !t.pendiente ? aprender : ''}
      </nav>
      ${t && t.preguntar ? `<div class="pt-pregunta" role="dialog" aria-modal="true" aria-label="${P.preguntaTitulo}"><div class="marco"><i aria-hidden="true"></i><h2>${P.preguntaTitulo}</h2><p>${P.preguntaTexto}</p>
        <button class="pt-accion" data-a="ensename">${P.ensename}</button><button class="pt-yase" data-a="ya-se">${P.yaSe}</button></div></div>` : ''}
    </div>`,
  };
}

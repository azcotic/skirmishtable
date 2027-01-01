/**
 * La partida sobrevive a recargar la página: se guarda sola en este navegador (localStorage) cada
 * vez que algo cambia y se restaura al abrir la app. Más el menú ⚙: Reiniciar partida (la misma
 * configuración, desde el principio) y Salir (al menú principal, olvidando la partida).
 *
 * Se guarda lo que hace falta para seguir jugando: la mesa (mapa, agentes con todo lo que llevan),
 * el marcador (PI, PM, PV, ardides, tácticas…), las miniaturas elegidas, la misión, quién lleva la
 * computadora y, si estabas en una pantalla de la fase de estrategia, cuál. No se guarda en línea
 * ni al ver una grabación. Es la misma máquina, así que no pasa por los limpiadores de la red.
 */
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { MAP, MAPS, OPS, ajustarAgente } from '../engine/world.js';
import { WPN } from '../config.js';
import { RULES } from '../rules/index.js';
import { control } from './control.js';
import { tray } from './panels.js';
import { loadMap } from './controls.js';
import { opsState, setOpsState } from './ops.js';
import { renderAll } from './board.js';
import { migrar } from '../game/marcadores.js';
import { renderMinis } from './minis.js';
import { aviso, hint } from './dom.js';
import { minis, setMinisSides, syncBases } from '../view3d/units.js';
import { leaveGame, online } from '../net/sync.js';
import { KEY_PARTIDA, partidaHooks, eleccionDeLaPartida, hayPartidaIniciada, marcarPartida, pantallaGuardable,
  reiniciarPartida, restaurarPantalla, salirAlMenu } from './inicio.js';

const V = 1;
let timer = null;
// Cuándo se escribió lo último que esta página conoce. Si en el almacén hay algo más nuevo, lo escribió otra copia de la app (otra
// pestaña, o esta misma antes de que «atrás» trajera una página vieja que el navegador tenía en memoria): nunca se pisa, se retoma.
let conocida = 0, avisado = false;
const enAlmacen = () => { try { return JSON.parse(localStorage.getItem(KEY_PARTIDA)); } catch (e) { return null; } };
const hayMasNueva = () => { const s = enAlmacen(); return !!s && s.at > conocida; };
partidaHooks.nueva = () => { conocida = Date.now(); };                       // empieza otra partida: esta sí reemplaza a la guardada
partidaHooks.ponerAlDia = () => !online() && !state.replay && hayMasNueva() && restaurarPartida();   // al tocar «Continuar partida»

// Se llama tras cada cambio de la mesa (net/sync.js, pump): guarda una vez que se calma
export function programarGuardado() {
  if (!hayPartidaIniciada() || state.leccion) return;
  clearTimeout(timer);
  timer = setTimeout(guardarAhora, 300);
}

export function guardarAhora() {
  timer = null;
  if (!hayPartidaIniciada() || state.leccion || online() || state.replay || hayMasNueva()) return;
  try {
    const mapa = Object.keys(MAPS).find(k => MAPS[k] === MAP) || null;
    if (!mapa) return;
    const at = Date.now(), texto = JSON.stringify({
      v: V, at, rules: RULES.id, map: mapa, mapDef: /^imp/.test(mapa) ? MAPS[mapa] : undefined,
      ops: OPS, tray, minis: minis.sides, mission: opsState, ia: control.ia,
      eleccion: eleccionDeLaPartida(), pantalla: pantallaGuardable(),
    });
    try { localStorage.setItem(KEY_PARTIDA, texto); }
    catch (e) {   // sin espacio: la partida importa más que las grabaciones
      for (const k of ["skirmishtable.replay.prev", "skirmishtable.replay"]) localStorage.removeItem(k);
      localStorage.setItem(KEY_PARTIDA, texto);
    }
    conocida = at; avisado = false;
  } catch (e) {
    console.warn("SkirmishTable: no se pudo guardar la partida", e);
    if (!avisado) { avisado = true; aviso(T.guardado.noSeGuarda, false, { siempre: true, clave: "guardado" }); }   // una vez: que el jugador lo sepa
  }
}

// El agente guardado, con las armas que llevaba: ajustarAgente las rehace desde su ficha, y se perdían las granadas y las del equipo de facción
function conSusArmas(o) {
  const armas = o.weapons, mano = o.weapon;
  ajustarAgente(o);
  if (Array.isArray(armas) && armas.length && armas.every(k => WPN[k])) { o.weapons = armas; if (armas.includes(mano)) o.weapon = mano; }
  return o;
}
// Al abrir la app: vuelve la partida guardada. true si se restauró.
export function restaurarPartida() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY_PARTIDA)); } catch (e) { return false; }
  if (!s || s.v !== V || !Array.isArray(s.ops) || !s.ops.length || typeof s.map !== "string" || s.rules !== RULES.id) return false;
  try {
    if (/^imp/.test(s.map)) { if (!s.mapDef) return false; MAPS[s.map] = s.mapDef; }
    if (!MAPS[s.map]) return false;
    if (s.minis && Array.isArray(s.minis.sides || s.minis)) setMinisSides(s.minis);
    loadMap(s.map, { desplegar: false });                                     // la mesa y el terreno; lo demás se pone encima
    OPS.splice(0, OPS.length, ...s.ops.map(conSusArmas));
    Object.assign(tray, s.tray);
    migrar(tray, s.mission && s.mission.markers); delete tray.humos; delete tray.nubes;   // partidas antiguas: humo, nube y fichas pasan a tray.marcadores
    if (s.mission) { delete s.mission.markers; setOpsState(s.mission, false); }
    control.ia = s.ia === 0 || s.ia === 1 ? s.ia : null;
    marcarPartida(s.eleccion || null);
    syncBases();
    state.sel = null; state.target = null; state.lastShot = null;
    renderMinis(); renderAll();
    if (s.pantalla) restaurarPantalla(s.pantalla);
    conocida = s.at || 0;
    hint(T.guardado.restaurada);
    return true;
  } catch (e) {
    console.warn("SkirmishTable: no se pudo restaurar la partida guardada", e);
    try { localStorage.removeItem(KEY_PARTIDA); } catch (e2) {}
    return false;
  }
}
export function olvidarPartida() { try { localStorage.removeItem(KEY_PARTIDA); } catch (e) {} }

// Salir de la app guarda al momento, sin esperar; al volver, si hay una partida más nueva que la de esta página, se retoma. Y «atrás»
// en mitad de una partida no la cierra a la primera: cierra lo que haya abierto o avisa, y solo con otro toque se sale.
export function wireGuardado() {
  const ya = () => { if (timer) { clearTimeout(timer); guardarAhora(); } };
  addEventListener("pagehide", ya);
  const volver = () => { if (hayPartidaIniciada() && !state.leccion && !online() && !state.replay && hayMasNueva()) location.reload(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) ya(); else volver(); });
  addEventListener("pageshow", ev => { if (ev.persisted) volver(); });
  let armada = false;
  // el navegador solo respeta la entrada si nace de un toque: se pone con el siguiente toque en la partida
  addEventListener("pointerup", () => {
    if (armada || !hayPartidaIniciada() || online() || !document.getElementById("inicio").hidden) return;
    armada = true; history.pushState({ partida: 1 }, "");
  });
  addEventListener("popstate", () => {
    if (!armada) return;
    armada = false; ya();
    if (online() || !hayPartidaIniciada() || !document.getElementById("inicio").hidden) return;
    const d = [...document.querySelectorAll("dialog[open]:not(#tirada)")].pop();
    if (d) d.close();
    aviso(T.guardado.atras, false, { siempre: true, clave: "atras", ms: 4000 });
  });
}

// Botones del menú ⚙: Reiniciar partida y Salir al menú principal
export function wireMenuPartida() {
  const dlg = document.getElementById("options"), re = document.getElementById("reiniciarpartida"), sa = document.getElementById("salirpartida");
  if (!dlg || !re || !sa) return;
  const mostrar = () => { re.hidden = online() || !hayPartidaIniciada(); sa.hidden = !hayPartidaIniciada() && !online(); };
  document.getElementById("optionsbtn").addEventListener("click", mostrar);
  re.onclick = () => {
    if (!confirm(T.guardado.confirmarReiniciar)) return;
    dlg.close(); reiniciarPartida();
  };
  sa.onclick = () => {
    if (!confirm(T.guardado.confirmarSalir)) return;
    dlg.close();
    if (online()) leaveGame();
    salirAlMenu();
  };
}

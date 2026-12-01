/**
 * Paso de despliegue antes de jugar (interfaz). El motor está en src/engine/deploy.js.
 *
 * Al cargar o reiniciar un mapa, según la opción "Despliegue" (⚙):
 * - por turnos: todos los agentes salen de la mesa y los jugadores se alternan para colocarlos,
 *   uno a uno, tocando dentro de su zona de descenso en el mapa 2D. En línea, cada jugador
 *   coloca los suyos cuando es su turno; en solitario los colocas tú todos.
 * - al azar: como antes, repartidos por la mesa (scatterRoster).
 * La dirección lo puede fijar: ?deploy=zones (cada bando en su zona) o ?deploy=scatter.
 */
import { T } from '../i18n/es.js';
import { TEAMCOL, TEAMNAME } from '../config.js';
import { BH, BW, DROPZONES, OPS } from '../engine/world.js';
import { chocaConAgente, dentroDeEmboscada, dentroDeZona, desplegar, enDespliegue, porDesplegar, retirarParaDesplegar, turnoDespliegue } from '../engine/deploy.js';
import { nearestFree, useBase } from '../engine/movement.js';
import { opR } from '../engine/geometry.js';
import { mayControl, online } from '../net/sync.js';
import { hint, logLine } from './dom.js';
import { snapshot, tray } from './panels.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { TIPOS_OBJETO, objetosPorColocar } from '../game/equipo.js';
import { renderAll } from './board.js';
import { options } from './options.js';
import { setModoEspecial } from './acciones.js';
import { modelIndex, retrato, teamOf } from '../view3d/units.js';
import { KINDS } from '../engine/world.js';
import { abrirFicha } from './ficha.js';
import { control, esDeLaIA } from './control.js';

// qué es el agente: su perfil de la ficha del comando (p. ej. "Hechicero del Destino"); si no
// tiene, el modelo del mod de su bando; si no, su tipo genérico ("Líder", "Francotirador"…)
export function queEs(op) {
  const k = KINDS[op.kind];
  if (k && k.nombre) return k.nombre;
  const t = teamOf(op.team);
  if (t && t.models.length) return t.models[modelIndex(op, t.models.length)].name;
  return T.tipos[op.kind] || op.kind;
}

// Emboscador (Eslizón Camaleón de los Saurios de Lustria): puede desplegarse fuera de su zona (src/engine/deploy.js)
export const esEmboscador = op => { const k = KINDS[op.kind]; return !!k && k.comando === '3272457903' && k.clave === 'camaleon'; };

// quién empieza a desplegar: el jugador con la iniciativa (por ahora, siempre el primer bando)
export const INICIA = 0;
let elegido = null;   // el agente que el jugador eligió colocar (si no, el primero que falte)
// qué pasa al colocar el último agente: por defecto, anunciarlo; inicio.js pone su pantalla
// de confirmación antes del primer punto de inflexión
let alTerminar = () => logLine(T.despliegue.termina);
export const setAlTerminarDespliegue = fn => { alTerminar = fn; };

const nombreEquipo = t => TEAMNAME[t];
export const despliegueActivo = () => enDespliegue(OPS);
export const turno = () => turnoDespliegue(OPS, INICIA);
/* ---------- objetos del equipo (escaleras, barricadas, depósitos…): se colocan ANTES de desplegar a los agentes ----------
 * Todo se deduce de tray.equipoUniversal y de los marcadores ya puestos (sin estado propio), así que se sincroniza en línea
 * y se puede deshacer con el botón de deshacer. Los bandos se alternan, de uno en uno, empezando por INICIA. */
let objElegido = null, objRot = 0;   // el tipo que el jugador eligió colocar y el ángulo (rad) del próximo
const faltantes = t => objetosPorColocar((tray.equipoUniversal || [])[t] || [], tray.marcadores, t);
const cuentaFaltan = t => faltantes(t).reduce((a, o) => a + o.faltan, 0);
const colocados = t => (tray.marcadores || []).filter(m => m.equipo === t && TIPOS_OBJETO.has(m.tipo)).length;
export function turnoObjetos() {
  if (!enDespliegue(OPS)) return null;
  const f0 = cuentaFaltan(0), f1 = cuentaFaltan(1);
  if (!f0 && !f1) return null;
  if (f0 && (!f1 || colocados(0) <= colocados(1) + (INICIA === 0 ? 0 : -1))) return 0;
  return 1;
}
export const colocandoObjetos = () => turnoObjetos() !== null;
function objetoSiguiente() {
  const t = turnoObjetos(), lista = t === null ? [] : faltantes(t);
  return lista.find(o => o.tipo === objElegido) || lista[0] || null;
}
function pasoObjeto() {   // tras colocar uno: sigue el siguiente objeto o, si ya no quedan, empieza el despliegue de agentes
  renderAll();
  if (colocandoObjetos()) { hint(pista()); siLeTocaALaIA(); }
  else { logLine(T.objetos.termina); anunciarAgentes(); }
}
function colocarObjeto(x, y) {
  const t = turnoObjetos();
  if (!mayControl({ team: t }) || esDeLaIA(t)) { hint(T.objetos.esperando(nombreEquipo(t))); return true; }
  if (!(x > 0 && x < BW && y > 0 && y < BH)) { hint(T.objetos.fuera); return true; }
  const sel = objetoSiguiente();
  const m = sel && nuevoMarcador(sel.tipo, x, y, { equipo: t, rot: objRot }, tray.marcadores || []);
  if (!m) return true;
  snapshot();
  tray.marcadores = [...(tray.marcadores || []), m];
  logLine(T.objetos.log(T.marcadores[sel.tipo] || sel.tipo, nombreEquipo(t)));
  objElegido = null;
  pasoObjeto();
  return true;
}
// al azar (la IA, o "Resto al azar" en solitario): dentro de la mesa, con ángulo cualquiera de 45° en 45°
function objetoAlAzar(t) {
  const sel = faltantes(t)[0];
  if (!sel) return false;
  for (let i = 0; i < 50; i++) {
    const m = nuevoMarcador(sel.tipo, 3 + Math.random() * (BW - 6), 3 + Math.random() * (BH - 6), { equipo: t, rot: Math.floor(Math.random() * 4) * Math.PI / 4 }, tray.marcadores || []);
    if (m) { tray.marcadores = [...(tray.marcadores || []), m]; logLine(T.objetos.log(T.marcadores[sel.tipo] || sel.tipo, nombreEquipo(t))); return true; }
  }
  return false;
}
function restoObjetosAlAzar() {
  if (online() || !colocandoObjetos()) return;
  snapshot();
  for (let g = 0; g < 60 && colocandoObjetos(); g++) objetoAlAzar(turnoObjetos());
  pasoObjeto();
}

export const zonaActiva = () => { if (colocandoObjetos()) return null; const t = turno(); return t === null ? null : DROPZONES.find(d => d.team === t) || null; };

function siguiente() {
  const t = turno();
  if (t === null) return null;
  const lista = porDesplegar(OPS, t);
  return lista.find(o => o.id === elegido) || lista[0];
}

// cómo empieza la partida: "zonas", "azar" o "turnos"
export function modoDespliegue() {
  const q = typeof location === "undefined" ? "" : location.search;
  if (/[?&]deploy=zones\b/.test(q)) return "zonas";
  if (/[?&]deploy=scatter\b/.test(q)) return "azar";
  return options.despliegue === "azar" ? "azar" : "turnos";
}

// Saca de la mesa a todos los agentes (lo llama loadMap antes de pintar).
export function prepararDespliegue() { retirarParaDesplegar(OPS); elegido = null; }
export function anunciarDespliegue() {
  objElegido = null; objRot = 0;
  if (colocandoObjetos()) { logLine(T.objetos.empieza(nombreEquipo(turnoObjetos()))); hint(pista()); siLeTocaALaIA(); return; }
  anunciarAgentes();
}
function anunciarAgentes() {
  logLine(T.despliegue.empieza(nombreEquipo(turno())));
  hint(pista());
  siLeTocaALaIA();
}

// Contra la computadora: cuando le toca a la IA, coloca a su siguiente agente al azar dentro de
// su zona de descenso, tras una pausa.
function siLeTocaALaIA() {
  const o = turnoObjetos();
  if (o !== null) {
    if (!esDeLaIA(o)) return;
    setTimeout(() => { if (turnoObjetos() !== o) return; objetoAlAzar(o); pasoObjeto(); }, Math.max(300, control.pausa / 2));
    return;
  }
  const t = turno();
  if (t === null || !esDeLaIA(t)) return;
  setTimeout(() => {
    if (turno() !== t) return;
    const op = siguiente(), dz = DROPZONES.find(d => d.team === t), R = opR(op);
    useBase(R);
    for (let i = 0; i < 400; i++) {
      const x = dz.x + R + Math.random() * Math.max(0, dz.w - 2 * R), y = dz.y + R + Math.random() * Math.max(0, dz.h - 2 * R);
      const spot = nearestFree(x, y, op.id, 0, 0.5);
      if (spot && dentroDeZona(op, spot[0], spot[1], dz) && !chocaConAgente(op, spot[0], spot[1], OPS)) {
        snapshot(); desplegar(op, spot[0], spot[1]); logLine(T.despliegue.log(op.name, op.id)); break;
      }
    }
    renderAll(); hint(pista());
    if (!despliegueActivo()) alTerminar(); else siLeTocaALaIA();
  }, Math.max(300, control.pausa / 2));
}

export function pista() {
  const to = turnoObjetos();
  if (to !== null) {
    if (!mayControl({ team: to }) || esDeLaIA(to)) return T.objetos.esperando(nombreEquipo(to));
    const sel = objetoSiguiente();
    return T.objetos.toca(nombreEquipo(to), T.marcadores[sel.tipo] || sel.tipo, cuentaFaltan(to));
  }
  const t = turno();
  if (t === null) return T.despliegue.terminaPista;
  if (!mayControl({ team: t }) || esDeLaIA(t)) return T.despliegue.esperando(nombreEquipo(t));
  const op = siguiente();
  return T.despliegue.toca(nombreEquipo(t), queEs(op), op.id);
}

// Un toque en el mapa 2D durante el despliegue: coloca al siguiente agente ahí (o lo más
// cerca donde quepa su peana). Devuelve true si el toque era para el despliegue.
export function colocarEn(x, y) {
  if (colocandoObjetos()) return colocarObjeto(x, y);
  const t = turno();
  if (t === null) return false;
  if (!mayControl({ team: t }) || esDeLaIA(t)) { hint(T.despliegue.esperando(nombreEquipo(t))); return true; }
  const op = siguiente(), dz = DROPZONES.find(d => d.team === t);
  useBase(opR(op));
  const spot = nearestFree(x, y, op.id, 0, 1);
  if (!spot) { hint(T.despliegue.noCabe); return true; }
  const emboscada = !dentroDeZona(op, spot[0], spot[1], dz) && esEmboscador(op);
  if (emboscada && !dentroDeEmboscada(op, spot[0], spot[1], DROPZONES.find(d => d.team !== t), BW, BH)) { hint(T.unicasSL.emboscador.lejos); return true; }
  if (!emboscada && !dentroDeZona(op, spot[0], spot[1], dz)) { hint(T.despliegue.fueraDeZona(nombreEquipo(t))); return true; }
  if (chocaConAgente(op, spot[0], spot[1], OPS)) { hint(T.despliegue.ocupado); return true; }
  snapshot();
  desplegar(op, spot[0], spot[1]);
  elegido = null;
  logLine(emboscada ? T.unicasSL.emboscador.log(op.name, op.id) : T.despliegue.log(op.name, op.id));
  renderAll();
  hint(pista());
  if (!despliegueActivo()) alTerminar(); else siLeTocaALaIA();
  return true;
}

// Solitario: coloca al azar, dentro de su zona, a todos los que faltan.
function restoAlAzar() {
  if (online() || !despliegueActivo()) return;
  snapshot();
  let n = 0;
  for (const op of porDesplegar(OPS)) {
    const dz = DROPZONES.find(d => d.team === op.team), R = opR(op);
    useBase(R);
    for (let i = 0; i < 400; i++) {
      const x = dz.x + R + Math.random() * Math.max(0, dz.w - 2 * R), y = dz.y + R + Math.random() * Math.max(0, dz.h - 2 * R);
      const spot = x > 0 && x < BW && y > 0 && y < BH && nearestFree(x, y, op.id, 0, 0.5);
      if (spot && dentroDeZona(op, spot[0], spot[1], dz) && !chocaConAgente(op, spot[0], spot[1], OPS)) { desplegar(op, spot[0], spot[1]); n++; break; }
    }
  }
  logLine(T.despliegue.restoLog(n));
  renderAll();
  hint(pista());
  if (!despliegueActivo()) alTerminar();
}

// La barra de acciones durante el despliegue: los agentes que faltan del bando en turno
// (tocar uno lo elige) y, en solitario, "Resto al azar".
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// el retrato del agente (o su número) a la izquierda de su botón
function caraDe(o) {
  const r = retrato(o);
  return r ? `<img class="acc-cara" src="${r}" alt="" style="border-color:${TEAMCOL[o.team]}">`
    : `<span class="acc-cara acc-letra" style="background:${TEAMCOL[o.team]}">${esc(o.id)}</span>`;
}
function accionesObjetosHTML() {
  const t = turnoObjetos(), mio = mayControl({ team: t }) && !esDeLaIA(t), sig = objetoSiguiente();
  const lista = mio ? faltantes(t).map(o => {
    const n = T.marcadores[o.tipo] || o.tipo;
    return `<button class="accion eq${t}${sig && o.tipo === sig.tipo ? " active" : ""}" data-esp="obj:${o.tipo}" title="${esc(T.objetos.elegirTitulo(n))}"><span class="acc-txt"><b>${esc(n)}</b><small>×${o.faltan}</small></span></button>`;
  }) : [];
  if (mio) lista.push(`<button class="accion" data-esp="giro" title="${esc(T.objetos.girarTitulo)}">${esc(T.objetos.girar(Math.round(objRot * 180 / Math.PI)))}</button>`);
  if (!online() && control.ia === null) lista.push(`<button class="accion" data-esp="azar" title="${esc(T.objetos.restoAzarTitulo)}">${T.objetos.restoAzar}</button>`);
  return lista.join("");
}
function accionesHTML() {
  if (!despliegueActivo()) return null;
  if (colocandoObjetos()) return accionesObjetosHTML();
  const t = turno(), mio = mayControl({ team: t }) && !esDeLaIA(t), sig = siguiente();
  // cada botón en el color del bando que despliega: qué es el agente, y su nombre y heridas
  const lista = mio ? porDesplegar(OPS, t).map(o =>
    `<button class="accion eq${t}${o === sig ? " active" : ""}" data-esp="${o.id}" title="${esc(T.despliegue.elegirTitulo(queEs(o)) + " · " + T.despliegue.verFicha)}">` +
    `${caraDe(o)}<span class="acc-txt"><b>${esc(o.id)} · ${esc(queEs(o))}</b><small>${esc(T.despliegue.detalle(o.move, o.save, o.maxW))}</small></span></button>`) : [];
  if (!online() && control.ia === null) lista.push(`<button class="accion" data-esp="azar" title="${esc(T.despliegue.restoAzarTitulo)}">${T.despliegue.restoAzar}</button>`);
  return lista.join("");
}
// Ver la ficha de un agente: en el teléfono, pulsación larga; con ratón, doble clic.
let ultimoToque = { id: null, t: 0 };
let tipoPuntero = "mouse";
let presion = null;            // pulsación larga en curso: {id, x, y, timer, hecha}
const PULSACION_LARGA = 450;   // ms
function accionClick(b) {
  if (b.dataset.esp === "giro") { objRot = (objRot + Math.PI / 4) % Math.PI; hint(pista()); renderAll(); return; }
  if (b.dataset.esp.startsWith("obj:")) { objElegido = b.dataset.esp.slice(4); hint(pista()); renderAll(); return; }
  if (b.dataset.esp === "azar") { if (colocandoObjetos()) restoObjetosAlAzar(); else restoAlAzar(); return; }
  if (presion && presion.hecha) { presion = null; return; }   // fue una pulsación larga: ya abrió la ficha
  const id = b.dataset.esp, ahora = performance.now();
  if (tipoPuntero === "mouse" && ultimoToque.id === id && ahora - ultimoToque.t < 400) {
    ultimoToque = { id: null, t: 0 };
    abrirFicha(OPS.find(o => o.id === id));
    return;
  }
  ultimoToque = { id, t: ahora };
  elegido = id;
  hint(pista());
  renderAll();
}

function wirePulsacionLarga() {
  const bar = document.getElementById("acciones");
  if (!bar) return;
  const soltar = () => { if (presion && !presion.hecha) { clearTimeout(presion.timer); presion = null; } };
  bar.addEventListener("pointerdown", ev => {
    tipoPuntero = ev.pointerType || "mouse";
    const b = ev.target.closest && ev.target.closest("[data-esp]");
    if (!b || b.dataset.esp === "azar" || b.dataset.esp === "giro" || b.dataset.esp.startsWith("obj:") || tipoPuntero === "mouse") return;
    const id = b.dataset.esp;
    presion = { id, x: ev.clientX, y: ev.clientY, hecha: false, timer: setTimeout(() => {
      presion.hecha = true;
      if (navigator.vibrate) navigator.vibrate(15);
      abrirFicha(OPS.find(o => o.id === id));
    }, PULSACION_LARGA) };
  });
  // mover el dedo (p. ej. desplazar la barra) no abre la ficha
  bar.addEventListener("pointermove", ev => {
    if (presion && !presion.hecha && Math.hypot(ev.clientX - presion.x, ev.clientY - presion.y) > 10) soltar();
  });
  bar.addEventListener("pointerup", soltar);
  bar.addEventListener("pointercancel", soltar);
  // sin el menú del sistema al mantener pulsado
  bar.addEventListener("contextmenu", ev => { if (ev.target.closest && ev.target.closest("[data-esp]")) ev.preventDefault(); });
}

export function wireDespliegue() {
  setModoEspecial({ html: accionesHTML, click: accionClick });
  wirePulsacionLarga();
}

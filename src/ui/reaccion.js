/**
 * Reaccionar (Reglas breves): si todos tus agentes están usados pero los del rival no, cuando te
 * tocaría activar, un agente tuyo usado con orden de trabarse puede reaccionar: hace gratis una
 * acción de 1 PA, moviendo como mucho 2″. Cada agente reacciona una vez por punto de inflexión.
 *
 * Cuando se abre esa ventana (turnoDeActivacion la da al bando que solo puede reaccionar), la
 * barra de acciones muestra una tarjeta por cada agente que puede (retrato, nombre y qué tiene a mano), y
 * "Pasar". Tocar una tarjeta (o la ficha en el mapa, con aro dorado) solo lo elige; se confirma con "Reaccionar". Reaccionar
 * deja al agente apostado con 1 PA (op.reaccion) para esa acción; al terminar su activación,
 * vuelve a quedar usado. Pasar le da el turno al rival.
 */
import { T } from '../i18n/es.js';
import { TEAMCOL, TEAMNAME, WPN } from '../config.js';
import { KINDS, OPS } from '../engine/world.js';
import { enDespliegue } from '../engine/deploy.js';
import { enZonaDeControl, ordenAlReaccionar, puedeCambiarOrden, puedeReaccionar } from '../game/acciones.js';
import { tieneEfecto } from '../data/teams/index.js';
import { esLobo } from '../game/lobos.js';
import { esMX, sitiosSalida } from '../game/mantifex.js';
import { state } from '../state.js';
import { mayControl, online } from '../net/sync.js';
import { pasarTurno, snapshot, ventanaArdides } from './panels.js';
import { ofrecidos, renderAll } from './board.js';
import { retrato } from '../view3d/units.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { ICONO } from './iconos.js';
import { seguir } from './vista2d.js';
import { hint, logLine } from './dom.js';
import { setModoEspecial } from './acciones.js';
import { alternasObligatorias, bandoEnTurno, enActivacion } from './turno.js';
import { control, esDeLaIA } from './control.js';
import { alReaccionarXV, textoReaccionXV } from './xv26.js';
import { puedeAcechar } from '../game/bandaestirpe.js';
import { acechar } from './bandaestirpe.js';

const nombre = op => `${op.id} · ${(KINDS[op.kind] && KINDS[op.kind].nombre) || op.name}`;
export const reaccionables = s => OPS.filter(o => puedeReaccionar(o) && o.team === s);
// y los que, en lugar de reaccionar, pueden cambiar su orden (Acechante, de la Bandaestirpe Acechante)
const conAlgo = o => puedeReaccionar(o) || puedeAcechar(o);
const ofrecibles = s => OPS.filter(o => conAlgo(o) && o.team === s);

// ¿Está abierta la ventana de reacción? Devuelve el bando que puede reaccionar, o null.
export function ventanaReaccion() {
  if (!alternasObligatorias() || enDespliegue(OPS) || enActivacion()) return null;
  const s = bandoEnTurno();
  if (s === null || OPS.some(o => o.alive && o.team === s && o.ready)) return null;
  return ofrecibles(s).length ? s : null;
}

export function iniciarReaccion(op) {
  snapshot();
  Object.assign(op, { ready: true, ap: 1, used: [], disparadas: [], reaccion: true, reacciono: true });
  // Hechicero del Aquelarre (regla Astartes, errata de noviembre de 2026): una acción de 1 PA más, gratis y distinta
  const base = KINDS[op.kind] || {}, doble = base.comando === "3348897103" && (base.palabras || []).includes("hechicero");
  if (doble) op.ap = 2;
  // Ecos de la Disformidad (una vez por batalla): puede cambiar su orden antes; se gasta al cambiarla (panels.js, toggleOrder)
  if (tieneEfecto(op, "ecos") && !op.ecosUsado) op.ecosActivo = true;
  state.sel = op; state.target = null;
  logLine(T.reaccion.log(op.name));
  if (doble) logLine(T.reaccion.doble(op.name));
  if (op.ecosActivo) logLine(T.reaccion.ecos(op.name));
  renderAll();
  hint((doble ? T.reaccion.empiezaDoble : T.reaccion.empieza)(op.name) + (op.ecosActivo ? " " + T.reaccion.ecosPista : "") + (esMX(op) ? " " + T.mantifex.reaccionPista : esLobo(op) && puedeCambiarOrden(op).ok ? " " + T.lobos.reaccionPista : ""));
  if (!online() && !esDeLaIA(op.team)) ventanaArdides('reaccion', { op }).then(() => renderAll());   // Ira de venganza
  if (!online()) alReaccionarXV(op).catch(e => console.error("XV26 Sigilo:", e));   // Selectores de objetivo y Protocolos de encubrimiento (la computadora: sin esperar nada)
}
export function pasar(s) {
  pasarTurno(s);
  logLine(T.reaccion.pasa(TEAMNAME[s]));
  renderAll();
  control.alTerminarActivacion();   // ¿le toca a la IA?
}

// Qué puede hacer ahora: combatir si está trabado, a cuántos puede disparar, o solo moverse. Se guarda mientras no cambie la mesa.
let memo = { clave: "", v: {} };
function opciones(op) {
  const clave = OPS.map(o => [o.id, o.alive, o.x.toFixed(2), o.y.toFixed(2), o.z || 0, o.order].join()).join("|");
  if (memo.clave !== clave) memo = { clave, v: {} };
  if (memo.v[op.id]) return memo.v[op.id];
  const cerca = enZonaDeControl(op, OPS);
  let r;
  if (!puedeReaccionar(op)) r = T.bandaestirpe.soloOrden;
  else if (textoReaccionXV(op)) r = textoReaccionXV(op);
  else if (op.bajoTierra) r = sitiosSalida(op).length ? T.mantifex.reaccionBajo : T.mantifex.reaccionBajoSin;
  else if (op.order === "conceal" && !ordenAlReaccionar.some(g => g(op))) r = T.reaccion.soloMover;
  else if (cerca.length) r = T.reaccion.combate(cerca.map(o => o.id).join(", "));
  else {
    const n = op.weapons.some(k => WPN[k] && WPN[k].type === "R")
      ? OPS.filter(o => o.alive && o.team !== op.team && SHOT_KINDS[judgeShot({ x: op.x, y: op.y, z: op.z || 0, team: op.team, op }, o).kind].valid).length : 0;
    r = n ? T.reaccion.blancos(n) : T.reaccion.sinBlancos;
  }
  return (memo.v[op.id] = r);
}
const elegido = s => (state.sel && state.sel.team === s && conAlgo(state.sel) ? state.sel : null);

function accionesHTML() {
  const s = ventanaReaccion();
  if (s === null) return null;
  const mio = mayControl({ team: s }) && !esDeLaIA(s);
  if (!mio) return "";
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const op = elegido(s);
  const tarjetas = ofrecibles(s).map(o => {
    const r = retrato(o);
    const cara = r ? `<img class="acc-cara" src="${esc(r)}" alt="" style="border-color:${TEAMCOL[s]}">` : `<span class="acc-cara acc-letra" style="background:${TEAMCOL[s]}">${esc(o.id)}</span>`;
    return `<button class="accion re-tarjeta${o === op ? " active" : ""}" data-esp="r:${o.id}" aria-pressed="${o === op}" title="${esc(nombre(o))}">` +
      `${cara}<span class="acc-txt"><b>${esc(nombre(o))}</b><small>${esc(opciones(o))}</small></span></button>`;
  }).join("");
  return `<div class="re-lista">${tarjetas}</div><div class="re-botones">` +
    `<button class="accion re-ok" data-esp="ok" title="${esc(T.reaccion.titulo)}"${op && puedeReaccionar(op) ? "" : " disabled"}><span class="ac-ico">${ICONO.habilidad}</span><span class="ac-txt">${esc(T.reaccion.boton)}</span></button>` +
    (op && puedeAcechar(op) ? `<button class="accion re-orden" data-esp="orden" title="${esc(T.bandaestirpe.ordenTitulo)}"><span class="ac-txt">${esc(op.order === "engage" ? T.bandaestirpe.ocultarse : T.bandaestirpe.trabarse)}</span></button>` : "") +
    `<button class="accion re-pasar" data-esp="pasar"><span class="ac-txt">${T.reaccion.pasar}</span></button></div>`;
}
function click(b) {
  const s = ventanaReaccion();
  if (s === null) return;
  if (b.dataset.esp === "pasar") return pasar(s);
  if (b.dataset.esp === "orden") { const op = elegido(s); if (op) acechar(op); return; }
  if (b.dataset.esp === "ok") { const op = elegido(s); if (op) iniciarReaccion(op); return; }
  const op = OPS.find(o => o.id === b.dataset.esp.slice(2));
  if (op) { state.sel = op; state.target = null; state.lastShot = null; renderAll(); seguir(op); }
}

// La pista cuando se abre la ventana
export function pistaReaccion() {
  const s = ventanaReaccion();
  return s === null ? null : T.reaccion.pista(TEAMNAME[s]);
}

export function wireReaccion() {
  setModoEspecial({ html: accionesHTML, click });
  ofrecidos.es = op => { const s = ventanaReaccion(); return s !== null && op.team === s && !esDeLaIA(s) && conAlgo(op); };
}

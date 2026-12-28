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
import { BH, BW, DROPZONES, MAP, OPS } from '../engine/world.js';
import { chocaConAgente, dentroDeEmboscada, dentroDeZona, desplegar, enDespliegue, porDesplegar, retirarParaDesplegar, turnoDespliegue } from '../engine/deploy.js';
import { nearestFree, useBase } from '../engine/movement.js';
import { opR } from '../engine/geometry.js';
import { mayControl, online } from '../net/sync.js';
import { aviso, hint, logLine } from './dom.js';
import { snapshot, tray } from './panels.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { TIPOS_OBJETO, objetosPorColocar } from '../game/equipo.js';
import { renderAll } from './board.js';
import { state } from '../state.js';
import { proponer, registrarColocacion } from './colocar.js';
import { sprite } from './sprites.js';
import { ICONO } from './iconos.js';
import { apoyarEscalera, distASegmento, extremos, motivoObjeto } from '../game/objetos.js';
import { options } from './options.js';
import { setModoEspecial } from './acciones.js';
import { placaDespliegue, renderAgenteSel } from './agentesel.js';
import { cara } from './pantalla-fin.js';
import { svgPoint } from './input.js';
import { modelIndex, teamOf } from '../view3d/units.js';
import { KINDS } from '../engine/world.js';
import { abrirFicha } from './ficha.js';
import { control, esDeLaIA } from './control.js';
import { convieneBajo, desplegarBajo, puedeDesplegarBajo } from '../game/mantifex.js';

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
const faltantes = t => objetosPorColocar((tray.equipoUniversal || [])[t] || [], tray.marcadores, t)
  .map(o => ({ ...o, faltan: o.faltan - ((tray.objetosFuera || [])[t] || []).filter(x => x === o.tipo).length })).filter(o => o.faltan > 0);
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
const muestra = (tipo, x, y) => { const p = tipo === 'escalera' && apoyarEscalera(x, y); return p || { x, y, rot: objRot }; };
const motivo = (tipo, p) => { const m = motivoObjeto(tipo, p.x, p.y, p.rot, turnoObjetos(), tray.marcadores); return m && T.objetos.motivo[m]; };
// los sitios donde vale el objeto elegido, en cuadros de ½″ unidos por filas: [[x, y, ancho, alto]] (null si no toca). Se recuerda mientras nada cambie
let valeClave = '', valeLista = null;
export function zonasObjeto() {
  const sel = colocandoObjetos() && objetoSiguiente(), t = turnoObjetos();
  if (!sel || !mayControl({ team: t }) || esDeLaIA(t)) return null;
  const clave = [MAP && MAP.name, sel.tipo, t, objRot.toFixed(2), (tray.marcadores || []).map(m => `${m.x},${m.y}`).join(';')].join('|');
  if (clave === valeClave) return valeLista;
  valeClave = clave; valeLista = [];
  for (let y = 0; y < BH; y += 0.5) for (let x = 0, ini = null; x <= BW; x += 0.5) {
    const p = x < BW ? muestra(sel.tipo, x + 0.25, y + 0.25) : null;
    const si = !!p && !motivoObjeto(sel.tipo, p.x, p.y, p.rot, t, tray.marcadores);
    if (si && ini === null) ini = x;
    if (!si && ini !== null) { valeLista.push([ini, y, x - ini, 0.5]); ini = null; }
  }
  return valeLista;
}
const colocacionObjeto = {
  tipo: () => (objetoSiguiente() || {}).tipo, nombre: () => T.marcadores[(objetoSiguiente() || {}).tipo] || '',
  hacer: (x, y, p) => ponerObjeto(p), volver: () => {},
  girar: () => { objRot = (objRot + Math.PI / 8) % Math.PI; }, repite: (x, y) => colocarObjeto(x, y),
};
function colocarObjeto(x, y) {
  const t = turnoObjetos();
  if (!mayControl({ team: t }) || esDeLaIA(t)) { hint(T.objetos.esperando(nombreEquipo(t))); return true; }
  if (!(x > 0 && x < BW && y > 0 && y < BH)) { hint(T.objetos.fuera); return true; }
  const sel = objetoSiguiente();
  if (!sel) return true;
  const p = muestra(sel.tipo, x, y);
  proponer('objeto', p.x, p.y, { rot: p.rot });
  state.propuesta.no = motivo(sel.tipo, p); renderAll();
  return true;
}
function ponerObjeto(p) {
  const t = turnoObjetos(), sel = objetoSiguiente();
  const m = sel && nuevoMarcador(sel.tipo, p.x, p.y, { equipo: t, rot: p.rot }, tray.marcadores || []);
  if (!m || motivo(sel.tipo, p)) return;
  snapshot();
  tray.marcadores = [...(tray.marcadores || []), m];
  logLine(T.objetos.log(T.marcadores[sel.tipo] || sel.tipo, nombreEquipo(t)));
  objElegido = null;
  pasoObjeto();
}
// dejar un objeto fuera de la batalla (no cabe donde quieres, o cambiaste de idea)
function dejarFuera(t, tipo) {
  tray.objetosFuera = tray.objetosFuera || [[], []]; tray.objetosFuera[t].push(tipo);
  logLine(T.objetos.fueraLog(T.marcadores[tipo] || tipo));
}
// al azar (la IA, o "Resto al azar" en solitario): dentro de la mesa, con ángulo cualquiera de 45° en 45°
function objetoAlAzar(t) {
  const sel = faltantes(t)[0];
  if (!sel) return false;
  for (let i = 0; i < 1500; i++) {
    objRot = Math.floor(Math.random() * 4) * Math.PI / 4;
    const p = muestra(sel.tipo, 0.5 + Math.random() * (BW - 1), 0.5 + Math.random() * (BH - 1));
    if (motivo(sel.tipo, p)) continue;
    const m = nuevoMarcador(sel.tipo, p.x, p.y, { equipo: t, rot: p.rot }, tray.marcadores || []);
    if (m) { tray.marcadores = [...(tray.marcadores || []), m]; logLine(T.objetos.log(T.marcadores[sel.tipo] || sel.tipo, nombreEquipo(t))); return true; }
  }
  dejarFuera(t, sel.tipo);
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

// el agente que toca colocar, si lo coloca quien mira (la placa de arriba lo muestra)
export function agentePorPoner() {
  if (!despliegueActivo() || colocandoObjetos()) return null;
  const t = turno();
  return t === null || !mayControl({ team: t }) || esDeLaIA(t) ? null : siguiente();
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
    const op = siguiente(), dz = DROPZONES.find(d => d.team === t), R = opR(op), bajo = convieneBajo(op);
    if (bajo) { snapshot(); desplegarBajo(op); logLine(T.mantifex.logDesplegarBajo(op.name)); }   // Mántifex: dos se quedan bajo tierra
    useBase(R);
    for (let i = 0; i < 400 && !bajo; i++) {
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
    return T.objetos.toca(T.marcadores[sel.tipo] || sel.tipo, T.equipo.desc[ID_EQUIPO[sel.tipo]] || '', cuentaFaltan(to));
  }
  const t = turno();
  if (t === null) return T.despliegue.terminaPista;
  if (!mayControl({ team: t }) || esDeLaIA(t)) return T.despliegue.esperando(nombreEquipo(t));
  const op = siguiente();
  return T.despliegue.toca(nombreEquipo(t), queEs(op), op.id) + (puedeDesplegarBajo(op) ? T.mantifex.puedeBajo : "");
}

// Un toque en el mapa 2D durante el despliegue: coloca al siguiente agente ahí (o lo más
// cerca donde quepa su peana). Devuelve true si el toque era para el despliegue.
const cabe = (op, x, y, dz) => {   // el sitio más cercano donde cabe, o el motivo por el que no
  useBase(opR(op));
  const spot = nearestFree(x, y, op.id, 0, 1);
  if (!spot) return { no: T.despliegue.noCabe };
  const emboscada = !dentroDeZona(op, spot[0], spot[1], dz) && esEmboscador(op);
  if (emboscada && !dentroDeEmboscada(op, spot[0], spot[1], DROPZONES.find(d => d.team !== op.team), BW, BH)) return { no: T.unicasSL.emboscador.lejos };
  if (!emboscada && !dentroDeZona(op, spot[0], spot[1], dz)) return { no: T.despliegue.fueraDeZona(nombreEquipo(op.team)) };
  return chocaConAgente(op, spot[0], spot[1], OPS) ? { no: T.despliegue.ocupado } : { spot, emboscada };
};
export function colocarEn(x, y) {
  if (colocandoObjetos()) return colocarObjeto(x, y);
  const t = turno();
  if (t === null) return false;
  if (!mayControl({ team: t }) || esDeLaIA(t)) { hint(T.despliegue.esperando(nombreEquipo(t))); return true; }
  const op = siguiente(), dz = DROPZONES.find(d => d.team === t);
  const { no, spot, emboscada } = cabe(op, x, y, dz);
  if (no) { hint(no); aviso(esc(no), false, { siempre: true, ms: 3500, clave: "explica" }); return true; }   // con la placa ocupada por el agente, el motivo sale en un aviso
  snapshot();
  desplegar(op, spot[0], spot[1]);
  elegido = null;
  logLine(emboscada ? T.unicasSL.emboscador.log(op.name, op.id) : T.despliegue.log(op.name, op.id));
  renderAll();
  hint(pista());
  if (!despliegueActivo()) alTerminar(); else siLeTocaALaIA();
  return true;
}

// Mántifex: a partir del tercero, el agente elegido puede quedarse bajo tierra
function dejarBajoTierra() {
  const op = siguiente();
  if (!op || !puedeDesplegarBajo(op) || !mayControl(op)) return;
  snapshot(); desplegarBajo(op); elegido = null;
  logLine(T.mantifex.logDesplegarBajo(op.name));
  renderAll(); hint(pista());
  if (!despliegueActivo()) alTerminar(); else siLeTocaALaIA();
}

// Solitario: coloca al azar, dentro de su zona, a todos los que faltan.
function restoAlAzar() {
  if (online() || !despliegueActivo()) return;
  snapshot();
  let n = 0;
  for (const op of porDesplegar(OPS)) {
    if (convieneBajo(op)) { desplegarBajo(op); n++; continue; }   // Mántifex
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
// El nombre corto de cada agente en la bandeja: sin las palabras que repiten tres o más del comando («Combatiente Marine de Plaga» →
// «Combatiente») y, si con la primera palabra basta para distinguirlo, solo esa; el nombre entero está en la placa de arriba
function nombresCortos(ops) {
  const nombres = [...new Set(ops.map(queEs))], veces = new Map();
  for (const n of nombres) for (const w of new Set(n.split(" "))) veces.set(w, (veces.get(w) || 0) + 1);
  const limpio = n => { const p = n.split(" "); return p.filter((w, i) => i === 0 || w.length < 4 || veces.get(w) < 3).join(" ").replace(/( (de|del|la|el))+$/, ""); };
  const una = n => n.split(" ")[0], cuantos = new Map();
  for (const n of nombres) cuantos.set(una(n), (cuantos.get(una(n)) || 0) + 1);
  return op => { const n = queEs(op); return cuantos.get(una(n)) === 1 ? una(n) : limpio(n); };
}
const ID_EQUIPO = { deposito: 'deposito', comunicaciones: 'comunicaciones', mina: 'minas', alambre: 'alambre', escalera: 'escaleras', barricadaLigera: 'barricadasLigeras', barricadaPesada: 'barricadaPesada', barricadaPortatil: 'barricadaPortatil' };
// Qué es el objeto que hay en (x, y): [nombre, explicación] o null (tocarlo en la partida lo explica)
export function objetoEn(x, y) {
  const m = (tray.marcadores || []).find(o => ID_EQUIPO[o.tipo] && (o.largo ? distASegmento(x, y, extremos(o)) <= 0.7 : Math.hypot(o.x - x, o.y - y) <= 0.9));
  const l = !m && (tray.marcadores || []).find(o => o.tipo === "lluvia" && Math.hypot(o.x - x, o.y - y) <= 0.9);   // Lluvia de neutrones
  return m ? [T.marcadores[m.tipo], T.equipo.desc[ID_EQUIPO[m.tipo]], m.equipo] : l ? [T.marcadores.lluvia, T.vespid.lluviaDesc, l.equipo] : null;
}
function accionesObjetosHTML() {
  const t = turnoObjetos(), mio = mayControl({ team: t }) && !esDeLaIA(t), sig = objetoSiguiente();
  const lista = mio ? faltantes(t).map(o => {
    const n = T.marcadores[o.tipo] || o.tipo;
    return `<button class="accion ob-carta${sig && o.tipo === sig.tipo ? " active" : ""}" data-esp="obj:${o.tipo}" title="${esc(T.objetos.elegirTitulo(n))}">${sprite(ID_EQUIPO[o.tipo], (KINDS[(OPS.find(q => q.team === t) || {}).kind] || {}).comando)}${o.faltan > 1 ? `<i class="ob-n">×${o.faltan}</i>` : ""}<b>${esc(T.objetos.corto[o.tipo] || n)}</b></button>`;
  }) : [];
  if (mio && sig) lista.push(`<button class="accion ob-fuera" data-esp="objfuera" title="${esc(T.objetos.dejarTitulo)}">${ICONO.cerrar}<b>${T.objetos.dejar}</b></button>`);
  if (!online() && control.ia === null) lista.push(`<button class="accion" data-esp="azar" title="${esc(T.objetos.restoAzarTitulo)}">${T.objetos.restoAzar}</button>`);
  return lista.join("");
}
function accionesHTML() {
  if (!despliegueActivo()) return null;
  if (colocandoObjetos()) return accionesObjetosHTML();
  const t = turno(), mio = mayControl({ team: t }) && !esDeLaIA(t), sig = siguiente();
  // un retrato por agente: se arrastra al mapa, o se toca y luego se toca la zona
  const faltan = mio ? porDesplegar(OPS, t) : [], corto = nombresCortos(OPS.filter(o => o.team === t));
  return faltan.map(o => `<button class="accion dp-carta${faltan.length <= 6 ? " fija" : ""}${o === sig ? " active" : ""}" data-esp="${o.id}" style="--eq:${TEAMCOL[t]}" aria-label="${esc(T.despliegue.elegirTitulo(queEs(o)))}" title="${esc(T.despliegue.verFicha)}">` +
    `${cara(o, (KINDS[o.kind] || {}).comando)}<b${/\S{11,}/.test(corto(o)) ? ' class="larga"' : ""}>${esc(corto(o))}</b></button>`).join("")
    + (mio && sig && puedeDesplegarBajo(sig) ? `<button class="accion dp-bajo" data-esp="bajotierra" title="${esc(T.mantifex.desplegarBajoTitulo)}">${ICONO.excavar}<b>${esc(T.mantifex.desplegarBajo)}</b></button>` : "");
}
// Ver la ficha de un agente: en el teléfono, pulsación larga; con ratón, doble clic.
let ultimoToque = { id: null, t: 0 };
let tipoPuntero = "mouse";
let presion = null;            // pulsación larga en curso: {id, x, y, timer, hecha}
const PULSACION_LARGA = 450;   // ms
function accionClick(b) {
  if (b.dataset.esp === "bajotierra") { dejarBajoTierra(); return; }
  if (b.dataset.esp === "objfuera") { const t = turnoObjetos(), s = objetoSiguiente(); if (s) { snapshot(); dejarFuera(t, s.tipo); objElegido = null; pasoObjeto(); } return; }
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

/* ---------- arrastrar un retrato de la bandeja al mapa ----------
 * La bandeja se desliza de lado (touch-action: pan-x), así que el dedo que sale hacia el mapa es nuestro. La peana se dibuja a su
 * tamaño real, algo por encima del dedo para verla, en verde donde cabe y en rojo donde no. */
let arrastre = null;    // { id, pid, x, y, cara, el, ok }
const ELEVA = 46;       // px que la peana va por encima del dedo
function pintarArrastre(ev) {
  const op = OPS.find(o => o.id === arrastre.id), dedo = tipoPuntero === "mouse" ? 0 : ELEVA, x = ev.clientX, y = ev.clientY - dedo;
  if (!arrastre.el) {
    arrastre.el = document.createElement("div"); arrastre.el.className = "dp-sigue"; arrastre.el.innerHTML = arrastre.cara;
    document.body.appendChild(arrastre.el);
  }
  const p = svgPoint({ clientX: x, clientY: y }), q = svgPoint({ clientX: x + 100, clientY: y });
  const porPulgada = 100 / Math.max(0.01, Math.hypot(q[0] - p[0], q[1] - p[1])), d = Math.max(30, 2 * opR(op) * porPulgada);
  const enMapa = p[0] > 0 && p[0] < BW && p[1] > 0 && p[1] < BH;
  arrastre.ok = enMapa && !cabe(op, p[0], p[1], DROPZONES.find(z => z.team === op.team)).no;
  arrastre.punto = enMapa ? p : null;
  arrastre.el.className = "dp-sigue" + (arrastre.ok ? " si" : enMapa ? " no" : "");
  Object.assign(arrastre.el.style, { width: d + "px", height: d + "px", transform: `translate(${x - d / 2}px, ${y - d / 2}px)` });
}
function soltarArrastre() { if (arrastre && arrastre.el) arrastre.el.remove(); arrastre = null; }
function wireArrastre() {
  const bar = document.getElementById("acciones");
  if (!bar) return;
  bar.addEventListener("pointerdown", ev => {
    const b = ev.target.closest && ev.target.closest(".dp-carta");
    if (!b || ev.button || document.getElementById("board").getBoundingClientRect().width < 1) return;
    arrastre = { id: b.dataset.esp, pid: ev.pointerId, x: ev.clientX, y: ev.clientY, cara: b.querySelector(".cara").outerHTML, el: null };
  });
  window.addEventListener("pointermove", ev => {
    if (!arrastre || ev.pointerId !== arrastre.pid) return;
    if (!arrastre.el) {
      if (Math.hypot(ev.clientX - arrastre.x, ev.clientY - arrastre.y) < 10) return;
      if (presion && !presion.hecha) { clearTimeout(presion.timer); presion = null; }
      if (presion) { arrastre = null; return; }   // ya se abrió la ficha
      elegido = arrastre.id;   // solo la placa: volver a dibujar la bandeja quitaría el botón que tiene el dedo encima
      for (const c of bar.querySelectorAll(".dp-carta")) c.classList.toggle("active", c.dataset.esp === elegido);
      renderAgenteSel();
    }
    pintarArrastre(ev);
  });
  window.addEventListener("pointerup", ev => {
    if (!arrastre || ev.pointerId !== arrastre.pid) return;
    const { el, punto } = arrastre;
    soltarArrastre();
    if (!el) return;
    // el clic que sigue a un arrastre no debe volver a elegir ni colocar nada
    const tragar = e => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener("click", tragar, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", tragar, true), 60);
    if (punto) colocarEn(punto[0], punto[1]);
    renderAll();
  });
  window.addEventListener("pointercancel", ev => { if (arrastre && ev.pointerId === arrastre.pid) soltarArrastre(); });
}

function wirePulsacionLarga() {
  const bar = document.getElementById("acciones");
  if (!bar) return;
  const soltar = () => { if (presion && !presion.hecha) { clearTimeout(presion.timer); presion = null; } };
  bar.addEventListener("pointerdown", ev => {
    tipoPuntero = ev.pointerType || "mouse";
    const b = ev.target.closest && ev.target.closest("[data-esp]");
    if (!b || b.dataset.esp === "bajotierra" || b.dataset.esp === "azar" || b.dataset.esp === "giro" || b.dataset.esp.startsWith("obj:") || tipoPuntero === "mouse") return;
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
  registrarColocacion('objeto', colocacionObjeto);
  setModoEspecial({ html: accionesHTML, click: accionClick });
  wirePulsacionLarga();
  wireArrastre();
  Object.assign(placaDespliegue, { agente: agentePorPoner, auto: () => !online(), alAuto: restoAlAzar });
}

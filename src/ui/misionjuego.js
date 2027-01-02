/**
 * La misión durante la partida (la lógica pura está en src/game/misiones.js; el estado y los totales, en ops.js):
 *  - geometría de la mesa: papel de cada objetivo (central / de cada jugador), territorios y flancos;
 *  - acciones de misión de cualquier agente (las de la crítica, las de la táctica de su bando, Recoger y Dejar marcador),
 *    con su contexto (qué objetivos controla, qué lleva, qué puede recoger…) y sus vetos;
 *  - marcadores cargados: el objetivo que se lleva (Células de energía) sigue a quien lo lleva y lo controla su bando;
 *  - las bajas (antes de cada pintado): sueltan lo que llevaban y dan Mártires, Dominación, Desbandada, Inteligencia…;
 *  - el final de cada PI para las tácticas, el final de la batalla (marcadores cargados y primaria) y los gambitos.
 */
import { T } from '../i18n/es.js';
import { puntoEnControl } from '../engine/control.js';
import { TEAMNAME } from '../config.js';
import { OPS, OBJECTIVES, BW, BH, DROPZONES } from '../engine/world.js';
import { aplExtraObjetivo, totalApl, controlDeTodos, controlForzado, enRangoDe, enRangoMision, controlDe, excluidoDeObjetivos, hurtaControl, hurtaRecoger } from '../engine/objetivos.js';
import { opGap, opR } from '../engine/geometry.js';
import { sightAnalysis } from '../engine/sight.js';
import { enZonaDeControl } from '../game/acciones.js';
import { UNICAS, paExtraUnica, paUnica, unicasExtra, vetoUnica } from '../game/unicas.js';
import { ACCIONES_MARCADOR, OPS_CRITICAS, OPS_TACTICAS } from '../data/misiones.js';
import * as MG from '../game/misiones.js';
import { state } from '../state.js';
import { logLine } from './dom.js';
import { snapshot, tray } from './panels.js';
import { antesDePintar, ajusteObjetivos } from './board.js';
import { cobrarMision } from './vespid.js';
import { cambiado, misionActual, opsState, prescindible } from './ops.js';

const R_MARCADOR = 0.4;   // marcador de misión (unos 20 mm)
const M = () => T.mision;
const opPorId = id => OPS.find(o => o.id === id) || null;
const enMesa = o => !!o && o.alive && o.deployed !== false;
export const ven = (a, b) => sightAnalysis({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a }, b).visible;
export const geo = () => MG.geometria(BW, BH, DROPZONES.length ? DROPZONES : [{ x: 0, y: 0, w: 6, h: BH }, { x: BW - 6, y: 0, w: 6, h: BH }]);
// el papel de cada objetivo (fijo desde que sale la crítica; antes, calculado ahora)
export const papelesActuales = () => MG.papelesObjetivos(geo(), OBJECTIVES);
export const papel = () => { const m = misionActual(); return m.papel && Object.keys(m.papel).length ? m.papel : papelesActuales(); };
// el número de cada objetivo (1–3, en el orden del mapa; Reiniciar)
export const idsObjetivos = () => OBJECTIVES.map(o => o.id);
export const nombreObjetivo = id => { const p = papel()[id]; return M().objNombre(id, p === 'centro' ? null : p, p === 'centro', TEAMNAME); };

/* ---------- marcadores de misión: control y posición ---------- */
// quién controla un marcador de misión en (x, y) (como un objetivo, con su tamaño); el que lo lleva, su bando
export function controlMarcador(c) {
  if (c.lleva) { const o = opPorId(c.lleva); return { apl: [0, 0], controla: o ? o.team : null }; }
  let apl = [0, 0];
  const quienes = [[], []];
  // las mismas reglas que con los objetivos (Portaicono, LPA 1 de la Furia asesina, Arrancadle la piel: src/engine/objetivos.js)
  for (const o of OPS) if (enMesa(o) && !excluidoDeObjetivos.some(f => f(o)) && puntoEnControl(o, { x: c.x, y: c.y, z: o.z }, R_MARCADOR)) {
    quienes[o.team].push(o);
    apl[o.team] += (o.apl || 0) + aplExtraObjetivo.reduce((s, f) => s + (f(o) || 0), 0);
  }
  apl = totalApl(apl, quienes, c);
  return { apl, controla: apl[0] > apl[1] ? 0 : apl[1] > apl[0] ? 1 : null };
}
const cargaDeObjetivo = id => (misionActual().cargas || []).find(c => c.tipo === 'obj' && c.obj === id) || null;
// dónde están los objetivos que se cargaron (Células de energía): con quien los lleva o donde los dejaron
function ajustarObjetivos(lista) {
  const cs = (misionActual().cargas || []).filter(c => c.tipo === 'obj');
  if (!cs.length) return lista;
  return lista.map(o => {
    const c = cs.find(k => k.obj === o.id);
    if (!c) return o;
    const p = c.lleva ? opPorId(c.lleva) : null;
    return p ? { ...o, x: p.x, y: p.y, z: p.z || 0 } : { ...o, x: c.x, y: c.y, z: c.z || 0 };   // a su altura: arriba si lo lleva o lo dejó en un piso
  });
}
// un objetivo cargado lo controla el bando de quien lo lleva
function controlCargado(obj) {
  const c = cargaDeObjetivo(obj.id), p = c && c.lleva ? opPorId(c.lleva) : null;
  return p && enMesa(p) ? p.team : undefined;
}

/* ---------- contexto de una acción ---------- */
// los objetivos que `op` tiene en su zona de control y que su bando controla (ids)
// (o que alguna regla le deja medir desde otro sitio: Control de nodo de obeliscos del Geomante, src/ui/canoptico.js)
const hurta = (op, recoger = false) => hurtaControl.some(f => f(op)) || (recoger && hurtaRecoger.some(f => f(op)));
export const objetivosControlados = (op, recoger = false) => OBJECTIVES.filter(o => (enRangoDe(op, o) || enRangoMision.some(f => f(op, o))) && (hurta(op, recoger) || controlDe(o, OPS).controla === op.team)).map(o => o.id);
export function ctxDe(op, accion = null) {
  const m = misionActual(), g = geo(), t = op.team, enRango = objetivosControlados(op);
  const recogibles = [];
  if (m.op === 'celulas' && tray.tp >= 2) for (const id of objetivosControlados(op, true)) { const c = cargaDeObjetivo(id); if (!c || !c.lleva) recogibles.push('obj:' + id); }
  for (const c of m.cargas || []) {
    if (c.lleva || c.tipo === 'obj' || (c.tipo !== 'estandarte' && c.tipo !== 'baliza' && c.dueno !== t)) continue;
    if (puntoEnControl(op, { x: c.x, y: c.y, z: op.z }, R_MARCADOR) && (hurta(op, true) || controlMarcador(c).controla === t)) recogibles.push(c.id);
  }
  return { tp: tray.tp, team: t, opId: op.id, x: op.x, y: op.y, z: op.z || 0, orden: op.order, enRango, recogibles,
    lleva: MG.cargasDe(m, op.id).map(c => c.id), recogio: (op.used || []).includes('unica:misionRecoger'),
    terrRival: MG.enTerritorio(g, 1 - t, op.x, op.y, R_MARCADOR), bordeOk: MG.aBordeNeutral(g, op.x, op.y) > 5 + R_MARCADOR,
    blancos: accion === 'misionExplorar' ? OPS.filter(e => enMesa(e) && e.team !== t && e.ready && opGap(op, e) > 6 && ven(op, e)).map(e => e.id) : [],
    papel: m.papel, score: opsState.score };
}
// ¿hay algo de marcadores en juego? (si no, Recoger y Dejar ni se ofrecen)
const conMarcadores = m => m.op === 'celulas' || (m.cargas || []).length > 0;
// las acciones de misión que tiene un agente ahora mismo (las que se pueden hacer las filtra puedeUnica)
export const accionesDe = op => MG.accionesMision(misionActual(), op.team, conMarcadores(misionActual()));

/* ---------- hacer una acción de misión ---------- */
// `elegir(tipo, ids)`: la interfaz pregunta cuál (si hay varios); sin ella, el primero. Devuelve true si se hizo.
// guardar: false si quien la pide ya guardó la mesa para deshacer (Casco de comunión)
export async function hacerAccionMision(op, id, elegir = null, guardar = true) {
  const m = misionActual(), ctx = ctxDe(op, id), cands = MG.candidatos(m, id, ctx);
  if (!cands.length) return false;
  let blanco = cands[0], destino = null;
  if (elegir && cands.length > 1) blanco = (await elegir(id, cands)) ?? cands[0];
  if (id === 'misionOrbe' && m.papel[blanco] === 'centro') {
    const jug = Object.keys(m.papel).filter(k => m.papel[k] === 0 || m.papel[k] === 1);
    destino = elegir && jug.length > 1 ? (await elegir('orbeDestino', jug)) ?? null : null;
  }
  if (guardar) snapshot();
  cobrarMision(op, id);              // Comunión (Aguijones Alados Véspid)
  op.ap -= paUnica(op, id); op.used.push("unica:" + id);
  const que = nombreBlanco(id, blanco), r = MG.aplicarAccion(m, id, ctx, blanco, destino);
  const vc = r.crit ? MG.sumarCrit(m, opsState.score, op.team, tray.tp, r.crit) : 0;
  const vt = r.tac ? MG.sumarTac(m, opsState.score, op.team, tray.tp, r.tac) : 0;
  logLine(M().logAccion(op.name, T.unicas[id].nombre, que, vc + vt), vc + vt > 0);
  if (r.destruye) logLine(T.xv26.logBalizaRota(op.name), true, true);
  if (id === 'misionOrbe') logLine(M().logOrbe(nombreObjetivo(m.orbe)));
  cambiado();
  return true;
}
export function nombreBlanco(id, blanco) {
  if (id === 'misionExplorar') { const e = opPorId(blanco); return e ? e.name : blanco; }
  if (id === 'misionEstandarte') return M().aqui;
  if (String(blanco).startsWith('obj:')) return nombreObjetivo(String(blanco).slice(4));
  const c = (misionActual().cargas || []).find(k => k.id === blanco);
  if (c) return c.tipo === 'obj' ? nombreObjetivo(c.obj) : M().carga[c.tipo];
  return nombreObjetivo(blanco);
}

/* ---------- las bajas, antes de cada pintado ---------- */
function vigilarBajas() {
  const m = misionActual();
  if (!OPS.length || state.replay || m.ases || tray.pve) return;
  const g = geo();
  let cambio = false;
  for (const o of OPS) {
    if (o.deployed === false) continue;
    if (o.alive) { if (o.esfuerzoRE) continue;      // Esfuerzo final (Sucesores Recuperadores): en pie solo mientras hace su última acción
      if (m.bajas.includes(o.id)) { MG.alVolver(m, o.id); cambio = true; } continue; }
    if (!MG.bajaPendiente(m, o.id)) continue;   // (en línea, lo de una táctica que aquí no se conoce lo cuenta su dueño)
    const k = o.huidoSK ? null : o.incapacitadoPor ? opPorId(o.incapacitadoPor) : (state.sel && state.sel.team !== o.team ? state.sel : null);
    const ev = { id: o.id, team: o.team, maxW: o.maxW || 0, prescindible: prescindible(o) || !!o.huidoSK, x: o.x, y: o.y, z: o.z || 0,
      disputados: OBJECTIVES.filter(ob => enRangoDe(o, ob)).map(ob => ob.id),
      asesino: k ? { id: k.id, team: k.team } : null,
      asesinoCercaZona: !!k && MG.aZona(g, o.team, k.x, k.y, opR(k)) <= 6 + 1e-9 };
    const antes = [...m.tacRev], soltadas = m.bajas.includes(o.id) ? 0 : MG.cargasDe(m, o.id).length;
    const r = MG.alBaja(m, ev);
    cambio = true;
    if (soltadas) logLine(M().logSuelta(o.name, soltadas));
    for (const s of [0, 1]) {
      if (r.tac[s]) { const v = MG.sumarTac(m, opsState.score, s, tray.tp, r.tac[s]); logLine(M().logTacMomento(TEAMNAME[s], M().ops[m.tac[s]].nombre, v), v > 0); }
      if (m.tacRev[s] && !antes[s]) logLine(M().logRevela(TEAMNAME[s], M().ops[m.tac[s]].nombre), true);
    }
  }
  if (cambio) { opsState.mision = m; if (typeof document !== 'undefined') setTimeout(cambiado, 0); }      // los PV que da la baja se ven ya, no en el siguiente pintado
}

/* ---------- final de cada PI: las tácticas ---------- */
function ctxFinPI() {
  const m = misionActual(), g = geo(), vivo = id => enMesa(opPorId(id));
  const control = controlDeTodos().map(c => ({ id: c.obj.id, controla: c.controla, apl: c.apl }));
  return { control, vivo, bando: id => (opPorId(id) || {}).team,
    heridas: id => (opPorId(id) || {}).wounds | 0,
    enTerritorioRival: (id, s) => { const o = opPorId(id); return !!o && MG.enTerritorio(g, 1 - s, o.x, o.y, opR(o)); },
    enemigoCerca: id => { const o = opPorId(id); return !!o && enZonaDeControl(o, OPS).length > 0; },
    aplFlanco: (team, f) => OPS.filter(o => enMesa(o) && o.team === team && MG.flancoDe(g, o.x, o.y, opR(o)) === f && MG.enTerritorio(g, 1 - team, o.x, o.y, opR(o)))
      .reduce((a, o) => a + (o.apl || 0), 0),
    rastreados: s => OPS.filter(e => enMesa(e) && e.team !== s && OPS.some(f => enMesa(f) && f.team === s && f.order === 'conceal'
      && opGap(f, e) <= 6 + 1e-9 && !enZonaDeControl(f, OPS).length && ven(f, e) && !ven(e, f))).length,
    visibleParaBando: (s, id) => { const e = opPorId(id); return !!e && OPS.some(f => enMesa(f) && f.team === s && ven(f, e)); },
    estandarte: s => { const c = (m.cargas || []).find(k => k.tipo === 'estandarte' && k.dueno === s && !k.lleva);
      if (!c) return null;
      const cm = controlMarcador(c);
      return { enTerritorio: MG.enTerritorio(g, 1 - s, c.x, c.y, R_MARCADOR), controla: cm.controla === s, disputaRival: cm.apl[1 - s] > 0 }; },
    llevaIntel: s => (m.cargas || []).some(c => c.tipo === 'intel' && c.dueno === s && c.lleva && enMesa(opPorId(c.lleva)) && opPorId(c.lleva).team === s) };
}
// Devuelve los PV de la táctica que ganó cada bando al final de este PI
// (en línea, la táctica del rival que aún no se reveló no se conoce aquí: la puntúa su navegador al recibir la jugada,
// ponerAlDia; finPI y finTac dicen qué falta)
export function puntuarTacticasFinPI(tp) {
  const m = misionActual(), ganados = [0, 0];
  m.finPI = Math.max(m.finPI | 0, tp);
  if (m.modo !== 'aprobadas') return ganados;
  const ctx = ctxFinPI(), r = MG.puntuarTacFinPI(m, tp, ctx);
  if (!m.finTac) m.finTac = [0, 0];
  for (const s of [0, 1]) {
    if (!MG.tacOculta(m, s)) m.finTac[s] = tp;
    if (r.pv[s] > 0) ganados[s] += sumarTacFin(m, s, tp, r.pv[s], ctx);
  }
  return ganados;
}
function sumarTacFin(m, s, tp, n, ctx) {
  const v = MG.sumarTac(m, opsState.score, s, tp, n);
  MG.consumirTac(m, s, v, ctx);
  logLine(M().logFinPI(TEAMNAME[s], M().ops[m.tac[s]].nombre, v, M().logTac), v > 0);
  return v;
}
// Antes de cada pintado: lo que el otro navegador no pudo hacer por no conocer un secreto de este (en línea) — la táctica
// propia al final del PI que terminó allí, y el objetivo inerte de Reiniciar cuando ya se conocen las dos elecciones
function ponerAlDia() {
  const m = misionActual();
  if (!OPS.length || state.replay || m.modo !== 'aprobadas') return;
  if (MG.resolverReinicio(m, idsObjetivos())) logLine(M().logInerte(m.inerte.map(nombreObjetivo).join(', ')), true);
  const tp = m.finPI | 0;
  if (!m.finTac) m.finTac = [0, 0];
  for (const s of [0, 1]) {
    if (tp < 1 || (m.finTac[s] | 0) >= tp || MG.tacOculta(m, s)) continue;
    m.finTac[s] = tp;
    const ctx = ctxFinPI(), r = MG.puntuarTacFinPI(m, tp, ctx, s);
    if (r.pv[s] > 0) sumarTacFin(m, s, tp, r.pv[s], ctx);
  }
}
// Final de la batalla: marcadores cargados, y se revelan la táctica y la primaria de cada bando
export function puntuarFinBatallaMision() {
  const m = misionActual();
  if (m.primRev) return;
  const r = MG.puntuarFinBatalla(m, id => { const o = opPorId(id); return enMesa(o) ? o.team : null; });
  for (const s of [0, 1]) {
    if (r.crit[s]) { const v = MG.sumarCrit(m, opsState.score, s, 4, r.crit[s]); logLine(M().logCargados(TEAMNAME[s], M().ops[m.op].nombre, v), v > 0); }
    if (r.tac[s]) { const v = MG.sumarTac(m, opsState.score, s, 4, r.tac[s]); logLine(M().logCargados(TEAMNAME[s], M().ops[m.tac[s]].nombre, v), v > 0); }
  }
  if (m.modo === 'aprobadas') {
    m.primRev = true; m.tacRev = [!!m.tac[0], !!m.tac[1]];
    for (const s of [0, 1]) if (m.prim[s] !== null && m.prim[s] !== MG.OCULTO) logLine(M().logPrimaria(TEAMNAME[s], M().colNombre[m.prim[s]]), true);
  }
}

/* ---------- gambitos y elecciones secretas ---------- */
export function fijarTactica(team, id) {
  const m = misionActual();
  snapshot();
  if (!MG.elegirTactica(m, team, id)) return false;
  logLine(M().logTacElegida(TEAMNAME[team]));
  cambiado(); return true;
}
export function fijarPrimaria(team, col) {
  const m = misionActual();
  snapshot();
  if (!MG.elegirPrimaria(m, team, col)) return false;
  logLine(M().logPrimElegida(TEAMNAME[team]));
  cambiado(); return true;
}
export function fijarEnviado(team, opId) {
  const m = misionActual(), o = opPorId(opId);
  if (!o) return false;
  snapshot();
  if (!MG.elegirEnviado(m, team, opId, o.wounds | 0)) return false;
  logLine(M().logEnviado(TEAMNAME[team], o.name), true);
  cambiado(); return true;
}
export function fijarReclamo(team, obj, tipo) {
  const m = misionActual();
  snapshot();
  if (!MG.reclamar(m, team, obj, tipo)) return false;
  logLine(M().logReclamo(TEAMNAME[team], nombreObjetivo(obj), M().reclamoTipo[tipo]));
  cambiado(); return true;
}
export function fijarReinicio(team, obj) {
  const m = misionActual();
  snapshot();
  if (!MG.elegirReinicio(m, team, obj, idsObjetivos())) return false;
  logLine(M().logReinicioElegido(TEAMNAME[team]));
  if ((m.inerte || []).length) logLine(M().logInerte(m.inerte.map(nombreObjetivo).join(', ')), true);
  cambiado(); return true;
}
export function revelarFlanco(team) {
  const m = misionActual();
  if (!m.tac[team] || m.tacRev[team]) return false;
  snapshot(); MG.revelarTactica(m, team);
  logLine(M().logRevela(TEAMNAME[team], M().ops[m.tac[team]].nombre), true);
  cambiado(); return true;
}
// agentes que pueden ser enviado (vivos, no repetidos, no prescindibles)
export const candidatosEnviado = team => OPS.filter(o => enMesa(o) && o.team === team && !prescindible(o) && !misionActual().enviados[team].includes(o.id));

/* ---------- lo que sabe la IA de la misión (src/ai/facil.js, docs/IA.md «Misiones») ---------- */
// Solo la crítica, la táctica de su bando y lo que está a la vista: la misión pasa antes por MG.ocultarSecretos, así que la
// táctica, la primaria y los gambitos secretos del rival le llegan como OCULTO (no los usa nunca).
// -> { team, tp, geo, revelada, accionables: { idObjetivo: 'crit' | 'tac' }, recoger: [{ x, y }], metas: [{ x, y, peso, op?,
//    motivo, tac }], territorio: { op?, peso, borde } | null, rastrear, lleva: [ids], bajas: { desbandada, dominar, robar, barrer } }
// o null si no se juega ninguna operación.
export function contextoIA(team) {
  const m0 = misionActual();
  if (!m0 || (!m0.op && m0.modo !== 'aprobadas')) return null;
  const m = MG.ocultarSecretos(m0, 1 - team), g = geo(), tac = MG.tacticaDe(m, team), tp = tray.tp, ids = idsObjetivos();
  const base = { tp: Math.max(2, tp), team, enRango: ids, lleva: [], recogibles: [], blancos: [], score: opsState.score };
  const accionables = {};
  for (const [op, de] of [[m.op, 'crit'], [tac, 'tac']]) for (const a of MG.accionesDeOp(op)) {
    if (a === 'misionEstandarte' || a === 'misionExplorar') continue;
    if (a === 'misionSaquear' && (MG.pvCritPI(m, opsState.score, team, tp) >= (OPS_CRITICAS.saquear.topePI || 2) || MG.pvCrit(m, opsState.score, team) >= 6)) continue;
    for (const id of MG.candidatos(m, a, base)) if (!accionables[id]) accionables[id] = de;
  }
  const pos = id => OBJECTIVES.find(o => o.id === id);
  const recoger = [], metas = [];
  for (const c of m.cargas || []) {
    if (c.lleva || c.tipo === 'obj') continue;
    if ((c.tipo === 'intel' && c.dueno === team) || ((c.tipo === 'estandarte' || c.tipo === 'baliza') && c.dueno !== team)) recoger.push({ x: c.x, y: c.y });
  }
  if (m.op === 'celulas') for (const id of ids) { const c = cargaDeObjetivo(id), o = pos(id); if (o && (!c || !c.lleva)) recoger.push({ x: o.x, y: o.y }); }
  for (const k of recoger) metas.push({ ...k, peso: 1.5, motivo: 'recoger', tac: false });
  for (const id of Object.keys(accionables)) { const o = pos(id); if (o) metas.push({ x: o.x, y: o.y, peso: 1.4, motivo: 'accion', tac: accionables[id] === 'tac' }); }
  let territorio = null;
  const rival = 1 - team;
  if (tac === 'enviado' && m.enviado[team]) {
    territorio = { op: m.enviado[team], peso: 5, borde: false };
    metas.push({ ...MG.puntoTerritorio(g, rival, 4), peso: 3, op: m.enviado[team], motivo: 'territorio', tac: true });
  } else if (tac === 'estandarte' && !m.estandartePuesto[team]) {
    territorio = { op: null, peso: 4, borde: true };
    metas.push({ ...MG.puntoTerritorio(g, rival, 3), peso: 1.2, motivo: 'territorio', tac: true });
  } else if (tac === 'flanco') {
    territorio = { op: null, peso: 1.5, borde: false };
    for (const f of [0.25, 0.75]) metas.push({ ...MG.puntoTerritorio(g, rival, 3, f), peso: 0.9, motivo: 'territorio', tac: true });
  }
  return { team, tp, geo: g, revelada: !!m.tacRev[team], accionables, recoger, metas, territorio, rastrear: tac === 'rastrear',
    lleva: (m.cargas || []).filter(c => c.lleva).map(c => c.lleva),
    bajas: { desbandada: tac === 'desbandada', dominar: tac === 'dominar', robar: tac === 'robar', barrer: tac === 'barrer' } };
}

/* ---------- conexión ---------- */
export function registrarMisionJuego() {
  antesDePintar.push(vigilarBajas, ponerAlDia);
  ajusteObjetivos.push(ajustarObjetivos);
  controlForzado.push(obj => controlCargado(obj));
  unicasExtra.push(op => accionesDe(op));
  vetoUnica.push((op, id) => UNICAS[id] && UNICAS[id].mision ? MG.motivoAccion(misionActual(), id, ctxDe(op, id)) : null);
  // Células de energía: recoger un objetivo cuesta PA extra en los PI 2 y 3
  paExtraUnica.push((op, id) => {
    if (id !== 'misionRecoger' || misionActual().op !== 'celulas') return 0;
    const c = MG.candidatos(misionActual(), id, ctxDe(op, id));
    return c.length && String(c[0]).startsWith('obj:') ? MG.extraRecogerObjetivo(tray.tp) : 0;
  });
}
export { ACCIONES_MARCADOR, OPS_CRITICAS, OPS_TACTICAS };

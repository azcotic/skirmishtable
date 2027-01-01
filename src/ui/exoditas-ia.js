/**
 * La computadora con los Señores Dragoneros Exoditas (reglas en src/game/exoditas.js). Las Dracolitas se piensan como cualquier agente
 * (src/ai/facil.js); los jinetes, aquí (planesPropios), porque ni se mueven ni se activan como los demás:
 *  - en reserva: por qué punto de su borde entran y mirando a dónde, y enseguida su primera carrera;
 *  - en la mesa: juzga sus carreras posibles (también después de Girar) por los objetivos, el disparo o el combate con el que acaban, la
 *    Velocidad, lo despejado que queda su frente y cuántos enemigos lo verían; si no tiene por dónde correr, Salto;
 *  - el Leyacechador con Verdugo nómada dispara a media carrera y sigue; Canto letal y Fantasma esquivo van al mejor sitio que alcancen;
 *  - lo que le sobra de PA: combatir, disparar, Canción de renovación, Viento protector, Lamentos, semillas y guardia.
 * Los ardides de tiroteo, los talismanes y las demás mejoras los decide cada disparador (`ia`, src/ui/exoditas.js): nunca espera una ventana.
 */
import { TEAMNAME, WPN } from '../config.js';
import { dist, opGap } from '../engine/geometry.js';
import { BH, BW, OBJECTIVES, OPS } from '../engine/world.js';
import { isInjured } from '../engine/dice.js';
import { lineBlocked } from '../engine/sight.js';
import { alcanzaExtra, puede } from '../game/acciones.js';
import { conAsistencia } from '../game/asistencias.js';
import { combate } from '../game/probabilidades.js';
import { puedeUnica, unicasDe } from '../game/unicas.js';
import { armaVetada, mejorDisparo, objetivoMeta, planesPropios, valorMision, valorObjetivos, valorRomper } from '../ai/facil.js';
import * as E from '../game/exoditas.js';
import { ganchosEX, h, hacerCarrera, objetivosEX, predestinar, puedeEspiritu, puedePredestinar, quedaCanto, sembrables, sembrar, terminarCarrera, trayEX, usarEspiritu, usarUnicaEX } from './exoditas.js';
import { entrar, esquivar, girar, puedeSaltar, saltar } from './exoditas-mapa.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { T } from '../i18n/es.js';

const A = E.ARDID_EX;
const unica = (op, id) => unicasDe(op).includes(id) && puedeUnica(op, id, OPS, trayEX()).ok;
const respiro = () => esperar(control.pausa / 2);
const esDe = (op, t) => op.weapons.filter(k => WPN[k] && WPN[k].type === t && !WPN[k].granada);
armaVetada.push((op, k, x, y) => k === 'ex.rifleInmovil' && E.esEX(op) && (E.rifleVetado(op, k) || (x !== undefined && dist(op.x, op.y, x, y) > 3)));

/* ---------- lo que vale un sitio ---------- */
// La mejor arma de combate de `op` contra `e`: { arma, r, puntos }
function mejorCombate(op, e) {
  let mejor = null;
  const suya = esDe(e, 'M')[0];
  for (const k of esDe(op, 'M')) {
    const r = combate(conAsistencia(WPN[k], op, e), suya ? conAsistencia(WPN[suya], e, op) : null, { heridas: op.wounds }, { heridas: e.wounds }, { atacanteLesionado: isInjured(op), blancoLesionado: isInjured(e) });
    const puntos = r.alBlanco.esperado + 12 * r.alBlanco.incapacitar - 0.5 * r.alAtacante.esperado - 8 * r.alAtacante.incapacitar;
    if (!mejor || puntos > mejor.puntos) mejor = { arma: k, r, puntos };
  }
  return mejor;
}
// Cuánto camino libre le queda por delante desde ahí: un jinete contra un muro no sirve
const frente = (op, s) => Math.max(0, ...E.carreras({ ...op, x: s.x, y: s.y, rumboEX: s.rumbo, movPIEX: 6, carreraEX: undefined, order: 'engage' }, { fino: false, canto: 6 }).map(c => c.dist));
const LEJOS = { filoClan: 0, leyacechador: 11, cantarroca: 7 };
// Barato: objetivos, acercarse, Velocidad, distancia a los enemigos según su papel y cuántos lo verían
function tanteo(op, s, vel, metas) {
  const malos = E.rivales(op.team), f = { ...op, x: s.x, y: s.y, z: 0 };
  let v = vel === 7 ? 2.2 : vel === 4 ? 1.1 : 0;
  v += valorObjetivos(f, s.x, s.y, 0).puntos * 0.8;
  const meta = metas || OBJECTIVES;
  if (meta.length) v -= 0.55 * Math.min(...meta.map(o => dist(s.x, s.y, o.x, o.y)));
  if (malos.length) { const d = Math.min(...malos.map(e => dist(s.x, s.y, e.x, e.y))); v -= 0.14 * Math.abs(d - LEJOS[E.claveEX(op)]); }
  for (const e of malos) if (e.ready && esDe(e, 'R').length && dist(s.x, s.y, e.x, e.y) < 16 && !lineBlocked(s.x, s.y, e.x, e.y)) v -= vel === 7 ? 0.35 : vel === 4 ? 0.55 : 0.9;
  for (const o of E.suyos(op.team)) if (o.id !== op.id && E.esMontado(o)) v -= Math.max(0, 4 - dist(s.x, s.y, o.x, o.y)) * 0.4;
  // mirando hacia fuera de la mesa, la próxima carrera no sirve
  const ax = s.x + Math.cos(s.rumbo) * 6, ay = s.y + Math.sin(s.rumbo) * 6;
  if (ax < 0 || ay < 0 || ax > BW || ay > BH) v -= 1.2;
  return v;
}
const metasDe = op => { const m = objetivoMeta(op); return m ? [m] : OBJECTIVES; };
const pocas = l => { const v = new Map(); for (const s of l) { const k = Math.round(s.x) + ',' + Math.round(s.y) + ',' + Math.round(s.rumbo / (Math.PI / 6)); if (!v.has(k) || v.get(k).coste > s.coste) v.set(k, s); } return [...v.values()]; };

/* ---------- los planes de un jinete ---------- */
function* planes(op, mis, rng) {
  const out = [], pa = op.ap, f0 = { ...op, order: 'engage' }, ruido = () => 0.6 * (rng() - 0.5), metas = metasDe(op);
  const nada = tanteo(op, { x: op.x, y: op.y, rumbo: E.rumboDe(op) }, E.nivelVel(op), metas);
  const plan = (tipo, pasos, puntos, razon = {}) => out.push({ op, tipo, orden: 'engage', pasos, puntos: puntos - nada, razon });
  const ataques = (s, giro, previos, extra, vel) => {
    const f = { ...f0, x: s.x, y: s.y, z: 0, rumboEX: s.rumbo, velEX: vel, used: [] }, queda = pa - (giro ? 1 : 0), vo = valorObjetivos(op, s.x, s.y, 0);
    const vm = valorMision(op, s.x, s.y, vo, { puntos: 0, carga: 0, expuesto: 1 }, queda - 1, 'engage', mis, 0).puntos;
    const junto = E.enemigosEn(f);
    if (junto.length) {
      if (queda < 1 || (!previos.length && !puede(f0, 'fight', OPS).ok)) return;
      for (const e of junto) { const c = mejorCombate(f, e); if (c) plan('cargar', [...previos, { accion: 'fight', blanco: e, arma: c.arma }], extra + c.puntos + 4 * valorRomper(op, e, s.x, s.y, 0) * c.r.alBlanco.incapacitar + vm, { blanco: e, esperado: c.r.alBlanco.esperado, incapacitar: c.r.alBlanco.incapacitar, recibido: c.r.alAtacante.esperado, obj: vo }); }
      return;
    }
    const d = queda >= 1 ? mejorDisparo({ ...f0, velEX: previos.some(p => p.parar) ? op.velEX : vel }, s.x, s.y, mis, 0) : null;
    if (d && d.puntos > 0) plan(previos.length ? 'moverYDisparar' : 'disparar', [...previos, { accion: 'shoot', blanco: d.blanco, arma: d.arma }, ...(previos.some(p => p.parar) ? [{ accion: 'seguirEX' }] : [])], extra + d.puntos + vm, { blanco: d.blanco, arma: d.arma, ...d.r, obj: vo });
    plan(previos.length ? 'correrEX' : 'esperar', previos, extra + vm, { obj: vo });
  };
  // quedarse donde está (sin correr baja a Velocidad 3)
  ataques({ x: op.x, y: op.y, rumbo: E.rumboDe(op) }, false, [], tanteo(op, { x: op.x, y: op.y, rumbo: E.rumboDe(op) }, 3, metas) - 1.5 + ruido(), 3);
  if (E.motivoEsprintar(op)) return out;
  const verdugo = E.mejora(op, 'verdugoNomada') && pa >= 1;
  for (const giro of pa >= 2 && !E.motivoGirar(op) ? [0, -E.CUARTO, E.CUARTO] : [0]) {
    yield;
    const g = giro ? { ...f0, rumboEX: E.normal(E.rumboDe(op) + giro) } : f0;
    const l = pocas(E.carreras(g, { fino: false })).map(s => { const vel = E.velDe(s.dist, s.dir > 0); return { s, vel, v: tanteo(op, s, vel, metas) + (s.control ? 2.5 : 0) - (giro ? 1.2 : 0) }; }).sort((a, b) => b.v - a.v);
    const cerca = l.filter(x => x.s.control).slice(0, 6), lejos = l.filter(x => !x.s.control).slice(0, giro ? 5 : 10), medio = verdugo ? l.filter(x => !x.s.control && x.s.dir > 0 && x.s.coste <= E.restante(op, 1) - 3).slice(0, 5) : [];
    for (const [lista, parar] of [[cerca, null], [lejos, null], [medio, 'disparo']]) for (const { s, vel, v } of lista) {
      yield;
      const previos = [...(giro ? [{ accion: 'girarEX', rumbo: g.rumboEX }] : []), { accion: 'carreraEX', s, parar }];
      ataques(s, !!giro, previos, v - (s.control ? 2.5 : 0) + Math.min(5, frente(op, s)) * 0.18 + (parar ? 1 : 0) + ruido(), vel);
    }
  }
  // encajado: ni hacia delante ni girando llega a ningún sitio
  if (!out.some(p => p.pasos.some(x => x.accion === 'carreraEX' && x.s.dist >= 3)) && puedeSaltar(op)) {
    let mejor = null;
    const sitios = E.sitiosSalto(op), salto = Math.max(1, Math.floor(sitios.length / 24));
    for (let i = 0; i < sitios.length; i += salto) for (let a = 0; a < 8; a++) { const s = { x: sitios[i][0], y: sitios[i][1], rumbo: a * Math.PI / 4 }, v = tanteo(op, s, 3, metas) + frente(op, s) * 0.8; if (!mejor || v > mejor.v) mejor = { s, v }; }
    if (mejor) plan('correrEX', [{ accion: 'saltoEX', s: mejor.s }], mejor.v + 1, {});
  }
  return out;
}
// Por dónde entra: lejos de los otros jinetes, con camino por delante y hacia los objetivos
function* planesEntrada(op) {
  const no = E.motivoEntrar(op);
  if (no) return [{ op, tipo: 'esperar', orden: op.order, pasos: [], puntos: -50, razon: {} }];
  const dentro = E.bordeDe(op.team).dentro, metas = OBJECTIVES, sitios = E.sitiosEntrada(op), salto = Math.max(1, Math.floor(sitios.length / 16)), otros = E.suyos(op.team).filter(E.esMontado);
  let mejor = null;
  for (let i = 0; i < sitios.length; i += salto) for (const a of [0, -E.CUARTO, E.CUARTO]) {
    yield;
    const [x, y] = sitios[i], f = { ...op, x, y, z: 0, rumboEX: E.normal(dentro + a), order: 'engage', ap: 2, carreraEX: undefined };
    const l = pocas(E.carreras(f, { fino: false }));
    if (!l.length) continue;
    const s = l.map(q => [q, tanteo(f, q, E.velDe(q.dist, q.dir > 0), metas)]).sort((p, q) => q[1] - p[1])[0];
    const v = s[1] + Math.min(5, frente(f, s[0])) * 0.25 - otros.reduce((n, o) => n + Math.max(0, 8 - dist(x, y, o.x, o.y)) * 0.25, 0);
    if (!mejor || v > mejor.v) mejor = { v, x, y, rumbo: f.rumboEX };
  }
  return mejor ? [{ op, tipo: 'entrarEX', orden: op.order, pasos: [{ accion: 'entrarEX', x: mejor.x, y: mejor.y, rumbo: mejor.rumbo }], puntos: 3 + Math.random(), razon: {} }] : [{ op, tipo: 'esperar', orden: op.order, pasos: [], puntos: -50, razon: {} }];
}
planesPropios.push((op, { mis = null, rng = Math.random } = {}) => !E.esMontado(op) || !trayEX() ? null : op.reserva ? planesEntrada(op) : planes(op, mis, rng));
export const TEXTOS_EX = ['entrarEX', 'correrEX'];

/* ---------- los pasos ---------- */
const deCorrido = g => { let r; do r = g.next(); while (!r.done); return r.value; };
async function correr(op, s, parar) {
  // la mesa pudo cambiar desde que se pensó (una reacción): la misma carrera o la que acabe más cerca
  const l = E.carreras(op, { fino: false }).filter(x => E.carreraVale(op, x)), q = l.find(x => dist(x.x, x.y, s.x, s.y) < 0.05 && Math.abs(E.entre(x.rumbo, s.rumbo)) < 0.05) || E.carrerasHacia(op, s.x, s.y, l, 2)[0];
  if (q) await hacerCarrera(op, q, { parar });
}
// Un paso propio de la jugada (ia.js). true si era de aquí
export async function pasoEXIA(op, paso) {
  if (paso.accion === 'girarEX') { if (!E.motivoGirar(op)) girar(op, paso.rumbo); await h.asentado(); return true; }
  if (paso.accion === 'carreraEX') { if (!E.motivoEsprintar(op)) await correr(op, paso.s, paso.parar || null); return true; }
  if (paso.accion === 'seguirEX') {
    if (E.enPausa(op) && !E.motivoEsprintar(op)) { const s = mejorSigue(op, {}); if (s) await hacerCarrera(op, s, { parar: null }); }
    await terminarCarrera(op);
    return true;
  }
  if (paso.accion === 'saltoEX') { await saltar(op, paso.s); return true; }
  if (paso.accion !== 'entrarEX') return false;
  if (E.motivoEntrar(op)) return true;
  const p = E.sitiosEntrada(op).map(q => [q, dist(q[0], q[1], paso.x, paso.y)]).sort((a, b) => a[1] - b[1])[0][0];
  h.snapshot(); entrar(op, p[0], p[1], paso.rumbo, 'engage');
  await h.asentado(); await esperar(control.pausa / 2);
  // ya en la mesa, su primera carrera
  const l = deCorrido(planes(op, null, Math.random)).sort((a, b) => b.puntos - a.puntos)[0];
  for (const x of l ? l.pasos : []) { if (!op.alive) break; if (!(await pasoEXIA(op, x))) break; await h.asentado(); await esperar(control.pausa / 2); }
  return true;
}
// De las carreras que le quedan (tras parar, Canto letal o Fantasma esquivo), la que mejor lo deja
function mejorSigue(op, { canto = null, max = 99 }) {
  const metas = metasDe(op), c = E.carreraDe(op), l = E.carreras(op, { fino: false, canto }).filter(s => s.coste <= max && E.carreraVale(op, s) && (canto !== null || !s.control || E.claveEX(op) === 'filoClan'));
  const aqui = tanteo(op, { x: op.x, y: op.y, rumbo: E.rumboDe(op) }, E.nivelVel(op), metas);
  const m = l.map(s => [s, tanteo(op, s, max < 99 ? E.nivelVel(op) : E.velDe(s.dist + (c ? c.dist : 0), s.dir > 0), metas) + (s.control ? 2 : 0)]).sort((a, b) => b[1] - a[1])[0];
  return m && m[1] > aqui + 0.1 ? m[0] : null;
}
ganchosEX.cantoIA = async op => { const s = mejorSigue(op, { canto: quedaCanto(op) }); if (s) await hacerCarrera(op, s, { canto: true, parar: null }); };
ganchosEX.esquivoIA = async op => { const antes = op.carreraEX; delete op.carreraEX; const s = mejorSigue(op, { max: 3 }); if (s) await esquivar(op, s); if (antes && !op.carreraEX) op.carreraEX = antes; };

/* ---------- lo que le queda por hacer, tras los pasos de su plan ---------- */
// combatir(op, enemigo) y disparar(op, enemigo): esperan a que se resuelva
export async function rematarEXIA(op, combatir, disparar) {
  if (!E.esMontado(op) || op.reserva || !op.alive || !op.ready) return;
  if (E.enPausa(op)) await terminarCarrera(op);
  if (puedeEspiritu(op) && E.enemigosEn(op).length) { await respiro(); usarEspiritu(op); }
  // primero, los ataques; dos vueltas: disparar y, si Canto letal o un choque lo dejan trabado, combatir
  for (let n = 0; n < 2 && op.alive && op.ready && op.ap > 0; n++) {
    const junto = E.enemigosEn(op), e = (junto.length ? junto : alcanzaExtra(op, OPS)).map(x => [x, mejorCombate(op, x)]).sort((a, b) => b[1].puntos - a[1].puntos)[0];
    if (e) { op.weapon = e[1].arma; if (!puede(op, 'fight', OPS).ok) break; await respiro(); await combatir(op, e[0]); continue; }
    if (op.order !== 'engage' || (op.used || []).includes('shoot')) break;
    const armas = esDe(op, 'R').filter(k => puede({ ...op, weapon: k }, 'shoot', OPS).ok), d = armas.length ? mejorDisparo({ ...op, weapons: armas }, op.x, op.y) : null;
    if (!d || d.puntos < 0.8) break;
    op.weapon = d.arma;
    if (puedePredestinar(op)) { const sin = mejorDisparo({ ...op, weapons: [d.arma] }, op.x, op.y); if (sin && sin.r && sin.r.esperado < 3) await predestinar(op, 'ofuscado'); }
    await respiro(); await disparar(op, d.blanco);
  }
  if (!op.alive || !op.ready) return;
  for (const o of sembrables(op).slice(0, 1)) { await respiro(); await sembrar(op, o); }
  // guarda 1 PA para la acción de misión, si puede hacerla (ia.js)
  const reserva = h.accionesMision(op).some(id => id !== 'misionDejar' && puedeUnica(op, id, OPS, trayEX()).ok) ? 1 : 0, libre = () => op.alive && op.ready && op.ap > reserva;
  if (libre() && unica(op, 'cancionEX')) {
    const falta = o => o.maxW - o.wounds, l = E.suyos(op.team).filter(o => falta(o) > 0), uno = objetivoCancion(op, l), todos = l.reduce((n, o) => n + Math.min(2, falta(o)), 0);
    if (uno && Math.min(4, falta(uno)) >= Math.max(3, todos)) { await respiro(); await usarUnicaEX(op, 'cancionEX', uno, 'uno'); } else if (todos >= 3) { await respiro(); await usarUnicaEX(op, 'cancionEX', null, 'todos'); }
  }
  if (libre() && unica(op, 'lamentosEX')) { const c = objetivosEX(op, 'lamentosEX').map(e => [e, OPS.filter(o => o.team === e.team && E.enMesa(o) && opGap(o, e) <= 2).length + (e.wounds <= 3 ? 1 : 0)]).sort((a, b) => b[1] - a[1])[0]; if (c) { await respiro(); await usarUnicaEX(op, 'lamentosEX', c[0]); } }
  if (libre() && unica(op, 'vientoEX')) { const c = objetivosEX(op, 'vientoEX').filter(o => E.esMontado(o) && E.nivelVel(o) < 7).sort((a, b) => (b.wounds < b.maxW) - (a.wounds < a.maxW) || E.nivelVel(b) - E.nivelVel(a))[0]; if (c) { await respiro(); await usarUnicaEX(op, 'vientoEX', c); } }
  if (libre() && unica(op, 'purificacionEX')) { const c = objetivosEX(op, 'purificacionEX')[0]; if (c) { await respiro(); await usarUnicaEX(op, 'purificacionEX', c); } }
  if (libre() && (op.actPIEX || 0) >= 1 && unica(op, 'guardiaEX')) { await respiro(); await usarUnicaEX(op, 'guardiaEX'); }
}
const objetivoCancion = (op, l) => l.filter(o => !lineBlocked(op.x, op.y, o.x, o.y) || o.id === op.id).sort((a, b) => (b.maxW - b.wounds) - (a.maxW - a.wounds))[0] || null;

/* ---------- fase de estrategia ---------- */
export function estrategiaEXIA(s) {
  const tray = trayEX();
  if (!tray || !esDeLaIA(s) || !E.juegaEX(s) || !OPS.some(o => o.team === s && o.alive && E.esMontado(o))) return;
  tray.ardides = tray.ardides || [[], []];
  const malos = E.rivales(s), mios = E.suyos(s), cerca = mios.some(o => malos.some(e => opGap(o, e) <= 9)), tiran = malos.filter(e => esDe(e, 'R').length).length;
  // guarda 1 PM para el tiroteo (Hambre feral, Espíritu de supervivencia o un Salto que lo saque de un rincón)
  for (const n of cerca ? [A.chocar, A.furia, ...(tiran >= 3 ? [A.evasion] : []), A.precision] : [...(tiran >= 3 ? [A.evasion] : []), A.precision]) {
    if (tray.cp[s] < 2 || tray.ardides[s].includes(n) || tray.ardides[s].length >= 2) continue;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
  }
}

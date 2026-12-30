/**
 * La computadora llevando a los Mántifex (reglas en src/game/mantifex.js):
 *  - los que están bajo tierra se piensan aparte (planesPropios de src/ai/facil.js): salir junto a un enemigo y combatir dos veces, salir
 *    y cargar, salir y disparar, salir hacia un objetivo, embestir desde abajo (Garravil) o esperar. Esperar vale cada vez menos: en el
 *    3.er punto de inflexión casi nunca y en el 4.º nunca, para no acabar con agentes sepultados;
 *  - la fase de estrategia: el siguiente marcador de Túnel, el Enlace sináptico y sus ardides;
 *  - la Emboscada subterránea, la reacción y volver a bajar cuando ya golpeó.
 */
import { enControl } from '../engine/control.js';
import { conAsistencia } from '../game/asistencias.js';
import { CTRL, TEAMNAME, WPN } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { OBJECTIVES, OPS } from '../engine/world.js';
import { clampPath, nearestFree, opLayer, planRoute, useBase } from '../engine/movement.js';
import { layerZ } from '../engine/grid.js';
import { effMove, isInjured } from '../engine/dice.js';
import { controlDeTodos, objetivoControladoPor } from '../engine/objetivos.js';
import { combate } from '../game/probabilidades.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import { puedeUnica } from '../game/unicas.js';
import * as M from '../game/mantifex.js';
import { PESOS, mejorDisparo, planesPropios, valorObjetivos } from '../ai/facil.js';
import { ARDID_MX, blancosEmbestida, embestir, enlaceSinaptico, enlaceUsado, enterrarse, h, salirDelTunel, tieneEnlace, trayMX } from './mantifex.js';
import { tieneTunel, tunelSolo, tunelUsado } from './mantifex-mapa.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { moverA } from './input.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';

const armaCC = o => (o.weapons || []).find(k => WPN[k] && WPN[k].type === 'M');
// `op` como si acabara de salir en (x, y)
function fuera(op, x, y) { const f = { ...op, x, y, z: 0, excavo: 1, excavoTP: trayMX().tp }; delete f.bajoTierra; return f; }
// Lo que vale combatir a `e`: { puntos, r }. veces: cuántos Combatir le quedan
function pelea(op, e, veces = 1) {
  const wb = armaCC(e), r = combate(conAsistencia(WPN[armaCC(op)], op, e), wb ? conAsistencia(WPN[wb], e, op) : null, { heridas: op.wounds }, { heridas: e.wounds }, { atacanteLesionado: isInjured(op), blancoLesionado: isInjured(e) });
  const p = PESOS.dano * r.alBlanco.esperado + PESOS.incapacitar * r.alBlanco.incapacitar - PESOS.recibido * r.alAtacante.esperado - PESOS.incapacitar * 0.6 * r.alAtacante.incapacitar;
  return { puntos: p + (veces > 1 ? Math.max(0, p) * 0.7 * (1 - r.alBlanco.incapacitar) : 0), r };
}
const rivales = op => OPS.filter(e => M.enMesa(e) && e.team !== op.team);
// Por dónde salir pegado a `e` (en su zona de control), con los menos enemigos posibles alrededor
function sitioJunto(op, e, sitios) {
  let mejor = null, m = Infinity;
  for (const [x, y] of sitios) {
    const g = opGap({ ...op, x, y, z: 0 }, e);
    if (g > CTRL - 0.03 || !enControl({ ...op, x, y, z: 0 }, e)) continue;
    const otros = rivales(op).filter(o => o !== e && enControl({ ...op, x, y, z: 0 }, o)).length, v = otros * 10 + g;
    if (v < m) { m = v; mejor = [x, y]; }
  }
  return mejor;
}
// Salir y Cargar contra `e`: { sitio, x, y, z, capa } o null
function salirYCargar(op, e, sitios) {
  const cerca = sitios.filter(([x, y]) => !rivales(op).some(o => enControl({ ...op, x, y, z: 0 }, o))).sort((a, b) => dist(a[0], a[1], e.x, e.y) - dist(b[0], b[1], e.x, e.y)).slice(0, 2);
  const R = opR(op);
  for (const [sx, sy] of cerca) {
    const f = fuera(op, sx, sy), allow = effMove(f) + 2;
    if (dist(sx, sy, e.x, e.y) > allow + R + opR(e) + CTRL) continue;
    useBase(R);
    const a = Math.atan2(sy - e.y, sx - e.x), g = R + opR(e) + 0.4, capa = opLayer(e), z = layerZ(capa);
    const p = nearestFree(e.x + Math.cos(a) * g, e.y + Math.sin(a) * g, op.id, capa, 0.6);
    if (!p || !enControl({ ...f, x: p[0], y: p[1], z }, e)) continue;
    const ruta = planRoute(f, p[0], p[1], 0, allow, allow, true, capa);
    if (!ruta || ruta.partial || clampPath(ruta, allow).clamped) continue;
    return { sitio: [sx, sy], x: p[0], y: p[1], z, capa };
  }
  return null;
}
planesPropios.push((op, { rng = Math.random } = {}) => {
  if (!op.bajoTierra || op.reserva || !trayMX()) return null;
  const tp = trayMX().tp, planes = [], ruido = () => PESOS.azar * (rng() - 0.5), sitios = M.sitiosSalida(op);
  const pon = (tipo, orden, pasos, puntos, razon = {}) => planes.push({ op, tipo, orden, pasos, puntos: puntos + ruido(), razon });
  pon('esperarBajo', op.order, [], [0, 3, 0.5, -8, -40][Math.min(4, tp)]);
  if (M.claveMX(op) === 'garravil') for (const e of blancosEmbestida(op)) pon('embestir', op.order, [{ accion: 'embestida', blanco: e }], 6 + (e.wounds <= 4 ? PESOS.incapacitar : 0), { blanco: e });
  if (!sitios.length) return planes;
  const salir = ([x, y]) => ({ accion: 'excavar', x, y, z: 0 }), prisa = tp >= 3 ? 3 : 0;
  for (const e of rivales(op)) {
    const s = sitioJunto(op, e, sitios);
    if (s) {
      const { puntos, r } = pelea(op, e, 2), vo = valorObjetivos(fuera(op, ...s), ...s, 0);
      pon('emergerCombatir', 'engage', [salir(s), { accion: 'fight', blanco: e }, { accion: 'fight', blanco: e }], puntos + vo.puntos + 2 + prisa, { blanco: e, esperado: r.alBlanco.esperado, incapacitar: r.alBlanco.incapacitar, recibido: r.alAtacante.esperado });
    } else if (M.gapTunel(e, op.team) < 9) {
      const c = salirYCargar(op, e, sitios);
      if (!c) continue;
      const { puntos, r } = pelea(op, e), vo = valorObjetivos(fuera(op, ...c.sitio), c.x, c.y, c.z);
      pon('emergerCargar', 'engage', [salir(c.sitio), { accion: 'charge', x: c.x, y: c.y, z: c.z, capa: c.capa, blanco: e }, { accion: 'fight', blanco: e }], puntos + vo.puntos + 1 + prisa,
        { blanco: e, esperado: r.alBlanco.esperado, incapacitar: r.alBlanco.incapacitar, recibido: r.alAtacante.esperado });
    }
  }
  // salir y disparar: desde los dos sitios más cercanos al enemigo más cercano al TÚNEL
  const cerca = rivales(op).sort((a, b) => M.gapTunel(a, op.team) - M.gapTunel(b, op.team))[0];
  if (cerca) for (const s of [...sitios].sort((a, b) => Math.abs(dist(...a, cerca.x, cerca.y) - 4.5) - Math.abs(dist(...b, cerca.x, cerca.y) - 4.5)).slice(0, 2)) {
    const f = fuera(op, ...s), d = mejorDisparo(f, ...s, null, 0);
    if (d) pon('emergerDisparar', 'engage', [salir(s), { accion: 'shoot', blanco: d.blanco, arma: d.arma }], d.puntos - 1 + prisa, { blanco: d.blanco, arma: d.arma, ...d.r });
  }
  // salir hacia un objetivo que su bando no controla
  const metas = OBJECTIVES.length ? controlDeTodos().filter(c => c.controla !== op.team).map(c => c.obj) : [];
  for (const o of metas) {
    const s = sitios.reduce((a, b) => dist(...b, o.x, o.y) < dist(...a, o.x, o.y) ? b : a), f = fuera(op, ...s), v0 = valorObjetivos(f, ...s, 0).puntos;
    if (v0 > 0) { pon('emergerObjetivo', 'conceal', [salir(s)], v0 + prisa, {}); continue; }
    if (enZonaDeControl(f, OPS).length) continue;
    const d = dist(...s, o.x, o.y), max = effMove(f), k = Math.min(max - 0.2, Math.max(0, d - 1.4)) / d;
    useBase(opR(op));
    const p = nearestFree(s[0] + (o.x - s[0]) * k, s[1] + (o.y - s[1]) * k, op.id, 0, 1), ruta = p && planRoute(f, p[0], p[1], 0, -1, max, false, 0);
    if (ruta && !ruta.partial && !clampPath(ruta, max).clamped)
      pon('emergerObjetivo', 'conceal', [salir(s), { accion: 'reposition', x: p[0], y: p[1], z: 0, capa: 0 }], valorObjetivos(f, p[0], p[1], 0).puntos + 1.5 + prisa, {});
  }
  if (tp >= 3) {                                          // que nadie se quede sepultado: salir donde menos enemigos haya
    const s = sitios.reduce((a, b) => { const v = q => rivales(op).reduce((n, e) => n + 1 / Math.max(1, dist(...q, e.x, e.y)), 0); return v(b) < v(a) ? b : a; });
    pon('emergerObjetivo', 'conceal', [salir(s)], -4, {});
  }
  return planes;
});
export const TEXTOS_PLAN = ['esperarBajo', 'embestir', 'emergerCombatir', 'emergerCargar', 'emergerDisparar', 'emergerObjetivo'];

// Un paso propio de la jugada (ia.js). true si era de aquí
export async function pasoMXIA(op, paso) {
  if (paso.accion === 'excavar') {
    if (!op.bajoTierra || !puedeUnica(op, 'excavar', OPS, trayMX()).ok) return true;
    const p = M.cabeEn(op, paso.x, paso.y) ? [paso.x, paso.y] : M.salidaCercana(op, paso.x, paso.y, 2);
    if (p) await salirDelTunel(op, ...p);
    return true;
  }
  if (paso.accion === 'embestida') { if (paso.blanco.alive && puedeUnica(op, 'embestidaToxica', OPS, trayMX()).ok) await embestir(op, paso.blanco); return true; }
  return false;
}
// Tras sus pasos: el segundo Combatir y, si puede, volver bajo tierra para no quedarse al descubierto
export async function rematarMXIA(op, atacar) {
  if (!M.esMX(op)) return;
  for (let n = 0; n < 2 && op.alive && op.ready && !op.bajoTierra; n++) {
    const e = enZonaDeControl(op, OPS).sort((a, b) => a.wounds - b.wounds)[0];
    if (!e || !puede(op, 'fight', OPS).ok) break;
    await esperar(control.pausa / 2);
    await atacar(op, e);
  }
  if (!op.alive || !op.ready || op.bajoTierra || trayMX().tp >= 4 || objetivoControladoPor(op) || !puedeUnica(op, 'excavar', OPS, trayMX()).ok) return;
  if (!(op.used || []).some(u => u === 'fight' || u === 'shoot') || enZonaDeControl(op, OPS).some(e => !e.ready)) return;
  if (!rivales(op).some(e => e.ready)) return;
  await esperar(control.pausa / 2);
  await enterrarse(op);
}
// Reaccionar: combatir si está trabado, o salir del TÚNEL (libre) junto a un enemigo y combatir. true si reaccionó
export async function reaccionMXIA(lista, empezar, atacar) {
  let mejor = null;
  for (const op of lista.filter(M.esMX)) {
    if (op.bajoTierra) {
      const sitios = M.sitiosSalida(op);
      for (const e of rivales(op)) { const s = sitioJunto(op, e, sitios); if (!s) continue; const p = pelea(op, e).puntos + 1; if (p > 2 && (!mejor || p > mejor.p)) mejor = { op, e, s, p }; }
    } else for (const e of enZonaDeControl(op, OPS)) { const p = pelea(op, e).puntos; if (p > 1 && (!mejor || p > mejor.p)) mejor = { op, e, p }; }
  }
  if (!mejor) return false;
  const { op, e, s } = mejor;
  empezar(op);
  await esperar(control.pausa / 2);
  if (s) { await salirDelTunel(op, ...s); await esperar(control.pausa / 2); }
  if (op.alive && e.alive && enControl(op, e)) await atacar(op, e);
  if (op.alive && op.ready && !op.bajoTierra && trayMX().tp < 4 && puedeUnica(op, 'excavar', OPS, trayMX()).ok) await enterrarse(op);
  h.terminar(op);
  return true;
}

/* ---------- Emboscada subterránea ---------- */
function planEmboscada(G, e) {
  const sitios = M.sitiosSalida(G), s = sitioJunto(G, e, sitios);
  if (s) return { sitio: s, puntos: pelea(G, e, G.ready ? 2 : 1).puntos };
  if (!G.ready) return null;
  const c = salirYCargar(G, e, sitios);
  return c && { ...c, cargar: true, puntos: pelea(G, e).puntos };
}
h.puedeEmboscarIA = (G, e) => { const p = planEmboscada(G, e); return !!p && p.puntos > 0; };
h.emboscadaIA = async (G, e) => {
  const p = planEmboscada(G, e);
  await h.asentado();
  h.hint(T.mantifex.logEmboscada(G.name, e.name, !!G.reaccion));
  await esperar(control.pausa / 2);
  if (p) {
    await salirDelTunel(G, ...p.sitio); state.sel = null;
    await esperar(control.pausa / 2);
    if (p.cargar && G.alive) { moverA(G, p.x, p.y, 'charge', p.capa || 0); await h.asentado(); }
    for (let n = 0; n < 2 && G.alive && e.alive && enControl(G, e) && puede(G, 'fight', OPS).ok; n++) { await h.luchar({ by: G.id, at: e.id }); await h.asentado(); }
  }
  if (G.alive && G.ready) h.terminar(G);
};

/* ---------- fase de estrategia ---------- */
export function estrategiaMXIA(s) {
  const tray = trayMX();
  if (!tray || !esDeLaIA(s) || !M.juegaMX(s) || !OPS.some(o => o.team === s && o.alive && M.esMX(o))) return;
  if (M.siguienteTunel(s) === 0) tunelSolo(s);
  if (tieneTunel(s) && !tunelUsado(s)) tunelSolo(s);
  if (tieneEnlace(s) && !enlaceUsado(s) && tray.tp <= 3) enlaceSinaptico(s);
  tray.ardides = tray.ardides || [[], []];
  const aqui = OPS.filter(o => M.enMesa(o) && o.team === s && M.enTunel(o)).length;
  // guarda 1 PM para el tiroteo (Golpe cavador, Horror subterráneo)
  for (const [n, minimo] of [[ARDID_MX.muerte, 1], ...(aqui ? [[ARDID_MX.acechadores, 2]] : []), [ARDID_MX.emergencia, 3]]) {
    if (tray.ardides[s].includes(n) || tray.cp[s] < minimo || tray.ardides[s].length >= 2) continue;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
  }
}

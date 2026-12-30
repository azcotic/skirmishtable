/**
 * La computadora llevando a la Peña de Noblez (reglas en src/game/noblez.js). Los planes salen de src/ai/facil.js, como los demás; aquí
 * está lo que ese plan no sabe: la fase de estrategia (ardides, ¡Bazta d'azer el kateto! y ¡Al lío, chikoz!), rematar la activación con el
 * segundo Combatir, Kortar, Machakar, el segundo Disparar cerca de un Kanijo o el Cargar de ¡Allá vamoz!, escapar con el Luchador taimado
 * y reaccionar combatiendo. Los ardides de tiroteo y las fichas de Cabreado los decide cada disparador (`ia`, src/ui/noblez.js).
 */
import { enControl } from '../engine/control.js';
import { CTRL, TEAMNAME, WPN } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { clampPath, nearestFree, opLayer, planRoute, useBase } from '../engine/movement.js';
import { foesNear } from '../engine/engage.js';
import { BH, BW, OPS } from '../engine/world.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import { puedeUnica } from '../game/unicas.js';
import * as P from '../game/noblez.js';
import { armaVetada, mejorDisparo } from '../ai/facil.js';
import { T } from '../i18n/es.js';
import { ARDID_PN, alLio, bazta, baztaUsado, candidatosBazta, h, kortar, machakar, opcionesLio, trayPN } from './noblez.js';
import { control, esDeLaIA } from './control.js';
import { sitioIA } from './noblez-mapa.js';
import { esperar } from './ritmo.js';
import { moverA } from './input.js';

const A = ARDID_PN;
// quemar: solo si hay dónde poner el marcador sin salir perdiendo; la bolsa de bombas, si no tumba a más de los suyos
armaVetada.push((op, k, x, y) => {
  if (k === P.ARMA.quemar) return !sitioIA({ ...op, x, y });
  if (k === P.ARMA.bolsa) { const cerca = OPS.filter(o => P.enMesa(o) && o.id !== op.id && opGap({ ...op, x, y }, o) <= 3); return cerca.filter(o => o.team === op.team).length >= cerca.filter(o => o.team !== op.team).length; }
  return false;
});

// ¿Contra quién llega a Cargar con `max` pulgadas? -> { e, x, y, capa } | null
function cargaPosible(op, max) {
  const R = opR(op);
  for (const e of OPS.filter(o => P.enMesa(o) && !o.bajoTierra && o.team !== op.team).sort((a, b) => opGap(op, a) - opGap(op, b))) {
    if (dist(op.x, op.y, e.x, e.y) > max + R + opR(e) + CTRL) continue;
    useBase(R);
    const a = Math.atan2(op.y - e.y, op.x - e.x), g = R + opR(e) + 0.4, capa = opLayer(e);
    const p = nearestFree(e.x + Math.cos(a) * g, e.y + Math.sin(a) * g, op.id, capa, 0.6);
    if (!p || !enControl({ ...op, x: p[0], y: p[1], z: e.z || 0 }, e)) continue;
    const r = planRoute(op, p[0], p[1], 0, max, max, true, capa);
    if (r && !r.partial && !clampPath(r, max).clamped) return { e, x: p[0], y: p[1], capa };
  }
  return null;
}
h.iaVamoz = (op, resto) => !!cargaPosible(op, resto);
// Luchador taimado: el sitio a 3″ más lejos de los enemigos, mejor si no lo pueden ver
h.iaEscapa = (op, max) => {
  const R = opR(op), rivales = OPS.filter(o => P.enMesa(o) && !o.bajoTierra && o.team !== op.team), capa = opLayer(op);
  let mejor = null, m = -Infinity;
  useBase(R);
  for (let k = 0; k < 24; k++) for (const d of [max - 0.05, max * 0.6]) {
    const a = 2 * Math.PI * k / 24, x = Math.min(BW - R, Math.max(R, op.x + Math.cos(a) * d)), y = Math.min(BH - R, Math.max(R, op.y + Math.sin(a) * d)), p = nearestFree(x, y, op.id, capa, 0.5);
    if (!p || foesNear(p[0], p[1], op.team, op.id, R, op.z || 0).length) continue;
    const r = planRoute(op, p[0], p[1], 0, -1, max, false, capa);
    if (!r || r.partial || clampPath(r, max).clamped) continue;
    const aqui = { ...op, x: p[0], y: p[1], order: op.order };
    const v = Math.min(8, ...rivales.map(e => dist(p[0], p[1], e.x, e.y))) - 2 * rivales.filter(e => SHOT_KINDS[judgeShot({ x: e.x, y: e.y, z: e.z || 0, team: e.team, op: e }, aqui).kind].valid).length;
    if (v > m) { m = v; mejor = p; }
  }
  return !!mejor && h.moverLibre(op, mejor[0], mejor[1], max, (n, d) => T.noblez.logTaimadoMueve(n, d));
};

const cuenta = (l, op) => l.reduce((s, o) => s + (o.team === op.team ? -1.2 : 1 + (o.wounds <= 4 ? 0.8 : 0)), 0);
// Tras los pasos de su plan: lo que le queda por hacer con sus PA. atacar(op, enemigo, 'fight' | 'shoot') espera a que se resuelva
export async function rematarPNIA(op, atacar) {
  if (!P.esPN(op)) return;
  for (let n = 0; n < 4 && op.alive && op.ready; n++) {
    await h.asentado();
    if (op.gratisCargar) {                           // ¡Allá vamoz!
      const c = cargaPosible(op, op.cargaResto || 0);
      if (!c || !moverA(op, c.x, c.y, 'charge', c.capa)) { delete op.gratisCargar; delete op.cargaResto; continue; }
      await h.asentado(); await esperar(control.pausa / 2);
      if (c.e.alive && enControl(op, c.e) && puede(op, 'fight', OPS).ok) await atacar(op, c.e, 'fight');
      continue;
    }
    const zona = enZonaDeControl(op, OPS).sort((a, b) => a.wounds - b.wounds), unica = id => puedeUnica(op, id, OPS, trayPN()).ok;
    if (P.clavePN(op) === 'korta' && unica('kortar')) {
      const v = cuenta(P.alcanzaKortar(op), op);
      if (v >= 1.8 || (!zona.length && v >= 1)) { await esperar(control.pausa / 2); if (!(await kortar(op))) break; continue; }
    }
    if (P.clavePN(op) === 'machaka' && zona.length && zona[0].ready && !zona[0].machakado && zona[0].wounds > 5 && unica('machakar') && (op.used || []).includes('fight')) {
      await esperar(control.pausa / 2); if (!(await machakar(op, { a: zona[0] }))) break; continue;
    }
    if (zona.length && op.order === 'engage' && puede(op, 'fight', OPS).ok) { await esperar(control.pausa / 2); await atacar(op, zona[0], 'fight'); continue; }
    if (!zona.length && op.order === 'engage' && P.esNoble(op)) {          // otro disparo, si tiene cerca a un Kanijo (o aún no disparó)
      const k0 = op.weapon, d = (op.weapons || []).some(k => WPN[k] && WPN[k].type === 'R') ? mejorDisparo(op, op.x, op.y) : null;
      if (d) {
        op.weapon = d.arma;
        if (puede(op, 'shoot', OPS).ok) { await esperar(control.pausa / 2); await atacar(op, d.blanco, 'shoot'); continue; }
        const otra = (op.weapons || []).find(k => WPN[k] && P.esAkribillador(WPN[k]) && puede({ ...op, weapon: k }, 'shoot', OPS).ok);
        const b = otra && OPS.filter(e => P.enMesa(e) && !e.bajoTierra && e.team !== op.team && SHOT_KINDS[judgeShot({ x: op.x, y: op.y, z: op.z || 0, team: op.team, op }, e).kind].valid).sort((x, y) => x.wounds - y.wounds)[0];
        if (b) { op.weapon = otra; await esperar(control.pausa / 2); await atacar(op, b, 'shoot'); continue; }
        op.weapon = k0;
      }
    }
    break;
  }
}
// Reaccionar: si está trabado, combate. true si reaccionó
export async function reaccionPNIA(lista, empezar, atacar, terminar) {
  const op = lista.filter(o => P.esNoble(o) && o.order === 'engage' && enZonaDeControl(o, OPS).length).sort((a, b) => b.wounds - a.wounds)[0];
  if (!op) return false;
  empezar(op);
  await esperar(control.pausa / 2);
  const e = enZonaDeControl(op, OPS).sort((a, b) => a.wounds - b.wounds)[0];
  if (op.alive && e && puede(op, 'fight', OPS).ok) await atacar(op, e, 'fight');
  if (op.alive && op.ready) terminar(op);
  return true;
}

/* ---------- fase de estrategia ---------- */
export async function estrategiaPNIA(s) {
  const tray = trayPN();
  if (!tray || !esDeLaIA(s) || !P.juegaPN(s) || !OPS.some(o => o.team === s && P.esPN(o) && P.enMesa(o))) return;
  tray.ardides = tray.ardides || [[], []];
  const comprar = n => {
    if (tray.ardides[s].includes(n) || tray.cp[s] < 1) return false;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
    return true;
  };
  if (!baztaUsado(s)) {                              // el Noble más adelantado que no la tenga
    const rivales = OPS.filter(o => P.enMesa(o) && o.team !== s), cerca = o => Math.min(99, ...rivales.map(e => opGap(o, e)));
    const o = candidatosBazta(s).sort((a, b) => cerca(a) - cerca(b))[0];
    if (o) await bazta(s, o);
  }
  // ¡Al lío, chikoz!, si alguien está trabado: el golpe a quien tenga menos heridas
  const lio = opcionesLio(s).filter(x => x.b).sort((a, b) => (a.que === 'fight' ? 0 : 1) - (b.que === 'fight' ? 0 : 1) || a.b.wounds - b.b.wounds)[0];
  if (lio && comprar(A.lio)) await alLio(s, lio);
  // guarda 1 PM para el tiroteo (Kon ganaz de bronka, Apalizar…)
  const cerca = OPS.some(o => o.team === s && P.esNoble(o) && P.enMesa(o) && OPS.some(e => P.enMesa(e) && e.team !== s && opGap(o, e) <= 9));
  for (const [n, minimo] of cerca ? [[A.waaagh, 2], [A.dakka, 3], [A.nunka, 4]] : [[A.dakka, 2], [A.nunka, 3]]) if (tray.cp[s] >= minimo) comprar(n);
}

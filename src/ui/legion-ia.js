/**
 * La computadora llevando a la Legión de los Condenados (reglas en src/game/legion.js):
 *  - los de la reserva se piensan aparte (planesPropios de src/ai/facil.js), y solo cuando no queda otro amigo apostado en la mesa: dónde
 *    aparecer para disparar, para combatir o para ganar un objetivo, y siempre aparecen (si no cabe en ningún sitio, pasa);
 *  - la fase de estrategia: los dos marcadores de Manifestación y sus ardides;
 *  - el segundo Disparar o Combatir desde el nivel 3 de Piromortis.
 */
import { enControl } from '../engine/control.js';
import { TEAMNAME, WPN } from '../config.js';
import { dist, opGap } from '../engine/geometry.js';
import { OBJECTIVES, OPS } from '../engine/world.js';
import { controlDeTodos } from '../engine/objetivos.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import * as L from '../game/legion.js';
import { mejorDisparo, planesPropios, valorObjetivos } from '../ai/facil.js';
import { ARDID_LC, COSTE_LC, cura, h, sanar, trayLC } from './legion.js';
import { llegar, manifestacionSola } from './legion-mapa.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { T } from '../i18n/es.js';

const rivales = s => OPS.filter(e => L.enMesa(e) && e.team !== s);
// `op` como si acabara de aparecer en (x, y)
function fuera(op, x, y) {
  const f = { ...op, x, y, z: 0, order: 'engage', used: ['reposition'], llegoTP: trayLC().tp, llegoAct: op.activaciones || 0 };
  delete f.bajoTierra; delete f.reserva;
  return f;
}
planesPropios.push((op, { mis = null, rng = Math.random } = {}) => {
  if (!op.reserva || !L.esLC(op) || !trayLC()) return null;
  const no = L.motivoMaterializar(op);
  if (no === 'espera') return [];
  if (no) return [{ op, tipo: 'esperar', orden: op.order, pasos: [], puntos: -50, razon: {} }];
  const todos = L.sitiosLlegada(op), malos = rivales(op.team), metas = OBJECTIVES.length ? controlDeTodos().filter(c => c.controla !== op.team).map(c => c.obj) : [];
  const paso = Math.max(1, Math.floor(todos.length / 70)), muestra = todos.filter((_, i) => i % paso === 0);
  const cerca = (x, y, l) => l.length ? Math.min(...l.map(o => dist(x, y, o.x, o.y))) : 12;
  const nota = muestra.map(([x, y]) => ({ x, y, v: valorObjetivos(fuera(op, x, y), x, y, 0).puntos - 0.35 * cerca(x, y, metas.length ? metas : OBJECTIVES) - 0.12 * Math.abs(cerca(x, y, malos) - 6) }))
    .sort((a, b) => b.v - a.v);
  // los mejores por objetivos y, además, los más cercanos al enemigo (para tener a quién disparar)
  const candidatos = [...new Set([...nota.slice(0, 6), ...[...nota].sort((a, b) => cerca(a.x, a.y, malos) - cerca(b.x, b.y, malos)).slice(0, 3)])], planes = [];
  for (const s of candidatos) {
    const f = fuera(op, s.x, s.y), base = s.v + 0.6 * (rng() - 0.5), llega = orden => ({ accion: 'materializar', x: s.x, y: s.y, z: 0, orden });
    const e = malos.filter(o => enControl(f, o)).sort((a, b) => a.wounds - b.wounds)[0];
    if (e) { planes.push({ op, tipo: 'llegarCombatir', orden: op.order, pasos: [llega('engage'), { accion: 'fight', blanco: e }], puntos: base + 3, razon: { blanco: e } }); continue; }
    const d = op.ap >= 2 ? mejorDisparo(f, s.x, s.y, mis, 0) : null;
    if (d && d.puntos > 0) planes.push({ op, tipo: 'llegarDisparar', orden: op.order, pasos: [llega('engage'), { accion: 'shoot', blanco: d.blanco, arma: d.arma }], puntos: base + d.puntos, razon: { blanco: d.blanco, arma: d.arma, ...d.r } });
    else planes.push({ op, tipo: 'llegar', orden: op.order, pasos: [llega('conceal')], puntos: base, razon: {} });
  }
  return planes;
});
export const TEXTOS_LC = ['llegar', 'llegarDisparar', 'llegarCombatir'];

// Un paso propio de la jugada (ia.js). true si era de aquí
export async function pasoLCIA(op, paso) {
  if (paso.accion !== 'materializar') return false;
  if (!op.reserva || L.motivoMaterializar(op)) return true;
  const p = L.motivoLlegada(op, paso.x, paso.y) ? L.llegadaCercana(op, paso.x, paso.y) : [paso.x, paso.y];
  if (!p) return true;
  // Venganza llameante: un nivel más mientras sirva de algo (al 4 solo se le añade el riesgo de desaparecer); si no, cuenta como Correr
  const espectro = L.claveLC(op) !== 'espectro' ? null : L.puedeSubir(op) && L.nivel(op) < 3 ? 'nivel' : 'correr';
  // desde su zona retira el marcador que menos sirve: el que está más lejos del enemigo
  const lejos = m => Math.min(99, ...rivales(op.team).map(e => dist(m.x, m.y, e.x, e.y)));
  const marca = L.marcasEn(op, ...p).length ? null : ([...L.marcasManif(op.team)].sort((a, b) => lejos(b) - lejos(a))[0] || {}).id ?? null;
  h.snapshot();
  await llegar(op, ...p, { orden: paso.orden, espectro, marca });
  return true;
}
// Tras sus pasos: lo que le quede de Combatir y Disparar (dos desde el nivel 3)
export async function rematarLCIA(op, combatir, disparar) {
  if (!L.esLC(op) || op.reserva) return;
  for (let n = 0; n < 2 && op.alive && op.ready; n++) {
    const e = enZonaDeControl(op, OPS).sort((a, b) => a.wounds - b.wounds)[0];
    if (e) {
      if (!puede(op, 'fight', OPS).ok) return;
      await esperar(control.pausa / 2); await combatir(op, e); continue;
    }
    if (op.order !== 'engage') return;
    const armas = op.weapons.filter(k => WPN[k].type === 'R' && puede({ ...op, weapon: k }, 'shoot', OPS).ok), d = armas.length ? mejorDisparo({ ...op, weapons: armas }, op.x, op.y) : null;
    if (!d || d.puntos < 0.8) return;
    op.weapon = d.arma;
    await esperar(control.pausa / 2); await disparar(op, d.blanco);
  }
}

/* ---------- fase de estrategia ---------- */
export function estrategiaLCIA(s) {
  const tray = trayLC();
  if (!tray || !esDeLaIA(s) || !L.juegaLC(s) || !OPS.some(o => o.team === s && o.alive && L.esLC(o))) return;
  manifestacionSola(s);
  tray.ardides = tray.ardides || [[], []];
  const mios = OPS.filter(o => L.enMesa(o) && o.team === s), malos = rivales(s), blandos = malos.filter(e => e.apl <= tray.tp).length;
  const herido = mios.filter(o => o.wounds < o.maxW).sort((a, b) => cura(b) - cura(a) || a.wounds - b.wounds)[0];
  const cerca = mios.some(o => malos.some(e => opGap(o, e) <= 9));
  // guarda 1 PM para el tiroteo (La ira del Emperador, Sembrar el miedo)
  for (const [n, vale] of [[ARDID_LC.condenacion, malos.length > 0 && blandos >= malos.length / 2], [ARDID_LC.apariciones, !!herido && cura(herido) >= 2],
    [ARDID_LC.fuerza, tray.tp >= 3 && cerca], [ARDID_LC.rencor, tray.tp >= 2]]) {
    if (!vale || tray.ardides[s].includes(n) || tray.cp[s] < COSTE_LC + 1 || tray.ardides[s].length >= 2) continue;
    tray.cp[s] -= COSTE_LC; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, COSTE_LC));
    if (n === ARDID_LC.apariciones) sanar(herido);
  }
}

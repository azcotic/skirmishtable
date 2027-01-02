/**
 * La computadora con Los Caballeros del Delirio (reglas en src/game/delirio.js). Los planes salen de src/ai/facil.js, que ya cuenta el Decreto, la
 * Armadura de la Ilusión y los demás cambios de sus armas. Aquí está lo que ese plan no sabe:
 *  - la fase de estrategia: el Decreto, los ardides y la Marcha del Festín;
 *  - cargar volando y con la pulgada del Juramento;
 *  - al acabar: el segundo Combatir del Rey, Carga Imparable, Canto de Guerra y Frenesí Real con lo que le quede.
 * Desprecio por el Dolor, Banquete, Cáliz y Ungüento los decide cada disparador (`ia`, src/ui/delirio.js): nunca espera una ventana.
 */
import { TEAMNAME } from '../config.js';
import { dist, opGap } from '../engine/geometry.js';
import { effMove, isInjured } from '../engine/dice.js';
import { controlDe, enRangoDe } from '../engine/objetivos.js';
import { nearestFree, opLayer, useBase } from '../engine/movement.js';
import { opR } from '../engine/geometry.js';
import { OBJECTIVES, OPS } from '../engine/world.js';
import { puede } from '../game/acciones.js';
import { puedeUnica, unicasDe } from '../game/unicas.js';
import { cargaVolando, masCarga } from '../ai/facil.js';
import * as D from '../game/delirio.js';
import { ardidLibreDE, fijarDecreto, fijarEco, h, objetivosDE, ofreceImparable, regenerarDE, trayDE, usarImparable, usarUnicaDE } from './delirio.js';
import { control, esDeLaIA } from './control.js';
import { ganchos } from './saurios-plan.js';
import { esperar } from './ritmo.js';
import { alcanceVuelo, cruzaMuro } from './vespid.js';
import { T } from '../i18n/es.js';

const A = D.ARDID_DE;
const unica = (op, id) => unicasDe(op).includes(id) && puedeUnica(op, id, OPS, trayDE()).ok;
const respiro = () => esperar(control.pausa / 2);
masCarga.push(op => D.esDE(op) && D.activoDE(op.team, A.juramento) ? 1 : 0);
cargaVolando.push((op, x, y) => D.vuelaDE(op) && dist(op.x, op.y, x, y) <= alcanceVuelo(op, 'charge') && !cruzaMuro(op.x, op.y, x, y));

/* ---------- su activación ---------- */
export function antesDeActuarDEIA(op) { if (D.esDE(op)) regenerarDE(op); }
// disparar y combatir(op, enemigo): esperan a que se resuelva
export async function rematarDEIA(op, combatir) {
  if (!D.esDE(op) || !op.alive || !op.ready || op.reaccion) return;
  const debil = () => D.enemigosEn(op).sort((a, b) => a.wounds - b.wounds)[0];
  for (let n = 0; n < 2 && op.alive && op.ready && debil() && puede(op, 'fight', OPS).ok; n++) { await respiro(); await combatir(op, debil()); await h.asentado(); }
  const canto = () => objetivosDE(op, 'cantoGuerraDE').sort((a, b) => b.ready - a.ready || b.apl - a.apl || b.wounds - a.wounds)[0];
  if (op.alive && unica(op, 'cantoGuerraDE') && canto()) { await respiro(); await usarUnicaDE(op, 'cantoGuerraDE', canto()); }
  // Frenesí Real, al apostado que tenga más cerca a quién morder
  const cerca = o => Math.min(...D.rivales(o.team).map(e => opGap(o, e)), 99), frenetico = () => objetivosDE(op, 'frenesiRealDE').filter(o => o.ready && o !== op && cerca(o) <= effMove(o) + 3).sort((a, b) => cerca(a) - cerca(b))[0];
  if (op.alive && unica(op, 'frenesiRealDE') && frenetico()) { await respiro(); await usarUnicaDE(op, 'frenesiRealDE', frenetico()); }
  if (op.alive && op.ready && ofreceImparable(op) && debil() && !((op.ap ?? 0) > 0 && puede(op, 'fight', OPS).ok)) {
    const e = debil();
    if (op.wounds > 4 || e.wounds <= 8) { await respiro(); await usarImparable(op, e); }
  }
}

/* ---------- fase de estrategia ---------- */
// La Bestia, si alguno de los suyos la alcanza cargando (mejor si llegan varios y ya está tocada); si no, el Trono al que más cerca estén
function mejorDecreto(s) {
  const mios = D.suyos(s), r = D.rivales(s), alcance = o => effMove(o) + (D.vuelaDE(o) ? 1 : 2);
  const b = r.map(e => [e, mios.filter(o => opGap(o, e) <= alcance(o)).length]).filter(x => x[1]).map(([e, n]) => [e, n * 2 + (isInjured(e) ? 1 : 0) + Math.min(3, e.maxW / 6)]).sort((x, y) => y[1] - x[1])[0];
  const t = OBJECTIVES.map(o => [o, mios.filter(x => enRangoDe(x, o)).length * 3 + mios.reduce((n, x) => n + Math.max(0, 1 - dist(x.x, x.y, o.x, o.y) / 14), 0) + (controlDe(o).controla === s ? 0.5 : 0)]).sort((x, y) => y[1] - x[1])[0];
  return b && (!t || b[1] >= t[1]) ? b[0].id : t ? 'obj:' + t[0].id : null;
}
// Marcha del Festín: los tres más retrasados corren hacia el objetivo que tienen más cerca
async function marchaIA(s) {
  let n = 0;
  for (const o of D.suyos(s).filter(D.puedeMarchar).sort((a, b) => lejosObj(b) - lejosObj(a))) {
    if (n >= D.MAX_MARCHA || !ganchos.moverLibre) break;
    const m = [...OBJECTIVES].sort((a, b) => dist(a.x, a.y, o.x, o.y) - dist(b.x, b.y, o.x, o.y))[0], d = m && dist(m.x, m.y, o.x, o.y);
    if (!m || d < 1.5) continue;
    const k = Math.min(D.ALCANCE.marcha - 0.05, d) / d;
    useBase(opR(o));
    const p = nearestFree(o.x + (m.x - o.x) * k, o.y + (m.y - o.y) * k, o.id, opLayer(o), 0.8);
    if (!p || dist(p[0], p[1], m.x, m.y) >= d - 0.5) continue;
    const lejos = aqui => D.rivales(s).some(e => opGap(aqui, e) <= D.ALCANCE.marchaLejos + 1e-9) ? 'libreCerca' : null;
    if (ganchos.moverLibre(o, p[0], p[1], D.ALCANCE.marcha, (q, x) => T.delirio.logMarcha(q, x), lejos)) { n++; await h.asentado(); }
  }
  return n;
}
const lejosObj = o => Math.min(...OBJECTIVES.map(m => dist(m.x, m.y, o.x, o.y)), 99);
export async function estrategiaDEIA(s) {
  const tray = trayDE();
  if (!tray || !esDeLaIA(s) || !D.juegaDE(s) || !D.suyos(s).length) return;
  tray.ardides = tray.ardides || [[], []];
  const mios = D.suyos(s), r = D.rivales(s);
  if (!D.decretoDe(s)) { const id = mejorDecreto(s); if (id) fijarDecreto(s, id); }
  const comprar = n => {
    if (tray.ardides[s].includes(n) || tray.cp[s] < 1) return false;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
    return true;
  };
  const alcance = o => effMove(o) + (D.vuelaDE(o) ? 0 : 2), justo = mios.some(o => r.some(e => { const g = opGap(o, e) - 1 - alcance(o); return g > 0 && g <= 1; }));
  const heridos = r.filter(e => isInjured(e) && mios.some(o => opGap(o, e) <= alcance(o))).length, apretados = mios.map(o => [o, mios.filter(x => x !== o && opGap(o, x) <= D.ALCANCE.ecos).length]).sort((a, b) => b[1] - a[1])[0];
  // guarda 1 PM para el tiroteo (Carga Imparable, Desprecio por el Dolor)
  for (const n of [A.sed, A.juramento, A.ecos, A.marcha]) {
    if (tray.cp[s] < 2) break;
    if (n === A.sed && heridos) comprar(n);
    if (n === A.juramento && justo) comprar(n);
    if (n === A.ecos && tray.tp > 1 && apretados[1] >= 2 && comprar(n)) fijarEco(s, apretados[0]);
    if (n === A.marcha && tray.tp === 1 && mios.filter(D.puedeMarchar).length >= 2 && comprar(n) && !(await marchaIA(s))) { tray.ardides[s] = tray.ardides[s].filter(x => x !== n); tray.cp[s] += 1; }
  }
}

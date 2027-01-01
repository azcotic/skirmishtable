/**
 * La computadora con los Sucesores Recuperadores (reglas en src/game/sucesores.js). Los planes salen de src/ai/facil.js, que ya juzga los tiros con el
 * Agravio, los marcadores y los ardides. Aquí está lo que ese plan no sabe:
 *  - a quién activar antes: el Radiovinculado, mientras le sirva a alguien su Señal; y, de cualquier comando, nunca a un interferido que deba esperar;
 *  - antes de actuar: Señal, Botiquín, Nudillazo brutal si está trabado, y Avistar o Escanear si así otro puede disparar;
 *  - al acabar: lo que le quede (Interferir, VÂYR-3, Evaluación apresurada) y Los Ancestros nos observan para un Disparar o un Combatir más;
 *  - la fase de estrategia (Ojo de los ancestros, Táctico y los ardides, con su marcador).
 * Los ardides de tiroteo con ventana los decide cada disparador (`ia`, src/ui/sucesores.js): nunca espera una ventana.
 */
import { TEAMNAME, WPN } from '../config.js';
import { dist, opGap } from '../engine/geometry.js';
import { C_HEAVY, C_WALL, G, GRES } from '../engine/grid.js';
import { OBJECTIVES, OPS } from '../engine/world.js';
import { controlDe } from '../engine/objetivos.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { agotada, enZonaDeControl, puede } from '../game/acciones.js';
import { pisoEn, sitioPechra as sitioVisible } from '../game/bandaestirpe.js';
import { puedeUnica, unicasDe } from '../game/unicas.js';
import { armaVetada, mejorDisparo } from '../ai/facil.js';
import * as S from '../game/sucesores.js';
import { ardidLibreRE, cuantosOjo, escanear, evaluar, fijarMarcador, h, heridosRE, lanzarVayr, objetivosRE, ojoDelPI, pideMarcador, ponerOjo, ponerTactico, puedeAncestros, tacticoUsado,
  tieneOjo, tieneTactico, trayRE, usarAncestros, usarUnicaRE } from './sucesores.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { T } from '../i18n/es.js';

const A = S.ARDID_RE;
const unica = (op, id) => unicasDe(op).includes(id) && puedeUnica(op, id, OPS, trayRE()).ok;
const pa = op => op.ap ?? op.apl;
const respiro = () => esperar(control.pausa / 2);
// Un arma Limitada o una granada ya gastadas no las tiene en cuenta (con ningún comando: intentaba usarlas y perdía la acción)
armaVetada.push((op, k) => agotada(op, k));
const tirador = o => o.weapons.some(k => WPN[k] && WPN[k].type === 'R');

/* ---------- a quién activar ---------- */
// Los interferidos que aún tienen que esperar: de cualquier comando que juegue contra los Sucesores
export const interferidosIA = s => OPS.filter(o => o.team === s && S.interferidoEspera(o)).map(o => o.id);
const ORDEN_SENAL = ['tirador', 'theyn', 'propulsor', 'bulldozer', 'granadero', 'localizador', 'analista', 'medico', 'sherpa', 'combatiente'];
const aSenal = op => objetivosRE(op, 'senalRE').filter(o => o.ready).sort((a, b) => ORDEN_SENAL.indexOf(S.claveRE(a)) - ORDEN_SENAL.indexOf(S.claveRE(b)))[0] || null;
// El Radiovinculado va antes que los demás mientras le quede a alguien bueno a quien darle 1 LPA
export const excluidosRE = s => {
  if (!S.juegaRE(s)) return [];
  const r = S.deClave(s, 'radiovinculado'), t = r && r.ready && !r.interferidoRE && unica(r, 'senalRE') ? aSenal(r) : null;
  return t && ORDEN_SENAL.indexOf(S.claveRE(t)) < 4 ? OPS.filter(o => o.team === s && o !== r).map(o => o.id) : [];
};
const quepan = (op, pasos) => { let queda = pa(op); return pasos.filter(() => (queda -= 1) >= 0); };

/* ---------- antes de sus pasos ---------- */
export async function antesDeActuarREIA(op, pasos) {
  if (!S.esRE(op) || !op.alive) return pasos;
  if (unica(op, 'senalRE') && aSenal(op)) {
    await respiro(); await usarUnicaRE(op, 'senalRE', aSenal(op));
    // y mejor que su disparo, dejar para el final a uno de los fuertes del rival
    const e = unica(op, 'interferirRE') ? interfiereA(op) : null;
    if (e && (e.apl >= 3 || e.maxW >= 12 || e.agravioRE >= 2)) { await respiro(); await usarUnicaRE(op, 'interferirRE', e); }
    return quepan(op, pasos);
  }
  const mal = unica(op, 'botiquinRE') ? heridosRE(op).filter(o => o.maxW - o.wounds >= 3).sort((a, b) => a.wounds - b.wounds)[0] : null;
  if (mal) { await respiro(); await usarUnicaRE(op, 'botiquinRE', mal); return quepan(op, pasos); }
  // trabado: el Nudillazo hace 1D3+1 seguro antes de combatir, y puede tumbarlo
  if (unica(op, 'nudillazoRE') && (pa(op) >= 2 || !puede(op, 'fight', OPS).ok)) {
    const e = S.enemigosEn(op).sort((a, b) => a.wounds - b.wounds)[0];
    await respiro(); await usarUnicaRE(op, 'nudillazoRE', e);
    return quepan(op, pasos.filter(p => p.accion !== 'fight' || p.blanco.alive));
  }
  return pasos;
}

/* ---------- lo que le queda por hacer, tras los pasos de su plan ---------- */
// disparar(op, enemigo) y combatir(op, enemigo): esperan a que se resuelva
export async function rematarREIA(op, disparar, combatir) {
  if (!S.esRE(op) || !op.alive || !op.ready) return;
  const mover = [['avistarRE', avistaA], ['escaneoRE', escaneaEn], ['interferirRE', interfiereA], ['evaluacionRE', evaluaEn], ['vayrRE', vayrEn], ['senalRE', aSenal]];
  for (const [id, busca] of mover) {
    if (!op.alive || !unica(op, id)) continue;
    const t = busca(op);
    if (!t) continue;
    await respiro();
    if (id === 'escaneoRE') escanear(op, t); else if (id === 'vayrRE') lanzarVayr(op, t); else if (id === 'evaluacionRE') evaluar(op, t.que, t.p); else await usarUnicaRE(op, id, t);
  }
  if (!op.alive || !op.ready || op.reaccion) return;
  await atacarMas(op, disparar, combatir);
  if (!puedeAncestros(op)) return;
  const d = op.order === 'engage' && !(op.used || []).includes('shoot') && !enZonaDeControl(op, OPS).length ? mejorDisparo(op, op.x, op.y) : null, e = !(op.used || []).includes('fight') ? S.enemigosEn(op)[0] : null;
  if (!(d && d.puntos > 5) && !e) return;
  await respiro();
  if (usarAncestros(op)) await atacarMas(op, disparar, combatir);
}
// Un Disparar o un Combatir con los PA (o la acción libre) que le queden
async function atacarMas(op, disparar, combatir) {
  const e = S.enemigosEn(op).sort((a, b) => a.wounds - b.wounds)[0];
  if (e) { if (puede(op, 'fight', OPS).ok) { await respiro(); await combatir(op, e); } return; }
  if (!tirador(op) || op.order !== 'engage' || (op.used || []).includes('shoot')) return;
  const d = mejorDisparo(op, op.x, op.y);
  if (!d || d.puntos <= 1) return;
  const mano = op.weapon;
  op.weapon = d.arma;
  if (puede(op, 'shoot', OPS).ok) { await respiro(); await disparar(op, d.blanco); } else op.weapon = mano;
}
// Cuántos de los suyos apostados, a 3″ del Locâlizador, podrían disparar al enemigo solo si lo avista
function avistaA(op) {
  const tiran = S.suyos(op.team).filter(o => o !== op && o.ready && tirador(o) && opGap(o, op) <= S.ALCANCE_MARCA + 1e-9);
  const nota = e => tiran.filter(o => { const j = judgeShot({ ...S.ojo(o), op: { ...o, order: 'engage' } }, e); return (j.kind === 'concealed' && !j.sight.hardCover) || j.obscured; }).length;
  const c = objetivosRE(op, 'avistarRE').map(e => [e, nota(e)]).filter(x => x[1]).sort((a, b) => b[1] - a[1])[0];
  return c ? c[0] : null;
}
// El sitio (donde está algún enemigo) con más enemigos a 3″, pesado por lo que `vale` cada uno
function entreEnemigos(s, vale) {
  const r = S.rivales(s), nota = m => r.filter(e => dist(e.x, e.y, m.x, m.y) <= S.ALCANCE_MARCA + 0.9).reduce((n, e) => n + vale(e), 0);
  const c = r.filter(e => !(e.z || 0) && !enMuro(e.x + 0.9, e.y)).map(e => [e, nota(e)]).sort((a, b) => b[1] - a[1])[0];
  return c && c[1] > 0 ? { x: c[0].x + 0.9, y: c[0].y, n: c[1] } : null;
}
const enMuro = (x, y) => { const c = G && G.cls[Math.floor(y / GRES) * G.nx + Math.floor(x / GRES)]; return c === undefined || c === C_WALL || c === C_HEAVY; };
const punto = m => [m.x, m.y, pisoEn(m.x, m.y)];
const aTiro = (s, e) => S.suyos(s).filter(o => o.ready && tirador(o) && SHOT_KINDS[judgeShot({ ...S.ojo(o), op: { ...o, order: 'engage' } }, e).kind].valid).length;
function escaneaEn(op) { const m = entreEnemigos(op.team, e => aTiro(op.team, e)); return m ? punto(m) : null; }
// El enemigo apostado más peligroso a la vista, si a los suyos aún les queda otro sin ficha
const interfiereA = op => S.rivales(op.team).filter(o => o.ready && !o.interferidoRE).length < 2 ? null : objetivosRE(op, 'interferirRE').filter(e => e.ready).sort((a, b) => b.apl - a.apl || b.wounds - a.wounds)[0] || null;
function mejorTactico(s) {
  const at = entreEnemigos(s, e => aTiro(s, e) || 0.2);
  return at ? { que: 'ataqueRE', p: punto(at) } : null;
}
function evaluaEn(op) { return S.puestos('ataqueRE', op.team).some(m => S.rivales(op.team).some(e => S.cercaDe(e, m))) ? null : mejorTactico(op.team); }
// La granada, junto a un objetivo que tienen los enemigos y no los suyos
function vayrEn(op) {
  for (const o of OBJECTIVES) {
    if (dist(o.x, o.y, op.x, op.y) > 6.5 || S.puestos('vayrRE', op.team).length || controlDe(o, OPS).controla !== 1 - op.team) continue;
    for (let k = 0; k < 8; k++) { const x = o.x + Math.cos(k * Math.PI / 4) * 1.4, y = o.y + Math.sin(k * Math.PI / 4) * 1.4; if (!enMuro(x, y) && Math.hypot(x - op.x, y - op.y) <= 6 && sitioVisible(op, x, y, pisoEn(x, y))) return [x, y, pisoEn(x, y)]; }
  }
  return null;
}

/* ---------- fase de estrategia ---------- */
// La iniciativa que perdió la computadora: ¿la repite con el Mandato de Reclamación?
export const mandatoIA = s => esDeLaIA(s) && S.puedeMandato(s);
export async function estrategiaREIA(s) {
  const tray = trayRE();
  if (!tray || !esDeLaIA(s) || !S.juegaRE(s) || !S.suyos(s).length) return;
  tray.ardides = tray.ardides || [[], []];
  const r = S.rivales(s), mios = S.suyos(s), cerca = d => mios.filter(o => r.some(e => opGap(o, e) <= d)).length;
  if (tieneOjo(s) && !ojoDelPI(s).length && r.length) ponerOjo(s, [...r].map(e => [e, aTiro(s, e) + 0.4 * (e.apl || 0) + 0.15 * (e.maxW || 0)]).sort((a, b) => b[1] - a[1]).slice(0, cuantosOjo(s)).map(x => x[0].id));
  if (tieneTactico(s) && !tacticoUsado(s)) { const t = mejorTactico(s); if (t) ponerTactico(s, t.que, t.p); }
  const comprar = (n, m = null) => {
    if (tray.ardides[s].includes(n) || !ardidLibreRE(s, n) || (pideMarcador(s, n) && !m)) return;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
    if (m) fijarMarcador(s, n, m.id);
  };
  const l = S.marcadoresDe(s), junto = (lista, m) => lista.filter(o => S.cercaDe(o, m)).length, mejor = f => [...l].sort((a, b) => f(b) - f(a))[0];
  const conEnemigos = mejor(m => junto(r, m)), disputado = mejor(m => Math.min(junto(r, m), junto(mios, m)) + 0.1 * junto(mios, m));
  const quiere = tray.tp === 1 ? [A.templada] : cerca(7) >= 3 ? [A.fuego, A.obtiene, A.necesidad, A.templada] : [A.templada, A.obtiene, A.necesidad, A.fuego];
  // guarda 1 PM para el tiroteo (Los Ancestros nos observan, Robusto, Trabarse por la recompensa)
  for (const n of quiere) {
    if (tray.cp[s] < 2) break;
    if (n === A.obtiene) { if (conEnemigos && junto(r, conEnemigos) >= (tray.cp[s] >= 3 ? 1 : 2)) comprar(n, conEnemigos); }
    else if (n === A.necesidad) { if (disputado && junto(mios, disputado) && junto(r, disputado)) comprar(n, disputado); }
    else if (n !== A.templada || r.some(tirador)) comprar(n);
  }
}

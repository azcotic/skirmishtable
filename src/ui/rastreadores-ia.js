/**
 * La computadora con los Rastreadores y contra ellos (reglas en src/game/rastreadores.js). Los planes salen de src/ai/facil.js, que ya juzga los
 * tiros con las fichas de marcador telemétrico puestas. Aquí está lo que ese plan no sabe:
 *  - jugándolos: marcar al blanco antes de dispararle si le sobra un PA; al acabar, gastar lo que quede en Señal, Botiquín, Interferir, el
 *    acelerador, Pilotaje (el MV7 vuelve a marcar) y fichas para los que aún no dispararon; los drones sin armas siguen a los suyos; y la fase
 *    de estrategia (Arte de la guerra, ardides);
 *  - contra ellos: moverse cerca del MV33 cuesta más.
 * Los ardides de tiroteo los decide cada disparador (`ia`, src/ui/rastreadores.js): nunca espera una ventana.
 */
import { TEAMNAME, WPN } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { OBJECTIVES, OPS } from '../engine/world.js';
import { controlDe } from '../engine/objetivos.js';
import { nearestFree, opLayer, useBase } from '../engine/movement.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import { puedeUnica, unicasDe } from '../game/unicas.js';
import { ajusteBlanco, ajusteOculto, destinosExtra, frenos, mejorDisparo, tiroExtra } from '../ai/facil.js';
import * as X from '../game/rastreadores.js';
import { arteDelPI, ardidLibreRA, dronesDe, elegirArte, h, heridosBotiquin, marcar, objetivosRA, tieneArte, trayRA, usarUnicaRA, valeConRA } from './rastreadores.js';
import { ganchos } from './saurios-plan.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { T } from '../i18n/es.js';

const A = X.ARDID_RA;
const SIN_ARMA = ['telemetrico', 'defensa', 'acelerador', 'antigravedad'];
/* ---------- al pensar ---------- */
// Ya marcó a otro en esta activación: no puede. Y quedarse quieto vale más si con el PA que sobra marca primero al blanco
ajusteBlanco.push((op, x, y, z, e) => X.vedadoRA(op, e) ? null : X.sabeMarcar(op) && (op.ap ?? op.apl) >= 2 && (e.marcasRA || 0) < 3 && dist(x, y, op.x, op.y) < 0.05 && X.ve(op, e) ? -2.5 : 0);
tiroExtra.push((op, w, shot) => esDeLaIA(op.team) && shot.kind === 'engaged' && trayRA().cp[op.team] >= 1 && valeConRA(op, w, shot));   // Fuego de apoyo
frenos.push((op, x, y, z) => X.extraGravedad(op, x, y, z));
// Un dron sin armas vale más cerca de los suyos: el MV4 y el acelerador, a 3″ de alguien que dispara
ajusteOculto.push((op, x, y) => {
  if (!SIN_ARMA.includes(X.claveRA(op))) return 0;
  const yo = { ...op, x, y };
  return Math.min(1.5, 0.5 * X.suyos(op.team).filter(o => X.raNoDron(o) && opGap(yo, o) <= X.ALCANCE_ESCOLTA).length);
});
destinosExtra.push((op, max) => !SIN_ARMA.includes(X.claveRA(op)) ? [] : X.suyos(op.team).filter(o => X.raNoDron(o) && opGap(o, op) <= max).slice(0, 4).map(o => {
  const a = Math.atan2(op.y - o.y, op.x - o.x), d = opR(op) + opR(o) + 1.5;
  return [o.x + Math.cos(a) * d, o.y + Math.sin(a) * d];
}));
// Activación en grupo: los que no puede activar ahora, porque le toca a otro Shas'la
// El dron telemétrico va antes que los demás si ve a quién marcar y aún quedan tiradores por activarse
export const excluidosRA = s => {
  if (!X.juegaRA(s)) return [];
  const c = X.cadenaRA(), otros = vale => OPS.filter(o => o.team === s && !vale(o)).map(o => o.id);
  if (c && c.team === s) return otros(o => X.claveRA(o) === 'shasla');
  const d = X.deClave(s, 'telemetrico');
  return d && d.ready && X.suyos(s).filter(o => o.ready && X.raNoDron(o)).length >= 3 && puedeUnica(d, 'marcadorRA', OPS, trayRA()).ok ? otros(o => o === d) : [];
};

/* ---------- marcar ---------- */
const unica = (op, id) => unicasDe(op).includes(id) && puedeUnica(op, id, OPS, trayRA()).ok;      // puedeUnica no mira si está en su ficha
const pa = op => op.ap ?? op.apl;
// A quién conviene marcar: el que más se acerca a tener 3 fichas sin pasarse, y mejor si ya hay quien le dispare
function aMarcar(op) {
  const tiradores = X.suyos(op.team).filter(o => o.id !== op.id && o.ready && o.weapons.some(k => X.deFicha(WPN[k])));
  const nota = e => { const n = e.marcasRA || 0; return (n >= 3 ? -2 : n) + 0.8 * tiradores.filter(o => X.ve(o, e)).length - 0.04 * e.wounds; };
  return objetivosRA(op, 'marcadorRA').map(e => [e, nota(e)]).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || null;
}
// Antes de los pasos de su plan: el Técnico de comunicaciones da la Señal a un tirador, el dron telemétrico marca siempre que vea a alguien, y con
// Kauyon (oculto) marca gratis quien pueda. Devuelve los pasos que aún puede pagar
const ORDEN_SENAL = ['ojo', 'experto', 'reconocimiento', 'shasui'];
const aSenal = op => objetivosRA(op, 'senalRA').filter(o => o.ready && ORDEN_SENAL.includes(X.claveRA(o))).sort((a, b) => ORDEN_SENAL.indexOf(X.claveRA(a)) - ORDEN_SENAL.indexOf(X.claveRA(b)))[0];
const quepan = (op, pasos) => { let queda = pa(op); return pasos.filter(() => (queda -= 1) >= 0); };
export async function antesDeActuarRAIA(op, pasos) {
  if (X.claveRA(op) === 'comunicaciones' && !pasos.some(p => p.blanco) && unica(op, 'senalRA') && aSenal(op)) {
    await esperar(control.pausa / 2);
    await usarUnicaRA(op, 'senalRA', aSenal(op));
    return quepan(op, pasos);
  }
  if (!X.sabeMarcar(op) || pasos.some(p => p.accion === 'shoot') || !(X.marcaLibre(op) || X.claveRA(op) === 'telemetrico') || !unica(op, 'marcadorRA')) return pasos;
  const t = aMarcar(op);
  if (!t || (t.marcasRA || 0) >= 4) return pasos;
  await esperar(control.pausa / 2);
  await marcar(op, t);
  return quepan(op, pasos);
}
// Justo antes de disparar: si le sobra un PA (o es gratis), marca al mismo blanco
export async function antesDeDispararRAIA(op, e) {
  if (!X.sabeMarcar(op) || !e || !e.alive || (e.marcasRA || 0) >= 3 || !unica(op, 'marcadorRA') || !X.puedeMarcarA(op, e) || !X.ve(op, e)) return;
  if (pa(op) < 2 && !X.marcaLibre(op)) return;
  await esperar(control.pausa / 2);
  await marcar(op, e);
}

/* ---------- lo que le queda por hacer, tras los pasos de su plan ---------- */
// disparar(op, enemigo): espera a que se resuelva
export async function rematarRAIA(op, disparar) {
  if (!X.esRA(op) || !op.alive || !op.ready) return;
  const k = X.claveRA(op), una = async (id, t) => { await esperar(control.pausa / 2); await usarUnicaRA(op, id, t); };
  const listos = X.suyos(op.team).filter(o => o.id !== op.id && o.ready);
  if (k === 'sanitario' && unica(op, 'botiquinRA')) { const t = heridosBotiquin(op).filter(o => o.maxW - o.wounds >= 3).sort((a, b) => a.wounds - b.wounds)[0]; if (t) await una('botiquinRA', t); }
  if (k === 'comunicaciones' && unica(op, 'senalRA') && aSenal(op)) await una('senalRA', aSenal(op));
  if (k === 'interferidor' && unica(op, 'interferirRA')) { const t = objetivosRA(op, 'interferirRA').filter(e => !e.aturdido && e.ready).sort((a, b) => b.apl - a.apl || b.wounds - a.wounds)[0]; if (t) await una('interferirRA', t); }
  if (k === 'acelerador' && unica(op, 'induccionRA') && listos.some(o => opGap(o, op) <= X.ALCANCE_ESCOLTA && o.weapons.some(w => (WPN[w] || {}).induccion))) await una('induccionRA', null);
  // lo que le quede para disparar (llegó sin haber disparado)
  if (op.alive && op.order === 'engage' && !(op.used || []).includes('shoot') && !enZonaDeControl(op, OPS).length) {
    const d = mejorDisparo(op, op.x, op.y);
    if (d && d.puntos > 1) { op.weapon = d.arma; if (puede(op, 'shoot', OPS).ok) { await antesDeDispararRAIA(op, d.blanco); await esperar(control.pausa / 2); await disparar(op, d.blanco); } }
  }
  if (op.alive && unica(op, 'marcadorRA') && (listos.length || X.marcaLibre(op))) { const t = aMarcar(op); if (t && (t.marcasRA || 0) < 4) { await esperar(control.pausa / 2); await marcar(op, t); } }
  // Pilotaje remoto: el MV7 marca otra vez
  if (op.alive && k === 'controlador' && unica(op, 'pilotajeRA')) {
    const d = dronesDe(op.team).find(o => X.claveRA(o) === 'telemetrico' && !enZonaDeControl(o, OPS).length), t = d && aMarcar(d);
    if (t && (t.marcasRA || 0) < 4) {
      await esperar(control.pausa / 2);
      h.registro(T.rastreadores.logPilota(op.name, d.name));
      const antes = d.marcoA;
      if (await marcar(d, t, { gratis: true })) { op.ap -= 1; op.used.push('unica:pilotajeRA'); }
      if (antes) d.marcoA = antes; else delete d.marcoA;      // fue una acción de la activación del Controlador, no de la suya
    }
  }
  if (op.alive && unica(op, 'granadaFotonicaRA')) { const t = objetivosRA(op, 'granadaFotonicaRA').filter(e => e.ready && opGap(op, e) <= 10).sort((a, b) => opGap(op, a) - opGap(op, b))[0]; if (t) await una('granadaFotonicaRA', t); }
}

/* ---------- fase de estrategia ---------- */
export async function estrategiaRAIA(s) {
  const tray = trayRA();
  if (!tray || !esDeLaIA(s) || !X.juegaRA(s) || !X.suyos(s).length) return;
  tray.ardides = tray.ardides || [[], []];
  const r = X.rivales(s), mios = X.suyos(s), cerca = d => mios.filter(o => r.some(e => opGap(o, e) <= d)).length;
  const comprar = n => {
    if (tray.ardides[s].includes(n) || !ardidLibreRA(s, n) || tray.cp[s] < 1) return false;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
    return true;
  };
  if (tieneArte(s) && !arteDelPI(s)) { const que = ['montka', 'kauyon'].find(q => X.arteLibre(s, q)); if (que) elegirArte(s, que); }
  // guarda 1 PM para el tiroteo (Protocolos de salvamento, Descarga a bocajarro)
  if (tray.cp[s] >= 2 && mios.filter(X.raNoDron).filter(X.junto).length >= 3 && cerca(24) >= 3) comprar(A.vinculo);
  if (tray.cp[s] >= 2 && r.length > 2 && r.some(e => e.weapons.some(k => WPN[k] && WPN[k].type === 'R'))) comprar(tray.tp === 1 ? A.cubierto : A.supresion);
  if (tray.tp > 1 && tray.cp[s] >= 2 && await barridoIA(s)) comprar(A.barrido);
}
// Barrido de reconocimiento: el borde con más agentes lejos de los objetivos; cada uno corre hacia el que más cerca le quede. true si alguno corrió
async function barridoIA(s) {
  const meta = o => OBJECTIVES.filter(ob => controlDe(ob).controla !== s).sort((a, b) => dist(a.x, a.y, o.x, o.y) - dist(b.x, b.y, o.x, o.y))[0];
  const l = X.bordesRA(s).map(b => X.juntoABorde(s, b).filter(o => { const m = meta(o); return m && dist(m.x, m.y, o.x, o.y) > 3; })).sort((a, b) => b.length - a.length)[0] || [];
  if (l.length < 3 || !ganchos.moverLibre) return false;
  let n = 0;
  for (const o of l) {
    const m = meta(o), a0 = Math.atan2(m.y - o.y, m.x - o.x);
    useBase(opR(o));
    const c = [0, 0.5, -0.5, 1, -1].map(g => nearestFree(o.x + Math.cos(a0 + g) * 2.9, o.y + Math.sin(a0 + g) * 2.9, o.id, opLayer(o), 0.4)).filter(p => p && X.acabaEnBorde(s, o, ...p)).sort((a, b) => dist(a[0], a[1], m.x, m.y) - dist(b[0], b[1], m.x, m.y));
    for (const p of c) if (dist(p[0], p[1], m.x, m.y) < dist(o.x, o.y, m.x, m.y) - 0.8 && ganchos.moverLibre(o, p[0], p[1], 3, T.rastreadores.logBarrido, null)) { n++; break; }
    await h.asentado();
  }
  return n > 0;
}

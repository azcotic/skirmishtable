/**
 * La computadora con la Bandaestirpe Acechante (reglas en src/game/bandaestirpe.js). Los planes salen de src/ai/facil.js, que ya juzga los tiros con
 * la presa marcada, la venganza y el marcador de Pech'ra. Aquí está lo que ese plan no sabe:
 *  - antes de actuar: Carne, Ojos en las alturas, el Mastín que trae un marcador, y un Trofeo si con 1 PA más prepara su mejor disparo;
 *  - Ataque furtivo del Acechador en lugar de cargar; energizar el arco o Larga vista antes de disparar si le sobra un PA;
 *  - al acabar: Pech'ra, Ojos en las alturas y Hurtar; y la fase de estrategia (presa marcada y ardides);
 *  - al tocarle reaccionar sin un buen disparo: Acechante, para esconder a uno que está a la vista.
 * Los ardides de tiroteo, las balas y lo que interrumpe al rival los decide cada disparador (`ia`, src/ui/bandaestirpe.js): nunca espera una ventana.
 * Escabullirse no lo usa: la computadora no retrocede con ningún comando.
 */
import { TEAMNAME, WPN } from '../config.js';
import { dist, opGap } from '../engine/geometry.js';
import { OPS } from '../engine/world.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { agotada, enZonaDeControl, puede } from '../game/acciones.js';
import { puedeUnica, unicasDe } from '../game/unicas.js';
import { armaVetada, mejorDisparo } from '../ai/facil.js';
import * as B from '../game/bandaestirpe.js';
import { abreHurtar, acechar, ardidLibreBA, cobrarTrofeo, comerCarne, elegirPresa, empezarTraer, h, hacerAlPaso, hurtar, marcadoresAMano, objetivosBA, ponerPechra, rematarFurtivo, sitioCarga, sitiosLibres, tienePresa, trayBA, usarUnicaBA } from './bandaestirpe.js';
import { contextoIA } from './misionjuego.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { ganchos } from './saurios-plan.js';
import { RULES } from '../rules/index.js';
import { T } from '../i18n/es.js';

const A = B.ARDID_BA;
const unica = (op, id) => unicasDe(op).includes(id) && puedeUnica(op, id, OPS, trayBA()).ok;
const pa = op => op.ap ?? op.apl;
const respiro = () => esperar(control.pausa / 2);
const tirador = o => o.weapons.some(k => WPN[k] && WPN[k].type === 'R');
// Posición oculta: una vez gastada, no la tiene en cuenta
armaVetada.push((op, k) => B.esBA(op) && agotada(op, k));

/* ---------- qué conviene antes de sus pasos ---------- */
// A quién le sirve 1 LPA más: un tirador apostado que aún no se activó
const ORDEN_OJOS = ['largavista', 'cazaarquero', 'tiradorPesado', 'pistolero', 'sangrefria', 'acechador', 'cortapieles', 'negociamuertes'];
const aOjos = op => objetivosBA(op, 'ojosBA').filter(o => o.ready && ORDEN_OJOS.includes(B.claveBA(o))).sort((a, b) => ORDEN_OJOS.indexOf(B.claveBA(a)) - ORDEN_OJOS.indexOf(B.claveBA(b)))[0] || null;
// El Rastreador va antes que los demás mientras queden tiradores a los que ayudar
export const excluidosBA = s => {
  if (!B.juegaBA(s)) return [];
  const r = B.deClave(s, 'rastreador');
  return r && r.ready && unica(r, 'ojosBA') && aOjos(r) ? OPS.filter(o => o.team === s && o !== r).map(o => o.id) : [];
};
const quepan = (op, pasos) => { let queda = pa(op); return pasos.filter(() => (queda -= 1) >= 0); };
// Lo que prepara su arma antes de disparar: energizar el arco o Larga vista
const preparacion = (op, k) => B.esArco(WPN[k]) ? 'energizarBA' : B.esCazaQuieto(WPN[k]) && !B.conLargaVista(op) ? 'largaVistaBA' : null;
// Acechador: con orden de ocultarse y pegado a terreno, cambia Cargar y Combatir por un Ataque furtivo
export function planBAIA(plan) {
  const op = plan && plan.op, paso = plan && plan.tipo === 'cargar' ? plan.pasos.find(p => p.accion === 'charge') : null;
  if (!paso || B.claveBA(op) !== 'acechador' || pa(op) < 2 || !puedeUnica({ ...op, order: 'conceal' }, 'furtivoBA', OPS, trayBA()).ok) return;
  const e = (plan.pasos.find(p => p.accion === 'fight') || paso).blanco, p = e && sitioCarga(op, e, RULES.moves.primary.allow(op));
  if (p) Object.assign(plan, { orden: 'conceal', pasos: [{ accion: 'furtivoBA', fx: p[0], fy: p[1], blanco: e }] });
}
export async function pasoBAIA(op, paso) {
  if (paso.accion !== 'furtivoBA') return false;
  h.snapshot();
  if (ganchos.moverLibre(op, paso.fx, paso.fy, RULES.moves.primary.allow(op), T.bandaestirpe.logFurtivo, null, true, true)) { await h.asentado(); await rematarFurtivo(op, paso.blanco); }
  return true;
}
export async function antesDeActuarBAIA(op, pasos, plan) {
  if (!B.esBA(op) || !op.alive) return pasos;
  if (B.puedeCarne(op) && op.maxW - op.wounds >= 3) { await respiro(); await comerCarne(op); }
  if (unica(op, 'ojosBA') && aOjos(op)) { await respiro(); await usarUnicaBA(op, 'ojosBA', aOjos(op)); return quepan(op, pasos); }
  const tiro = pasos.find(p => p.accion === 'shoot' && p.arma);
  if (tiro && preparacion(op, tiro.arma) && pa(op) === pasos.length && trayBA().tp >= 2 && B.puedeTrofeo(op)) { await respiro(); cobrarTrofeo(op); }
  if (B.esMastin(op) && unica(op, 'traerBA') && !pasos.some(p => p.accion === 'fight') && await traerIA(op, plan)) return quepan(op, pasos.filter(p => p.accion === 'dash'));
  return pasos;
}
// Mastín: hasta un marcador que pueda recoger y, con lo que le sobre, de vuelta con los suyos. true si lo hizo
async function traerIA(op) {
  const mis = contextoIA(op.team), max = RULES.moves.primary.allow(op);
  if (!mis || !mis.recoger.length || mis.lleva.includes(op.id) || !puede(op, 'reposition', OPS).ok) return false;
  const meta = mis.recoger.filter(k => dist(k.x, k.y, op.x, op.y) <= max + 1.5).sort((a, b) => dist(a.x, a.y, op.x, op.y) - dist(b.x, b.y, op.x, op.y))[0];
  if (!meta) return false;
  const sitio = sitiosLibres(op, max, true).concat([[op.x, op.y]]).map(p => [p, dist(p[0], p[1], meta.x, meta.y)]).sort((a, b) => a[1] - b[1])[0];
  if (!sitio || sitio[1] > 1.8) return false;
  const antes = [op.x, op.y], log = T.bandaestirpe.logTraer;
  await respiro(); h.snapshot();
  empezarTraer(op, 'reposition');
  if (sitio[1] < dist(...antes, meta.x, meta.y) - 0.1) ganchos.moverLibre(op, sitio[0][0], sitio[0][1], max, log, null, true);
  await h.asentado();
  if (marcadoresAMano(op).includes('misionRecoger') && await hacerAlPaso(op, 'misionRecoger')) {
    const resto = max - dist(...antes, op.x, op.y), lejos = p => Math.min(99, ...B.rivales(op.team).map(e => dist(e.x, e.y, p[0], p[1])));
    const q = resto >= 1 ? sitiosLibres(op, resto, true).sort((a, b) => lejos(b) - lejos(a))[0] : null;
    if (q && lejos(q) > lejos([op.x, op.y])) ganchos.moverLibre(op, q[0], q[1], resto, log, null, true);
    await h.asentado();
  }
  return true;
}
// Justo antes de disparar: si le sobra un PA, prepara el arma
export async function antesDeDispararBAIA(op) {
  const id = B.esBA(op) && pa(op) >= 2 ? preparacion(op, op.weapon) : null;
  if (id && unica(op, id)) { await respiro(); await usarUnicaBA(op, id); }
}

/* ---------- lo que le queda por hacer, tras los pasos de su plan ---------- */
// disparar(op, enemigo): espera a que se resuelva
export async function rematarBAIA(op, disparar) {
  if (!B.esBA(op) || !op.alive || !op.ready) return;
  if (unica(op, 'ojosBA') && aOjos(op)) { await respiro(); await usarUnicaBA(op, 'ojosBA', aOjos(op)); }
  if (op.alive && tirador(op) && op.order === 'engage' && !(op.used || []).includes('shoot') && !enZonaDeControl(op, OPS).length) {
    const d = mejorDisparo(op, op.x, op.y);
    if (d && d.puntos > 1) { op.weapon = d.arma; if (puede(op, 'shoot', OPS).ok) { await antesDeDispararBAIA(op); await respiro(); await disparar(op, d.blanco); } }
  }
  if (!op.alive || !op.ready) return;
  if (unica(op, 'pechraBA')) { const p = sitioParaPechra(op); if (p) { await respiro(); ponerPechra(op, ...p); } }
  if (abreHurtar(op).length) { await respiro(); hurtar(op); }          // la acción de misión la hace ia.js, como con todos
}
// Junto al enemigo oculto al que más de los suyos podrían disparar gracias al marcador: [x, y, z]
function sitioParaPechra(op) {
  const tiran = B.suyos(op.team).filter(o => o.id !== op.id && o.ready && tirador(o));
  const nota = e => tiran.filter(o => { const j = judgeShot({ ...B.ojo(o), op: { ...o, order: 'engage' } }, e); return j.kind === 'concealed' && !j.sight.hardCover; }).length;
  const c = B.rivales(op.team).map(e => [e, nota(e)]).filter(x => x[1]).sort((a, b) => b[1] - a[1])[0];
  if (!c) return null;
  const e = c[0];
  for (let k = 0; k < 12; k++) { const a = Math.PI * k / 6, x = e.x + Math.cos(a) * 1.3, y = e.y + Math.sin(a) * 1.3, z = e.z || 0; if (Math.abs(B.pisoEn(x, y) - z) < 0.01 && B.sitioPechra(op, x, y, z)) return [x, y, z]; }
  return null;
}

/* ---------- Acechante, al tocarle reaccionar ---------- */
// Esconde al que más enemigos apostados tienen a tiro y dejarían de tenerlo con orden de ocultarse. true si lo hizo
export async function acecharBAIA(s) {
  if (!B.juegaBA(s)) return false;
  const r = B.rivales(s).filter(e => e.ready && tirador(e)), ve = (e, o) => SHOT_KINDS[judgeShot(B.ojo(e), o).kind].valid;
  const c = B.suyos(s).filter(o => o.order === 'engage' && B.puedeAcechar(o)).map(o => [o, r.filter(e => ve(e, o) && !ve(e, { ...o, order: 'conceal' })).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1])[0];
  if (!c) return false;
  await respiro();
  return acechar(c[0]);
}

/* ---------- fase de estrategia ---------- */
export async function estrategiaBAIA(s) {
  const tray = trayBA();
  if (!tray || !esDeLaIA(s) || !B.juegaBA(s) || !B.suyos(s).length) return;
  tray.ardides = tray.ardides || [[], []];
  const r = B.rivales(s), mios = B.suyos(s), cerca = d => mios.filter(o => r.some(e => opGap(o, e) <= d)).length;
  const comprar = n => {
    if (tray.ardides[s].includes(n) || !ardidLibreBA(s, n)) return;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
  };
  if (tienePresa(s) && !B.presaDe(s)) await elegirPresa(s);
  // guarda 1 PM para el tiroteo (Emboscada salvaje, Vengar la Bandaestirpe)
  const quiere = tray.tp === 1 ? [A.picaro, A.presa] : cerca(8) >= 4 ? [A.degolladores, A.presa, A.picaro] : [A.presa, A.picaro, A.degolladores];
  for (const n of quiere) if (tray.cp[s] >= 2 && (n !== A.picaro || r.some(tirador))) comprar(n);
}

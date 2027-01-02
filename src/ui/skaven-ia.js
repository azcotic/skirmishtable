/**
 * La computadora con la Marea Skaven (reglas en src/game/skaven.js). Los planes salen de src/ai/facil.js, que ya juzga los tiros con Fuerza en el
 * Número, Ciencia-Brujería y ¡Muerte a todos, sí-sí!. Aquí está lo que ese plan no sabe:
 *  - a quién activar: tras un Guerrero, otro (Activación en Grupo); y antes que los demás, el Vidente Gris si va a marchitar a alguien a tiro;
 *  - antes de actuar: Voluntad y Estofado si los aprovecha, Consumir Piedra Bruja, Sobrecarga Skryre y Marchitar;
 *  - al acabar: Libro de Aflicciones, Enjambre de Ratas, ¡Roed sus huesos!, Sonido de Ruina, un ataque más, y ¡Sálvese quien pueda!;
 *  - la fase de estrategia (¡Corred-Escabullíos!, Marea Incesante, Liderar desde Atrás y Frenesí de la Manada).
 * Lo que tiene ventana lo decide cada disparador (`ia`, src/ui/skaven.js): nunca espera una ventana.
 */
import { TEAMNAME, WPN } from '../config.js';
import { dist, opGap } from '../engine/geometry.js';
import { isInjured } from '../engine/dice.js';
import { DROPZONES, OBJECTIVES, OPS } from '../engine/world.js';
import { controlDe, enObjetivo } from '../engine/objetivos.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { ajusteBlanco, mejorDisparo } from '../ai/facil.js';
import { RULES } from '../rules/index.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import { puedeUnica, unicasDe } from '../game/unicas.js';
import * as S from '../game/skaven.js';
import { costeVoluntad, h, objetivosSK, puedeEstofado, puedeVoluntad, salvese, sitioMarea, traySK, usarEstofado, usarUnicaSK, usarVoluntad, volverGuerrero } from './skaven.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { ganchos } from './saurios-plan.js';
import { sitiosLibres } from './xv26.js';
import { T } from '../i18n/es.js';

const A = S.ARDID_SK;
const unica = (op, id) => unicasDe(op).includes(id) && puedeUnica(op, id, OPS, traySK()).ok;
const pa = op => op.ap ?? op.apl;
const respiro = () => esperar(control.pausa / 2);
const tirador = o => o.weapons.some(k => WPN[k] && WPN[k].type === 'R');
// Disparar a un blanco con los suyos pegados cuesta sangre propia
ajusteBlanco.push((op, x, y, z, e) => S.esSK(op) && OPS.some(o => o.id !== op.id && o.alive && o.team === op.team && S.enMesa(o) && opGap(o, e) <= 1 + 1e-9) ? 1.5 : 0);

/* ---------- a quién activar ---------- */
const aTiro = (s, e) => S.suyos(s).filter(o => o.ready && tirador(o) && SHOT_KINDS[judgeShot({ ...S.ojo(o), op: { ...o, order: 'engage' } }, e).kind].valid).length;
const aMarchitar = op => objetivosSK(op, 'marchitarSK').map(e => [e, e.save <= 4 ? aTiro(op.team, e) : 0]).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1] || a[0].save - b[0].save)[0];
export const excluidosSK = s => {
  if (!S.juegaSK(s)) return [];
  const c = S.cadenaSK(), menos = vale => OPS.filter(o => o.team === s && !vale(o)).map(o => o.id);
  if (c && c.team === s) return menos(S.esGuerrero);
  const v = S.deClave(s, 'videnteGris');
  return v && v.ready && unica(v, 'marchitarSK') && aMarchitar(v) ? menos(o => o === v) : [];
};
const quepan = (op, pasos) => { let queda = pa(op); return pasos.filter(() => (queda -= 1) >= 0); };

/* ---------- antes de sus pasos ---------- */
export async function antesDeActuarSKIA(op, pasos) {
  if (!S.esSK(op) || !op.alive) return pasos;
  const tray = traySK(), tiro = pasos.find(p => p.accion === 'shoot'), pelea = pasos.some(p => p.accion === 'fight');
  // 1 LPA más para los que tienen algo que hacer con él: gratis para un psíquico; pagando, un líder, una pieza pesada o el Maestro de la Muerte
  if (puedeVoluntad(op) && (!costeVoluntad(op) ? tiro || pelea : tray.cp[op.team] >= 2 && (S.esLider(op) || S.esPesada(op) || S.claveSK(op) === 'maestroMuerte') && (tiro || pelea))) { await respiro(); usarVoluntad(op); }
  if (pelea && puedeEstofado(op) && op.wounds >= 7 && !S.esGuerrero(op)) { await respiro(); usarEstofado(op); }
  const m = unica(op, 'marchitarSK') && pa(op) > pasos.length - (tiro ? 0 : 1) ? aMarchitar(op) : null;
  if (m) { await respiro(); await usarUnicaSK(op, 'marchitarSK', m[0]); pasos = quepan(op, pasos); }
  // mejor que correr tras moverse: azuzar a uno de los fuertes que aún no se activó
  for (const id of ['roedSK', 'ruinaSK']) {
    if (pasos.length < 2 || pasos[pasos.length - 1].accion !== 'dash' || !unica(op, id)) continue;
    const t = fuertes(op, id);
    if (t && !S.esGuerrero(t)) { await respiro(); await usarUnicaSK(op, id, t); pasos = quepan(op, pasos); }
  }
  if (tiro && pasos.includes(tiro)) {
    const w = WPN[tiro.arma || op.weapon];
    if (w.rules.includes('PSYCHIC') && op.wounds >= 6 && unica(op, 'consumirSK')) { await respiro(); await usarUnicaSK(op, 'consumirSK'); }
    if (S.claveSK(op) === 'archibrujo' && w === WPN['sk.guantelete'] && op.wounds >= 5 && tiro.blanco.save <= 4 && unica(op, 'sobrecargaSK')) { await respiro(); await usarUnicaSK(op, 'sobrecargaSK'); }
  }
  return pasos;
}

/* ---------- lo que le queda por hacer, tras los pasos de su plan ---------- */
const VALOR = ['rataOgro', 'equipoPesado', 'maestroMuerte', 'alimana', 'sacerdotePlaga', 'portaestandarte', 'acolito', 'musico', 'guerrero'];
const fuertes = (op, id) => objetivosSK(op, id).filter(o => o.ready).sort((a, b) => VALOR.indexOf(S.claveSK(a)) - VALOR.indexOf(S.claveSK(b)))[0] || null;
const aMorder = (op, id) => objetivosSK(op, id).filter(e => e.alive).sort((a, b) => (a.wounds <= 3 ? 0 : 1) - (b.wounds <= 3 ? 0 : 1) || a.wounds - b.wounds)[0] || null;
// disparar(op, enemigo) y combatir(op, enemigo): esperan a que se resuelva
export async function rematarSKIA(op, disparar, combatir) {
  if (!S.esSK(op) || !op.alive || !op.ready || op.reaccion) return;
  // el Equipo de Arma Pesada malherido, con enemigos encima o a tiro, se dispersa
  if (S.claveSK(op) === 'equipoPesado' && op.wounds <= 5 && unica(op, 'salveseSK') && S.rivales(op.team).some(e => S.blancoValido({ ...e, order: 'engage' }, op))) { await respiro(); if (await salvese(op)) return; }
  for (const [id, busca] of [['libroSK', aMorder], ['enjambreSK', aMorder], ['roedSK', fuertes], ['ruinaSK', fuertes]]) {
    if (!op.alive || !unica(op, id) || reservaMision(op)) continue;
    const t = busca(op, id);
    if (t) { await respiro(); await usarUnicaSK(op, id, t); }
  }
  if (!op.alive || !op.ready || pa(op) < 1) return;
  const e = S.enemigosEn(op).sort((a, b) => a.wounds - b.wounds)[0];
  if (e) { if (puede(op, 'fight', OPS).ok) { await respiro(); await combatir(op, e); } return; }
  if (!tirador(op) || op.order !== 'engage' || (op.used || []).includes('shoot') || enZonaDeControl(op, OPS).length) return;
  const d = mejorDisparo(op, op.x, op.y);
  if (!d || d.puntos <= 1) return;
  const mano = op.weapon;
  op.weapon = d.arma;
  if (puede(op, 'shoot', OPS).ok) { await respiro(); await disparar(op, d.blanco); } else op.weapon = mano;
}
// Guarda su último PA si está en un objetivo que controla: quizá tenga una acción de misión (la hace ia.js después)
const reservaMision = op => pa(op) === 1 && traySK().tp >= 2 && !!enObjetivo(op) && controlDe(enObjetivo(op), OPS).controla === op.team;

/* ---------- fase de estrategia ---------- */
const metaDe = o => OBJECTIVES.filter(ob => controlDe(ob, OPS).controla !== o.team).map(ob => [ob, dist(o.x, o.y, ob.x, ob.y)]).sort((a, b) => a[1] - b[1])[0];
export async function estrategiaSKIA(s) {
  const tray = traySK();
  if (!tray || !esDeLaIA(s) || !S.juegaSK(s) || !S.suyos(s).length) return;
  tray.ardides = tray.ardides || [[], []];
  const libre = n => !tray.ardides[s].includes(n) && tray.cp[s] >= 1;
  const comprar = n => { tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n]; h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1)); };
  // Marea Incesante siempre que haya a quién devolver y sitio: el hueco de su zona más cercano a un objetivo
  if (tray.tp >= 2 && S.caidosSK(s).length && libre(A.marea)) {
    const z = DROPZONES[s], sitios = [];
    for (const q of [z, ...(z.mas || [])]) for (let x = q.x + 0.6; x < q.x + q.w; x += 0.8) for (let y = q.y + 0.6; y < q.y + q.h; y += 0.8) sitios.push([x, y]);
    const cerca = p => Math.min(...OBJECTIVES.map(ob => dist(p[0], p[1], ob.x, ob.y)), 99);
    const p = sitios.sort((a, b) => cerca(a) - cerca(b)).find(q => !sitioMarea(s, q[0], q[1]));
    if (p) { comprar(A.marea); volverGuerrero(s, p); }
  }
  // ¡Corred-Escabullíos!: los tres que más lejos tienen su objetivo, si de verdad avanzan. En el primer punto de inflexión no: solo los acerca a los
  // tiros del rival, y el PM rinde más en el tiroteo
  if (libre(A.corred) && tray.tp >= 2 && tray.cp[s] >= 2) {
    const jugadas = S.paraCorrer(s).map(o => {
      const m = metaDe(o), max = RULES.moves.secondary.allow(o);
      if (!m || m[1] < 2) return null;
      const p = sitiosLibres(o, max).filter(q => S.rivales(s).every(e => opGap({ ...o, x: q[0], y: q[1] }, e) > S.CERCA + 1e-9)).map(q => [q, dist(q[0], q[1], m[0].x, m[0].y)]).sort((a, b) => a[1] - b[1])[0];
      return p && m[1] - p[1] >= 1.5 ? { o, p: p[0], max } : null;
    }).filter(Boolean).slice(0, S.CORREDORES);
    if (jugadas.length >= 2) {
      comprar(A.corred);
      for (const { o, p, max } of jugadas) { ganchos.moverLibre(o, p[0], p[1], max, T.skaven.logCorred, null); await h.asentado(); }
    }
  }
  // guarda 1 PM para el tiroteo
  const cerca = S.suyos(s).filter(o => S.rivales(s).some(e => opGap(o, e) <= 8)).length;
  if (tray.cp[s] >= 2 && tray.tp >= 2 && cerca >= 4 && libre(A.frenesi)) comprar(A.frenesi);
  if (tray.cp[s] >= 2 && S.rivales(s).some(tirador) && libre(A.liderar) && S.suyos(s).some(o => S.esLider(o) || isInjured(o))) comprar(A.liderar);
}

/**
 * Efectos de los Orkomandos sobre las tiradas, las acciones y los ardides (reglas de ficha en src/game/kommandos.js;
 * perfiles en src/data/teams/kommandos.js). Se conecta a los mismos ganchos que src/ui/plaga.js y src/ui/ardides.js.
 * Textos en src/i18n/es.js (T.kommandos, T.ardidDesc, T.equipo).
 *
 * Reglas de facción y de ficha: Degolladorez (Cargar con orden de ocultarse, que se conserva), La hora de laz tortaz,
 * Ezkurridizo, Eztúpido, Ez lo mejor ke zabez hazer? y Posición oculta (ver src/game/kommandos.js).
 *
 * Ardides de estrategia (tray.ardides[bando], valen todo el punto de inflexión), todos para agentes ORKOMANDO amigos:
 * - ¡Dakka! ¡Dakka! ¡Dakka!: sus armas a distancia tienen Castigadora.
 * - ¡Waaagh!: sus armas de combate tienen Equilibrada.
 * - Ezkondidoz: al dispararles con orden de ocultarse, se guarda un dado de defensa como éxito normal sin tirarlo (se
 *   quita el dado más bajo; además de la cobertura).
 * - ¡Sssshhhh! (no en el primer punto de inflexión): cada Orkomando que no sea blanco válido para el enemigo, o con orden de
 *   ocultarse a más de 6″ de todo enemigo, hace un Correr libre (se arrastra uno tras otro con la recolocación libre de
 *   src/ui/input.js; Esc lo salta). Se pide desde la fase de estrategia (src/ui/inicio.js, pedirSsshhhh).
 * Garrapato Bomba: Explosiva* (disparoAutoBlanco: él mismo es el blanco principal) y ¡Bum! (src/ui/panels.js, revisarBum).
 * Ardides de tiroteo (src/game/disparadores.js):
 * - Zolo ez un razguño (recibirDano): ignora el daño de un dado de ataque normal contra un Orkomando (no Garrapato Bomba ni Grot).
 * - Aztutoz pero brutoz (combatir): con orden de ocultarse y tras Cargar, el primer éxito normal pasa a crítico.
 * - ¡Machakazloz! (finTiroteo, al pulsar Fin del PI): un Orkomando con un enemigo en su zona de control hace un Combatir libre.
 * - No te parez (inicioActivacion y cambioLPA): hasta el siguiente punto de inflexión ignora cambios a su LPA. Se ofrece al
 *   activarse y, fuera de línea, cuando un Orkomando queda aturdido (tras la tirada que lo aturde: entonces se deshace la
 *   bajada de LPA). SUPUESTO: solo se pregunta una vez por agente y punto de inflexión al bajarle el LPA.
 */
import { ajustesArma, ajustesDefensa, effSave, trasCombate } from '../engine/dice.js';
import { ignoraAturdir, quitarAturdido } from '../engine/efectos.js';
import { SHOT_KINDS, judgeShot, sinBlancoEnCobertura } from '../engine/shots.js';
import { CTRL, WPN } from '../config.js';
import { opGap } from '../engine/geometry.js';
import { RULES } from '../rules/index.js';
import { elegirOpcion } from './tirada.js';
import { ganchos } from './saurios-plan.js';
import { OPS } from '../engine/world.js';
import { accionesVetadas, agotadaExtra, cargarOculto, combatirDoble, disparoAutoBlanco, ordenesVetadas } from '../game/acciones.js';
import { registrarDisparador } from '../game/disparadores.js';
import { agotadaKommandos, candidatosSsshhhh, claveDe, esExplosiva, esGarrapato, esGrot, esOrko, orkoGrande, orkoNoGarrapato, rajadorTrasCombate } from '../game/kommandos.js';
import { descuentoMision } from '../game/unicas.js';
import { T } from '../i18n/es.js';

// Tengo un plan, chavalez (Teleko): la primera acción de misión de cada activación (también Recoger o Dejar marcador) cuesta
// 1 PA menos (paUnica, src/game/unicas.js)
descuentoMision.push(op => esOrko(op) && claveDe(op) === 'teleko');

export const COSTE_ARDID_KOMMANDOS = 1;   // todo ardid cuesta 1 PM salvo que diga otra cosa (Reglas básicas)
export const ARDID_K = {
  dakka: '¡Dakka! ¡Dakka! ¡Dakka!', waaagh: '¡Waaagh!', ezkondidoz: 'Ezkondidoz', ssshhhh: '¡Sssshhhh!',
  machakazloz: '¡Machakazloz!', razguno: 'Zolo ez un razguño', aztutoz: 'Aztutoz pero brutoz', noParez: 'No te parez',
};
export const PENDIENTES_K = [];

let tray = null, registro = () => {};
export const conectarKommandos = (t, log) => { tray = t; if (log) registro = log; };
const activo = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
const equipo = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const equipoKommandos = equipo;
const tiene = (w, r) => w.rules.some(x => x === r || x.startsWith(r + ' '));

/* ---------- reglas de facción y de ficha ---------- */
cargarOculto.push(orkoNoGarrapato);                                                    // Degolladorez
combatirDoble.push(op => esOrko(op) && claveDe(op) === 'noble');                       // La hora de laz tortaz
accionesVetadas.push((op, accion) => esGarrapato(op) && accion === 'fallBack');        // Eztúpido: solo Cargar, Combatir, Correr, Disparar y Reposicionarse
ordenesVetadas.push((op, orden) => (esGarrapato(op) && orden === 'conceal') || (esGrot(op) && orden === 'engage'));
sinBlancoEnCobertura.push((blanco, gap) => esGrot(blanco) && gap > 2 + 1e-9);          // Ezkurridizo
agotadaExtra.push((op, k) => agotadaKommandos(OPS)(op, k));                                              // Dinamita, Arpón, Posición oculta
trasCombate.push((est, die) => { for (const p of rajadorTrasCombate(est, die)) est.pasos.push(p); });   // Ez lo mejor ke zabez hazer?

export const textoPasosK = (pasos, a, b) => (pasos || []).filter(p => p.tipo === 'rajador')
  .map(p => ' ' + T.kommandos.rajador((p.quien === 0 ? a : b).name, (p.quien === 0 ? b : a).name, p.dado, p.dmg)).join('');

/* ---------- ardides de estrategia ---------- */
ajustesArma.push((w, a) => {
  if (!w || !a || !esOrko(a)) return w;
  if (w.type === 'R' && activo(a.team, ARDID_K.dakka) && !tiene(w, 'Punishing')) return { ...w, rules: [...w.rules, 'Punishing'] };
  if (w.type === 'M' && activo(a.team, ARDID_K.waaagh) && !tiene(w, 'Balanced')) return { ...w, rules: [...w.rules, 'Balanced'] };
  return w;
});
// Ezkondidoz: un dado de defensa se guarda como éxito normal sin tirarlo (el más bajo de los tirados)
ajustesDefensa.push((dfn, b, w) => {
  if (!b || !esOrko(b) || b.order !== 'conceal' || !activo(b.team, ARDID_K.ezkondidoz) || !w || w.type !== 'R') return null;
  const dados = [...(dfn.dice || [])];
  if (!dados.length) return null;
  dados.sort((x, y) => x - y); dados.shift();
  const save = effSave(b);
  const crit = dados.filter(v => v === 6).length;
  const norm = dados.filter(v => v !== 6 && v !== 1 && v >= save).length + (dfn.cover ? 1 : 0) + 1;
  return { crit, norm, nota: 'ezkondidoz' };
});

/* ---------- ardides de tiroteo ---------- */
registrarDisparador({
  id: 'razguno', ardid: ARDID_K.razguno, momento: 'recibirDano', coste: () => COSTE_ARDID_KOMMANDOS,
  quien: ctx => ctx.b.team,
  condicion: ctx => orkoGrande(ctx.b) && (ctx.normales || 0) > 0 && ctx.w.dmgN > 0 && ctx.r.dmg > 0,
  efecto: ctx => {
    ctx.r.dmg = Math.max(0, ctx.r.dmg - ctx.w.dmgN); ctx.r.notes.push('razguno');
    registro(T.kommandos.logRazguno(ctx.b.name));
  },
});
registrarDisparador({
  id: 'aztutoz', ardid: ARDID_K.aztutoz, momento: 'combatir', coste: () => COSTE_ARDID_KOMMANDOS,
  quien: ctx => ctx.a.team,
  condicion: ctx => esOrko(ctx.a) && ctx.a.order === 'conceal' && (ctx.a.used || []).includes('charge') && !ctx.a.reaccion && ctx.est.pools[0].norm > 0,
  efecto: ctx => {
    const p = ctx.est.pools[0];
    p.norm -= 1; p.crit += 1;
    registro(T.kommandos.logAztutoz(ctx.a.name));
  },
});
export const noParezActivo = op => !!op && !!tray && op.noParezTP === tray.tp;
ignoraAturdir.push(noParezActivo);
registrarDisparador({
  id: 'noParez', ardid: ARDID_K.noParez, momento: 'inicioActivacion', coste: () => COSTE_ARDID_KOMMANDOS,
  quien: ctx => ctx.op.team,
  condicion: ctx => esOrko(ctx.op) && ctx.op.alive && !noParezActivo(ctx.op),
  efecto: ctx => { ctx.op.noParezTP = tray.tp; registro(T.kommandos.logNoParez(ctx.op.name)); },
});
// Al bajarle el LPA (aturdido) a mitad de otra activación: lo ignora, así que recupera el LPA que tenía
registrarDisparador({
  id: 'noParezLPA', ardid: ARDID_K.noParez, momento: 'cambioLPA', coste: () => COSTE_ARDID_KOMMANDOS,
  quien: ctx => ctx.op.team,
  condicion: ctx => esOrko(ctx.op) && ctx.op.alive && !!ctx.op.aturdido && !noParezActivo(ctx.op),
  efecto: ctx => {
    const op = ctx.op;
    op.noParezTP = tray.tp;
    const devuelto = op.paPerdido || 0;   // en plena activación: el PA que le quitó
    if (quitarAturdido(op) && op.ready) { if ((op.used || []).length) op.ap += devuelto; else op.ap = op.apl; }
    registro(T.kommandos.logNoParez(op.name));
  },
});
// Los Orkomandos aturdidos a los que aún no se les ofreció No te parez en este punto de inflexión (los marca como ofrecidos)
export function aturdidosNoParez() {
  const out = OPS.filter(o => o.alive && esOrko(o) && o.aturdido && !noParezActivo(o) && o.noParezPreg !== (tray && tray.tp));
  for (const o of out) o.noParezPreg = tray.tp;
  return out;
}

/* ---------- Garrapato Bomba: Explosiva* ---------- */
disparoAutoBlanco.push((op, w) => esGarrapato(op) && esExplosiva(w));

/* ---------- ¡Sssshhhh! (estrategia) ---------- */
// ¿Tiene el enemigo `e` a `o` como blanco válido desde donde está?
const esBlancoValido = (e, o) => !!SHOT_KINDS[judgeShot({ x: e.x, y: e.y, z: e.z || 0, team: e.team, op: e }, o).kind].valid;
export const orkosSsshhhh = lado => candidatosSsshhhh(OPS, lado, esBlancoValido);
// Cada candidato hace un Correr libre (arrastrarlo; Esc o tocar otro agente lo salta), uno tras otro; al acabar, alTerminar()
export function pedirSsshhhh(lado, alTerminar) {
  const cands = orkosSsshhhh(lado);
  if (!cands.length || !ganchos.recolocar) { registro(T.kommandos.ssshhhhNadie); if (alTerminar) alTerminar(); return; }
  registro(T.kommandos.logSsshhhh(cands.map(o => o.name).join(', ')));
  const siguiente = i => {
    if (i >= cands.length) { if (alTerminar) alTerminar(); return; }
    const op = cands[i];
    if (!op.alive) { siguiente(i + 1); return; }
    const max = RULES.moves.secondary.allow(op);
    ganchos.recolocar({ op, max, lejos: null, alTerminar: () => siguiente(i + 1),
      texto: T.kommandos.ssshhhhPista(op.name, max, i + 1, cands.length), log: (n, d) => T.kommandos.logSsshhhhCorre(n, d) });
  };
  siguiente(0);
}

/* ---------- ¡Machakazloz! (tiroteo, al final de la fase de tiroteo) ---------- */
let luchar = null;   // doFight de src/ui/panels.js (lo presta al cargar: así no hay ciclo de módulos)
export const conectarLucharK = f => { luchar = f; };
const enemigosEnZona = op => OPS.filter(e => e.alive && e.deployed !== false && e.team !== op.team && opGap(op, e) <= CTRL + 1e-9);
const orkosMachakazloz = bando => OPS.filter(o => o.alive && o.deployed !== false && o.team === bando && esOrko(o)
  && (o.weapons || []).some(k => WPN[k] && WPN[k].type === 'M') && enemigosEnZona(o).length);
registrarDisparador({
  id: 'machakazloz', ardid: ARDID_K.machakazloz, momento: 'finTiroteo', coste: () => COSTE_ARDID_KOMMANDOS,
  quien: ctx => ctx.bando,
  condicion: ctx => !!luchar && orkosMachakazloz(ctx.bando).length > 0,
  efecto: async ctx => {
    const cands = orkosMachakazloz(ctx.bando);
    let op = cands[0];
    if (cands.length > 1) {
      const id = await elegirOpcion({ titulo: ARDID_K.machakazloz, quien: T.kommandos.quien, texto: T.kommandos.machakazlozElige, porDefecto: op.id,
        opciones: cands.map(o => ({ id: o.id, etiqueta: o.name, detalle: `${o.wounds}/${o.maxW}` })) });
      op = cands.find(o => o.id === id) || op;
    }
    const foes = enemigosEnZona(op);
    let t = foes[0];
    if (foes.length > 1) {
      const id = await elegirOpcion({ titulo: ARDID_K.machakazloz, quien: op.name, texto: T.kommandos.machakazlozBlanco(op.name), porDefecto: t.id,
        opciones: foes.map(e => ({ id: e.id, etiqueta: e.name, detalle: `${e.wounds}/${e.maxW}` })) });
      t = foes.find(e => e.id === id) || t;
    }
    registro(T.kommandos.logMachakazloz(op.name, t.name));
    await luchar({ by: op.id, at: t.id, gratis: true });
  },
});

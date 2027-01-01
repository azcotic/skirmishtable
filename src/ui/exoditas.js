/**
 * Los Señores Dragoneros Exoditas en la partida: ganchos sobre tiradas, ventanas, ardides, mejoras, equipo y acciones únicas. Las reglas puras
 * (carreras, Velocidad, dos activaciones, reserva) están en src/game/exoditas.js; lo que se toca y se dibuja en el mapa, en
 * src/ui/exoditas-mapa.js; la computadora, en src/ui/exoditas-ia.js. Textos en src/i18n/es.js (T.exoditas, T.ardidDesc, T.equipo, T.unicas).
 *
 * Ardides de estrategia: Precisión veloz, Furia de draco y Evasión sinuosa cambian las repeticiones; Chocar y derribar hiere al acabar la carrera.
 * De tiroteo: Espíritu de supervivencia y Salto (botones), Hambre feral (viendo los dados) y Jinetes expertos (a mitad de la carrera).
 * Mejoras: Verdugo nómada y Canto letal siguen la carrera; Disparo predestinado, Sembrar las semillas y la guardia del Centinela del Nexo se
 * eligen; Nimbo espectral y Esgrimista experto se ofrecen en el combate; las demás cuentan solas y lo dicen los sellos.
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos.
 */
import { OBJECTIVES, OPS } from '../engine/world.js';
import { TEAMNAME, WPN } from '../config.js';
import { aguantaGolpe, ajustesArma, ajustesDefensa, aplicarCombate, bloquear, critDesde, d6, effMove, effSave, clasificarDefensa, ignoraLesionImpactar, isInjured, opcionesCombate, penalizaLesion, reduceMove } from '../engine/dice.js';
import { danarAgente, quitarAturdido, quitarQuemarMente } from '../engine/efectos.js';
import { controlDe, enRangoDe } from '../engine/objetivos.js';
import { dist, opGap } from '../engine/geometry.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { sightAnalysis } from '../engine/sight.js';
import { alMover, blancoValidoCon, puede, vetoAccion } from '../game/acciones.js';
import { MOMENTOS, activar, registrarDisparador } from '../game/disparadores.js';
import { puedeUsarArdid } from '../game/fases.js';
import { UNICAS, objetivosUnica, paUnica, ponerEfecto, puedeUnica, unicasExtra, vetoUnica } from '../game/unicas.js';
import * as E from '../game/exoditas.js';
import { T, pulg } from '../i18n/es.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { sonar } from './sonido.js';
import { elegirOpcion, enCurso } from './tirada.js';
import { mostrarDados } from './legion.js';
import { vibrar } from './tacto.js';

const A = E.ARDID_EX, N = () => T.exoditas;
const { esEX, claveEX, esMontado, esDracolita, enMesa, enemigosEn, act, mejora, nivelVel } = E;
export const COSTE_EX = 1;

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, refrescar: () => {}, enLinea: () => false, controla: () => true, ventana: async () => [], asentado: async () => {}, pasarTurno: () => {},
  revisar: async () => {}, luchar: async () => {}, secuencias: async () => {}, accionesMision: () => [], hacerMision: async () => false, incapacitar: () => {} };
export function conectarEX(t, ayudas) { tray = t; Object.assign(h, ayudas); E.conectarReglasEX(t); }
export const trayEX = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreEX = (s, n) => !!tray && puedeUsarArdid(tray.cp, tray.ardidesT || [[], []], s, n, COSTE_EX);
export const pagarPM = (s, n) => { if (!activar(tray, s, n, false, COSTE_EX)) return false; h.registro(T.ventanaArdid.log(TEAMNAME[s], n, COSTE_EX), true); sonar('ardid'); return true; };
const volver = () => ({ id: 'no', etiqueta: T.vespid.volver });
const vida = o => `${o.wounds}/${o.maxW} H`;
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: vida(o) });
const d3 = () => Math.ceil(d6() / 2);
const ojo = o => ({ x: o.x, y: o.y, z: o.z || 0, team: o.team, op: o });
export const ve = (a, b) => a.id === b.id || sightAnalysis(ojo(a), b).visible;

/* =========================================== lo que puede y no puede cada uno =========================================== */
const MOVER = ['reposition', 'dash', 'fallBack', 'charge'];
const leyacechador = s => !!E.deClave(s, 'leyacechador');
vetoAccion.push((op, accion) => {
  if (!esEX(op)) return null;
  if (esDracolita(op)) return accion === 'shoot' ? 'bestiaEX' : null;
  if (MOVER.includes(accion)) return 'montadoEX';
  const c = E.enPausa(op) ? E.carreraDe(op) : null;
  if (c && !(c.pausa === 'disparo' && accion === 'shoot' && (op.used || []).length === c.n0)) return 'pausaEX';
  return accion === 'shoot' && E.rifleVetado(op, op.weapon) ? 'apuntadaEX' : null;
});
unicasExtra.push(op => !esMontado(op) ? [] : [['lamentosMundo', 'lamentosEX'], ['purificacionLuna', 'purificacionEX'], ['vientoProtector', 'vientoEX'], ['centinelaNexo', 'guardiaEX']].filter(([m]) => mejora(op, m)).map(x => x[1]));
const UNA_POR_PI = { cancionEX: 'cancionEX', lamentosEX: 'lamentosEX', vientoEX: 'vientoUsadoEX', guardiaEX: 'guardiaUsadaEX' };
vetoUnica.push((op, id) => {
  if (!esEX(op) || !UNICAS[id] || !tray) return null;
  if (esDracolita(op)) return !UNICAS[id].mision ? 'bestiaEX' : leyacechador(op.team) ? null : 'sinLeyacechador';
  if (E.enPausa(op) && !(UNICAS[id].mision && E.carreraDe(op).pausa === 'mision')) return 'pausaEX';
  if (UNA_POR_PI[id] && E.usadoPI(UNA_POR_PI[id], op.team)) return 'yaEsePI';
  if (id === 'guardiaEX') {
    if (nivelVel(op) !== 3) return 'guardiaVel';
    if ((op.used || []).includes('shoot')) return 'guardiaDisparo';
  }
  if (id === 'cancionEX' && !E.suyos(op.team).some(o => o.wounds < o.maxW)) return 'cancionNadie';
  if (id === 'purificacionEX' && !objetivosEX(op, id).length) return 'purificaNadie';
  if (id === 'lamentosEX' && !objetivosEX(op, id).length) return 'lamentosNadie';
  return null;
});
export const objetivosEX = (op, id) => objetivosUnica(op, id, OPS, ve).filter(o => id === 'purificacionEX' ? purgables(o).length > 0 : id === 'lamentosEX' ? !esMontado(o) : id === 'vientoEX' ? esEX(o) && enMesa(o) : true);

/* =========================================== armas =========================================== */
const base = r => r.replace(/ \d+\+?$/, '');
const con = (w, r) => w.rules.some(x => base(x) === base(r)) ? w : { ...w, rules: [...w.rules, r] };
const conLetal = (w, n) => critDesde(w.rules) <= n ? w : { ...w, rules: [...w.rules.filter(x => !/^Lethal /.test(x)), `Lethal ${n}+`] };
const esLaser = w => !!w && /^(Carabina solar|Rifle largo)/.test(w.name);
const esFeral = w => !!w && /^Colmillos y espolones/.test(w.name);
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || !a || !esEX(a)) return w;
  const v = nivelVel(a);
  let x = w;
  if (modo === 'disparo' && w.type === 'R') {
    if (v === 4 && E.activoEX(a.team, A.precision) && !w.rules.some(r => r === 'Ceaseless' || r === 'Relentless')) x = con(x, 'Balanced');
    if (a.matricesEX === act(a) && esLaser(w)) x = con(x, 'Piercing 1');
    if (w.rules.includes('Earthen Wrath*') && b && judgeShot(ojo(a), b).inCover) x = conLetal(x, 5);
  }
  if (modo === 'combate' && w.type === 'M') {
    if (E.activoEX(a.team, A.furia) && v > 3) x = v === 7 ? con({ ...x, rules: x.rules.filter(r => r !== 'Balanced') }, 'Ceaseless') : con(x, 'Balanced');
    if (v === 7 && mejora(a, 'puntaLanza')) x = { ...x, dmgN: x.dmgN + 1 };
  }
  return x;
});
// Escama oscura Implacable (Leyacechador) y Espíritu de supervivencia
ignoraLesionImpactar.push((op, w) => E.conEspiritu(op) || (claveEX(op) === 'leyacechador' && !!w && w.name === 'Colmillos y espolones de dracocorcel'));
// Punta de lanza del clan, con Velocidad 4+: el primer golpe normal hace 1 más
aguantaGolpe.push((est, i, op, dmg) => {
  const a = i === 0 && est.ops && est.ops[0];
  if (!a || est.lanzaEX || op.con !== 'norm' || !mejora(a, 'puntaLanza') || nivelVel(a) !== 4) return null;
  est.lanzaEX = true;
  if (!h.enLinea()) h.registro(N().logLanza(a.name));
  return { dmg: dmg + 1, paso: { lanzaEX: true } };
});

/* =========================================== defensa =========================================== */
// Velocidad: un dado de defensa guardado sin tirarlo, como éxito normal (4+) o crítico (7+). Manto crepuscular: a más de 8″, otro normal o, a
// cubierto, la salvación por cobertura pasa a crítica. Armadura de escamas de dragón: un éxito normal pasa a crítico. what.guardaEX: lo
// guardado la primera vez, para que al volver a resolver salga lo mismo
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!esEX(b) || !w || w.type !== 'R' || !ctx || !ctx.what) return null;
  const what = ctx.what, tirador = OPS.find(o => o.id === what.by), v = nivelVel(b);
  let g = what.guardaEX, dados = dfn.dice, { crit, norm } = dfn;
  if (!g) {
    const manto = mejora(b, 'mantoCrepuscular') && !!tirador && opGap(tirador, b) > 8 + 1e-9;
    g = { v, norm: (v === 4 ? 1 : 0) + (manto && !dfn.cover ? 1 : 0), crit: v === 7 ? 1 : 0, cob: manto && !!dfn.cover };
    // cada dado guardado es uno que no se tira: si no quedan (Penetración), no hay qué guardar. Primero, el crítico
    let caben = dados.length;
    g.crit = Math.min(g.crit, caben); caben -= g.crit; g.norm = Math.min(g.norm, caben);
    what.guardaEX = g;
    const n = g.crit + g.norm;
    if (n) { const fuera = clasificarDefensa(dados.slice(dados.length - n), effSave(b), false); dados = dados.slice(0, dados.length - n); crit -= fuera.crit; norm -= fuera.norm; }
  }
  crit += g.crit; norm += g.norm;
  if (g.cob && dfn.cover && norm > 0) { norm--; crit++; }
  const armadura = !!what.armaduraEX && norm > 0;
  if (armadura) { norm--; crit++; }
  if (!g.crit && !g.norm && !g.cob && !armadura) return null;
  return { dice: dados, crit, norm, guardados: (dfn.guardados || 0) + g.crit + g.norm, nota: armadura ? 'armaduraEX' : g.v > 3 && (g.crit || (g.v === 4 && g.norm)) ? 'vel' + g.v + 'EX' : 'mantoEX' };
});
registrarDisparador({
  id: 'armaduraEX', ardid: 'Armadura de escamas de dragón', momento: 'trasDefensa', gratis: true,
  quien: ctx => ctx.b.team,
  condicion: ctx => {
    const { b, w, r, what } = ctx;
    if (!esMontado(b) || ctx.a.team === b.team || !E.equipoEX(b.team, 'armaduraEX') || E.usadoPI('armaduraPIEX', b.team) || what.armaduraEX || w.type !== 'R' || r.dfn.norm < 1) return false;
    return bloquear(r.atkN, r.atkC, r.dfn.norm - 1, r.dfn.crit + 1, w.dmgN, w.dmgC).dmg < bloquear(r.atkN, r.atkC, r.dfn.norm, r.dfn.crit, w.dmgN, w.dmgC).dmg;      // solo si le ahorra daño
  },
  ia: () => true, efecto: ctx => { E.marcarPI('armaduraPIEX', ctx.b.team); ctx.what.armaduraEX = true; },
});
// Ataque reflejado (Filo del Clan): 1 de daño a quien le disparó por cada crítico que usó para bloquear. Devuelve lo que cuenta el registro
export function reflejoEX(a, b, r, die) {
  if (!mejora(b, 'ataqueReflejado') || a.team === b.team || opGap(a, b) > 6 + 1e-9 || !r || !r.dfn) return '';
  const n = E.criticosQueBloquean(r.atkN, r.atkC, r.dfn.norm, r.dfn.crit, r.w.dmgN, r.w.dmgC);
  if (!n || !a.alive) return '';
  danarAgente(a, n, die);
  if (!a.alive) h.incapacitar(b, a);
  return ' ' + N().logReflejo(a.name, n) + (a.alive ? '' : T.heridas.incapacitado);
}

/* =========================================== viendo los dados =========================================== */
MOMENTOS.push('feralEX', 'talismanEX');
const fallos = ctx => ctx.roll.dice.filter(v => !ctx.exito(v)).length;
// Hambre feral: los colmillos contra un enemigo herido; se repite lo que se quiera
registrarDisparador({
  id: 'feralEX', ardid: A.feral, momento: 'feralEX',
  quien: ctx => ctx.op.team, condicion: ctx => esEX(ctx.op) && ctx.op.team !== ctx.rival.team && esFeral(ctx.w) && ctx.rival.wounds < ctx.rival.maxW && fallos(ctx) > 0,
  ia: ctx => fallos(ctx) >= 2,
  efecto: ctx => { ctx.roll.porRepetir = { regla: 'Relentless', puede: ctx.roll.dice.map(v => !ctx.exito(v)) }; ctx.hecho = true; },
});
registrarDisparador({
  id: 'talismanEX', ardid: 'Talismanes del clan', momento: 'talismanEX', gratis: true,
  quien: ctx => ctx.op.team, condicion: ctx => esMontado(ctx.op) && ctx.op.team !== ctx.rival.team && E.equipoEX(ctx.op.team, 'talismanesEX') && !E.usadoPI('talismanPIEX', ctx.op.team) && fallos(ctx) >= 2,
  ia: () => true,
  efecto: ctx => {
    const f = ctx.roll.dice.map((v, i) => ctx.exito(v) ? -1 : i).filter(i => i >= 0);
    E.marcarPI('talismanPIEX', ctx.op.team);
    ctx.roll.dice[f[0]] = ctx.hit; ctx.roll.dice.splice(f[1], 1); ctx.hecho = true;
    h.registro(N().logTalisman(ctx.op.name), true);
  },
});
// Ofrece una de las dos enseñando la tirada. true si se usó (quien llama vuelve a contar)
async function ofrecer(momento, op, rival, roll, hit, w) {
  if (!esEX(op) || h.enLinea()) return false;
  const cd = critDesde(w.rules), exito = v => v !== 1 && (v >= cd || v >= hit), ctx = { op, rival, roll, hit, w, exito, hecho: false }, antes = enCurso.tirada;
  enCurso.tirada = { a: { nombre: op.name, arma: w.name, dados: [...roll.dice], exito, critico: v => v !== 1 && v >= cd, seguros: roll.acc } };
  try { await h.ventana(momento, ctx); } finally { enCurso.tirada = antes; }
  return ctx.hecho;
}
export const hambreFeral = (op, rival, roll, hit, w) => esFeral(w) ? ofrecer('feralEX', op, rival, roll, hit, w) : Promise.resolve(false);
export const talismanes = (op, rival, roll, hit, w) => ofrecer('talismanEX', op, rival, roll, hit, w);

/* ---------- Filo del Clan, en combate ---------- */
const QUITA = /^(Lethal|Rending|Severe)/;
registrarDisparador({
  id: 'nimboEX', ardid: 'Nimbo espectral', momento: 'trasAtaqueCombate', gratis: true, deFicha: true,
  quien: ctx => ctx.angel.team,
  condicion: ctx => {
    if (!mejora(ctx.angel, 'nimboEspectral') || ctx.angel.nimboEX === tray.tp) return false;
    const [, , roll, hit, w] = ctx.lados[1 - ctx.k], cd = critDesde(w.rules);
    return w.rules.some(r => QUITA.test(r)) && roll.dice.some(v => (v !== 1 && v >= cd && v < 6) || (v >= hit && v < 6));
  },
  ia: ctx => { const [, , roll, , w] = ctx.lados[1 - ctx.k], cd = critDesde(w.rules); return roll.dice.some(v => v !== 1 && v >= cd && v < 6) || w.rules.some(r => /^(Rending|Severe)/.test(r)); },
  efecto: ctx => {
    const otro = 1 - ctx.k, L = ctx.lados[otro], w = { ...L[4], rules: L[4].rules.filter(r => !QUITA.test(r)) };
    ctx.angel.nimboEX = tray.tp;
    L[4] = w; ctx.est.pools[otro].w = w; if (otro) ctx.est.wb = w; else ctx.est.wa = w;
    ctx.reclasificar(otro, L[2], L[3], w);
    contar(N().logNimbo(ctx.angel.name));
  },
});
// Esgrimista experto: uno de sus éxitos bloquea antes de que nadie golpee
const bloqueosDe = (est, k) => { const t = est.turno; est.turno = k; const l = opcionesCombate(est).filter(o => o.tipo === 'bloqueo'); est.turno = t; return l; };
for (const k of [0, 1]) registrarDisparador({
  id: 'esgrimistaEX' + k, ardid: 'Esgrimista experto', momento: 'combatir', gratis: true, deFicha: true,
  quien: ctx => (k ? ctx.b : ctx.a).team,
  condicion: ctx => !!ctx.est && mejora(k ? ctx.b : ctx.a, 'esgrimista') && ctx.est.pools[k].w.name === 'Filos lunares' && !(ctx.est.esgrimaEX || [])[k] && bloqueosDe(ctx.est, k).length > 0,
  ia: () => true,
  efecto: async ctx => {
    const { est } = ctx, op = k ? ctx.b : ctx.a, l = bloqueosDe(est, k), nom = x => [].concat(x).map(c => N()[c === 'crit' ? 'critico' : 'normal']).join(' + ');
    const mejor = [...l].sort((x, y) => (y.contra === 'crit') - (x.contra === 'crit') || (x.con === 'norm' ? -1 : 1))[0];
    let b = mejor;
    if (!esDeLaIA(op.team) && l.length > 1) { const i = await elegirOpcion({ titulo: 'Esgrimista experto', quien: op.name, texto: N().esgrimaTexto, porDefecto: 0, opciones: l.map((o, j) => ({ id: j, etiqueta: N().esgrimaOp(nom(o.con), nom(o.contra)) })) }); b = l[i] || mejor; }
    est.esgrimaEX = est.esgrimaEX || [false, false]; est.esgrimaEX[k] = true;
    const t = est.turno; est.turno = k; aplicarCombate(est, b); est.turno = t;
    contar(N().logEsgrima(op.name, nom(b.contra)));
  },
});

/* =========================================== al elegir blanco =========================================== */
registrarDisparador({
  id: 'matricesEX', ardid: 'Matrices cristalinas de Lileath', momento: 'elegirBlanco', gratis: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && esEX(ctx.a) && ctx.a.team !== ctx.b.team && esLaser(WPN[ctx.a.weapon]) && ctx.a.matricesEX !== act(ctx.a) && E.equipoEX(ctx.a.team, 'matricesEX') && !E.usadoPI('matricesPIEX', ctx.a.team),
  ia: ctx => ctx.b.save <= 4,
  efecto: ctx => { E.marcarPI('matricesPIEX', ctx.a.team); ctx.a.matricesEX = act(ctx.a); },
});
// Disparo predestinado: se elige con su botón y dura hasta que dispare con el rifle
export const puedePredestinar = op => mejora(op, 'predestinado') && enMesa(op) && op.ready && op.predPIEX !== tray.tp && /^Rifle largo/.test((WPN[op.weapon] || {}).name || '') && !(op.used || []).includes('shoot');
export async function predestinar(op, que = null) {
  if (!puedePredestinar(op)) return false;
  const P = N().predestinado;
  if (!que) que = await elegirOpcion({ titulo: 'Disparo predestinado', quien: op.name, texto: P.texto, porDefecto: 'no', opciones: [{ id: 'ofuscado', etiqueta: P.ofuscado[0], detalle: P.ofuscado[1] }, { id: 'amigos', etiqueta: P.amigos[0], detalle: P.amigos[1] }, volver()] });
  if (que !== 'ofuscado' && que !== 'amigos') { delete op.predEX; h.refrescar(); h.redibujar(); return false; }
  op.predEX = { act: act(op), que }; sonar('ardid'); h.refrescar(); h.hint(P[que][1]); h.redibujar();
  return true;
}
// Disparó de verdad con el arma k: el disparo predestinado ya se usó
export function trasDisparoEX(a, k) {
  if (!a || !a.predEX) return;
  if (/^Rifle largo/.test((WPN[k] || {}).name || '')) { a.predPIEX = tray.tp; delete a.predEX; }
}

/* =========================================== la carrera =========================================== */
// Lo que puede hacer parado a mitad de la carrera, si le queda camino
const misionesAhora = op => h.accionesMision(op).filter(id => puedeUnica(op, id, OPS, tray).ok);
function paradas(op) {
  const c = E.carreraDe(op);
  if (!c || c.fin || c.canto || c.parada || E.restante(op, c.dir) < 1 || enemigosEn(op).length) return [];
  const out = [];
  if (mejora(op, 'verdugoNomada') && op.order === 'engage' && !(op.used || []).includes('shoot') && op.weapons.some(k => WPN[k].type === 'R' && puede({ ...op, weapon: k }, 'shoot', OPS).ok)) out.push('disparo');
  if (ardidLibreEX(op.team, A.jinetes) && misionesAhora(op).length) out.push('mision');
  return out;
}
/**
 * Hace un tramo de carrera ya elegido (s: uno de E.carreras) y lo que viene después: las paradas a mitad de camino y, si termina, la Velocidad
 * y Chocar y derribar. parar: lo que decide la computadora ('disparo' | 'mision' | null); undefined: se pregunta.
 */
export async function hacerCarrera(op, s, { canto = false, parar = undefined } = {}) {
  const primera = !(op.used || []).length, sigue = !!E.carreraDe(op);
  h.snapshot();
  h.animar(op, s.pts);
  const quita = E.correr(op, s, { cerrar: false });
  if (canto) op.carreraEX.canto = true;
  if (sigue) op.carreraEX.parada = true;
  const tipo = enemigosEn(op).length ? 'charge' : 'reposition';
  if (!(op.used || []).includes(tipo)) op.used = [...(op.used || []), tipo];
  vibrar(12);
  h.registro(N().logCarrera(op.name, pulg(+s.dist.toFixed(1)), s.coste, s.dir < 0), true);
  if (quita.length) h.registro(N().logRetira(op.name, quita.map(m => T.marcadores[m.tipo] || m.tipo).join(', ')), true, true);
  h.trasMover(op, s.pts, s.dist, tipo, primera);
  h.redibujar();
  await h.asentado(); await esperarEX();
  if (!op.alive) return;
  const p = h.enLinea() ? [] : paradas(op), P = N().parada;
  let que = null;
  if (p.length) {
    if (parar !== undefined) que = p.includes(parar) ? parar : null;
    else if (!esDeLaIA(op.team)) {
      que = await elegirOpcion({ titulo: N().esprintar, quien: op.name, texto: P.texto(pulg(E.restante(op, op.carreraEX.dir))), porDefecto: 'no',
        opciones: [...p.map(id => ({ id, etiqueta: P[id][0], detalle: P[id][1] })), { id: 'no', etiqueta: P.no[0], detalle: P.no[1] }] });
      if (!p.includes(que)) que = null;
    }
  }
  if (!que) { await terminarCarrera(op); return; }
  op.carreraEX.pausa = que; op.carreraEX.n0 = op.used.length;
  if (que === 'disparo') { h.hint(P.disparaPista(op.name)); state.sel = op; h.redibujar(); return; }
  const l = misionesAhora(op);
  let id = l[0];
  if (l.length > 1 && !esDeLaIA(op.team)) id = await elegirOpcion({ titulo: A.jinetes, quien: op.name, texto: P.cual, porDefecto: l[0], opciones: l.map(x => ({ id: x, etiqueta: T.unicas[x].nombre })) });
  if (!l.includes(id)) id = l[0];
  if (pagarPM(op.team, A.jinetes)) await h.hacerMision(op, id);
  if (!op.alive || !op.ready) return;
  if (!esDeLaIA(op.team)) { state.sel = op; h.hint(P.siguePista(op.name)); }
  h.redibujar();
}
// La carrera se acaba aquí: Velocidad y Chocar y derribar. Con una parada pendiente, es el botón «Terminar la carrera»
export async function terminarCarrera(op) {
  const c = E.carreraDe(op);
  if (!c || c.fin) return;
  const antes = nivelVel(op);
  E.cerrarCarrera(op);
  const v = nivelVel(op);
  if (v !== antes || v > 3) contar(N().logVel(op.name, N().vel(v)), false);
  await chocar(op, op.carreraEX);
  h.redibujar();
}
// Chocar y derribar: un enemigo en su zona de control al acabar la carrera
async function chocar(op, c) {
  const e = enemigosEn(op);
  if (!e.length || c.dist < 4 - 1e-6 || !E.activoEX(op.team, A.chocar) || op.choqueEX === act(op)) return;
  op.choqueEX = act(op);
  let b = [...e].sort((x, y) => x.wounds - y.wounds)[0];
  if (e.length > 1 && !esDeLaIA(op.team) && !h.enLinea()) { const id = await elegirOpcion({ titulo: A.chocar, quien: op.name, texto: N().chocaQuien, porDefecto: b.id, opciones: e.map(etiqueta) }); b = e.find(o => o.id === id) || b; }
  const fuerte = c.dist >= 7 - 1e-6 || claveEX(op) === 'filoClan', d = fuerte ? d3() : 1;
  danarAgente(b, d, d6);
  if (!b.alive) h.incapacitar(op, b);
  contar(N().logChoca(op.name, b.name, d) + (b.alive ? '' : T.heridas.incapacitado)); vibrar([30, 40, 60]); h.redibujar();
  if (fuerte && !esDeLaIA(op.team)) await mostrarDados({ titulo: A.chocar, quien: `${op.name} → ${b.name}`, dados: [d], texto: N().dano(d) });
  await h.asentado(); await h.revisar();
}
// Canto letal: tras incapacitar combatiendo, sigue la carrera con lo que le quedaba
const puedeCanto = (a, b) => { const c = E.carreraDe(a); return mejora(a, 'cantoLetal') && a.alive && !!b && !b.alive && E.enSuActivacion(a) && !!c && c.fin && c.dir > 0 && !c.canto && !c.salto && !enemigosEn(a).length
  && (a.used || []).filter(u => u !== 'fight' && u !== 'charge' && u !== 'reposition').length === 0 && a.used.filter(u => u === 'fight').length === 1 && quedaCanto(a) >= 1; };
export const quedaCanto = op => { const c = E.carreraDe(op); return c ? Math.max(0, Math.min(E.ADELANTE - c.hecho, E.POR_PUNTO - (op.movPIEX || 0))) : 0; };
registrarDisparador({
  id: 'cantoEX', ardid: 'Canto letal', momento: 'trasCombatir', gratis: true, deFicha: true,
  quien: ctx => ctx.a.team, condicion: ctx => puedeCanto(ctx.a, ctx.b) && E.carreras(ctx.a, { canto: quedaCanto(ctx.a) }).some(s => E.carreraVale(ctx.a, s)),
  ia: () => true,
  efecto: async ctx => { contar(N().logCanto(ctx.a.name, pulg(quedaCanto(ctx.a))), false); await h.asentado(); await ganchosEX.canto(ctx.a); },
});
// lo que ponen exoditas-mapa.js y exoditas-ia.js: (agente) => promesa que se cumple al acabar ese movimiento
export const ganchosEX = { canto: async () => {}, esquivo: async () => {} };

// Fantasma esquivo: al acabar la fase de tiroteo, el Leyacechador libre se recoloca
const esquivo = s => E.suyos(s).find(o => mejora(o, 'fantasmaEsquivo') && o.esquivoEX !== tray.tp && !enemigosEn(o).length) || null;
registrarDisparador({
  id: 'esquivoEX', ardid: 'Fantasma esquivo', momento: 'finTiroteo', gratis: true, deFicha: true,
  quien: ctx => ctx.bando, condicion: ctx => !!tray && E.juegaEX(ctx.bando) && !!esquivo(ctx.bando), ia: ctx => E.restante(esquivo(ctx.bando), 1, 3) >= 1,
  efecto: async ctx => { const op = esquivo(ctx.bando); if (!op) return; op.esquivoEX = tray.tp; await ganchosEX.esquivo(op); h.redibujar(); },
});

/* ---------- Dracolitas: la Velocidad sale de cuánto se alejan ---------- */
function alejado(d, tipos, op) {
  const fin = [op.x, op.y], ini = [d.sx, d.sy];
  if (tipos.length < 2) return dist(...ini, ...fin);
  const pts = [ini, ...(d.path || []).map(p => [p[0], p[1]])];
  let falta = d.primAllow, medio = fin;
  for (let i = 1; i < pts.length; i++) { const l = dist(...pts[i - 1], ...pts[i]); if (l >= falta - 1e-9) { const t = l ? falta / l : 0; medio = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; break; } falta -= l; }
  return tipos[0] === 'dash' ? dist(...medio, ...fin) : dist(...ini, ...medio);
}
alMover.push((op, tipos, primera, d) => {
  if (!tray || !esDracolita(op) || op.reaccion || !d || !tipos.some(t => t !== 'dash')) return;
  op.velActEX = act(op);
  const v = E.velDracolita(alejado(d, tipos, op));
  if (v > 3 || op.velEX > 3) { op.velEX = v; h.registro(N().logVel(op.name, N().vel(nivelVel(op)))); }
});

/* =========================================== acciones únicas =========================================== */
const pagar = (op, id) => { op.ap -= paUnica(op, id); op.used.push('unica:' + id); if (UNA_POR_PI[id]) E.marcarPI(UNA_POR_PI[id], op.team); };
const curar = (o, n) => { const v = Math.min(o.maxW - o.wounds, n); o.wounds += v; return v; };
// t: el objetivo ya elegido (la computadora); modo: 'uno' | 'todos' de la Canción de renovación
export async function usarUnicaEX(op, id, t = null, modo = null) {
  const U = T.unicas[id];
  if (id === 'guardiaEX') {
    h.snapshot(); pagar(op, id); op.used.push('shoot'); op.guardiaEX = { tp: tray.tp, act: act(op) };
    contar(N().logGuardia(op.name), false); sonar('ardid'); h.redibujar();
    return true;
  }
  if (id === 'cancionEX') {
    const heridos = E.suyos(op.team).filter(o => o.wounds < o.maxW), vistos = heridos.filter(o => ve(op, o));
    if (!modo) {
      const k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...vistos.map(o => ({ ...etiqueta(o), detalle: `${vida(o)} · 2D3` })), ...(heridos.length > 1 || !vistos.length ? [{ id: 'todos', etiqueta: N().cancionTodos, detalle: N().cancionTodosDet(heridos.length) }] : []), volver()] });
      t = vistos.find(o => o.id === k); modo = k === 'todos' ? 'todos' : t ? 'uno' : null;
    }
    if (!modo || (modo === 'uno' && !t)) return false;
    h.snapshot(); pagar(op, id);
    const lista = modo === 'uno' ? [t] : heridos, dados = modo === 'uno' ? [d3(), d3()] : lista.map(() => d3()), hecho = lista.map((o, i) => [o, curar(o, modo === 'uno' ? dados[0] + dados[1] : dados[i])]);
    contar(N().logCancion(op.name, hecho.map(([o, n]) => N().recupera(o.name, n)).join(', ')), false); sonar('ardid'); h.redibujar();
    if (!esDeLaIA(op.team)) await mostrarDados({ titulo: U.nombre, quien: op.name, dados, texto: hecho.map(([o, n]) => `${o.id} +${n}`).join(' · ') });
    return true;
  }
  const c = objetivosEX(op, id);
  if (!t) {
    const k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(o => ({ ...etiqueta(o), detalle: id === 'vientoEX' ? N().vel(nivelVel(o)) : id === 'purificacionEX' ? purgables(o).map(p => p.nombre).join(' · ') : N().lamentosDet(vida(o), cercaDe(o).length) })), volver()] });
    t = c.find(o => o.id === k);
  }
  if (!t) return false;
  if (id === 'vientoEX') {
    h.snapshot(); pagar(op, id);
    for (const o of OPS) if (o.vientoEX && o.vientoEX.de === op.id) delete o.vientoEX;
    t.vientoEX = { de: op.id, tp: tray.tp };
    contar(N().logViento(op.name, t.name, N().vel(nivelVel(t))), false); sonar('ardid'); h.redibujar();
    return true;
  }
  if (id === 'purificacionEX') {
    const l = purgables(t);
    let p = l[0];
    if (l.length > 1 && !esDeLaIA(op.team)) { const k = await elegirOpcion({ titulo: U.nombre, quien: t.name, texto: N().purificaQue, porDefecto: 'no', opciones: [...l.map(x => ({ id: x.id, etiqueta: x.nombre })), volver()] }); p = l.find(x => x.id === k); }
    if (!p) return false;
    h.snapshot(); pagar(op, id); p.quitar(t);
    contar(N().logPurifica(op.name, t.name, p.nombre), false); sonar('ardid'); h.redibujar();
    return true;
  }
  // Lamentos del mundo: 2″ menos y daño por lo que se separe 2D3 de su nuevo Movimiento
  const grupo = [t, ...cercaDe(t)], dados = [], partes = [];
  h.snapshot(); pagar(op, id);
  for (const e of grupo) {
    e.lamentoEX = { act: act(e) };
    const x = d3() + d3(), m = Math.round(effMove(e)), d = Math.abs(x - m);
    dados.push(x); danarAgente(e, d, d6); partes.push(N().lamento(e.name, x, pulg(m), d) + (e.alive ? '' : T.disparo.cae));
    if (!e.alive) h.incapacitar(op, e);
  }
  contar(N().logLamentos(op.name, partes.join('; '))); sonar('ardid'); vibrar([30, 40, 60]); h.redibujar();
  if (!esDeLaIA(op.team)) await mostrarDados({ titulo: U.nombre, quien: op.name, dados, texto: grupo.map((e, i) => `${e.id}: ${dados[i]}`).join(' · ') });
  await h.asentado(); await h.revisar(); h.redibujar();
  return true;
}
const cercaDe = e => OPS.filter(o => o !== e && enMesa(o) && o.team === e.team && !esMontado(o) && opGap(o, e) <= 2 + 1e-9);
reduceMove.push(op => op.lamentoEX && !penalizaLesion(op) ? 2 : 0);

// Purificación de la Luna Pálida: lo que el rival le haya puesto y se le puede quitar
export function purgables(o) {
  const out = [], pon = (id, quitar) => out.push({ id, nombre: N().purga[id], quitar });
  if (!esEX(o) || !enMesa(o)) return out;
  if (o.aturdido) pon('aturdido', x => { const p = x.paPerdido || 0; if (quitarAturdido(x) && x.ready && (x.used || []).length) x.ap += p; E.sincronizarPA(x); });
  if (o.terrotoxinas) pon('terrotoxinas', x => { delete x.terrotoxinas; delete x.terroDe; });
  if (o.venenoPlaga === 0 || o.venenoPlaga === 1) pon('venenoPlaga', x => { delete x.venenoPlaga; });
  if (o.venenoMX === 0 || o.venenoMX === 1) pon('venenoMX', x => { delete x.venenoMX; });
  if (o.fragmentos) pon('fragmentos', x => { delete x.fragmentos; });
  if (o.quemarMente) pon('quemarMente', quitarQuemarMente);
  if (o.marcasRA) pon('marcasRA', x => { delete x.marcasRA; });
  if (o.lamentoEX) pon('lamentoEX', x => { delete x.lamentoEX; });
  for (const f of o.fx || []) { const q = OPS.find(x => x.id === f.de); if (q && q.team !== o.team && T.unicas[f.id]) out.push({ id: 'fx' + f.id, nombre: T.unicas[f.id].nombre, quitar: x => { x.fx = x.fx.filter(y => y !== f); } }); }
  return out;
}

/* ---------- Sembrar las semillas ---------- */
export const sembrables = op => !mejora(op, 'sembrarSemillas') || !enMesa(op) || !E.enSuActivacion(op) || E.enPausa(op) || E.usadoPI('sembroEX', op.team) ? []
  : OBJECTIVES.filter(o => E.semillaDe(op.team)?.obj !== o.id && controlaEl(op, o));
const controlaEl = (op, o) => enRangoDe(op, o) && controlDe(o).controla === op.team;      // lo disputa y es de su bando
export async function sembrar(op, obj = null) {
  const l = sembrables(op);
  if (!l.length) return false;
  if (!obj) obj = l[0];
  if (l.length > 1 && !esDeLaIA(op.team)) { const k = await elegirOpcion({ titulo: 'Sembrar las semillas', quien: op.name, texto: N().siembraCual, porDefecto: l[0].id, opciones: l.map(o => ({ id: o.id, etiqueta: h.nombreObjetivo(o.id) })) }); obj = l.find(o => o.id === k) || obj; }
  h.snapshot(); E.marcarPI('sembroEX', op.team); E.ponerSemilla(op.team, { op: op.id, obj: obj.id });
  contar(N().logSiembra(op.name, h.nombreObjetivo(obj.id)), false); sonar('ardid'); h.redibujar();
  return true;
}

/* ---------- Espíritu de supervivencia ---------- */
export const puedeEspiritu = op => esMontado(op) && enMesa(op) && op.ready && isInjured(op) && !E.conEspiritu(op) && ardidLibreEX(op.team, A.espiritu);
export function usarEspiritu(op) {
  if (!puedeEspiritu(op)) return false;
  h.snapshot();
  if (!pagarPM(op.team, A.espiritu)) return false;
  ponerEfecto(op, 'espirituEX', op, OPS); contar(N().logEspiritu(op.name), false); h.redibujar();
  return true;
}

/* =========================================== Centinela del Nexo: la guardia =========================================== */
let flujo = null;                                       // quien mueve (la computadora) espera a que termine
export const esperarEX = () => flujo || Promise.resolve();
const tiroGuardia = (p, e) => {
  for (const k of ['ex.rifleInmovil', 'ex.rifleMovil']) {
    const sh = judgeShot({ ...ojo(p), op: { ...p, weapon: k } }, e);
    if (enControl(p, e) || (SHOT_KINDS[sh.kind].valid && blancoValidoCon(WPN[k], sh))) return { k, sh };
  }
  return null;
};
const enControl = (p, e) => enemigosEn(p).includes(e);
const vigias = e => OPS.filter(p => p.team !== e.team && E.enGuardia(p) && mejora(p, 'centinelaNexo') && !!tiroGuardia(p, e));
MOMENTOS.push('guardiaEX');
registrarDisparador({
  id: 'guardiaEX', ardid: 'Centinela del Nexo', momento: 'guardiaEX', gratis: true, deFicha: true,
  quien: ctx => 1 - ctx.op.team, condicion: ctx => ctx.op.alive && vigias(ctx.op).length > 0, ia: () => true,
  efecto: async ctx => {
    const e = ctx.op, p = vigias(e)[0], t = p && tiroGuardia(p, e);
    if (!t) return;
    let que = 'disparar';
    if (enControl(p, e) && !esDeLaIA(p.team)) que = await elegirOpcion({ titulo: 'Centinela del Nexo', quien: p.name, texto: N().guardiaQue(e.name), porDefecto: 'disparar', opciones: [{ id: 'disparar', etiqueta: N().guardiaDispara }, { id: 'combatir', etiqueta: N().guardiaCombate }] });
    delete p.guardiaEX;
    contar(N().logVigila(p.name, e.name));
    if (que === 'combatir') await h.luchar({ by: p.id, at: e.id, gratis: true });
    else {
      const mano = p.weapon, sh = t.sh;
      p.weapon = t.k;
      try { await h.secuencias(p, { w: t.k, at: e.id, sinPrincipal: true }, [{ id: e.id, acc: sh.accurate || 0, obsc: !!sh.obscured && !enControl(p, e), cover: !!sh.save && !enControl(p, e), ...(sh.vantage ? { alto: true } : {}) }], false, 'Centinela del Nexo'); }
      finally { p.weapon = mano; }
    }
    await h.asentado(); await h.revisar();
  },
});
function vigilar(op) {
  if (!tray || h.enLinea() || tray.ini === null || flujo || !op.alive || !OPS.some(p => p.team !== op.team && p.guardiaEX) || !vigias(op).length) return;
  flujo = (async () => {      // (si cae a mitad de su activación, finpunto.js la da por gastada)
    if (!esDeLaIA(1 - op.team)) await h.asentado();
    if (op.alive) await h.ventana('guardiaEX', { op });
  })().catch(e => console.error('Señores Dragoneros:', e)).finally(() => { flujo = null; });
}
alMover.push(op => vigilar(op));
// También tras disparar (panels.js lo espera)
export const trasDispararEnemigoEX = async a => { if (a && a.alive) vigilar(a); await esperarEX(); };
// Un enemigo terminó en su zona de control y no lo interrumpió, o cambió de orden: deja de vigilar. La guardia caduca sola (E.enGuardia)
export function vigilarEX() {
  if (!tray || state.replay) return;
  for (const o of OPS) {
    if (esMontado(o)) { if (!o.reserva && o.alive && o.deployed !== false && o.rumboEX === undefined && enMesa(o)) o.rumboEX = E.rumboDe(o); E.sincronizarPA(o); }
    if (o.guardiaEX && !E.enGuardia(o)) delete o.guardiaEX;
    // Joyas espirituales: 1 PM al caer un jinete
    if (esMontado(o) && !o.alive && o.deployed !== false && !o.joyaEX && E.equipoEX(o.team, 'joyasEX')) { o.joyaEX = true; tray.cp[o.team] += 1; h.registro(N().logJoya(TEAMNAME[o.team], o.name), true, true); }
  }
  for (const s of [0, 1]) if (((tray.semillaEX || [])[s]) && E.semillaPerdida(s, controlDe)) { E.ponerSemilla(s, null); h.registro(N().logSemillaFin, true, true); }
}

/* =========================================== fin de la activación =========================================== */
// Al terminar cualquier activación o reacción (terminarActivacion, panels.js; antes de contar la activación)
export function finActivacionEX(op) {
  if (!op.reaccion && op.lamentoEX && op.lamentoEX.act <= act(op)) delete op.lamentoEX;
  if (!esEX(op) || op.reaccion) return;
  if (esDracolita(op)) { if (op.velActEX !== act(op) && op.velEX > 3) { op.velEX = 3; h.registro(N().logVel(op.name, N().vel(nivelVel(op)))); } return; }
  const antes = nivelVel(op);
  if (!E.carreraDe(op)) op.velEX = 3; else E.cerrarCarrera(op);
  if (nivelVel(op) !== antes) h.registro(N().logVel(op.name, N().vel(nivelVel(op))));
  E.apuntarActivacion(op);
  for (const k of ['predEX', 'matricesEX']) delete op[k];
}
// y después de dejarlo usado: si era la primera de las dos, vuelve a estar apostado
export function otraEX(op, reaccion) {
  if (reaccion || !E.leQuedaOtra(op)) return false;
  op.ready = true; delete op.topeEX; E.sincronizarPA(op);
  h.registro(N().logOtra(op.name, op.ap), true, true);
  return true;
}
// Saltar lo que queda del punto de inflexión: sus jinetes no vuelven a activarse
export const ultimaEX = s => { for (const o of OPS) if (esMontado(o) && o.team === s) o.actPIEX = 1; };

/* =========================================== lo que se ve =========================================== */
export function notasEX(a, b, w) {
  if (!a || !b || a.team === b.team) return [];
  const out = [];
  if (a.matricesEX === act(a) && esEX(a) && esLaser(w)) out.push('matricesEX');
  if (E.evade(a, b)) out.push('evadeEX');
  if (E.predestinado(a, 'ofuscado')) out.push('predEX');
  return out;
}
// Lo que se ve de cada agente, suyo o enemigo: [{ id, n?, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosEX(op) {
  if (!tray || !op || !op.alive || op.deployed === false) return [];
  const S = N().estado, out = [], pon = (id, x, n) => out.push({ id, n, titulo: x[0], texto: x[1] });
  if (op.lamentoEX && enMesa(op)) pon('lamento', S.lamento);
  if (!esEX(op)) return out;
  if (op.reserva) { pon('reserva', S.reserva); return out; }
  const v = nivelVel(op);
  if (v > 3) pon('vel', S['vel' + v], v);
  if (E.vientoVigente(op)) pon('viento', S.viento);
  if (E.enGuardia(op)) pon('guardia', S.guardia);
  if (E.conEspiritu(op)) pon('espiritu', S.espiritu);
  if (op.predEX && op.predEX.act === act(op)) pon('pred', [S.pred, N().predestinado[op.predEX.que][1]]);
  const sem = E.semillaDe(op.team);
  if (sem && sem.op === op.id) pon('semilla', [S.semilla[0], S.semilla[1](h.nombreObjetivo(sem.obj))]);
  if (esMontado(op)) pon('mov', [S.mov[0], S.mov[1](pulg(Math.max(0, E.POR_PUNTO - (op.movPIEX || 0))), 2 - (op.actPIEX || 0), Math.max(0, op.apl - (op.gastoEX || 0) - (op.ready && !op.reaccion ? (op.topeEX ?? op.apl) - op.ap : 0)))], 2 - (op.actPIEX || 0));
  return out;
}
export const etiquetasEX = op => estadosEX(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');
// Pantalla de ardides de tiroteo (inicio.js): los cuatro salen en la partida; aquí se dice cuándo
export const motivoArdidEX = (lado, nombre) => E.juegaEX(lado) && N().cuando[nombre] ? N().cuando[nombre] : null;

// Al empezar una partida
export function prepararEX(esGranada) {
  for (const k of ['semillaEX', 'armaduraPIEX', 'talismanPIEX', 'matricesPIEX', 'sembroEX', ...Object.values(UNA_POR_PI)]) tray[k] = [null, null];
  flujo = null;
  for (const o of OPS) if (esDracolita(o)) { o.weapons = o.weapons.filter(k => !esGranada(k)); if (!o.weapons.includes(o.weapon)) o.weapon = o.weapons[0]; delete o.granadas; }      // Bestia: solo las armas de su ficha
  E.nuevoPuntoEX();
}

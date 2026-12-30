/**
 * La Peña de Noblez en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y acciones únicas. Las reglas puras están en
 * src/game/noblez.js; el marcador de Quemar y lo que se dibuja, en src/ui/noblez-mapa.js; la computadora, en src/ui/noblez-ia.js.
 * Textos en src/i18n/es.js (T.noblez, T.ardidDescComando, T.equipo, T.unicas).
 *
 * Reglas de facción: Loz fuertez mandan (dos Combatir, fichas de Cabreado, pasar a trabarse) y Kanijo furriel (dos Disparar cerca de un
 *   Kanijo; los Kanijoz ocultos tras cobertura no son blanco).
 * Ardides de estrategia: ¡Dakka! ¡Dakka! ¡Dakka! (Castigadora, también los Kanijoz), ¡Waaagh! (Equilibrada), ¡Al lío, chikoz! (un Combatir,
 *   Kortar o Machakar libre) y Loz orkoz nunka pierden (la defensa copia lo que el ataque guardó o repitió).
 * De tiroteo: Kon ganaz de bronka, Kanijo zuertudo, Apalizar y ¡Allá vamoz!, cada uno en su ventana.
 * Equipo: palozJefe, garrapatoPikon, ezpezialMekaniko y armaduraPezada.
 *
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos. En línea la ficha de Cabreado se
 * gana y se gasta sola (aguantaDisparo y aguantaGolpe, src/engine/dice.js, iguales en los dos navegadores), y no hay ¡Boom!.
 *
 * SUPUESTOS: ganar la ficha es automático (nunca perjudica); el 1D6 de Cabreado se resta del daño de todos los dados normales de esa
 *   secuencia de disparo o de ese golpe; el daño que no viene de un ataque (minas, veneno, Kortar) la gasta solo si es de 3 o más, o si lo
 *   incapacitaría; las armas a distancia del Kazike y su combate comparten el único uso de Amenaza verde.
 */
import { enControl } from '../engine/control.js';
import { TEAMNAME, WPN } from '../config.js';
import { aguantaDisparo, aguantaGolpe, ajustesArma, ajustesDefensa, ajustesSalvacion, certera, clasificarDefensa, d6, reduceMove, topeImpactar, trasCombate } from '../engine/dice.js';
import { antesDeDanar, danarAgente, ignoraAturdir } from '../engine/efectos.js';
import { opGap, opR } from '../engine/geometry.js';
import { cruzaZonas, saleCargando } from '../engine/movement.js';
import { SHOT_KINDS, shotsFrom, sinBlancoEnCobertura } from '../engine/shots.js';
import { OPS } from '../engine/world.js';
import { agotadaExtra, blancoValidoCon, buscadoraAplica, cargarOculto, cargarTrabado, combatirDoble, costeAccion, disparoAutoBlanco, dispararDoble, enZonaDeControl, vetoAccion, vetosRetroceder } from '../game/acciones.js';
import { MOMENTOS, candidatos, registrarDisparador } from '../game/disparadores.js';
import { esGranadaArma } from '../game/granadas.js';
import { alcanceUnica, vetoUnica } from '../game/unicas.js';
import * as P from '../game/noblez.js';
import { RULES } from '../rules/index.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { control, esDeLaIA } from './control.js';
import { ganchos } from './saurios-plan.js';
import { alIncapacitar } from './nemesis.js';
import { elegirOpcion, ensenarDado } from './tirada.js';

const { ARMA, esPN, esNoble, esKanijo, clavePN, enMesa, activoPN, equipoPN, puedeGastar, gastarCabreado, cabrear } = P;
export const ARDID_PN = {
  dakka: '¡Dakka! ¡Dakka! ¡Dakka!', waaagh: '¡Waaagh!', lio: '¡Al lío, chikoz!', nunka: 'Loz orkoz nunka pierden',
  ganaz: 'Kon ganaz de bronka', zuertudo: 'Kanijo zuertudo', apalizar: 'Apalizar', vamoz: '¡Allá vamoz!',
};
const A = ARDID_PN, N = () => T.noblez;
export const COSTE_PN = 1;
P.conectarZonaPN((a, b) => enControl(a, b));

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, ventana: async () => [], asentado: async () => {},
  revisar: () => {}, luchar: async () => {}, rollFor: () => null, rolled: () => {}, fairNote: () => '', secuencias: async () => {}, secundarios: () => [], fin: () => {}, moverLibre: () => false };
export function conectarNoblez(t, ayudas) { tray = t; Object.assign(h, ayudas); P.conectarReglasPN(t); }
export const trayPN = () => tray;
const contar = (t, golpe = true) => h.registro(t, golpe, true);          // al registro y en un aviso en pantalla
const d3 = (die = d6) => Math.ceil(die() / 2);
const rivalesEn = op => OPS.filter(e => enMesa(e) && !e.bajoTierra && e.team !== op.team && enControl(op, e));
const tiene = (w, r) => w.rules.some(x => x === r || x.startsWith(r + ' '));
const porTP = (k, s) => (tray[k] || [])[s] === tray.tp;
const anotarTP = (k, s) => { tray[k] = [0, 1].map(i => i === s ? tray.tp : (tray[k] || [])[i] ?? null); };
// el dado de una decisión tuya se ve caer; el de la computadora sale en el aviso
const mostrarDado = (op, datos) => esDeLaIA(op.team) || h.enLinea() ? null : ensenarDado({ quien: op.name, ...datos });

/* =========================================== qué puede hacer cada uno =========================================== */
combatirDoble.push(esNoble);
dispararDoble.push(op => esNoble(op) && !!P.kanijoCerca(op));
const activacion = op => `${op.activaciones || 0}${op.reaccion ? 'r' : ''}`;
export const VETOS_PN = ['trankaloz', 'manozGarraz', 'soloBoom', 'sinAkribillador'];
vetoAccion.push((op, accion) => {
  if (accion === 'fallBack' && op.trankaAct === activacion(op)) return 'trankaloz';
  if (accion !== 'shoot' || !esPN(op)) return null;
  if (clavePN(op) === 'garra') return 'manozGarraz';
  if (op.weapon === ARMA.bidon) return 'soloBoom';
  if (op.weapon === ARMA.quemar && enZonaDeControl(op, OPS).length) return 'enZonaDeControl';
  // Kanijo furriel: de los dos disparos, uno al menos con un arma akribillador
  if (!op.reaccion && !op.gratisDisparar && (op.used || []).filter(x => x === 'shoot').length === 1 && P.kanijoCerca(op)
    && !P.esAkribillador(WPN[(op.disparadas || [])[0]]) && !P.esAkribillador(WPN[op.weapon])) return 'sinAkribillador';
  return null;
});
vetoUnica.push((op, id) => {
  if (clavePN(op) === 'garra') return 'manozGarraz';
  if (id === 'kortar') return P.alcanzaKortar(op).length ? null : 'kortarNadie';
  if (id === 'machakar') return rivalesEn(op).length ? null : 'machakarNadie';
  return null;
});
disparoAutoBlanco.push((op, w) => !!w && w.rules.includes('Burn*'));     // Quemar: no se elige blanco, sino dónde va el marcador
sinBlancoEnCobertura.push((b, gap) => esKanijo(b) && b.order === 'conceal' && gap > 2 + 1e-9 ? 'furriel' : false);
agotadaExtra.push((op, k) => esPN(op) && (P.armaVetadaPN(op, k) || (esGranadaArma(k) && P.sinBombazPalo(op))));
// Furtivo (Kanijo Kuchilloz)
const furtivo = op => clavePN(op) === 'kuchilloz';
for (const l of [cargarOculto, cargarTrabado, saleCargando, cruzaZonas]) l.push(furtivo);

/* =========================================== equipo =========================================== */
const conPaloz = op => esNoble(op) && equipoPN(op.team, 'palozJefe'), conArmadura = op => esNoble(op) && equipoPN(op.team, 'armaduraPezada');
ignoraAturdir.push(conPaloz);
topeImpactar.push(op => conPaloz(op) ? 5 : null);
ajustesSalvacion.push(op => conArmadura(op) ? op.save - 1 : null);
reduceMove.push(op => conArmadura(op) ? 1 : 0);
// Garrapato pikón: al activarse un enemigo cerca, 1D6 contra su LPA; al primer éxito se acaba para toda la batalla
registrarDisparador({
  id: 'garrapatoPikon', ardid: 'Garrapato pikón', momento: 'inicioActivacion', gratis: true, callado: true,
  quien: ctx => ctx.op ? 1 - ctx.op.team : null,
  condicion: ctx => { const o = ctx.op, s = o ? 1 - o.team : 0; return !!o && enMesa(o) && !o.bajoTierra && !o.reaccion && !o.pikado && !o.aturdido && o.apl > 1 && equipoPN(s, 'garrapatoPikon') && !(tray.pikonPN || [])[s]
    && !ignoraAturdir.some(f => f(o)) && OPS.some(n => esNoble(n) && enMesa(n) && n.team === s && opGap(n, o) <= P.ALCANCE.pikon + 1e-9 && P.ve(n, o)); },
  ia: () => true,
  efecto: async ctx => {
    const o = ctx.op, s = 1 - o.team, v = d6(), ok = v > o.apl, apl = o.apl;
    if (ok) {
      tray.pikonPN = [0, 1].map(i => i === s || !!(tray.pikonPN || [])[i]);
      o.pikado = true; o.apl -= 1; o.ap = Math.max(0, o.ap - 1);
    }
    if (!esDeLaIA(s)) await ensenarDado({ titulo: 'Garrapato pikón', quien: o.name, dados: [v], ok, texto: N().pikonDado(v, apl, ok) });
    contar(N().logPikon(o.name, v, apl, ok));
  },
});
// Ezpezial del Mekániko: +1 a los dos Daños en esta acción; cada fallo descartado le hace 1 de daño al terminar
const mekVale = k => { const w = WPN[k]; return !!w && String(k).startsWith('pn.') && ((P.esAkribillador(w) && !/pezado/i.test(w.name)) || /^Piztola/.test(w.name)); };
registrarDisparador({
  id: 'ezpezialMekaniko', ardid: 'Ezpezial del Mekániko', momento: 'elegirBlanco', gratis: true, callado: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && esPN(ctx.a) && equipoPN(ctx.a.team, 'ezpezialMekaniko') && !porTP('mekPN', ctx.a.team) && mekVale(ctx.a.weapon),
  ia: ctx => ctx.b.wounds <= 6 && ctx.a.wounds >= 9,
  efecto: ctx => { anotarTP('mekPN', ctx.a.team); ctx.a.mek = 0; h.registro(N().logMek(ctx.a.name), true); },
});
const conMek = op => typeof op.mek === 'number';
// los fallos que se descartan en una secuencia (secuenciaDisparo, panels.js)
export function anotarFallosPN(a, what, atk) { if (conMek(a) && mekVale(what.w)) a.mek += Math.max(0, atk.dice.length - atk.crit - Math.max(0, atk.norm)); }

/* =========================================== armas =========================================== */
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || (!esPN(a) && !esPN(b))) return w;
  let x = w;
  const con = r => { if (!tiene(x, r)) x = { ...x, rules: [...x.rules, r] }; };
  if (esPN(a)) {
    if (w.type === 'R' && activoPN(a.team, A.dakka)) con('Punishing');
    if (w.type === 'M' && activoPN(a.team, A.waaagh)) con('Balanced');
    if (modo === 'disparo' && w.type === 'R' && conMek(a) && !a.mekPausa) x = { ...x, dmgN: x.dmgN + 1, dmgC: x.dmgC + 1 };
  }
  if (clavePN(b) === 'korta' && a && a.team !== b.team && x.rules.some(r => /^(Lethal|Rending|Severe)/.test(r)))              // Akorazado
    x = { ...x, rules: x.rules.filter(r => !/^(Lethal|Rending|Severe)/.test(r)) };
  if (clavePN(b) === 'machaka' && modo !== 'disparo' && (x.dmgN >= 3 || x.dmgC >= 3))                                          // Tiparrako duro
    x = { ...x, dmgN: x.dmgN >= 3 ? x.dmgN - 1 : x.dmgN, dmgC: x.dmgC >= 3 ? x.dmgC - 1 : x.dmgC };
  return x;
});
// un arma cuyos dados ya no se repiten ni pasan de fallo a éxito (Amenaza verde, Kanijo zuertudo)
export const sinRepetir = w => ({ ...w, rules: w.rules.filter(r => !['Punishing', 'Ceaseless', 'Balanced', 'Relentless'].includes(r)) });
// las notas que explican lo que hicieron las reglas del que recibe el disparo
export const notasPN = (b, w) => clavePN(b) === 'korta' && w && w.rules.some(r => /^(Lethal|Rending|Severe)/.test(r)) ? ['akorazado'] : [];

// Loz orkoz nunka pierden: guarda sin tirar tantos dados como guardó el ataque (la cobertura cuenta), repite tantos fallos como dados repitió
// el ataque y, si Castigadora le salvó un fallo, también guarda uno suyo. what.nunka: ya se hizo en la primera cuenta de esta tirada
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!esNoble(b) || !w || w.type !== 'R' || !ctx || !ctx.atk || !activoPN(b.team, A.nunka)) return null;
  const { what, atk, save, die } = ctx, exito = v => v === 6 || (v !== 1 && v >= save);
  let dice = [...(dfn.dice || [])], hizo = false;
  const antes = clasificarDefensa(dice, save, false);
  if (what.nunka === undefined && ctx.nuevos) {
    what.nunka = Math.max(0, Math.min(dice.length, certera(what, w) - (dfn.cover ? 1 : 0)));
    if (what.nunka) dice = dice.slice(0, dice.length - what.nunka);
    let k = atk.nRep ?? (atk.rerolled || []).length;
    dice = dice.map(v => { if (exito(v) || k <= 0) return v; k--; hizo = true; return die(); });
    if (hizo) what.nunkaRep = true;
  }
  const ahora = clasificarDefensa(dice, save, false), guarda = what.nunka || 0;
  const copia = (atk.notes || []).includes('punishing') && !what.obsc && dice.some(v => !exito(v)) ? 1 : 0;
  if (!guarda && !copia && !what.nunkaRep) return null;
  return { dice, crit: dfn.crit - antes.crit + ahora.crit, norm: dfn.norm - antes.norm + ahora.norm + guarda + copia, guardados: (dfn.guardados || 0) + guarda, nota: 'nunka' };
});

/* =========================================== Loz fuertez mandan: fichas de Cabreado =========================================== */
MOMENTOS.push('dadosPN', 'dadosTirados', 'dadosDefensa', 'trasDadoPN', 'finAtaquePN');
// Al reunir dados puede pasar de ocultarse a trabarse: así gasta la ficha ahora, o puede reaccionar después
registrarDisparador({
  id: 'fuertezTrabarse', ardid: 'Loz fuertez mandan', momento: 'dadosPN', gratis: true, callado: true,
  quien: ctx => ctx.op.team,
  condicion: ctx => esNoble(ctx.op) && ctx.op.alive && ctx.op.order === 'conceal',
  ia: ctx => (!!ctx.op.cabreado && ctx.op.cabGana !== P.accionPN()) || !ctx.op.ready,
  efecto: ctx => { ctx.op.order = 'engage'; contar(N().logTrabarse(ctx.op.name), false); },
});
// el estado de la acción de ataque en curso: a quién golpeó cada uno y si ya no quedan secuencias
let ataque = null;                                 // { a, heridas: Map(id -> heridas al empezar), dano, vivos: Set, libre: promesa, soltar }
const EN_CURSO = () => (ataque ? ataque.libre : Promise.resolve());
// Empieza una acción de Disparar o de Combatir (panels.js, ya con los PA comprobados)
export async function empiezaAtaquePN(a, b, combate = false) {
  if (!juegan()) return;
  P.nuevaAccionPN();
  let soltar;
  ataque = { a, heridas: new Map(OPS.map(o => [o.id, o.wounds])), vivos: new Set(OPS.filter(o => o.alive).map(o => o.id)), dano: a.danoHecho || 0, libre: new Promise(r => { soltar = r; }), soltar: () => soltar() };
  await reunirDados(a);
  if (b) await reunirDados(b);
  if (combate) a.verdeVisto = false;
}
const juegan = () => !!tray && (P.juegaPN(0) || P.juegaPN(1));
export async function reunirDados(op) {            // también antes de cada blanco secundario
  if (!esNoble(op) || !op.alive) return;
  if (!h.enLinea()) await h.ventana('dadosPN', { op });
  if (cabrear(op)) h.registro(N().logCabreado(op.name));
}
export const ataqueResueltoPN = () => { if (ataque) ataque.soltar(); };       // ya se tiró contra todos: los ¡Boom! pueden salir
// Gastarla para aguantar: 1D6 menos del daño de los dados normales
registrarDisparador({
  id: 'cabreadoAguanta', ardid: 'Cabreado: aguantar', momento: 'recibirDano', gratis: true, callado: true,
  quien: ctx => ctx.b ? ctx.b.team : null,
  condicion: ctx => !!ctx.b && !!ctx.w && !!ctx.r && puedeGastar(ctx.b) && (ctx.normales || 0) > 0 && ctx.w.dmgN > 0 && ctx.r.dmg > 0,
  ia: ctx => ctx.normales * ctx.w.dmgN >= 3,
  efecto: async ctx => {
    if (!gastarCabreado(ctx.b)) return;
    const v = d6(), menos = Math.min(v, ctx.r.dmg, ctx.normales * ctx.w.dmgN);
    ctx.r.dmg -= menos;
    if (ctx.r.notes) ctx.r.notes.push('cabreadoAguanta:' + menos);
    if (ctx.w.type === 'M') ctx.r.paso = { ...(ctx.r.paso || {}), cabAguanta: { v, menos } };       // en el duelo, el dado cae allí
    else await mostrarDado(ctx.b, { titulo: N().cabreado, dados: [v], ok: true, texto: N().aguantaDado(v, menos) });
    h.registro(N().logAguanta(ctx.b.name, v, menos), true, ctx.w.type !== 'M');
  },
});
// Gastarla para pegar: 1D3 más en este golpe
registrarDisparador({
  id: 'cabreadoPega', ardid: 'Cabreado: pegar', momento: 'recibirDano', gratis: true, callado: true,
  quien: ctx => ctx.a ? ctx.a.team : null,
  condicion: ctx => !!ctx.a && !!ctx.w && ctx.w.type === 'M' && !!ctx.r && puedeGastar(ctx.a) && !ctx.a.verdeDado && ctx.r.dmg < (ctx.vidaB ?? ctx.b.wounds),
  ia: ctx => (ctx.vidaB ?? ctx.b.wounds) <= ctx.r.dmg + 2,
  efecto: ctx => {
    if (!gastarCabreado(ctx.a)) return;
    const v = d6(), mas = Math.ceil(v / 2);
    ctx.r.dmg += mas; ctx.r.paso = { ...(ctx.r.paso || {}), cabPega: { v, mas } };
    h.registro(N().logPega(ctx.a.name, mas), true);
  },
});
// El daño que no viene de un ataque (minas, veneno, Kortar): se resuelve solo. callado: el de Devastadora, que la ficha no ignora
antesDeDanar.push((op, dmg, die, callado) => {
  if (!esNoble(op) || !(dmg > 0) || !op.alive) return dmg;
  const real = OPS.includes(op);                    // en línea se vuelve a calcular sobre copias: ahí no se anuncia nada
  if (!callado && puedeGastar(op) && (dmg >= 3 || dmg >= op.wounds) && (die || real)) {
    const v = (die || d6)(), menos = Math.min(v, dmg);
    gastarCabreado(op);
    if (real) contar(N().logAguanta(op.name, v, menos));
    return dmg - menos;
  }
  if (real && cabrear(op)) h.registro(N().logCabreado(op.name));
  return dmg;
});
// En línea: la ficha se gasta sola, con el dado compartido
aguantaDisparo.push((b, dano, what, die) => { if (!h.enLinea() || !puedeGastar(b) || dano < 3) return null; const v = die(); return { ignora: Math.min(v, dano), nota: 'cabreadoAguanta:' + Math.min(v, dano) }; });
aguantaGolpe.push((est, i, op, dmg, die) => {
  if (!h.enLinea() || !die || !est.ops || !(dmg > 0)) return null;
  const yo = est.ops[i], b = est.ops[1 - i], u = est.usado, vida = est.vida[1 - i].wounds;
  if (op.con === 'norm' && dmg >= 3 && puedeGastar(b) && !u['cab' + (1 - i)]) { u['cab' + (1 - i)] = true; const v = die(), menos = Math.min(v, dmg); return { dmg: dmg - menos, paso: { cabAguanta: { v, menos } } }; }
  if (puedeGastar(yo) && !u['cab' + i] && vida > dmg && vida <= dmg + 2) { u['cab' + i] = true; const v = die(), mas = Math.ceil(v / 2); return { dmg: dmg + mas, paso: { cabPega: { v, mas } } }; }
  return null;
});
export function finDisparoEnLineaPN(b, r) { if (h.enLinea() && (r.notes || []).some(n => String(n).startsWith('cabreadoAguanta'))) gastarCabreado(b); }

/* =========================================== a mitad de una tirada =========================================== */
// Amenaza verde (Kazike), una vez por batalla: al disparar, un dado más por cada éxito de la primera tirada, y ya no se repite nada
registrarDisparador({
  id: 'verdeDisparo', ardid: 'Amenaza verde', momento: 'dadosTirados', gratis: true, callado: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => clavePN(ctx.a) === 'kazike' && !ctx.a.verdeUsada && !ctx.what.sinRepetir && P.esAkribillador(ctx.w) && ctx.dados.some(ctx.exito),
  ia: ctx => ctx.dados.filter(ctx.exito).length >= 3,
  efecto: async ctx => {
    const n = ctx.dados.filter(ctx.exito).length, nuevos = Array.from({ length: n }, () => ctx.die());
    ctx.a.verdeUsada = true; ctx.what.sinRepetir = true;
    ctx.dados.push(...nuevos);
    contar(N().logVerdeDisparo(ctx.a.name, n, nuevos.join(', ')));
    await mostrarDado(ctx.a, { titulo: 'Amenaza verde', dados: nuevos, exito: ctx.exito, ok: nuevos.some(ctx.exito), texto: N().verdeDados(nuevos.filter(ctx.exito).length) });
  },
});
// Kanijo zuertudo: uno de sus dados pasa a valer lo mismo que otro de la secuencia y descarta sus fallos (ya no se repiten)
function mejorCambio(dados, otros, exito) {
  let i = -1;
  dados.forEach((v, k) => { if (!exito(v) && (i < 0 || v < dados[i])) i = k; });
  if (i < 0) return null;
  const v = Math.max(0, ...dados.filter((x, k) => k !== i && exito(x)), ...otros.filter(exito));
  return v ? { i, de: dados[i], a: v } : null;
}
const zuertudo = { ardid: A.zuertudo, coste: () => COSTE_PN };
registrarDisparador({ ...zuertudo, id: 'zuertudoAtaque', momento: 'dadosTirados', quien: ctx => ctx.a.team,
  condicion: ctx => esKanijo(ctx.a) && !ctx.what.sinRepetir && !!mejorCambio(ctx.dados, [], ctx.exito),
  ia: ctx => ctx.dados.filter(ctx.exito).length >= 1 && ctx.b.wounds <= 8,
  efecto: async ctx => { const c = mejorCambio(ctx.dados, [], ctx.exito); ctx.dados[c.i] = c.a; ctx.what.sinRepetir = true; contar(N().logZuertudo(ctx.a.name, c.de, c.a)); } });
registrarDisparador({ ...zuertudo, id: 'zuertudoDefensa', momento: 'dadosDefensa', quien: ctx => ctx.b.team,
  condicion: ctx => esKanijo(ctx.b) && ctx.r.dmg > 0 && !!mejorCambio(ctx.dados, ctx.otros, ctx.exito),
  ia: () => true,
  efecto: ctx => { const c = mejorCambio(ctx.dados, ctx.otros, ctx.exito); ctx.dados[c.i] = c.a; ctx.cambio = true; contar(N().logZuertudo(ctx.b.name, c.de, c.a)); } });
registrarDisparador({ ...zuertudo, id: 'zuertudoCombate', momento: 'trasAtaqueCombate', quien: ctx => ctx.angel ? ctx.angel.team : null,
  condicion: ctx => { if (!ctx.lados || !esKanijo(ctx.angel)) return false; const [, , roll, hit, w] = ctx.lados[ctx.k]; return !roll.sinRepetir && !!mejorCambio(roll.dice, ctx.lados[1 - ctx.k][2].dice, exitoDe(hit, w)); },
  ia: () => true,
  efecto: ctx => {
    const L = ctx.lados[ctx.k], [, op, roll, hit, w] = L, c = mejorCambio(roll.dice, ctx.lados[1 - ctx.k][2].dice, exitoDe(hit, w));
    roll.dice[c.i] = c.a; roll.sinRepetir = true; delete roll.porRepetir;
    L[4] = sinRepetir(w); ctx.reclasificar(ctx.k, roll, hit, L[4]);
    contar(N().logZuertudo(op.name, c.de, c.a));
  } });
const critDe = w => { const l = w.rules.find(r => r.startsWith('Lethal ')); return l ? parseInt(l.slice(7), 10) : 6; };
const exitoDe = (hit, w) => v => v !== 1 && (v >= critDe(w) || v >= hit);

/* =========================================== combate =========================================== */
// Apalizar: en este combate nadie puede bloquear
registrarDisparador({
  id: 'apalizar', ardid: A.apalizar, momento: 'combatir', coste: () => COSTE_PN,
  quien: ctx => ctx.a.team,
  condicion: ctx => !!ctx.est && esNoble(ctx.a) && ctx.a.alive && ctx.b.alive && ctx.est.pools[0].crit + ctx.est.pools[0].norm > 0,
  ia: ctx => { const total = p => p.crit * p.w.dmgC + p.norm * p.w.dmgN, [m, s] = ctx.est.pools; return m.norm + m.crit > 1 && total(s) < ctx.est.vida[0].wounds && (total(m) >= ctx.est.vida[1].wounds || total(m) > total(s) + 4) && s.crit + s.norm > 0; },
  efecto: ctx => { ctx.est.sinBloqueos = true; contar(N().logApalizar(ctx.a.name)); },
});
// Después de cada dado: Amenaza verde (otro dado seguido, sin gastar la ficha en ninguno de los dos) y Luchador taimado (cortar e irse)
registrarDisparador({
  id: 'verdeCombate', ardid: 'Amenaza verde', momento: 'trasDadoPN', gratis: true, callado: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => ctx.turno === 0 && clavePN(ctx.a) === 'kazike' && ctx.primero && !ctx.a.verdeUsada && !ctx.op.cabPega && !ctx.est.fin && ctx.est.pools[0].crit + ctx.est.pools[0].norm > 0,
  ia: ctx => ctx.est.pools[1].crit + ctx.est.pools[1].norm > 0,
  efecto: ctx => { ctx.a.verdeUsada = true; ctx.a.verdeDado = true; ctx.est.turno = 0; contar(N().logVerdeCombate(ctx.a.name)); },
});
registrarDisparador({
  id: 'taimado', ardid: 'Luchador taimado', momento: 'trasDadoPN', gratis: true, callado: true,
  quien: ctx => (ctx.turno === 0 ? ctx.a : ctx.b).team,
  condicion: ctx => ctx.op.tipo === 'golpe' && clavePN(ctx.turno === 0 ? ctx.a : ctx.b) === 'kuchilloz' && ctx.est.vida[ctx.turno].alive && !ctx.est.escapa,
  ia: ctx => ctx.est.vida[1 - ctx.turno].alive,
  efecto: ctx => { ctx.est.escapa = ctx.turno === 0 ? ctx.a : ctx.b; ctx.est.fin = true; for (const p of ctx.est.pools) { p.crit = 0; p.norm = 0; } h.registro(N().logTaimado(ctx.est.escapa.name), true); },
});
// panels.js lo llama tras resolver cada dado de un combate
export async function trasDadoPN(est, a, b, turno, op) {
  if (!esPN(a) && !esPN(b)) return;
  if (turno === 0 && a.verdeDado) delete a.verdeDado;                       // el segundo dado de Amenaza verde ya se resolvió
  const primero = turno === 0 && !a.verdeVisto;
  if (turno === 0) a.verdeVisto = true;
  await h.ventana('trasDadoPN', { est, a, b, turno, op, primero });
}
trasCombate.push(P.estrujar);
// Lo que queda apuntado tras un combate: texto para el registro
export function trasCombatePN(a, b, r) {
  let t = '';
  delete a.verdeDado; delete a.verdeVisto;
  for (const p of r.pasos || []) {
    const yo = p.quien ? b : a, rival = p.quien ? a : b;
    if (p.cabAguanta) { if (h.enLinea()) { gastarCabreado(rival); t += ' ' + N().logAguanta(rival.name, p.cabAguanta.v, p.cabAguanta.menos); } }
    if (p.cabPega && h.enLinea()) { gastarCabreado(yo); t += ' ' + N().logPega(yo.name, p.cabPega.mas); }
    if (p.tipo === 'estrujar') t += ' ' + N().logEstrujar(yo.name, rival.name, p.tiradas.map(x => N().tiradaEstrujar(x.mios.join('/'), x.suyo, x.d)).join('; '), p.dmg);
    if (clavePN(yo) === 'garra' && p.dmg > 0 && (p.tipo === 'golpe' || p.tipo === 'estrujar') && !(rival.garraDe || []).includes(yo.id)) rival.garraDe = [...(rival.garraDe || []), yo.id];
  }
  return t;
}
// Tránkaloz (Jefe Garra): los PA se gastan aunque no se mueva
vetosRetroceder.push(op => {
  const r = P.trankaloz(op, d6);
  if (!r) return false;
  if (r.ok) { h.snapshot(); op.ap = Math.max(0, op.ap - costeAccion(op, 'fallBack')); op.trankaAct = activacion(op); }
  contar(N().logTrankaloz(r.garra.name, op.name, r.dado, r.suma, r.ok));
  return r.ok;
});

/* =========================================== al terminar un ataque =========================================== */
const danados = a => ataque ? OPS.filter(o => esNoble(o) && enMesa(o) && o.team !== a.team && o.wounds < (ataque.heridas.get(o.id) ?? o.wounds) && o.order === 'engage' && opGap(o, a) <= P.ALCANCE.ganaz + 1e-9 && P.ve(o, a)) : [];
registrarDisparador({
  id: 'ganazBronka', ardid: A.ganaz, momento: 'finAtaquePN', coste: () => COSTE_PN,
  quien: ctx => 1 - ctx.a.team,
  condicion: ctx => ctx.a.alive && danados(ctx.a).length > 0,
  ia: () => true,
  efecto: async ctx => {
    const c = danados(ctx.a), n = c[0], v = d6(), d = Math.ceil(v / 2) + 1;
    danarAgente(ctx.a, d, d6);
    if (!ctx.a.alive) alIncapacitar(n, ctx.a);
    await mostrarDado(n, { titulo: A.ganaz, dados: [v], ok: true, texto: N().ganazDado(ctx.a.name, d) });
    contar(N().logGanaz(n.name, ctx.a.name, d - 1) + (ctx.a.alive ? '' : T.heridas.incapacitado));
    h.revisar();
  },
});
// ¡Allá vamoz!: tras Cargar y tumbar a alguien Combatiendo, otro Cargar con lo que le sobró del primero
const restoCarga = op => Math.max(0, Math.round((RULES.moves.charge.allow(op) - (op.movido || 0)) * 10) / 10);
registrarDisparador({
  id: 'allaVamoz', ardid: A.vamoz, momento: 'finAtaquePN', coste: () => COSTE_PN,
  quien: ctx => ctx.combate ? ctx.a.team : null,
  condicion: ctx => ctx.combate && !ctx.gratis && esNoble(ctx.a) && ctx.a.alive && ctx.a.ready && !ctx.a.reaccion && (ctx.a.used || []).includes('charge') && ctx.a.used.every(u => u === 'charge' || u === 'fight')
    && !ctx.a.gratisCargar && !!ataque && OPS.some(o => o.team !== ctx.a.team && !o.alive && ataque.vivos.has(o.id)) && !rivalesEn(ctx.a).length && restoCarga(ctx.a) >= 0.5,
  ia: ctx => h.iaVamoz ? h.iaVamoz(ctx.a, restoCarga(ctx.a)) : false,
  efecto: ctx => { ctx.a.gratisCargar = true; ctx.a.cargaResto = restoCarga(ctx.a); state.moveType = 'charge'; contar(N().logVamoz(ctx.a.name, ctx.a.cargaResto)); },
});
// ¡Déjame probar ezo! (Kanijo Piztolaz), una vez por punto de inflexión: el Noble repite la secuencia con el kombikobete (akribillador)
const piztolazDe = a => { const k = P.kanijoCerca(a, P.ALCANCE.probar); return k && clavePN(k) === 'piztolaz' ? k : OPS.find(o => clavePN(o) === 'piztolaz' && enMesa(o) && o.team === a.team && opGap(o, a) <= P.ALCANCE.probar + 1e-9 && P.ve(o, a)) || null; };
registrarDisparador({
  id: 'dejameProbar', ardid: '¡Déjame probar ezo!', momento: 'finAtaquePN', gratis: true, callado: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && !!ctx.shot && esNoble(ctx.a) && ctx.a.alive && !!ctx.b && ctx.b.alive && ctx.b.team !== ctx.a.team && !!ataque && (ctx.a.danoHecho || 0) <= ataque.dano && !porTP('probarPN', ctx.a.team) && !!piztolazDe(ctx.a),
  ia: () => true,
  efecto: async ctx => {
    const k = piztolazDe(ctx.a), s = ctx.shot;
    anotarTP('probarPN', ctx.a.team);
    contar(N().logProbar(k.name, ctx.a.name));
    ctx.a.mekPausa = true;                          // el Ezpezial del Mekániko no vale al repetir
    try { await h.secuencias(ctx.a, { w: ARMA.prestada, at: ctx.b.id, sinPrincipal: true }, [{ id: ctx.b.id, acc: s.acc, obsc: s.obsc, cover: s.cover, ...(s.alto ? { alto: true } : {}) }], false, '¡Déjame probar ezo!'); }
    finally { delete ctx.a.mekPausa; }
  },
});
// Termina una acción de Disparar o de Combatir. shot: { acc, obsc, cover, alto } del disparo principal; w: con qué arma
export async function finAtaquePN(a, b, { combate = false, gratis = false, shot = null, w = null, escapa = null } = {}) {
  if (!juegan() || !ataque) return;
  ataque.soltar();
  if (!h.enLinea()) {
    if (escapa && escapa.alive) await escapar(escapa);
    const ctx = { a, b, combate, gratis, shot };
    if (candidatos(tray, 'finAtaquePN', ctx).length) { await h.asentado(); await h.ventana('finAtaquePN', ctx); }     // con la escena del ataque ya cerrada: la tapaba
  }
  if (!combate && a.alive) {
    if (conMek(a) && a.mek > 0) {                   // Ezpezial del Mekániko
      const d = a.mek, antes = a.wounds;
      danarAgente(a, d, d6);
      contar(N().logMekFallos(a.name, d, antes - a.wounds) + (a.alive ? '' : T.heridas.incapacitado));
    }
    if (a.alive && clavePN(a) === 'piztolaz' && String(w).startsWith('pn.kanijo')) {        // ¡Eh, ezo ez mío!
      const n = P.nobleCerca(a, P.ALCANCE.mio);
      if (n) { const x = d3(), y = d3(); danarAgente(a, x + y, d6); contar(N().logMio(n.name, a.name, x, y) + (a.alive ? '' : T.heridas.incapacitado)); }
    }
    if (!a.alive) h.revisar();
  }
  delete a.mek;
  ataque = null; P.nuevaAccionPN();
  h.redibujar();
}
// Luchador taimado: Correr o Retroceder libre de 3″ como mucho, también entre enemigos
async function escapar(op) {
  const max = 3;
  if (esDeLaIA(op.team)) { if (h.iaEscapa) h.iaEscapa(op, max); await h.asentado(); return; }
  if (!ganchos.recolocar || !h.controla(op)) return;
  await h.asentado();
  const jugaba = control.jugando;
  control.jugando = false;
  await new Promise(fin => ganchos.recolocar({ op, max, lejos: null, atraviesa: true, alTerminar: fin, texto: N().taimadoPista(op.name, max), log: (n, d) => N().logTaimadoMueve(n, d) }));
  control.jugando = jugaba;
}

/* =========================================== más de un blanco: Salva* y Rociar* =========================================== */
export const variosBlancos = w => !!w && w.rules.some(r => r === 'Salvo*' || r === 'Spray*');
// A quién más, además del blanco elegido: Salva, a otro como mucho; Rociar, a los que quieras y en el orden que quieras. null: no dispara
export async function blancosDePN(a, b, w) {
  const max = w.rules.includes('Salvo*') ? 1 : 99, nombre = w.rules.includes('Salvo*') ? N().salva : N().rociar;
  let libres = shotsFrom({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a }).filter(s => s.target.id !== b.id && (SHOT_KINDS[s.kind].valid || buscadoraAplica(w, s)) && blancoValidoCon(w, s)).sort((x, y) => x.range - y.range);
  const out = [], pon = s => { out.push(s); libres = libres.filter(x => x !== s); };
  if (esDeLaIA(a.team)) { [...libres].sort((x, y) => x.target.wounds - y.target.wounds).slice(0, max).forEach(pon); }
  else while (libres.length && out.length < max) {
    const e = await elegirOpcion({ titulo: nombre, quien: a.name, texto: N().otroBlanco([b, ...out.map(s => s.target)].map(o => o.name).join(', ')), porDefecto: 'fin',
      opciones: [...(max > 1 && libres.length > 1 ? [{ id: 'todos', etiqueta: N().aTodos(libres.length) }] : []), ...libres.map(s => ({ id: s.target.id, etiqueta: `${s.target.id} ${s.target.name}`, detalle: `${s.target.wounds}/${s.target.maxW} H · ${T.disparo.tipo[s.kind]}` })),
        { id: 'fin', etiqueta: out.length ? N().yaEsta : N().soloEse(b.name) }] });
    if (e === 'todos') { [...libres].forEach(pon); break; }
    const s = libres.find(x => x.target.id === e);
    if (!s) break;
    pon(s);
  }
  return out.map(s => ({ id: s.target.id, acc: Math.min(s.accurate || 0, w.atk), obsc: !!s.obscured, cover: !!s.save, alto: !!s.vantage }));
}

/* =========================================== Kortar y Machakar =========================================== */
const pagarCombate = (op, gratis) => { if (!gratis) { op.ap -= 1; op.used.push('fight'); } };
// ids: a quién le toca, para que en línea el otro navegador saque los mismos dados
function golpear(op, que, lista, gratis, alAcabar) {
  P.nuevaAccionPN();
  const what = { k: 'noblez', que, by: op.id, ids: lista.map(o => o.id), tp: tray.tp, n: op.activaciones || 0 };
  return h.rollFor(what, (die, done, n) => {
    pagarCombate(op, gratis);
    const res = lista.map(o => {
      const x = Math.ceil(die() / 2), y = que === 'kortar' ? Math.ceil(die() / 2) : 0, antes = o.wounds;
      danarAgente(o, x + y, die);
      if (o.team !== op.team) { op.danoHecho = (op.danoHecho || 0) + antes - o.wounds; if (!o.alive) alIncapacitar(op, o); }
      return { op: o, dados: y ? [x, y] : [x], dano: antes - o.wounds };
    });
    contar(alAcabar(res) + h.fairNote(n));
    h.rolled(n, done);
    P.nuevaAccionPN();
  });
}
const resumen = res => res.map(r => N().sufre(r.op.name, r.dados.join(' + '), r.dano) + (r.op.alive ? '' : T.heridas.incapacitado)).join(' ');
export async function kortar(op, { gratis = false, solo = false } = {}) {
  const lista = P.alcanzaKortar(op);
  if (!lista.length) return false;
  if (!solo && !esDeLaIA(op.team)) {                // enseña el área y a quién alcanza antes de gastar nada
    state.areaPN = { x: op.x, y: op.y, r: opR(op) + P.ALCANCE.kortar, ids: lista.map(o => o.id), de: op.team };
    h.redibujar();
    const amigos = lista.filter(o => o.team === op.team);
    const e = await elegirOpcion({ titulo: T.unicas.kortar.nombre, quien: op.name, texto: N().kortarA(lista.map(o => o.name).join(', '), amigos.map(o => o.name).join(', ')), porDefecto: 'no',
      opciones: [{ id: 'si', etiqueta: N().kortarSi(lista.length) }, { id: 'no', etiqueta: T.colocar.volver }] });
    state.areaPN = null; h.redibujar();
    if (e !== 'si' || !op.alive) return false;
  }
  h.snapshot();
  const why = golpear(op, 'kortar', lista, gratis, res => N().logKortar(op.name) + ' ' + resumen(res));
  if (why) { h.hint(why); return false; }
  h.redibujar();
  return true;
}
export async function machakar(op, { gratis = false, a = null } = {}) {
  const c = rivalesEn(op);
  let e = a || c[0];
  if (!e) return false;
  if (!a && c.length > 1 && !esDeLaIA(op.team)) {
    const id = await elegirOpcion({ titulo: T.unicas.machakar.nombre, quien: op.name, texto: T.unicas.machakar.desc, porDefecto: null, opciones: [...c.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })), { id: 'no', etiqueta: T.colocar.volver }] });
    e = c.find(o => o.id === id);
    if (!e) return false;
  }
  h.snapshot();
  const why = golpear(op, 'machakar', [e], gratis, res => {
    let t = N().logMachakar(op.name) + ' ' + resumen(res);
    if (e.alive) t += ' ' + N().machakado(e.name, P.machacarA(op, e));
    return t;
  });
  if (why) { h.hint(why); return false; }
  if (state.sel === op && !esDeLaIA(op.team)) state.moveType = 'reposition';       // el machakado ya no le estorba
  h.redibujar();
  return true;
}
export async function usarUnicaPN(op, id) {
  if (id === 'kortar') return kortar(op);
  if (id === 'machakar') return machakar(op);
}

/* =========================================== ¡Boom! =========================================== */
// El Jefe Kema (su bidón) y el Kanijo Bombaz (si no gastó la bolsa) al quedar incapacitados: 1D6 o 2D6 y, con algún 4+, estalla
export const debeBoom = () => OPS.find(P.debeBoom) || null;
export async function boomPN(op) {
  const arma = P.armaBoom(op);
  op.bumHecho = true;
  await EN_CURSO();                                 // primero acaba el ataque que lo tumbó
  const lista = h.secundarios(op, op, WPN[arma], { save: false }), ids = lista.map(x => OPS.find(o => o.id === x.id));
  if (!lista.length) { h.registro(N().boomNadie(op.name), true); return; }
  const amigos = ids.filter(o => o.team === op.team), rivales = ids.length - amigos.length;
  let n = rivales >= amigos.length ? 2 : 1;
  if (!esDeLaIA(op.team) && h.controla(op)) {
    state.areaPN = { x: op.x, y: op.y, r: opR(op) + 2, ids: ids.map(o => o.id), de: op.team };
    h.redibujar(); await h.asentado();
    n = await elegirOpcion({ titulo: N().boom, quien: op.name, texto: N().boomTexto(WPN[arma].name, ids.map(o => o.name).join(', '), amigos.length), porDefecto: n,
      opciones: [{ id: 2, etiqueta: N().boomDados(2), detalle: N().boomProb(2) }, { id: 1, etiqueta: N().boomDados(1), detalle: N().boomProb(1) }] });
  }
  const dados = Array.from({ length: n }, d6), ok = P.saleBoom(dados);
  if (!esDeLaIA(op.team)) await ensenarDado({ titulo: N().boom, quien: op.name, dados, exito: v => v >= 4, ok, texto: ok ? N().boomSi : N().boomNo });
  contar(N().logBoom(op.name, dados.join(', '), ok));
  if (ok) {
    if (arma === ARMA.bolsa) op.usos = { ...(op.usos || {}), [arma]: 1 };
    P.nuevaAccionPN();
    await h.secuencias(op, { w: arma, at: op.id, sinPrincipal: true }, lista, true, N().boom);
    P.nuevaAccionPN();
  }
  state.areaPN = null;
}

/* =========================================== fase de estrategia =========================================== */
const kazikeDe = s => OPS.find(o => o.team === s && enMesa(o) && clavePN(o) === 'kazike') || null;
export const tieneBazta = s => !!tray && !!kazikeDe(s);
export const baztaUsado = s => porTP('baztaTP', s);
export const candidatosBazta = s => { const k = kazikeDe(s); return !k ? [] : OPS.filter(o => esNoble(o) && enMesa(o) && o.team === s && !o.cabreado && opGap(k, o) <= alcanceUnica(k, 'baztaKateto') + 1e-9 && P.ve(k, o)); };
// ¡Bazta d'azer el kateto!: un Noble a la vista del Kazike y a 6″ gana una ficha de Cabreado
export async function bazta(s, elegido = null) {
  const c = candidatosBazta(s), k = kazikeDe(s);
  if (!c.length || baztaUsado(s)) return false;
  let o = elegido;
  if (!o) {
    const id = await elegirOpcion({ titulo: N().bazta, quien: k.name, texto: N().baztaElige, porDefecto: null,
      opciones: [...c.map(x => ({ id: x.id, etiqueta: `${x.id} ${x.name}`, detalle: `${x.wounds}/${x.maxW} H` })), { id: 'no', etiqueta: T.colocar.volver }] });
    o = c.find(x => x.id === id);
  }
  if (!o) return false;
  h.snapshot(); P.nuevaAccionPN();
  if (!cabrear(o)) return false;
  P.nuevaAccionPN(); anotarTP('baztaTP', s);
  contar(N().logBazta(k.name, o.name), false);
  return true;
}
// ¡Al lío, chikoz!: lo que cada Noble trabado podría hacer ya -> [{ op, que, b, etiqueta }]
export function opcionesLio(s) {
  return OPS.filter(o => esNoble(o) && enMesa(o) && o.team === s && o.order === 'engage').flatMap(o => [
    ...rivalesEn(o).map(b => ({ op: o, que: 'fight', b, etiqueta: N().lioCombatir(o.name, b.name), detalle: `${b.wounds}/${b.maxW} H` })),
    ...(clavePN(o) === 'korta' && P.alcanzaKortar(o).length ? [{ op: o, que: 'kortar', etiqueta: N().lioKortar(o.name, P.alcanzaKortar(o).length) }] : []),
    ...(clavePN(o) === 'machaka' ? rivalesEn(o).map(b => ({ op: o, que: 'machakar', b, etiqueta: N().lioMachakar(o.name, b.name) })) : []),
  ]);
}
export async function alLio(s, elegido = null) {
  const l = opcionesLio(s);
  let e = elegido;
  if (!e) {
    const i = await elegirOpcion({ titulo: A.lio, quien: TEAMNAME[s], texto: N().lioElige, porDefecto: 'no', opciones: [...l.map((x, k) => ({ id: k, etiqueta: x.etiqueta, detalle: x.detalle })), { id: 'no', etiqueta: T.colocar.volver }] });
    e = l[i];
  }
  if (!e) return false;
  let hecho = true;
  if (e.que === 'fight') await h.luchar({ by: e.op.id, at: e.b.id, gratis: true });
  else hecho = e.que === 'kortar' ? await kortar(e.op, { gratis: true }) : await machakar(e.op, { gratis: true, a: e.b });
  await h.asentado();
  if (hecho) anotarTP('lioPN', s);
  return hecho;
}
export const lioHecho = s => porTP('lioPN', s);       // ya se pegó: ese PM no se puede devolver
// La pantalla de ardides de tiroteo (inicio.js): estos salen en su ventana; aquí solo dicen cuándo
export const motivoArdidPN = (lado, nombre) => P.juegaPN(lado) && OPS.some(o => o.team === lado && esPN(o)) && N().cuando[nombre] ? N().cuando[nombre] : null;

/* =========================================== al terminar una activación y al empezar la partida =========================================== */
export function finActivacionPN(op) {
  if (!tray) return;
  P.nuevaAccionPN();
  if (P.finMachakado(op)) h.registro(N().finMachakado(op.name));
  delete op.trankaAct; delete op.cargaResto;
  if (op.pikado && !op.reaccion) { delete op.pikado; op.apl += 1; h.registro(N().finPikado(op.name)); }
}
export function prepararPN() {
  P.repartirEquipoPN(OPS);
  for (const k of ['mekPN', 'probarPN', 'baztaTP', 'lioPN']) tray[k] = [null, null];
  tray.pikonPN = [false, false]; tray.accPN = 1;
  ataque = null; state.areaPN = null;
}

/* =========================================== lo que se ve =========================================== */
const MARCA = {
  cabreado: ['#b3261e', '#ffe08a', 'M12 2l2.2 5.4L20 5l-2.4 5.8L23 13l-5.4 2.2L20 21l-6-2.4L12 23l-2-4.4L4 21l2.4-5.8L1 13l5.4-2.2L4 5l5.8 2.4z', '!'],
  machakado: ['#3a3f46', '#ffd15c', 'M14.5 2l7.5 7.5-4 4-2-2-9.5 9.5-3.5-3.5L12.5 8l-2-2z', 'M'],
  pikado: ['#3f5a1c', '#e9f5c8', 'M4 12c0-4 4-7 8-7s8 3 8 7l-3-1-1 3-2-3-2 3-2-3-2 3-1-3z', 'g'],
};
const estados = op => [op.cabreado ? { id: 'cabreado', titulo: N().cabreado, texto: N().cabreadoTexto } : null, op.machakado ? { id: 'machakado', titulo: N().tagMachakado, texto: N().machakadoTexto } : null,
  op.pikado ? { id: 'pikado', titulo: N().tagPikado, texto: N().pikadoTexto } : null].filter(Boolean);
export const marcasPN = op => estados(op).map(e => ({ lado: 'der', fill: MARCA[e.id][0], color: MARCA[e.id][1], d: MARCA[e.id][2], texto: '', glifo: MARCA[e.id][3], titulo: e.titulo }));
export const iconosPN = op => estados(op).map(e => ({ k: 'pn:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" d="${MARCA[e.id][2]}"/></svg>`, cls: 'enuso', titulo: e.titulo, texto: e.texto }));
export const etiquetasPN = op => estados(op).map(e => ` <span class="tag${e.id === 'cabreado' ? '' : ' warn'}">${e.titulo}</span>`).join('') + (clavePN(op) === 'kazike' && !op.verdeUsada ? ` <span class="tag">${N().verdeLista}</span>` : '');

/**
 * Los Caballeros del Delirio en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y acciones únicas. Las reglas puras (Decreto, armas,
 * curas, Reliquia, Manto, Estandarte) están en src/game/delirio.js; lo que se coloca y se ve en el mapa, en src/ui/delirio-mapa.js; la computadora, en
 * src/ui/delirio-ia.js. Textos en src/i18n/es.js (T.delirio, T.ardidDesc, T.equipo, T.unicas).
 *
 * Gambito: El Decreto del Rey (gratis, cada punto de inflexión). Ardides de estrategia: Marcha del Festín mueve a los suyos y Ecos de la Corte pide un
 *   agente; los otros dos actúan solos.
 * De tiroteo: Desprecio por el Dolor y Banquete Oportuno, en su ventana; Grito de Locura y Carga Imparable, como botones en la barra.
 * Equipo: el Cáliz, al activarse; el Ungüento, antes de combatir; la Reliquia y el Manto, solos.
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos.
 *
 * SUPUESTOS:
 *  - Desprecio por el Dolor: contra un disparo repite un dado de defensa; al Combatir, donde no hay dados de defensa, uno de sus dados de ataque. Si está
 *    lesionado puede, en su lugar, pasar un fallo a éxito normal.
 *  - Regeneración, Sangre de Reyes: se recuperan al empezar de verdad la activación (con su primera acción, y antes de tirar si es un Combatir).
 *  - Carga Imparable: el Combatir gratis cierra la activación. Se puede usar mientras dure la activación en la que Cargó.
 *  - Descenso Real: si al Cargar quedan varios enemigos pegados, el daño es para uno, a elegir. No cuenta como Combatir (no da de comer).
 *  - Banquete Oportuno se ofrece solo si está herido y el rival puede caer en ese combate.
 */
import { OPS } from '../engine/world.js';
import { TEAMNAME, WPN } from '../config.js';
import { critDesde, d6, isInjured, sinRepetirDefensa, sinRepetirTodo } from '../engine/dice.js';
import { aturdir, danarAgente } from '../engine/efectos.js';
import { opGap } from '../engine/geometry.js';
import { alMover, empezo } from '../game/acciones.js';
import { MOMENTOS, activar, registrarDisparador } from '../game/disparadores.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { filtrosUnica, objetivosUnica, paUnica, vetoUnica } from '../game/unicas.js';
import * as D from '../game/delirio.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { alIncapacitar } from './nemesis.js';
import { ganchos } from './saurios-plan.js';
import { sonar } from './sonido.js';
import { celebrarRelanzo, elegirDado, elegirOpcion } from './tirada.js';

const A = D.ARDID_DE, N = () => T.delirio;
const { esDE, claveDE, enMesa, act } = D;
export const COSTE_DE = 1;

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, asentado: async () => {}, luchar: async () => {}, nombreObjetivo: id => id,
  rollFor: () => null, rolled: () => {}, fairNote: () => '' };
export function conectarDE(t, ayudas) { tray = t; Object.assign(h, ayudas); D.conectarReglasDE(t); }
export const trayDE = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreDE = (s, n) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= COSTE_DE;
const volver = () => ({ id: 'no', etiqueta: T.vespid.volver });
const vida = o => `${o.wounds}/${o.maxW} H`;
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: vida(o) });
const pagarPM = (s, n) => { if (!activar(tray, s, n, false, COSTE_DE)) return false; h.registro(T.ventanaArdid.log(TEAMNAME[s], n, COSTE_DE), true); sonar('ardid'); return true; };

/* =========================================== curas =========================================== */
const nombreCura = op => claveDE(op) === 'archirregente' ? N().sangre : N().regeneracion;
// Al empezar su activación (panels.js lo llama antes de tirar en un Combatir; vigilarDE, tras su primera acción)
export function regenerarDE(op) {
  const n = D.regenerar(op);
  if (!n) return;
  contar(N().logCura(nombreCura(op), op.name, n, vida(op)), false); sonar('ardid');
}
registrarDisparador({
  id: 'calizDE', ardid: 'Cáliz del Banquete', momento: 'inicioActivacion', gratis: true, callado: true,
  quien: ctx => ctx.op ? ctx.op.team : null,
  condicion: ctx => { const o = ctx.op; return esDE(o) && enMesa(o) && !o.reaccion && D.equipoDE(o.team, 'calizDE') && !D.usadoPI('calizDE', o.team) && o.maxW - o.wounds > (D.tocaRegenerar(o) ? D.CURA.regenera : 0); },
  ia: ctx => ctx.op.maxW - ctx.op.wounds >= 4 || ctx.op.wounds <= 6,
  efecto: ctx => { D.delBando('calizDE', ctx.op.team, tray.tp); const n = D.curar(ctx.op, D.CURA.caliz); contar(N().logCura('Cáliz del Banquete', ctx.op.name, n, vida(ctx.op)), false); sonar('ardid'); h.redibujar(); },
});
// Frenesí Alimenticio (Golpe de Gracia, el Carnicero) y Banquete Oportuno, al terminar un combate. Texto para el registro
export function trasCombateDE(a, b) {
  let t = '';
  for (const r of D.comer(a, b)) t += ' ' + N().logCura(r.banquete ? A.banquete : claveDE(r.op) === 'carnicero' ? N().golpeGracia : N().frenesi, r.op.name, r.n, `${r.queda}/${r.op.maxW} H`);
  delete a.unguentoDE; delete b.unguentoDE;
  return t;
}

/* =========================================== al Cargar =========================================== */
alMover.push((op, tipos) => {
  if (!tray || !esDE(op) || !tipos.includes('charge')) return;
  op.cargoDE = act(op);
  const c = D.enemigosEn(op), d = D.decretoDe(op.team);
  if (d && d.op && c.some(e => e.id === d.op.id)) { op.bestiaDE = tray.tp; contar(N().logBestia(op.name, d.op.name), false); }
  if (claveDE(op) === 'guardian' && op.descensoDE !== tray.tp && c.length) {
    op.descensoDE = tray.tp;
    descenso(op, c).catch(e => console.error('Caballeros del Delirio:', e));
  } else if (c.length) h.redibujar();      // la barra ya se pintó sin Carga Imparable
});
async function descenso(op, c) {
  let e = [...c].sort((x, y) => x.wounds - y.wounds)[0];
  if (c.length > 1 && !esDeLaIA(op.team) && !h.enLinea()) {
    const k = await elegirOpcion({ titulo: N().descenso, quien: op.name, texto: N().descensoTexto, porDefecto: e.id, opciones: c.map(etiqueta) });
    e = c.find(o => o.id === k) || e;
  }
  h.rollFor({ k: 'descensoDE', by: op.id, at: e.id, tp: tray.tp }, (die, done, n) => {      // con el dado compartido: en línea hiere a un agente del otro
    danarAgente(e, D.DANO_DESCENSO, die);
    if (!e.alive) alIncapacitar(op, e);
    contar(N().logDescenso(op.name, e.name, D.DANO_DESCENSO) + (e.alive ? '' : T.heridas.incapacitado) + h.fairNote(n)); sonar('golpe');
    h.rolled(n, done);
  });
}

/* =========================================== antes de Combatir =========================================== */
registrarDisparador({
  id: 'unguentoDE', ardid: 'Ungüento de Sangre Real', momento: 'elegirBlanco', gratis: true, callado: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !!ctx.combate && esDE(ctx.a) && D.equipoDE(ctx.a.team, 'unguentoDE') && !D.usadoPI('unguentoDE', ctx.a.team) && !(ctx.a.weapons || []).some(k => WPN[k].type === 'M' && WPN[k].rules.includes('Lethal 5+')),
  ia: () => true,
  efecto: ctx => { D.delBando('unguentoDE', ctx.a.team, tray.tp); ctx.a.unguentoDE = true; contar(N().logUnguento(ctx.a.name), false); },
});
const puedeCaer = (a, b) => (a.weapons || []).some(k => WPN[k].type === 'M' && (WPN[k].atk + (isInjured(a) ? 1 : 0)) * WPN[k].dmgN >= b.wounds);
registrarDisparador({
  id: 'banqueteDE', ardid: A.banquete, momento: 'elegirBlanco',
  quien: ctx => ctx.a.team,
  condicion: ctx => !!ctx.combate && esDE(ctx.a) && ctx.a.wounds < ctx.a.maxW && ctx.a.team !== ctx.b.team && puedeCaer(ctx.a, ctx.b),
  ia: ctx => ctx.b.wounds <= 6 && ctx.a.maxW - ctx.a.wounds >= (claveDE(ctx.a) === 'carnicero' ? 6 : 4),
  efecto: ctx => { ctx.a.banqueteDE = true; },
});

/* =========================================== Desprecio por el Dolor =========================================== */
MOMENTOS.push('dadosTirados', 'dadosDefensa');
// Qué dado y qué hace con él: { i, pasa } (pasa: a éxito normal, sin tirar) o null
async function queDado(op, dados, exito, critico, texto) {
  const fallos = dados.map((v, i) => i).filter(i => !exito(dados[i])), peor = [...fallos].sort((x, y) => dados[x] - dados[y])[0];
  if (peor === undefined) return null;
  const lesionado = isInjured(op);
  if (esDeLaIA(op.team)) return { i: peor, pasa: lesionado };
  let pasa = false;
  if (lesionado) {
    const k = await elegirOpcion({ titulo: A.dolor, quien: op.name, texto: N().dolorElige, porDefecto: 'pasa', opciones: [{ id: 'pasa', etiqueta: N().dolorPasa, detalle: N().dolorPasaDet }, { id: 'repite', etiqueta: N().dolorRepite, detalle: N().dolorRepiteDet }] });
    pasa = k !== 'repite';
    if (pasa) return { i: peor, pasa };
  }
  const i = fallos.length === 1 ? peor : await elegirDado({ titulo: A.dolor, quien: op.name, comando: D.COMANDO, texto, dados, exito: dados.map(exito), critico: dados.map(critico), puede: dados.map(v => !exito(v)), no: T.relanzo.no });
  return { i: Number.isInteger(i) ? i : peor, pasa };
}
async function aplicarDolor(op, dados, q, exito, critico, normal) {
  const antes = [...dados];
  dados[q.i] = q.pasa ? normal : d6();
  contar(q.pasa ? N().logDolorPasa(op.name, antes[q.i]) : N().logDolor(op.name, antes[q.i], dados[q.i]));
  if (!esDeLaIA(op.team) && !q.pasa) await celebrarRelanzo({ titulo: A.dolor, quien: op.name, antes, dados, cuales: [q.i], exito, critico });
}
registrarDisparador({
  id: 'dolorDisparo', ardid: A.dolor, momento: 'dadosDefensa', callado: true, quien: ctx => ctx.b.team,
  condicion: ctx => esDE(ctx.b) && ctx.a.team !== ctx.b.team && ctx.r.dmg > 0 && ctx.dados.some(v => !ctx.exito(v)) && (isInjured(ctx.b) || !sinRepetirDefensa.some(f => f(ctx.b))),
  ia: ctx => ctx.r.dmg >= 4 || ctx.r.dmg >= ctx.b.wounds,
  efecto: async ctx => {
    const { dados, exito, b } = ctx, critico = v => ctx.r.salva ? ctx.r.salva.critico(v) : v === 6, q = await queDado(b, dados, exito, critico, N().dolorTexto);
    if (!q) return;
    await aplicarDolor(b, dados, q, exito, critico, [5, 4, 3, 2, 1].filter(v => exito(v) && !critico(v)).pop() || 5);
    ctx.relanzado = q.i;
  },
});
const exitoDe = (hit, w) => v => v !== 1 && (v >= critDesde(w.rules) || v >= hit);
registrarDisparador({
  id: 'dolorCombate', ardid: A.dolor, momento: 'trasAtaqueCombate', callado: true, quien: ctx => ctx.angel ? ctx.angel.team : null,
  condicion: ctx => {
    if (ctx.k !== 1 || !ctx.lados || !esDE(ctx.angel) || ctx.a.team === ctx.b.team) return false;      // solo cuando es el enemigo quien combate
    const [, op, roll, hit, w] = ctx.lados[1];
    return !roll.sinRepetir && roll.dice.some(v => !exitoDe(hit, w)(v)) && (isInjured(op) || !sinRepetirTodo.some(f => f(op, ctx.a)));
  },
  ia: ctx => { const [, op, roll, hit, w] = ctx.lados[1]; return isInjured(op) || roll.dice.filter(v => !exitoDe(hit, w)(v)).length >= 2; },
  efecto: async ctx => {
    const [, op, roll, hit, w] = ctx.lados[1], exito = exitoDe(hit, w), critico = v => v !== 1 && v >= critDesde(w.rules), q = await queDado(op, roll.dice, exito, critico, N().dolorTextoCombate);
    if (!q) return;
    await aplicarDolor(op, roll.dice, q, exito, critico, [6, 5, 4, 3, 2].filter(v => exito(v) && !critico(v)).pop() || critDesde(w.rules));
    ctx.fijos[1] = new Set([...(ctx.fijos[1] || []), q.i]);
    ctx.reclasificar(1, roll, hit, w);
  },
});

/* =========================================== acciones únicas =========================================== */
filtrosUnica.frenesiRealDE = (op, t) => !D.conFrenesi(t);
filtrosUnica.cantoGuerraDE = (op, t) => !t.aturdido && t.apl > 1;
export const objetivosDE = (op, id) => objetivosUnica(op, id, OPS, D.ve);
vetoUnica.push((op, id) => id === 'frenesiRealDE' && !objetivosDE(op, id).length ? 'frenesiNadie' : id === 'cantoGuerraDE' && !objetivosDE(op, id).length ? 'cantoNadie' : null);
// t: el objetivo ya elegido (la computadora)
export async function usarUnicaDE(op, id, t = null) {
  const c = objetivosDE(op, id), U = T.unicas[id];
  if (!t) {
    const k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(o => ({ ...etiqueta(o), detalle: id === 'cantoGuerraDE' ? `${vida(o)} · ${T.ficha.stat.lpa} ${o.apl}` : vida(o) })), volver()] });
    t = c.find(o => o.id === k);
  }
  if (!t) return false;
  h.snapshot(); op.ap -= paUnica(op, id); op.used.push('unica:' + id);
  if (id === 'frenesiRealDE') { t.frenesiRealDE = tray.tp; contar(N().logFrenesiReal(op.name, t.name), false); }
  else contar(aturdir(t, ['Stun'], 1) ? N().logCanto(op.name, t.name) : N().logCantoNada(t.name));
  sonar('ardid'); h.redibujar();
  return true;
}

/* =========================================== Grito de Locura y Carga Imparable (botones) =========================================== */
const armasGrito = op => (op.weapons || []).filter(k => WPN[k] && !WPN[k].granada && !WPN[k].rules.includes('Stun'));
export const puedeGrito = op => esDE(op) && enMesa(op) && D.enSuActivacion(op) && !empezo(op) && !op.gritoDE && ardidLibreDE(op.team, A.grito) && armasGrito(op).length > 0;
export async function usarGrito(op, arma = null) {
  const l = armasGrito(op);
  let w = arma || l[0];
  if (!arma && l.length > 1) {
    const k = await elegirOpcion({ titulo: A.grito, quien: op.name, texto: N().gritoElige, porDefecto: 'no', opciones: [...l.map(x => ({ id: x, etiqueta: WPN[x].name })), volver()] });
    if (!l.includes(k)) return false;
    w = k;
  }
  if (!puedeGrito(op)) return false;
  h.snapshot();
  if (!pagarPM(op.team, A.grito)) return false;
  op.gritoDE = { act: act(op), w };
  contar(N().logGrito(op.name, WPN[w].name), false); h.redibujar();
  return true;
}
export const ofreceImparable = op => D.puedeImparable(op) && ardidLibreDE(op.team, A.imparable) && !h.enLinea();
export async function usarImparable(op, blanco = null) {
  const c = D.enemigosEn(op);
  let e = blanco || c[0];
  if (!blanco && c.length > 1) {
    const k = await elegirOpcion({ titulo: A.imparable, quien: op.name, texto: N().imparableElige, porDefecto: 'no', opciones: [...c.map(etiqueta), volver()] });
    e = c.find(o => o.id === k);
  }
  if (!e || !ofreceImparable(op)) return false;
  h.snapshot();
  if (!pagarPM(op.team, A.imparable)) return false;
  op.imparableDE = act(op); op.ap = 0;                                       // es lo último que hace
  contar(N().logImparable(op.name, e.name), false); h.redibujar();
  await h.luchar({ by: op.id, at: e.id, gratis: true });
  await h.asentado();
  if (op.alive && !esDeLaIA(op.team)) state.sel = op;
  h.redibujar();
  return true;
}

/* =========================================== fase de estrategia =========================================== */
// El Decreto: lo coloca src/ui/delirio-mapa.js (Colocar / Volver). id: 'obj:…' o el de un enemigo. El Trono deja su marcador en la mesa (se ve en 2D
// y en 3D); la Bestia, una marca sobre su ficha
export function fijarDecreto(s, id) {
  D.delBando('decretoDE', s, id ? { tp: tray.tp, id } : null);
  const quedan = (tray.marcadores || []).filter(m => !(m.tipo === 'tronoDE' && m.equipo === s)), d = D.decretoDe(s);
  const m = d && d.obj ? nuevoMarcador('tronoDE', d.obj.x, d.obj.y, { equipo: s, z: d.obj.z || 0 }, quedan) : null;
  tray.marcadores = m ? [...quedan, m] : quedan;
  if (d) { contar(N().logDecreto(TEAMNAME[s], nombreDecreto(d)), false); sonar('ardid'); }
  h.redibujar();
}
export const nombreDecreto = d => d.obj ? N().trono(h.nombreObjetivo(d.obj.id)) : N().bestia(d.op.name);
// Ecos de la Corte: a quién
export const pideEco = (s, n) => D.juegaDE(s) && n === A.ecos;
export const ecoElegido = s => { const o = D.ecoDe(s); return o ? o.name : null; };
export function fijarEco(s, op) { D.delBando('ecosDE', s, op ? { tp: tray.tp, id: op.id } : null); if (op) contar(N().logEcos(op.name), false); h.redibujar(); }
export async function elegirEco(s) {
  const c = D.suyos(s), d = D.decretoDe(s);
  const k = await elegirOpcion({ titulo: A.ecos, quien: TEAMNAME[s], texto: d ? N().ecosElige : N().ecosSinDecreto, porDefecto: 'no',
    opciones: [...c.map(o => { const n = c.filter(x => x !== o && opGap(o, x) <= D.ALCANCE.ecos + 1e-9).length; return { ...etiqueta(o), detalle: N().ecosCerca(n) }; }), volver()] });
  const o = c.find(x => x.id === k);
  if (!o) return false;
  fijarEco(s, o);
  return true;
}
// Por qué no se puede comprar ahora un ardid de estrategia (la carta lo dice), o null
export const motivoEstrategiaDE = (s, n) => !D.juegaDE(s) ? null : n === A.ecos && tray.tp <= 1 ? N().ecosPrimero : n === A.marcha && !D.suyos(s).some(D.puedeMarchar) ? N().marchaNadie : null;
// Marcha del Festín: hasta tres, uno tras otro, en el mapa. Devuelve cuántos corrieron
export async function marcha(s) {
  const hechos = [];
  if (!ganchos.recolocar) return 0;
  while (hechos.length < D.MAX_MARCHA) {
    const c = D.suyos(s).filter(o => !hechos.includes(o) && D.puedeMarchar(o));
    if (!c.length) break;
    const k = await elegirOpcion({ titulo: A.marcha, quien: TEAMNAME[s], texto: N().marchaElige(D.MAX_MARCHA - hechos.length), porDefecto: 'no',
      opciones: [...c.map(etiqueta), hechos.length ? { id: 'no', etiqueta: N().marchaFin } : volver()] });
    const op = c.find(o => o.id === k);
    if (!op) break;
    const max = D.ALCANCE.marcha;
    let fue = false;
    await new Promise(fin => ganchos.recolocar({ op, max, lejos: D.ALCANCE.marchaLejos, vuelo: D.vuelaDE(op), rotulo: [A.marcha, T.mover.destino.gratis], texto: N().marchaPista(op.name), log: (n, d) => { fue = true; return N().logMarcha(n, d); }, alTerminar: fin }));
    await h.asentado();
    if (fue) hechos.push(op);
  }
  return hechos.length;
}
// Pantalla de ardides de tiroteo (inicio.js): salen en la partida; aquí se dice cuándo
export const motivoArdidDE = (lado, nombre) => D.juegaDE(lado) && N().cuando[nombre] ? N().cuando[nombre] : null;

/* =========================================== lo que dura y lo que se ve =========================================== */
// Al terminar cualquier activación o reacción (terminarActivacion, panels.js; antes de contarla)
export function finActivacionDE(op) {
  if (!esDE(op)) return;
  if (!op.reaccion) regenerarDE(op);                 // se activó sin hacer nada: también se cura
  delete op.gritoDE;
}
// Antes de cada pintado: quien empezó su activación se regenera
export function vigilarDE() {
  if (!tray || state.replay) return;
  for (const o of OPS) if (D.tocaRegenerar(o) && empezo(o) && h.controla(o)) regenerarDE(o);
}
export function prepararDE() { for (const k of ['decretoDE', 'ecosDE', 'calizDE', 'unguentoDE']) tray[k] = [null, null]; }
// Lo que se ve de cada agente: [{ id, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosDE(op) {
  if (!tray || !enMesa(op)) return [];
  const E = N().estado, out = [], d = D.decretoDe(1 - op.team);
  if (d && d.op === op) out.push({ id: 'bestia', titulo: E.bestia[0], texto: E.bestia[1] });
  if (!esDE(op)) return out;
  const eco = D.ecoDe(op.team);
  if (eco === op) out.push({ id: 'eco', titulo: A.ecos, texto: E.eco });
  if (D.conFrenesi(op)) out.push({ id: 'frenesi', titulo: T.unicas.frenesiRealDE.nombre, texto: E.frenesi });
  if (op.gritoDE && op.gritoDE.act === act(op) && op.ready) out.push({ id: 'grito', titulo: A.grito, texto: E.grito((WPN[op.gritoDE.w] || {}).name) });
  if (isInjured(op)) out.push({ id: 'ilusion', titulo: E.ilusion[0], texto: E.ilusion[1] });
  const mio = D.decretoDe(op.team);
  if (mio && (mio.obj || mio.op) && (mio.obj ? D.decretoVale(op, null) : D.decretoVale(op, mio.op))) out.push({ id: 'decreto', titulo: E.decreto[0], texto: E.decreto[1] });
  return out;
}
export const etiquetasDE = op => estadosDE(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');

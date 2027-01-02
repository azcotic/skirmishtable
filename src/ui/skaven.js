/**
 * La Marea Skaven en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y acciones únicas. Las reglas puras y los SUPUESTOS están en
 * src/game/skaven.js; lo que se ve en el mapa y los botones de la barra, en src/ui/skaven-mapa.js; la computadora, en src/ui/skaven-ia.js.
 * Textos en src/i18n/es.js (T.skaven, T.ardidDesc, T.equipo, T.unicas).
 *
 * De estrategia: ¡Corred-Escabullíos! y Marea Incesante piden algo en el mapa (inicio.js); Liderar desde Atrás y Frenesí duran el punto de inflexión.
 * De tiroteo: Voluntad (botón antes de actuar), ¡Demasiado Rápido! (al cargar un enemigo), ¡Más-Más Poder! (al disparar) y Puñalada (al combatir).
 * Equipo: Estofado (botón antes de actuar), Veneno (al combatir), Enjambre (acción única) y Talismanes (solos).
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos. En línea, Fuerza en el Número va sola.
 */
import { DROPZONES, KINDS, OPS, mkOp, nextOpId } from '../engine/world.js';
import { TEAMNAME, WPN } from '../config.js';
import { critDesde, d6, isInjured, sinRepetirDefensa, sinRepetirTodo, sinRepetirUnos } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { dentroDeZona } from '../engine/deploy.js';
import { foesNear } from '../engine/engage.js';
import { nearestFree, opLayer, placeBlocked, useBase } from '../engine/movement.js';
import { aplicarOpciones, modelosPara } from '../data/teams/index.js';
import { RULES } from '../rules/index.js';
import { alMover } from '../game/acciones.js';
import { pisoEn } from '../game/bandaestirpe.js';
import { MOMENTOS, activar, candidatos, registrarDisparador } from '../game/disparadores.js';
import { darApoyo } from '../game/kommandos.js';
import { lpaBloqueado } from '../game/nemesis.js';
import { filtrosUnica, objetivosUnica, paUnica, vetoUnica } from '../game/unicas.js';
import * as S from '../game/skaven.js';
import { T } from '../i18n/es.js';
import { rollFor } from '../net/roll.js';
import { state } from '../state.js';
import { minis, setPick, teamOf } from '../view3d/units.js';
import { esDeLaIA } from './control.js';
import { alIncapacitar } from './nemesis.js';
import { ganchos } from './saurios-plan.js';
import { sonar } from './sonido.js';
import { celebrarRelanzo, elegirDado, elegirOpcion, ensenarDado } from './tirada.js';
import { vista } from './vista.js';
import { sitiosLibres } from './xv26.js';

const A = S.ARDID_SK, N = () => T.skaven;
const { esSK, claveSK, enMesa, enemigosEn, act } = S;
export const COSTE_SK = 1;
const armaEnMano = a => WPN[a.weapon];

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, asentado: async () => {}, ventana: async () => {}, revisar: async () => {},
  pasarTurno: () => {}, seguirTurno: () => {}, rolled: () => {} };
export function conectarSK(t, ayudas) { tray = t; Object.assign(h, ayudas); S.conectarReglasSK(t); }
export const traySK = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreSK = (s, n, coste = COSTE_SK) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= coste;
const volver = () => ({ id: 'no', etiqueta: T.vespid.volver });
const vida = o => `${o.wounds}/${o.maxW} H`;
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: vida(o) });
const pagarPM = (s, n, coste = COSTE_SK) => { if (!activar(tray, s, n, false, coste)) return false; h.registro(T.ventanaArdid.log(TEAMNAME[s], n, coste), true); sonar('ardid'); return true; };
const cae = o => o.alive ? '' : T.heridas.incapacitado;

/* =========================================== daño sin tirada =========================================== */
// Daño fijo a un enemigo. En línea viaja como tirada compartida (src/net/fairdice.js, «skaven»), para que el otro navegador lo acepte
export function morder(op, t, n) {
  return new Promise(fin => {
    const why = rollFor({ k: 'skaven', by: op.id, at: t.id, n }, async (die, done, num) => {
      danarAgente(t, n, die);
      if (!t.alive) alIncapacitar(op, t);
      op.danoHecho = (op.danoHecho || 0) + n;
      h.rolled(num, done);
      fin(true);
    });
    if (why) { h.hint(why); fin(false); }
  });
}
// Lo que se hacen entre ellos
const propio = (o, n) => { danarAgente(o, n, d6); };

/* =========================================== colocar a un Guerrero en el mapa (Colocar / Volver) =========================================== */
let pide = null;      // { coste, valida, zonas, alcance, fin }
const acabar = r => { const p = pide; pide = null; state.mode = null; h.hint(T.ayuda.inicio); if (p) p.fin(r); };
export const colocacionSK = {
  tipo: 'guerreroSK', nombre: () => T.marcadores.guerreroSK, coste: () => pide ? pide.coste : '', alcance: () => pide ? pide.alcance : null, zonas: () => pide ? pide.zonas : null,
  valida: (x, y) => pide ? pide.valida(x, y) : N().ahiNo,
  hacer: (x, y) => acabar([x, y, 0]),
  volver: () => acabar(null),
};
function pedirSitio({ coste, valida, texto, zonas = null, alcance = null }) {
  return new Promise(fin => {
    pide = { coste, valida, zonas, alcance, fin };
    state.target = null; state.mode = 'guerreroSK';
    h.hint(texto); vista.aMapa2D(); h.redibujar();
  });
}
const R_CLAN = 25 / 50.8;
// ¿Cabe ahí un Guerrero? null, o por qué no. fuera: id de quien deja su sitio; con: [x, y] de otro que entra a la vez
function noCabe(s, x, y, { fuera = null, con = null } = {}) {
  useBase(R_CLAN);
  if (pisoEn(x, y) || placeBlocked(x, y, fuera, 0)) return N().ahiNo;
  if (con && dist(x, y, con[0], con[1]) < 2 * R_CLAN) return N().ahiNo;
  return foesNear(x, y, s, null, R_CLAN, 0).length ? N().junto : null;
}

/* =========================================== acciones únicas =========================================== */
filtrosUnica.roedSK = (op, t) => !t.apoyo;
filtrosUnica.marchitarSK = (op, t) => t.marchitaSK !== tray.tp;
filtrosUnica.ruinaSK = (op, t) => t.ruinaSK !== tray.tp;
export const objetivosSK = (op, id) => id === 'enjambreSK' ? S.aEnjambre(op) : objetivosUnica(op, id, OPS, S.ve);
const NADIE = { roedSK: 'roedNadie', marchitarSK: 'marchitarNadie', libroSK: 'marchitarNadie', ruinaSK: 'ruinaNadie' };
vetoUnica.push((op, id) => esSK(op) && tray && NADIE[id] && !objetivosSK(op, id).length ? NADIE[id] : null);
const pagar = (op, id) => { op.ap -= paUnica(op, id); op.used.push('unica:' + id); };
async function elegirDe(op, id, c) {
  const U = T.unicas[id], k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(etiqueta), volver()] });
  return c.find(o => o.id === k) || null;
}
const volverA = (op, hecho) => { if (op.alive && !esDeLaIA(op.team)) state.sel = op; h.redibujar(); return !!hecho; };
// t: el objetivo ya elegido (la computadora)
export async function usarUnicaSK(op, id, t = null) {
  if (id === 'salveseSK') return salvese(op);
  if (id === 'consumirSK' || id === 'sobrecargaSK') {
    h.snapshot(); pagar(op, id);
    op[id === 'consumirSK' ? 'consumeSK' : id] = act(op);
    if (id === 'consumirSK') { propio(op, S.DANO); contar(N().logConsumir(op.name)); sonar('golpe'); } else { contar(N().logSobrecarga(op.name), false); sonar('ardid'); }
    return volverA(op, true);
  }
  if (!t) t = await elegirDe(op, id, objetivosSK(op, id));
  if (!t) return false;
  h.snapshot(); pagar(op, id);
  if (id === 'enjambreSK') S.delBando('enjambreSK', op.team, tray.tp);
  if (id === 'roedSK') contar(darApoyo(t, lpaBloqueado(t)) ? N().logRoed(op.name, t.name) : N().logNadaLPA(t.name));
  if (id === 'marchitarSK') { t.marchitaSK = tray.tp; contar(N().logMarchitar(op.name, t.name)); }
  if (id === 'ruinaSK') { t.ruinaSK = tray.tp; contar(N().logRuina(op.name, t.name), false); }
  if (id === 'libroSK' || id === 'enjambreSK') {
    const n = id === 'libroSK' && isInjured(t) ? 3 : S.DANO;
    if (await morder(op, t, n)) { contar(N().logMuerde(T.unicas[id].nombre, op.name, t.name, n) + cae(t)); sonar('golpe'); await h.revisar(); }
  } else sonar('ardid');
  return volverA(op, true);
}

/* ---------- ¡Sálvese quien pueda! ---------- */
const cuantosSalen = op => isInjured(op) ? 1 : 2;
const CERCA_SITIO = 1;
// Sitios que elige la app (la computadora): donde estaba y a su lado
function sitiosSolos(op, n) {
  const out = [];
  useBase(R_CLAN);
  for (const d of [0.55, 1.1, 1.6]) for (let k = 0; k < 16 && out.length < n; k++) {
    const x = op.x + Math.cos(k * Math.PI / 8) * d, y = op.y + Math.sin(k * Math.PI / 8) * d;
    if (!noCabe(op.team, x, y, { fuera: op.id, con: out[0] })) out.push([x, y, 0]);
  }
  return out;
}
export async function salvese(op) {
  const n = cuantosSalen(op);
  let sitios = [];
  if (esDeLaIA(op.team)) sitios = sitiosSolos(op, n);
  else for (let i = 0; i < n; i++) {
    const p = await pedirSitio({ coste: T.colocar.pa(paUnica(op, 'salveseSK')), texto: N().salvesePista(i + 1, n), alcance: { x: op.x, y: op.y, r: opR(op) + CERCA_SITIO + 2 * R_CLAN },
      valida: (x, y) => dist(x, y, op.x, op.y) - opR(op) - R_CLAN > CERCA_SITIO + 1e-9 ? N().salveseLejos : noCabe(op.team, x, y, { fuera: op.id, con: sitios[0] }) });
    if (!p) return volverA(op, false);      // volver no gasta nada
    sitios.push(p);
  }
  if (!sitios.length) return false;
  h.snapshot(); pagar(op, 'salveseSK');
  Object.assign(op, { alive: false, huidoSK: true, ready: false });
  const nuevos = sitios.map(p => entraGuerrero(op.team, p)).filter(Boolean);
  contar(N().logSalvese(op.name, nuevos.length)); sonar('ardid');
  if (state.sel === op) { state.sel = null; state.target = null; }
  h.pasarTurno(op.team); h.redibujar();
  if (!esDeLaIA(op.team)) h.seguirTurno(op);
  return true;
}
// Un Guerrero nuevo, con arma tosca y escudo, usado y oculto
function entraGuerrero(team, [x, y]) {
  const id = nextOpId(team);
  if (!id) return null;
  const op = mkOp(id, team, KINDS['sk.guerrero'].nombre, 'sk.guerrero', x, y);
  op.opciones = { armasGuerreroSK: 'escudo' }; aplicarOpciones(op);
  Object.assign(op, { ready: false, order: 'conceal', base: KINDS['sk.guerrero'].peana, extraSK: true });
  OPS.push(op);
  const i = modelosPara(OPS.filter(o => o.team === team && S.esGuerrero(o)), teamOf(team))[op.id];      // una miniatura distinta de las que ya están, si la hay
  if (i !== undefined && minis.sides[team]) setPick(team, op.id, i);
  return op;
}

/* =========================================== al combatir o disparar =========================================== */
// Fuerza en el Número: uno de tus 1, viendo la tirada. La computadora y las partidas en línea lo repiten solas (src/engine/dice.js)
const conNumero = (a, b, w, dados, tirada) => esSK(a) && !!b && !!w && w.rules.includes('Numbers*') && !(tirada && tirada.numero) && dados.includes(1)
  && !sinRepetirTodo.some(f => f(a, b)) && !sinRepetirUnos.some(f => f(a, b));
async function repetirUno({ a, w, dados, hit, fijos }) {
  const puede = dados.map((v, i) => v === 1 && !(fijos && fijos.has(i))), exito = v => v !== 1 && (v >= critDesde(w.rules) || v >= hit), critico = v => v !== 1 && v >= critDesde(w.rules);
  if (!puede.some(Boolean)) return null;
  let i = puede.indexOf(true);
  if (!esDeLaIA(a.team)) {
    i = await elegirDado({ titulo: N().numero, quien: a.name, comando: S.COMANDO, texto: N().numeroTexto, dados, exito: dados.map(exito), critico: dados.map(critico), puede, no: T.relanzo.no });
    if (!Number.isInteger(i)) return null;
  }
  const antes = [...dados];
  dados[i] = d6();
  h.registro(N().logNumero(a.name, dados[i]), true);
  if (!esDeLaIA(a.team)) await celebrarRelanzo({ titulo: N().numero, quien: a.name, antes, dados, cuales: [i], exito, critico });
  return i;
}
registrarDisparador({
  id: 'numeroDisparoSK', ardid: 'Fuerza en el Número', momento: 'dadosTirados', gratis: true, directo: true, deFicha: true, quien: ctx => ctx.a.team,
  condicion: ctx => conNumero(ctx.a, ctx.b, ctx.w, ctx.dados, ctx.atk) && !ctx.what.sinRepetir, ia: () => true,
  efecto: async ctx => { const i = await repetirUno({ a: ctx.a, w: ctx.w, dados: ctx.dados, hit: ctx.hit, fijos: ctx.fijos }); if (i !== null) ctx.relanzados = [...(ctx.relanzados || []), i]; },
});
registrarDisparador({
  id: 'numeroCombateSK', ardid: 'Fuerza en el Número', momento: 'trasAtaqueCombate', gratis: true, directo: true, deFicha: true, quien: ctx => ctx.angel ? ctx.angel.team : null,
  condicion: ctx => ctx.k === 0 && !!ctx.lados && conNumero(ctx.a, ctx.b, ctx.lados[0][4], ctx.lados[0][2].dice, ctx.lados[0][2]) && !ctx.lados[0][2].sinRepetir, ia: () => true,
  efecto: async ctx => {
    const [, , roll, hit, w] = ctx.lados[0], i = await repetirUno({ a: ctx.a, w, dados: roll.dice, hit, fijos: ctx.fijos[0] });
    if (i === null) return;
    ctx.fijos[0] = new Set([...(ctx.fijos[0] || []), i]);
    ctx.reclasificar(0, roll, hit, w);
  },
});
// Liderar desde Atrás: repite uno de sus dados de defensa, viéndolos
registrarDisparador({
  id: 'liderarSK', ardid: A.liderar, momento: 'dadosDefensa', gratis: true, directo: true, deFicha: true, quien: ctx => ctx.b.team,
  condicion: ctx => esSK(ctx.b) && ctx.a.team !== ctx.b.team && ctx.r.dmg > 0 && S.cubierto(ctx.b) && ctx.dados.some(v => !ctx.exito(v)) && !sinRepetirDefensa.some(f => f(ctx.b)),
  ia: () => true,
  efecto: async ctx => {
    const { dados, exito, b } = ctx, critico = v => v === 6;
    let i = dados.map((v, k) => [v, k]).filter(([v]) => !exito(v)).sort((x, y) => x[0] - y[0])[0][1];
    if (!esDeLaIA(b.team)) {
      i = await elegirDado({ titulo: A.liderar, quien: b.name, comando: S.COMANDO, texto: N().liderarTexto, dados, exito: dados.map(exito), critico: dados.map(critico), puede: dados.map(v => !exito(v)), no: T.relanzo.no });
      if (!Number.isInteger(i)) return;
    }
    const antes = [...dados];
    dados[i] = d6(); ctx.relanzado = i;
    h.registro(N().logLiderar(b.name, antes[i], dados[i]), true);
    if (!esDeLaIA(b.team)) await celebrarRelanzo({ titulo: A.liderar, quien: b.name, antes, dados, cuales: [i], exito, critico });
  },
});

/* ---------- al elegir blanco: Guardaespaldas de Élite y ¡Más-Más Poder! ---------- */
// Cambian de sitio. false si alguno no cabe (entonces no se usa)
function cambianSitio(a, b) {
  const A0 = [a.x, a.y, a.z || 0], B0 = [b.x, b.y, b.z || 0], capas = [opLayer(a), opLayer(b)];
  a.x = b.x = -90;
  const cabe = (o, [x, y], capa) => { useBase(opR(o)); return nearestFree(x, y, o.id, capa, 0.35); };
  const pa = cabe(a, B0, capas[1]); let pb = null;
  if (pa) { a.x = pa[0]; a.y = pa[1]; pb = cabe(b, A0, capas[0]); }
  if (!pa || !pb) { [a.x, a.y] = A0; [b.x, b.y] = B0; return false; }
  a.z = B0[2]; b.x = pb[0]; b.y = pb[1]; b.z = A0[2];
  return true;
}
registrarDisparador({
  id: 'guardiaSK', ardid: 'Guardaespaldas de Élite', momento: 'elegirBlanco', gratis: true, deFicha: true, quien: ctx => ctx.b.team,
  condicion: ctx => esSK(ctx.b) && !!ctx.a && ctx.a.team !== ctx.b.team && !ctx.sustituto && (ctx.combate || !S.deArea(armaEnMano(ctx.a))) && S.guardianesDe(ctx.b).length > 0,
  ia: ctx => S.esLider(ctx.b) || S.guardianesDe(ctx.b).some(o => o.wounds >= ctx.b.wounds),
  efecto: async ctx => {
    const b = ctx.b, lista = S.guardianesDe(b).sort((x, y) => y.wounds - x.wounds);
    let g = lista[0];
    if (lista.length > 1 && !esDeLaIA(b.team)) { const id = await elegirOpcion({ titulo: 'Guardaespaldas de Élite', quien: b.name, texto: N().guardiaQuien(b.name), porDefecto: g.id, opciones: lista.map(etiqueta) }); g = lista.find(o => o.id === id) || g; }
    h.snapshot();
    if (!cambianSitio(g, b)) { contar(N().logGuardiaNo(g.name, b.name), false); return; }
    S.delBando('guardiaSK', b.team, tray.tp);
    ctx.sustituto = g; ctx.reevaluar = !ctx.combate;
    contar(N().logGuardia(g.name, b.name)); h.redibujar();
    await h.asentado();
  },
});
registrarDisparador({
  id: 'poderSK', ardid: A.poder, momento: 'elegirBlanco', quien: ctx => ctx.a.team,
  condicion: ctx => { const w = !ctx.combate && esSK(ctx.a) && armaEnMano(ctx.a); return !!w && w.type === 'R' && !w.rules.some(r => /^Piercing \d/.test(r)) && !S.quema(ctx.a, w) && ctx.a.wounds > S.DANO; },
  ia: ctx => { const w = armaEnMano(ctx.a); return ctx.a.wounds > 4 && ctx.b.wounds <= (w.dmgN + 1) * 3 && ctx.b.save <= 4 && ctx.a.team !== ctx.b.team; },
  efecto: ctx => { ctx.a.poderSK = true; contar(N().logPoder(ctx.a.name), false); },
});
// La acción de Disparar terminó
export const finDisparoSK = op => { if (op) delete op.poderSK; };
// Tras el disparo contra el blanco principal: lo que le cuestan los 1 (a él y a los suyos pegados al blanco). Devuelve el texto para el registro
export function trasDisparoSK(a, b, r) {
  if (!esSK(a) || !b) return '';
  const unos = r.atk.dice.filter(v => v === 1).length;
  let t = '';
  if (!unos) return t;
  if (S.quema(a, r.w) && a.alive) { propio(a, unos * S.DANO); t += ' ' + N().logQuema(a.name, unos * S.DANO) + cae(a); }
  const sufren = new Map();
  if (a.team !== b.team && !S.deArea(r.w)) for (let k = 0; k < unos; k++) {
    const o = S.pegados(a, b)[0];
    if (!o) break;
    propio(o, S.DANO); sufren.set(o, (sufren.get(o) || 0) + S.DANO);
  }
  for (const [o, n] of sufren) t += ' ' + N().logMuerte(o.name, n) + cae(o);
  if (t) sonar('golpe');
  return t;
}
// Lo que contó en la tirada, para el registro y los sellos de la escena de combate
export function notasSK(a, b) {
  return esSK(a) && b && a.team !== b.team && !S.deArea(armaEnMano(a)) && S.pegados(a, b).length ? ['muerteSK'] : [];
}

/* ---------- al combatir: Veneno de Piedra Bruja y Puñalada por la Espalda ---------- */
registrarDisparador({
  id: 'venenoSK', ardid: 'Veneno de Piedra Bruja', momento: 'contraatacar', gratis: true, quien: ctx => ctx.a.team,
  condicion: ctx => esSK(ctx.a) && !S.esPesada(ctx.a) && S.equipoSK(ctx.a.team, 'venenoSK') && !S.usadoPI('venenoUsadoSK', ctx.a.team) && S.juntoAPesado(ctx.a), ia: () => true,
  efecto: ctx => { ctx.a.venenoSK = true; S.delBando('venenoUsadoSK', ctx.a.team, tray.tp); contar(N().logVeneno(ctx.a.name), false); },
});
registrarDisparador({
  id: 'punaladaSK', ardid: A.punalada, momento: 'contraatacar', quien: ctx => ctx.a.team,
  condicion: ctx => esSK(ctx.a) && ctx.b.alive && ctx.a.team !== ctx.b.team && (isInjured(ctx.b) || S.pegados(ctx.a, ctx.b).length > 0),
  ia: ctx => ctx.b.wounds <= 7 || tray.cp[ctx.a.team] >= 3,
  efecto: ctx => { danarAgente(ctx.b, S.DANO, d6); if (!ctx.b.alive) alIncapacitar(ctx.a, ctx.b); contar(N().logPunalada(ctx.a.name, ctx.b.name, S.DANO) + cae(ctx.b)); sonar('golpe'); h.redibujar(); },
});
export const finCombateSK = op => { if (op) delete op.venenoSK; };

/* =========================================== tras una carga =========================================== */
// Asesino de las Sombras: al cargar oculto, pasa a trabarse. Avalancha de Músculo: 2 de daño a un enemigo pegado. ¡Demasiado Rápido!: el cargado huye
MOMENTOS.push('cargaSK');
let flujo = null;                                       // quien mueve (la computadora) espera a que termine
export const esperarSK = () => flujo || Promise.resolve();
const huye = o => sitiosLibres(o, 3, true, true).length > 0;
alMover.push((op, tipos) => {
  if (!tray || !tipos.includes('charge') || !op.alive) return;
  if (claveSK(op) === 'maestroMuerte' && op.order === 'conceal') { op.order = 'engage'; h.registro(T.orden.pasaATrabarse(op.name)); h.redibujar(); }
  if (flujo || tray.ini === null) return;
  const avalancha = claveSK(op) === 'rataOgro' && enemigosEn(op).length > 0;
  if (!avalancha && (h.enLinea() || !candidatos(tray, 'cargaSK', { op }).length)) return;
  flujo = (async () => {
    if (avalancha) await avalanchaDe(op);
    if (op.alive && !h.enLinea() && candidatos(tray, 'cargaSK', { op }).length) { if (!esDeLaIA(1 - op.team)) await h.asentado(); await h.ventana('cargaSK', { op }); }
  })().catch(e => console.error('Marea Skaven:', e)).finally(() => { flujo = null; });
});
async function avalanchaDe(op) {
  const c = enemigosEn(op).sort((a, b) => a.wounds - b.wounds);
  let t = c[0];
  if (c.length > 1 && !esDeLaIA(op.team)) { await h.asentado(); const id = await elegirOpcion({ titulo: 'Avalancha de Músculo', quien: op.name, texto: N().avalanchaQuien, porDefecto: t.id, opciones: c.map(etiqueta) }); t = c.find(o => o.id === id) || t; }
  if (!t || !t.alive || !await morder(op, t, S.DANO)) return;
  contar(N().logMuerde('Avalancha de Músculo', op.name, t.name, S.DANO) + cae(t)); sonar('golpe'); h.redibujar();
  await h.revisar();
}
async function mover(op, { log, ...resto }) {
  if (!ganchos.recolocar) return null;
  let hecho = null;
  await new Promise(fin => ganchos.recolocar({ op, lejos: null, ...resto, log: (n, d) => { hecho = d; return log(n, d); }, alTerminar: fin }));
  await h.asentado();
  return hecho;
}
registrarDisparador({
  id: 'rapidoSK', ardid: A.rapido, momento: 'cargaSK', quien: ctx => 1 - ctx.op.team,
  condicion: ctx => S.acosados(ctx.op).some(huye),
  ia: ctx => S.acosados(ctx.op).some(o => !S.esGuerrero(o) && huye(o)),
  efecto: async ctx => {
    const op = ctx.op, s = 1 - op.team, c = S.acosados(op).filter(huye), ia = esDeLaIA(s), antes = state.sel;
    let o = [...c].sort((a, b) => S.esGuerrero(a) - S.esGuerrero(b) || b.maxW - a.maxW)[0];
    if (c.length > 1 && !ia) { const id = await elegirOpcion({ titulo: A.rapido, quien: op.name, texto: N().rapidoElige, porDefecto: o.id, opciones: c.map(etiqueta) }); o = c.find(q => q.id === id) || o; }
    let hecho;
    if (ia) {
      const lejos = p => Math.min(...S.rivales(s).map(e => Math.hypot(e.x - p[0], e.y - p[1]))), p = sitiosLibres(o, 3, true).sort((a, b) => lejos(b) - lejos(a))[0];
      hecho = p && ganchos.moverLibre(o, p[0], p[1], 3, N().logRapido, null, true) ? 1 : null;
      await h.asentado();
    } else hecho = await mover(o, { max: 3, trepa: true, rotulo: [N().rapidoCorto, T.acciones.ardidPM(COSTE_SK)], texto: N().rapidoPista(o.name), log: N().logRapido });
    if (hecho === null) { tray.cp[s] += COSTE_SK; tray.ardidesT[s] = tray.ardidesT[s].filter(x => x !== A.rapido); h.registro(T.estrategia.logDevuelto(TEAMNAME[s], A.rapido)); }
    else Object.assign(o, { ready: false, ap: o.apl, used: [] });
    state.sel = esDeLaIA(op.team) ? null : antes && antes.alive ? antes : op; state.target = null;
    h.redibujar();
  },
});

/* =========================================== Muerte Explosiva (Acólito) =========================================== */
registrarDisparador({
  id: 'explotaSK', ardid: 'Muerte Explosiva', momento: 'incapacitado', gratis: true, directo: true, deFicha: true, quien: ctx => ctx.op.team,
  condicion: ctx => claveSK(ctx.op) === 'acolito' && !ctx.op.alive, ia: () => true,
  efecto: async ctx => {
    const o = ctx.op, v = d6(), va = v >= 4, c = va ? OPS.filter(x => enMesa(x) && x.id !== o.id && opGap(x, o) <= 2 + 1e-9) : [];
    for (const x of c) { danarAgente(x, S.DANO, d6); if (!x.alive && x.team !== o.team) alIncapacitar(o, x); }
    contar(N().logExplota(o.name, v, c.map(x => x.name + (x.alive ? '' : T.disparo.cae)).join(', '), S.DANO), va); if (va) sonar('golpe');
    h.redibujar();
    if (!esDeLaIA(o.team)) await ensenarDado({ titulo: 'Muerte Explosiva', quien: o.name, dados: [v], texto: N().explotaDado(va, c.length, S.DANO) });
  },
});

/* =========================================== antes de la primera acción: Voluntad y Estofado (botones) =========================================== */
// A un psíquico, la primera vez en la batalla no cuesta PM
export const costeVoluntad = op => S.esPsiquico(op) && !(tray.voluntadSK || [])[op.team] ? 0 : COSTE_SK;
export const puedeVoluntad = op => esSK(op) && enMesa(op) && S.sinActuar(op) && !op.apoyo && !lpaBloqueado(op) && ardidLibreSK(op.team, A.voluntad, costeVoluntad(op));
export function usarVoluntad(op) {
  const coste = costeVoluntad(op);
  h.snapshot();
  if (!pagarPM(op.team, A.voluntad, coste)) return false;
  if (!coste) tray.voluntadSK = [0, 1].map(i => i === op.team || !!(tray.voluntadSK || [])[i]);
  darApoyo(op);
  contar(N().logVoluntad(op.name), false); h.redibujar();
  return true;
}
export const puedeEstofado = op => esSK(op) && !S.esPesada(op) && enMesa(op) && S.sinActuar(op) && op.wounds > S.DANO && S.equipoSK(op.team, 'estofadoSK') && !S.usadoPI('estofadoUsadoSK', op.team);
export function usarEstofado(op) {
  h.snapshot();
  propio(op, S.DANO); op.estofadoSK = act(op); S.delBando('estofadoUsadoSK', op.team, tray.tp);
  contar(N().logEstofado(op.name, S.DANO)); sonar('ardid'); h.redibujar();
  return true;
}

/* =========================================== fase de estrategia =========================================== */
// Lo que ya movió o puso a alguien en la mesa no se devuelve (inicio.js)
const hecho = (s, n) => S.delBando('hechoSK', s, { tp: tray.tp, l: [...(yaHizo(s) || []), n] });
const yaHizo = s => { const t = (tray.hechoSK || [])[s]; return t && t.tp === tray.tp ? t.l : null; };
export const sinDevolucion = (s, n) => (yaHizo(s) || []).includes(n);
// ¡Corred-Escabullíos!: hasta tres, de uno en uno; terminan a más de 3″ de los enemigos. false si no corrió nadie
export const hayCorredores = s => S.paraCorrer(s).length > 0;
export async function corred(s) {
  const ya = [];
  while (ya.length < S.CORREDORES) {
    const c = S.paraCorrer(s).filter(o => !ya.includes(o));
    if (!c.length) break;
    const id = await elegirOpcion({ titulo: A.corred, quien: TEAMNAME[s], texto: N().corredQuien(ya.length + 1, S.CORREDORES), porDefecto: 'no', opciones: [...c.map(etiqueta), ya.length ? { id: 'no', etiqueta: N().corredBasta } : volver()] });
    const o = c.find(x => x.id === id);
    if (!o) break;
    const d = await mover(o, { max: RULES.moves.secondary.allow(o), lejos: S.CERCA, rotulo: [T.mover.nombre.dash, T.mover.destino.gratis], texto: N().corredPista(o.name), log: N().logCorred });
    if (d !== null) ya.push(o);
  }
  state.sel = null; h.redibujar();
  if (ya.length) hecho(s, A.corred);
  return ya.length > 0;
}
// Marea Incesante: un Guerrero caído vuelve, entero en su zona de descenso. false si no se colocó
export const motivoMarea = s => tray.tp < 2 ? N().mareaPronto : !S.caidosSK(s).length ? N().mareaNadie : null;
export const sitioMarea = (s, x, y) => dentroDeZona({ id: '', base: 25, team: s }, x, y, DROPZONES[s]) ? noCabe(s, x, y) : N().mareaFuera;
export function volverGuerrero(s, [x, y]) {
  const o = S.caidosSK(s)[0];
  if (!o) return false;
  h.snapshot();
  Object.assign(o, { alive: true, wounds: o.maxW, x, y, z: 0, ready: true, ap: o.apl, used: [], order: 'conceal', fx: [] });
  for (const k of ['incapacitadoPor', 'finalOfrecido', 'aturdido', 'aturdidoAct', 'apoyo', 'reaccion', 'reacciono', 'marchitaSK', 'venenoPlaga', 'terrotoxinas', 'quemarMente']) delete o[k];
  o.apl = KINDS[o.kind].apl; o.ap = o.apl;
  tray.vueltasSK = [0, 1].map(i => S.vueltas(i) + (i === s && !o.volvioSK ? 1 : 0)); o.volvioSK = true; hecho(s, A.marea);
  contar(N().logMarea(o.name)); sonar('ardid'); h.redibujar();
  return true;
}
export async function marea(s) {
  const z = DROPZONES[s], p = await pedirSitio({ coste: T.acciones.ardidPM(COSTE_SK), texto: N().mareaPista, zonas: [z, ...(z.mas || [])].map(q => [q.x, q.y, q.w, q.h]), valida: (x, y) => sitioMarea(s, x, y) });
  return !!p && volverGuerrero(s, p);
}
// Pantalla de ardides de tiroteo (inicio.js): salen en la partida; aquí se dice cuándo
export const motivoArdidSK = (lado, nombre) => S.juegaSK(lado) && N().cuando[nombre] ? N().cuando[nombre] : null;

/* =========================================== lo que dura y lo que se ve =========================================== */
// Lo que se acaba al terminar cualquier activación o reacción (terminarActivacion, panels.js; antes de contar la activación)
export function finActivacionSK(op) {
  if (!esSK(op)) return;
  for (const k of ['poderSK', 'venenoSK']) delete op[k];
  if (!op.reaccion) for (const k of ['consumeSK', 'sobrecargaSK', 'estofadoSK']) delete op[k];
}
export function encadenarSK(op) {
  if (!tray || op.reaccion || !S.encadenar(op)) return false;
  contar(N().logCadena(TEAMNAME[op.team]), false);
  return true;
}
// Antes de cada pintado: el Equipo de Arma Pesada nunca está oculto
export function vigilarSK() {
  if (!tray || state.replay) return;
  for (const o of OPS) if (claveSK(o) === 'equipoPesado' && o.order === 'conceal') o.order = 'engage';
}
// Al empezar una partida
export function prepararSK() {
  for (const k of ['guardiaSK', 'venenoUsadoSK', 'enjambreSK', 'estofadoUsadoSK']) tray[k] = [null, null];
  tray.voluntadSK = [false, false]; tray.vueltasSK = [0, 0]; delete tray.cadenaSK; delete tray.hechoSK; pide = null; flujo = null;
}
// Lo que se ve de cada agente, suyo o enemigo: [{ id, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosSK(op) {
  if (!tray || !enMesa(op)) return [];
  const E = N().estado, out = [], pon = k => out.push({ id: k, titulo: E[k][0], texto: E[k][1] });
  if (op.marchitaSK === tray.tp) pon('marchita');
  if (op.ruinaSK === tray.tp) pon('ruina');
  if (!esSK(op)) return out;
  if (claveSK(op) === 'senorGarras' && isInjured(op)) pon('acorralada');
  for (const k of ['consume', 'sobrecarga', 'estofado']) if (op[k + 'SK'] === act(op) && op.ready) pon(k);
  return out;
}
export const etiquetasSK = op => estadosSK(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');

/**
 * Los Sucesores Recuperadores en la partida: ganchos sobre tiradas, ventanas, gambitos, ardides, equipo y acciones únicas. Las reglas puras (Agravio,
 * marcadores, Interferir, Haz) están en src/game/sucesores.js; lo que se ve en el mapa y el botón de la barra, en src/ui/sucesores-mapa.js; la
 * computadora, en src/ui/sucesores-ia.js. Textos en src/i18n/es.js (T.sucesores, T.ardidDesc, T.equipo, T.unicas).
 *
 * Gambitos: Ojo de los ancestros (Theyn) y Táctico (Anâlista). Ardides de estrategia: los dos primeros piden un marcador.
 * De tiroteo: Los Ancestros nos observan (botón en la activación), Esfuerzo final (al caer uno), Robusto (antes de defender) y Trabarse por la
 *   recompensa (viendo los dados de ataque).
 * Equipo: los Cuchillos se reparten al empezar; Anclajes y Herramientas cambian la ruta y la acción de recoger; el Mandato, la tirada de iniciativa.
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos. En línea, el Haz no alcanza a los de detrás.
 */
import { OPS } from '../engine/world.js';
import { TEAMNAME, WPN } from '../config.js';
import { aguantaGolpe, critDesde, d6, ignoraDadoNormal, sinRepetirDefensa, sinRepetirTodo } from '../engine/dice.js';
import { aturdir, danarAgente } from '../engine/efectos.js';
import { enControl } from '../engine/control.js';
import { C_HEAVY, C_WALL, G, GRES } from '../engine/grid.js';
import { ajustesCoste, alMover, buscadoraAplica, puede } from '../game/acciones.js';
import { sitioPechra as sitioVisible, pisoEn } from '../game/bandaestirpe.js';
import { MOMENTOS, activar, registrarDisparador } from '../game/disparadores.js';
import { darApoyo } from '../game/kommandos.js';
import { TIPOS, nuevoMarcador, quitar } from '../game/marcadores.js';
import { lpaBloqueado } from '../game/nemesis.js';
import { UNICAS, filtrosUnica, objetivosUnica, paUnica, puedeUnica, vetoUnica } from '../game/unicas.js';
import * as S from '../game/sucesores.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { esperarBA, sitioCarga } from './bandaestirpe.js';
import { esDeLaIA } from './control.js';
import { alCaer, alIncapacitar } from './nemesis.js';
import { ganchos } from './saurios-plan.js';
import { sonar } from './sonido.js';
import { celebrarRelanzo, elegirDado, elegirOpcion, elegirRelanzo, ensenarDado } from './tirada.js';
import { vista } from './vista.js';
import { esperarXV } from './xv26.js';

const A = S.ARDID_RE, N = () => T.sucesores;
const { esRE, claveRE, enMesa, enemigosEn, act } = S;
export const COSTE_RE = 1;
const d3 = () => Math.ceil(d6() / 2);

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, asentado: async () => {}, accionesMision: () => [],
  hacerMision: async () => false, cargas: () => [], nombreObjetivo: id => id, nombreCarga: () => '', revisar: async () => {} };
export function conectarRE(t, ayudas) { tray = t; Object.assign(h, ayudas); S.conectarReglasRE(t, () => h.cargas()); }
export const trayRE = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreRE = (s, n) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= COSTE_RE;
const volver = () => ({ id: 'no', etiqueta: T.vespid.volver });
const vida = o => `${o.wounds}/${o.maxW} H`;
const conAgravio = o => o.agravioRE ? `${vida(o)} · ${N().fichas(o.agravioRE)}` : vida(o);
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: vida(o) });
const pagarPM = (s, n) => { if (!activar(tray, s, n, false, COSTE_RE)) return false; h.registro(T.ventanaArdid.log(TEAMNAME[s], n, COSTE_RE), true); sonar('ardid'); return true; };

/* =========================================== Agravio =========================================== */
alCaer.push((asesino, victima) => {
  if (!esRE(victima) || asesino.team === victima.team) return;
  S.darAgravio(asesino);
  contar(N().logAgravio(asesino.name, victima.name, asesino.agravioRE));
});

/* =========================================== colocar un marcador en el mapa (Colocar / Volver) =========================================== */
let pide = null;      // { tipo, nombre, coste, valida, alcance, radio, fin }
const enMuro = (x, y) => { const c = G && G.cls[Math.floor(y / GRES) * G.nx + Math.floor(x / GRES)]; return c === C_WALL || c === C_HEAVY; };
const acabar = r => { const p = pide; pide = null; state.mode = null; h.hint(T.ayuda.inicio); if (p) p.fin(r); };
export const colocacionRE = {
  tipo: () => pide ? pide.tipo : 'ataqueRE', nombre: () => pide ? T.marcadores[pide.tipo] : '', coste: () => pide ? pide.coste : '', alcance: () => pide ? pide.alcance : null,
  forma: () => pide ? { alcance: S.ALCANCE_MARCA + TIPOS[pide.tipo].r } : {},
  valida: (x, y) => { const z = pisoEn(x, y); return !pide ? N().ahiNo : !z && enMuro(x, y) ? N().enMuro : pide.valida ? pide.valida(x, y, z) : null; },
  hacer: (x, y) => acabar([x, y, pisoEn(x, y)]),
  volver: () => acabar(null),
};
// Pide un punto: [x, y, z], o null si lo deja. Hasta confirmar no se gasta nada
function pedirPunto({ tipo, coste = '', valida = null, alcance = null, texto }) {
  return new Promise(fin => {
    pide = { tipo, coste, valida, alcance, fin };
    state.target = null; state.mode = 'marcadorRE';
    h.hint(texto); vista.aMapa2D(); h.redibujar();
  });
}
// Pone el marcador del bando (uno por tipo; los de `quita` se retiran antes)
export function ponerMarcador(tipo, s, [x, y, z], { dueno = null, datos = {}, quita = [] } = {}) {
  const quedan = (tray.marcadores || []).filter(m => !(quita.includes(m.tipo) && m.equipo === s)), m = nuevoMarcador(tipo, x, y, { equipo: s, dueno, z, datos }, quedan);
  tray.marcadores = m ? [...quedan, m] : quedan;
  return m;
}

/* =========================================== acciones únicas =========================================== */
filtrosUnica.senalRE = (op, t) => !t.apoyo;
filtrosUnica.interferirRE = (op, t) => !t.interferidoRE && S.blancoValido(op, t);
export const objetivosRE = (op, id) => objetivosUnica(op, id, OPS, S.ve);
export const heridosRE = op => OPS.filter(o => enMesa(o) && o.team === op.team && esRE(o) && o.wounds < o.maxW && o.sanitarioTP !== tray.tp && (o.id === op.id || enControl(op, o)));
vetoUnica.push((op, id) => {
  if (!esRE(op) || !UNICAS[id] || !tray) return null;
  if (id === 'nudillazoRE' && !enemigosEn(op).length) return 'nudillazoNadie';
  if (id === 'botiquinRE' && !heridosRE(op).length) return 'sinHeridos';
  if (id === 'senalRE' && !objetivosRE(op, id).length) return 'senalNadie';
  if (id === 'interferirRE') { if (tray.pve) return 'interferirCampana'; if (!objetivosRE(op, id).length) return 'interferirNadie'; }
  if (id === 'avistarRE' && !objetivosRE(op, id).length) return 'avistarNadie';
  return null;
});
const pagar = (op, id) => { op.ap -= paUnica(op, id); op.used.push('unica:' + id); };
const costePA = (op, id) => T.colocar.pa(paUnica(op, id));
async function elegirDe(op, id, c, detalle = vida) {
  const U = T.unicas[id], k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(o => ({ ...etiqueta(o), detalle: detalle(o) })), volver()] });
  return c.find(o => o.id === k) || null;
}
// t: el objetivo ya elegido (la computadora)
export async function usarUnicaRE(op, id, t = null) {
  if (id === 'nudillazoRE') return nudillazo(op, t);
  if (id === 'vayrRE') {
    const p = await pedirPunto({ tipo: 'vayrRE', coste: costePA(op, id), alcance: { x: op.x, y: op.y, r: 6 + (op.base || 28) / 50.8 }, texto: N().vayrPista,
      valida: (x, y, z) => Math.hypot(x - op.x, y - op.y) - (op.base || 28) / 50.8 > 6 + 1e-9 ? N().vayrLejos : sitioVisible(op, x, y, z) ? null : N().vayrNoVe });
    return volverA(op, p && lanzarVayr(op, p));
  }
  if (id === 'evaluacionRE') {
    const que = await cualMarcador(op.name, T.unicas[id].nombre);
    if (!que) return false;
    const p = await pedirPunto({ tipo: que, coste: costePA(op, id), texto: N().tacticoPista[que] });
    return volverA(op, p && evaluar(op, que, p));
  }
  if (id === 'escaneoRE') {
    const p = await pedirPunto({ tipo: 'escaneoRE', coste: costePA(op, id), texto: N().escaneoPista });
    return volverA(op, p && escanear(op, p));
  }
  if (!t) t = await elegirDe(op, id, id === 'botiquinRE' ? heridosRE(op) : objetivosRE(op, id), id === 'senalRE' || id === 'interferirRE' ? o => `${vida(o)} · ${T.ficha.stat.lpa} ${o.apl}` : vida);
  if (!t) return false;
  h.snapshot(); pagar(op, id);
  if (id === 'senalRE') contar(darApoyo(t, lpaBloqueado(t)) ? N().logSenal(op.name, t.name) : N().logSenalNada(t.name));
  if (id === 'interferirRE') { t.interferidoRE = true; contar(N().logInterferir(op.name, t.name)); }
  if (id === 'avistarRE') { S.delBando('avistadoRE', op.team, { tp: tray.tp, de: op.id, id: t.id }); contar(N().logAvistar(op.name, t.name), false); }
  sonar('ardid'); h.redibujar();
  if (id === 'botiquinRE') {
    const ds = [d3(), d3()], total = ds[0] + ds[1], antes = t.wounds;
    t.wounds = Math.min(t.maxW, t.wounds + total);
    h.registro(N().logBotiquin(op.name, t.name, total, t.wounds - antes), true); h.redibujar();
    if (!esDeLaIA(op.team)) await ensenarDado({ titulo: T.unicas[id].nombre, quien: `${op.name} → ${t.name}`, dados: ds, texto: N().cura(t.wounds - antes, t.wounds, t.maxW) });
    h.redibujar();
  }
  return true;
}
const volverA = (op, hecho) => { if (op.alive && !esDeLaIA(op.team)) state.sel = op; h.redibujar(); return !!hecho; };
export function lanzarVayr(op, p) {
  h.snapshot(); pagar(op, 'vayrRE'); ponerMarcador('vayrRE', op.team, p, { dueno: op.id, datos: { tp: tray.tp } });
  contar(N().logVayr(op.name), false); sonar('ardid'); h.redibujar(); return true;
}
export function evaluar(op, que, p) {
  h.snapshot(); pagar(op, 'evaluacionRE'); ponerMarcador(que, op.team, p, { dueno: op.id, quita: ['ataqueRE', 'defensaRE'] });
  contar(N().logTactico(op.name, que), false); sonar('ardid'); h.redibujar(); return true;
}
export function escanear(op, p) {
  h.snapshot(); pagar(op, 'escaneoRE'); ponerMarcador('escaneoRE', op.team, p, { dueno: op.id, datos: { act: act(op) }, quita: ['escaneoRE'] });
  const e = S.rivales(op.team).filter(o => S.junto(o, 'escaneoRE', op.team));
  contar(N().logEscaneo(op.name, e.map(o => o.name).join(', ')), false); sonar('ardid'); h.redibujar(); return true;
}

/* ---------- Nudillazo brutal (Bulldôzer) ---------- */
// Un movimiento libre que hace el jugador en el mapa. Devuelve lo que recorrió, o null si lo dejó
async function mover(op, { log, ...resto }) {
  if (!ganchos.recolocar) return null;
  let hecho = null;
  await new Promise(fin => ganchos.recolocar({ op, lejos: null, ...resto, log: (n, d) => { hecho = d; return log(n, d); }, alTerminar: fin }));
  await h.asentado();
  return hecho;
}
// El PA se gasta al soltar al enemigo (o al elegir golpearlo sin moverlo)
async function nudillazo(op, t = null) {
  const U = T.unicas.nudillazoRE, ia = esDeLaIA(op.team), c = enemigosEn(op);
  if (!t) t = c.length === 1 ? c[0] : await elegirDe(op, 'nudillazoRE', c);
  if (!t) return false;
  if (!ia) {
    const q = await elegirOpcion({ titulo: U.nombre, quien: `${op.name} → ${t.name}`, texto: N().nudillazoTexto, porDefecto: 'no',
      opciones: [{ id: 'empuja', etiqueta: N().empujar, detalle: N().empujarDet }, { id: 'quieto', etiqueta: N().sinMover, detalle: N().sinMoverDet }, volver()] });
    if (q !== 'empuja' && q !== 'quieto') return false;
    if (q === 'empuja') {
      const d = await mover(t, { max: S.EMPUJE, atraviesa: true, enZonas: true, rotulo: [U.nombre, costePA(op, 'nudillazoRE')], confirmar: N().empujar, texto: N().empujaPista(t.name), log: N().logEmpuja });
      state.sel = op;
      if (d === null) { h.redibujar(); return false; }
    } else h.snapshot();
  } else h.snapshot();
  pagar(op, 'nudillazoRE'); sonar('golpe');
  const v = d3(), dano = v + 1;
  danarAgente(t, dano, d6);
  const aturde = v === 3 && t.alive && aturdir(t, ['Stun'], 1);
  if (!t.alive) alIncapacitar(op, t);
  contar(N().logNudillazo(op.name, t.name, dano, aturde) + (t.alive ? '' : T.heridas.incapacitado)); h.redibujar();
  if (!ia) await ensenarDado({ titulo: U.nombre, quien: `${op.name} → ${t.name}`, dados: [v], texto: N().nudillazoDado(dano, aturde, !t.alive) });
  await h.revisar(); await h.asentado();
  await cargaCorta(op);
  return volverA(op, true);
}
// Después, si quedó libre y tiene orden de trabarse, carga gratis 3″ como mucho (2″ si está reaccionando)
async function cargaCorta(op) {
  const max = op.reaccion ? 2 : S.EMPUJE;
  if (!op.alive || op.order !== 'engage' || enemigosEn(op).length) return;
  const cerca = S.rivales(op.team).map(e => [e, sitioCarga(op, e, max)]).filter(x => x[1]);
  if (!cerca.length) return;
  let fue = false;
  if (esDeLaIA(op.team)) { const [x, y] = cerca[0][1]; fue = !!ganchos.moverLibre && ganchos.moverLibre(op, x, y, max, N().logCargaCorta, null, true, true); await h.asentado(); }
  else fue = await mover(op, { max, cargar: true, trepa: true, rotulo: [T.mover.nombre.charge, T.mover.destino.gratis], texto: N().cargaPista(op.name, max), log: N().logCargaCorta }) !== null;
  if (!fue) return;
  op.used.push('charge');
  for (const f of alMover) f(op, ['charge'], false);
  await esperarXV(); await esperarBA();
}

/* =========================================== al disparar =========================================== */
MOMENTOS.push('dadosTirados', 'dadosDefensa');
const exitoDe = (hit, w) => v => v !== 1 && (v >= critDesde(w.rules) || v >= hit);
// Trabarse por la recompensa: ve sus dados y, por 1 PM, repite los que fallaron. Devuelve los índices repetidos, o null
async function repetirRecompensa({ a, w, dados, hit, rival, fijos = null, ya = [] }) {
  const exito = exitoDe(hit, w), critico = v => v !== 1 && v >= critDesde(w.rules), puedeEste = dados.map((v, i) => !exito(v) && !(fijos && fijos.has(i)) && !ya.includes(i));
  const comando = S.COMANDO;
  let is = dados.map((v, i) => i).filter(i => puedeEste[i]);
  if (!esDeLaIA(a.team)) {
    is = await elegirRelanzo({ regla: 'Relentless', nombre: N().trabarseTitulo, quien: a.name, comando, arma: w.name, dados, exito: dados.map(exito), critico, puede: puedeEste, vista: { rival: { nombre: rival.name, dados: [], exito: () => false, critico: () => false } } });
    if (!Array.isArray(is) || !is.length || !pagarPM(a.team, A.trabarse)) return null;
  }
  const antes = [...dados];
  for (const i of is) dados[i] = d6();
  h.registro(T.relanzo.log(a.name, A.trabarse, is.map(i => antes[i]).join(' '), is.map(i => dados[i]).join(' ')), true);
  if (!esDeLaIA(a.team)) await celebrarRelanzo({ titulo: A.trabarse, quien: a.name, antes, dados, cuales: is, exito, critico });
  return is;
}
const conRecompensa = (a, b) => esRE(a) && a.team !== b.team && S.controlaMarcador(b, a.team) && !sinRepetirTodo.some(f => f(a, b));
registrarDisparador({
  id: 'trabarseDisparo', ardid: A.trabarse, momento: 'dadosTirados', directo: true, quien: ctx => ctx.a.team,
  condicion: ctx => conRecompensa(ctx.a, ctx.b) && !ctx.what.sinRepetir && ctx.dados.some(v => !ctx.exito(v)), ia: ctx => ctx.dados.filter(v => !ctx.exito(v)).length >= 2,
  efecto: async ctx => { const is = await repetirRecompensa({ a: ctx.a, w: ctx.w, dados: ctx.dados, hit: ctx.hit, rival: ctx.b, fijos: ctx.fijos, ya: ctx.ya || [] }); if (is) ctx.relanzados = is; },
});
registrarDisparador({
  id: 'trabarseCombate', ardid: A.trabarse, momento: 'trasAtaqueCombate', directo: true, quien: ctx => ctx.angel ? ctx.angel.team : null,
  condicion: ctx => { if (ctx.k !== 0 || !ctx.lados || !conRecompensa(ctx.a, ctx.b)) return false; const [, , roll, hit, w] = ctx.lados[0]; return !roll.sinRepetir && roll.dice.some(v => !exitoDe(hit, w)(v)); },
  ia: ctx => { const [, , roll, hit, w] = ctx.lados[0]; return roll.dice.filter(v => !exitoDe(hit, w)(v)).length >= 2; },
  efecto: async ctx => {
    const [, op, roll, hit, w] = ctx.lados[0], is = await repetirRecompensa({ a: op, w, dados: roll.dice, hit, rival: ctx.b, fijos: ctx.fijos[0], ya: roll.rerolled || [] });
    if (!is) return;
    ctx.fijos[0] = new Set([...(ctx.fijos[0] || []), ...is]);
    ctx.reclasificar(0, roll, hit, w);
  },
});
// Robusto: los críticos que guardó el atacante pasan a normales
registrarDisparador({
  id: 'robustoRE', ardid: A.robusto, momento: 'antesDefensa', quien: ctx => ctx.b.team,
  condicion: ctx => esRE(ctx.b) && ctx.atk.crit > 0 && !ctx.what.obsc && !ctx.what.sinCriticos && ctx.w.dmgC > ctx.w.dmgN,
  ia: ctx => ctx.atk.crit >= 2 || ctx.atk.crit * ctx.w.dmgC + ctx.atk.norm * ctx.w.dmgN >= ctx.b.wounds,
  efecto: ctx => { ctx.what.sinCriticos = true; contar(N().logRobusto(ctx.b.name, ctx.atk.crit)); },
});
// Marcador de Defensa: repite uno de sus dados de defensa, viéndolos
registrarDisparador({
  id: 'defensaRE', ardid: 'Táctico', momento: 'dadosDefensa', gratis: true, directo: true, deFicha: true, quien: ctx => ctx.b.team,
  condicion: ctx => esRE(ctx.b) && ctx.a.team !== ctx.b.team && ctx.r.dmg > 0 && S.junto(ctx.b, 'defensaRE', ctx.b.team) && ctx.dados.some(v => !ctx.exito(v)) && !sinRepetirDefensa.some(f => f(ctx.b)),
  ia: () => true,
  efecto: async ctx => {
    const { dados, exito, b } = ctx, critico = v => v === 6;
    let i = dados.map((v, k) => [v, k]).filter(([v]) => !exito(v)).sort((x, y) => x[0] - y[0])[0][1];
    if (!esDeLaIA(b.team)) {
      i = await elegirDado({ titulo: T.marcadores.defensaRE, quien: b.name, comando: S.COMANDO, texto: N().defensaTexto, dados, exito: dados.map(exito), critico: dados.map(critico), puede: dados.map(v => !exito(v)), no: T.relanzo.no });
      if (!Number.isInteger(i)) return;
    }
    const antes = [...dados];
    dados[i] = d6(); ctx.relanzado = i;
    h.registro(N().logDefensa(b.name, antes[i], dados[i]), true);
    if (!esDeLaIA(b.team)) await celebrarRelanzo({ titulo: T.marcadores.defensaRE, quien: b.name, antes, dados, cuales: [i], exito, critico });
  },
});
// Haz*: cada crítico guardado hace 1D3 a cada agente de una línea que pasa por el blanco. Con más de una línea posible, elige quien dispara
export async function hazRE(a, b, r) {
  if (!S.esHaz(r.w) || !r.critG || h.enLinea()) return;
  const l = S.lineasHaz(a, b), ia = esDeLaIA(a.team), nota = x => x.reduce((n, o) => n + (o.team === a.team ? -2 : 1), 0);
  if (!l.some(x => x.length)) return;
  let linea = [...l].sort((x, y) => nota(y) - nota(x))[0];
  if (!ia && l.length > 1) {
    await h.asentado();
    const quienes = x => x.map(o => o.name + (o.team === a.team ? ` (${N().tuyo})` : '')).join(', ') || N().hazNadie;
    const k = await elegirOpcion({ titulo: N().haz, quien: a.name, texto: N().hazTexto(r.critG), porDefecto: l.indexOf(linea), opciones: l.map((x, i) => ({ id: i, etiqueta: quienes(x) })) });
    if (l[k]) linea = l[k];
  }
  const partes = [];
  for (const o of linea) {
    if (!o.alive) continue;
    const dano = Array.from({ length: r.critG }, d3).reduce((n, v) => n + v, 0);
    danarAgente(o, dano, d6);
    if (!o.alive && o.team !== a.team) alIncapacitar(a, o);
    partes.push(N().hazUno(o.name, dano) + (o.alive ? '' : T.disparo.cae));
  }
  if (partes.length) { contar(N().logHaz(a.name, partes.join(', '))); sonar('golpe'); h.redibujar(); }
}
// Lo que contó en la tirada, para el registro y los sellos de la escena de combate
export function notasRE(a, b, w, shot = null) {
  if (!esRE(a) || !b || a.team === b.team) return [];
  const out = [];
  if (S.junto(b, 'ataqueRE', a.team)) out.push('ataqueRE');
  if (S.junto(b, 'escaneoRE', a.team)) out.push('escaneoRE');
  if (S.avistado(a, b) && shot && shot.kind === 'concealed' && buscadoraAplica(w, shot)) out.push('avistarRE');
  return out;
}

/* =========================================== al recibir daño =========================================== */
// Cresta de campo entrelazado (Theyn), una vez por batalla. En línea, sola
const conCresta = b => claveRE(b) === 'theyn' && !b.crestaRE;
registrarDisparador({
  id: 'crestaRE', ardid: 'Cresta de campo entrelazado', momento: 'recibirDano', gratis: true, deFicha: true,
  quien: ctx => ctx.b.team, condicion: ctx => conCresta(ctx.b) && ctx.normales > 0 && ctx.w.dmgN > 0 && ctx.r.dmg > 0,
  ia: ctx => ctx.w.dmgN >= 4 || ctx.r.dmg >= (ctx.vidaB ?? ctx.b.wounds) || tray.tp >= 3,
  efecto: ctx => { ctx.b.crestaRE = true; ctx.r.dmg = Math.max(0, ctx.r.dmg - ctx.w.dmgN); ctx.r.notes.push('crestaRE'); h.registro(N().logCresta(ctx.b.name), true); },
});
ignoraDadoNormal.push((b, n, what) => {
  if (!h.enLinea() || (!conCresta(b) && !what.crestaRE)) return null;
  what.crestaRE = true; b.crestaRE = true;
  return { ignora: 1, nota: 'crestaRE' };
});
// En combate: Peleador (Bulldôzer: 1 menos de cada golpe normal de 4 o más) y Asegurar restos (Combatiente: 1 menos, una vez)
aguantaGolpe.push((est, i, op, dmg) => {
  const b = est.ops && est.ops[1 - i], u = est.usado || (est.usado = {});
  let d = dmg;
  const paso = {};
  if (claveRE(b) === 'bulldozer' && op.con === 'norm' && est.pools[i].w.dmgN >= 4 && d > 0) { d -= 1; paso.peleadorRE = true; }
  if (d > 0 && !u['restos' + (1 - i)] && S.aseguraRestos(b, est.ops[i])) { u['restos' + (1 - i)] = true; d -= 1; paso.restosRE = true; }
  return d < dmg ? { dmg: d, paso: { ...paso, baja: dmg - d } } : null;
});
export const textoPasosRE = (pasos, a, b) => (pasos || []).map(p => {
  const q = p.quien ? a : b, n = (p.quien ? b : a).name;      // q: quien recibe el golpe
  return (p.ultimo ? ' ' + N().logUltimo(n) : '') + (p.peleadorRE ? ' ' + N().logPeleador(q.name) : '') + (p.restosRE ? ' ' + N().logRestos(q.name) : '');
}).join('');

/* =========================================== Esfuerzo final =========================================== */
// Una acción libre de misión antes de retirarlo, como si siguiera en pie y sin haber hecho nada, solo mientras se consulta o se hace
function enPrestado(o, f) {
  const antes = { ready: o.ready, ap: o.ap, used: o.used, reaccion: o.reaccion, alive: o.alive }, vuelve = () => { Object.assign(o, antes); delete o.esfuerzoRE; };
  Object.assign(o, { ready: true, ap: 3, used: [], reaccion: false, alive: true, esfuerzoRE: true });
  let r;
  try { r = f(o); } catch (e) { vuelve(); throw e; }
  return r && r.finally ? r.finally(vuelve) : (vuelve(), r);
}
const misionesDe = o => enPrestado(o, x => h.accionesMision(x).filter(id => !['misionRecoger', 'misionDejar'].includes(id) && puedeUnica(x, id, OPS, tray).ok));
registrarDisparador({
  id: 'esfuerzoRE', ardid: A.esfuerzo, momento: 'incapacitado',
  quien: ctx => ctx.op.team, condicion: ctx => esRE(ctx.op) && !ctx.op.alive && misionesDe(ctx.op).length > 0, ia: () => true,
  efecto: async ctx => {
    const o = ctx.op, l = misionesDe(o);
    let id = l[0];
    if (l.length > 1 && !esDeLaIA(o.team)) { const k = await elegirOpcion({ titulo: A.esfuerzo, quien: o.name, texto: N().esfuerzoQue, porDefecto: id, opciones: l.map(x => ({ id: x, etiqueta: T.unicas[x].nombre })) }); if (l.includes(k)) id = k; }
    contar(N().logEsfuerzo(o.name), false);
    await enPrestado(o, x => h.hacerMision(x, id));
    h.redibujar();
  },
});

/* =========================================== Los Ancestros nos observan =========================================== */
const conGratis = op => ({ ...op, gratisDisparar: !(op.used || []).includes('shoot'), gratisCombatir: !(op.used || []).includes('fight') });
const cuantos = op => (op.used || []).filter(u => u === 'shoot' || u === 'fight').length;
// Se ofrece cuando ahora mismo le abre un Disparar o un Combatir que no hizo en esta activación (una acción libre no se repite)
export function puedeAncestros(op) {
  if (!esRE(op) || !enMesa(op) || !S.enSuActivacion(op) || op.ancestrosRE === act(op) || !ardidLibreRE(op.team, A.ancestros)) return false;
  const x = conGratis(op), dispara = (op.weapons || []).some(k => WPN[k] && WPN[k].type === 'R' && puede({ ...x, weapon: k }, 'shoot', OPS).ok);
  return (x.gratisDisparar && dispara) || (x.gratisCombatir && puede(x, 'fight', OPS).ok);
}
export function usarAncestros(op) {
  h.snapshot();
  if (!pagarPM(op.team, A.ancestros)) return false;
  op.ancestrosRE = act(op); op.ancestrosN = cuantos(op);
  const x = conGratis(op);
  if (x.gratisDisparar) op.gratisDisparar = true;
  if (x.gratisCombatir) op.gratisCombatir = true;
  contar(N().logAncestros(op.name), false); h.redibujar();
  return true;
}
// La acción libre se enseña sin coste en su botón
ajustesCoste.push((op, accion) => op.ancestrosN !== undefined && ((accion === 'shoot' && op.gratisDisparar) || (accion === 'fight' && op.gratisCombatir)) ? 0 : undefined);
// Ya hizo la libre: la otra cuesta lo de siempre
export function cerrarAncestros(op) {
  if (op.ancestrosN === undefined || cuantos(op) <= op.ancestrosN) return;
  delete op.gratisDisparar; delete op.gratisCombatir; delete op.ancestrosN;
}

/* =========================================== fase de estrategia =========================================== */
// Ojo de los ancestros: una ficha de Agravio a un enemigo (o a dos, con tres o más de los tuyos caídos). Se puede cambiar hasta que empiece el tiroteo
export const tieneOjo = s => S.juegaRE(s) && !!S.deClave(s, 'theyn');
export const ojoDelPI = s => { const t = tray && (tray.ojoRE || [])[s]; return t && t.tp === tray.tp ? t.ids : []; };
export const cuantosOjo = s => S.caidos(s) >= S.CAIDOS_OJO ? 2 : 1;
export function ponerOjo(s, ids) {
  h.snapshot();
  for (const id of ojoDelPI(s)) { const o = OPS.find(x => x.id === id); if (o) S.darAgravio(o, -1); }
  const l = ids.map(id => OPS.find(o => o.id === id)).filter(Boolean);
  for (const o of l) S.darAgravio(o);
  S.delBando('ojoRE', s, l.length ? { tp: tray.tp, ids: l.map(o => o.id) } : null);
  if (l.length) { contar(N().logOjo(TEAMNAME[s], l.map(o => o.name).join(' y ')), false); sonar('ardid'); }
  h.redibujar();
  return l.length > 0;
}
export async function elegirOjo(s) {
  const c = S.rivales(s), n = cuantosOjo(s), quien = (S.deClave(s, 'theyn') || {}).name, ids = [];
  if (!tieneOjo(s) || !c.length) return false;
  while (ids.length < Math.min(n, c.length)) {
    const id = await elegirOpcion({ titulo: N().ojo, quien, texto: ids.length ? N().ojoOtro : N().ojoTexto(n), porDefecto: 'no',
      opciones: [...c.filter(o => !ids.includes(o.id)).map(o => ({ ...etiqueta(o), detalle: conAgravio(o) })), ids.length ? { id: 'no', etiqueta: N().soloUno } : volver()] });
    if (!c.some(o => o.id === id)) break;
    ids.push(id);
  }
  return ids.length > 0 && ponerOjo(s, ids);
}
// Táctico: el marcador de Ataque o el de Defensa del Anâlista
export const tieneTactico = s => S.juegaRE(s) && !!S.deClave(s, 'analista');
export const tacticoUsado = s => !!tray && (tray.tacticoRE || [])[s] === tray.tp;
async function cualMarcador(quien, titulo) {
  const id = await elegirOpcion({ titulo, quien, texto: N().tacticoCual, porDefecto: 'no', opciones: ['ataqueRE', 'defensaRE'].map(t => ({ id: t, etiqueta: T.marcadores[t], detalle: N().tacticoDa[t] })).concat(volver()) });
  return id === 'ataqueRE' || id === 'defensaRE' ? id : null;
}
export function ponerTactico(s, que, p) {
  const op = S.deClave(s, 'analista');
  h.snapshot(); ponerMarcador(que, s, p, { dueno: op.id, quita: ['ataqueRE', 'defensaRE'] }); S.delBando('tacticoRE', s, tray.tp);
  contar(N().logTactico(op.name, que), false); sonar('ardid'); h.redibujar();
  return true;
}
export async function elegirTactico(s) {
  const op = S.deClave(s, 'analista'), que = op && await cualMarcador(op.name, N().tactico);
  if (!que) return false;
  const p = await pedirPunto({ tipo: que, texto: N().tacticoPista[que] });
  return !!p && ponerTactico(s, que, p);
}
// La necesidad mantiene y El trabajo obtiene: qué marcador
const CLAVE_MARCA = { [A.necesidad]: 'necesidadRE', [A.obtiene]: 'obtieneRE' };
export const pideMarcador = (s, n) => S.juegaRE(s) && !!CLAVE_MARCA[n];
export const nombreMarcador = m => m.obj ? N().objetivo(h.nombreObjetivo(m.obj.id)) : h.nombreCarga(m.carga);
export const marcadorElegido = (s, n) => { const m = S.elegidoPor(CLAVE_MARCA[n], s); return m ? nombreMarcador(m) : null; };
export function fijarMarcador(s, n, id) {
  S.delBando(CLAVE_MARCA[n], s, id ? { tp: tray.tp, id } : null);
  const m = S.elegidoPor(CLAVE_MARCA[n], s);
  if (m) contar(N().logMarcador(n, nombreMarcador(m)), false);
  h.redibujar();
}
export async function elegirMarcadorRE(s, n) {
  const l = S.marcadoresDe(s), cerca = (lista, m) => lista.filter(o => S.cercaDe(o, m)).length;
  const id = await elegirOpcion({ titulo: n, quien: TEAMNAME[s], texto: N().cualMarcador[n], porDefecto: 'no', opciones: [...l.map(m => ({ id: m.id, etiqueta: nombreMarcador(m), detalle: N().cercaDe(cerca(S.suyos(s), m), cerca(S.rivales(s), m)) })), volver()] });
  if (!l.some(m => m.id === id)) return false;
  fijarMarcador(s, n, id);
  return true;
}
// Mandato de Reclamación: una vez por batalla, repetir la tirada de iniciativa
export function gastarMandato(s) { tray.mandatoRE = [0, 1].map(i => i === s || !!(tray.mandatoRE || [])[i]); }
// Buenos suministros (Sherpa): 1 PM más en la primera fase de estrategia
export function darSherpa(s) {
  if (tray.tp !== 1 || (tray.sherpaRE || [])[s] || !S.deClave(s, 'sherpa')) return;
  tray.sherpaRE = [0, 1].map(i => i === s || !!(tray.sherpaRE || [])[i]); tray.cp[s] += 1;
  contar(N().logSherpa(TEAMNAME[s]));
}
// Pantalla de ardides de tiroteo (inicio.js): salen en la partida; aquí se dice cuándo
export const motivoArdidRE = (lado, nombre) => S.juegaRE(lado) && N().cuando[nombre] ? N().cuando[nombre] : null;

/* =========================================== lo que dura y lo que se ve =========================================== */
// Lo que se acaba al terminar cualquier activación o reacción (terminarActivacion, panels.js; antes de contar la activación)
export function finActivacionRE(op) {
  if (op.interferidoRE && !op.reaccion) delete op.interferidoRE;
  if (!esRE(op)) return;
  for (const k of ['anclajeRE', 'ancestrosRE', 'ancestrosN']) delete op[k];
}
// Una ruta confirmada que aprovechó los Anclajes (input.js): el resto de la activación, del mismo modo
export function usarAnclaje(op, modo) { op.anclajeRE = { act: act(op), modo }; return N().logAnclaje(op.name, modo); }
// Antes de cada pintado: la ficha de Interferir del que se activó, el Escaneo que ya no vale y la acción libre ya hecha
export function vigilarRE() {
  if (!tray || state.replay) return;
  for (const o of OPS) {
    if (S.quitaInterferencia(o)) { delete o.interferidoRE; h.registro(N().logSinInterferir(o.name)); }
    cerrarAncestros(o);
  }
  for (const m of S.puestos('escaneoRE')) if (S.escaneoCaduca(m)) { tray.marcadores = quitar(tray.marcadores, m.id); h.registro(N().logEscaneoFin); }
}
// Al empezar una partida
export function prepararRE() {
  for (const k of ['necesidadRE', 'obtieneRE', 'ojoRE', 'avistadoRE', 'tacticoRE']) tray[k] = [null, null];
  tray.mandatoRE = [false, false]; tray.sherpaRE = [false, false]; pide = null;
  S.repartirCuchillos(OPS, tray.equipoFaccion);
}
// Lo que se ve de cada agente, suyo o enemigo: [{ id, n?, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosRE(op) {
  if (!tray || !enMesa(op)) return [];
  const E = N().estado, out = [], r = 1 - op.team;
  if (S.juegaRE(r)) {
    const n = S.agravioDe(r, op), t = (tray.avistadoRE || [])[r];
    if (n) out.push({ id: 'agravio', n, titulo: N().fichas(n), texto: N().queDa(n, n > (op.agravioRE || 0)) });
    if (op.interferidoRE) out.push({ id: 'interferido', titulo: E.interferido[0], texto: E.interferido[1] });
    if (t && t.tp === tray.tp && t.id === op.id && enMesa(OPS.find(o => o.id === t.de))) out.push({ id: 'avistado', titulo: E.avistado[0], texto: E.avistado[1] });
  }
  if (esRE(op) && op.ancestrosRE === act(op) && op.ready) out.push({ id: 'ancestros', titulo: A.ancestros, texto: E.ancestros });
  return out;
}
export const etiquetasRE = op => estadosRE(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');

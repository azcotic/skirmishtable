/**
 * La Bandaestirpe Acechante en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y acciones únicas. Las reglas puras (presa marcada,
 * balas, Pech'ra, Acechante) están en src/game/bandaestirpe.js; lo que se ve en el mapa y los botones de la barra, en
 * src/ui/bandaestirpe-mapa.js; la computadora, en src/ui/bandaestirpe-ia.js. Textos en src/i18n/es.js (T.bandaestirpe, T.ardidDesc, T.equipo, T.unicas).
 *
 * Ardides de estrategia: Degolladores, Pícaro, Tomar como presa y Brincar cambian el arma, la cobertura o la ruta.
 * De tiroteo: Emboscada salvaje (al ir a combatir contra uno de los tuyos), Escabullirse (botón: 1 PA menos al Retroceder; se paga al moverse),
 *   Hurtar (botón: basta con disputar el marcador) y Vengar la Bandaestirpe (al caer uno de los tuyos).
 * Equipo: las dos balas (al elegir blanco), Carne y Trofeo (botones en la activación).
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos.
 */
import { OPS } from '../engine/world.js';
import { TEAMNAME, WPN } from '../config.js';
import { d6, danarVida, defensorPrimero, distanciaRegla, reglasOp, trasCombate } from '../engine/dice.js';
import { enControl } from '../engine/control.js';
import { foesNear } from '../engine/engage.js';
import { opGap, opR } from '../engine/geometry.js';
import { C_HEAVY, C_WALL, G, GRES } from '../engine/grid.js';
import { clampPath, nearestFree, opLayer, planRoute, useBase } from '../engine/movement.js';
import { RULES } from '../rules/index.js';
import { ajustesCoste, alMover, buscadoraAplica, puede, vetoAccion } from '../game/acciones.js';
import { MOMENTOS, activar, candidatos, registrarDisparador } from '../game/disparadores.js';
import { darApoyo } from '../game/kommandos.js';
import { nuevoMarcador, quitar } from '../game/marcadores.js';
import { lpaBloqueado } from '../game/nemesis.js';
import { UNICAS, filtrosUnica, objetivosUnica, paExtraUnica, paUnica, ponerEfecto, puedeUnica, vetoUnica } from '../game/unicas.js';
import * as B from '../game/bandaestirpe.js';
import { T, pulg } from '../i18n/es.js';
import { state } from '../state.js';
import { mejorCobertura } from './ardides.js';
import { control, esDeLaIA } from './control.js';
import { ganchos } from './saurios-plan.js';
import { sonar } from './sonido.js';
import { elegirOpcion, ensenarDado } from './tirada.js';
import { vista } from './vista.js';
import { esperarXV } from './xv26.js';

const A = B.ARDID_BA, N = () => T.bandaestirpe;
const { esBA, claveBA, esMastin, enMesa, enemigosEn, act } = B;
export const COSTE_BA = 1;

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, ventana: async () => [], asentado: async () => {}, pasarTurno: () => {},
  revisar: async () => {}, luchar: async () => {}, secuencias: async () => {}, secundarios: () => [], accionesMision: () => [], hacerMision: async () => false };
export function conectarBA(t, ayudas) { tray = t; Object.assign(h, ayudas); B.conectarReglasBA(t); }
export const trayBA = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreBA = (s, n) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= COSTE_BA;
const volver = () => ({ id: 'no', etiqueta: T.vespid.volver });
const vida = o => `${o.wounds}/${o.maxW} H`;
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: vida(o) });
const pagarPM = (s, n) => { if (!activar(tray, s, n, false, COSTE_BA)) return false; h.registro(T.ventanaArdid.log(TEAMNAME[s], n, COSTE_BA), true); sonar('ardid'); return true; };

mejorCobertura.push(B.conPicaro);

/* =========================================== lo que puede y no puede cada uno =========================================== */
// Bestia (Mastín de guerra): solo moverse, combatir, Traer y los marcadores
const DE_MASTIN = ['traerBA', 'misionRecoger', 'misionDejar'];
vetoAccion.push((op, accion) => esMastin(op) && accion === 'shoot' ? 'bestiaBA' : null);
const sinPagar = op => ({ ...op, ap: 9 });                      // para preguntar si cabe una acción libre
const tiposTraer = op => ['reposition', 'dash'].filter(t => puede(sinPagar(op), t, OPS).ok);
filtrosUnica.ojosBA = (op, t) => !t.apoyo;
export const objetivosBA = (op, id) => objetivosUnica(op, id, OPS, B.ve);
vetoUnica.push((op, id) => {
  if (!esBA(op) || !UNICAS[id] || !tray) return null;
  if (esMastin(op) && !DE_MASTIN.includes(id)) return 'bestiaBA';
  if (id === 'energizarBA' && B.energizado(op)) return 'energizadoBA';
  if (id === 'furtivoBA') {
    if (op.order === 'engage') return 'furtivoOrden';
    if (!B.juntoATerreno(op)) return 'furtivoTerreno';
    if (!puede(sinPagar(op), 'charge', OPS).ok || (op.used || []).includes('fight')) return 'furtivoMovido';
  }
  if (id === 'traerBA' && !tiposTraer(op).length) return 'traerMovido';
  if (id === 'ojosBA' && !objetivosBA(op, id).length) return 'ojosNadie';
  return null;
});
// Mientras Trae, recoger y dejar son gratis
paExtraUnica.push((op, id) => op.traerBA && (id === 'misionRecoger' || id === 'misionDejar') ? -9 : 0);

/* =========================================== acciones únicas =========================================== */
const pagar = (op, id) => { op.ap -= paUnica(op, id); op.used.push('unica:' + id); };
// Un movimiento libre que hace el jugador en el mapa. Devuelve lo que recorrió, o null si lo dejó
async function mover(op, { log, ...resto }) {
  if (!ganchos.recolocar) return null;
  let hecho = null;
  await new Promise(fin => ganchos.recolocar({ op, lejos: null, ...resto, log: (n, d) => { hecho = d; return log(n, d); }, alTerminar: fin }));
  await h.asentado();
  return hecho;
}
// t: el objetivo ya elegido (la computadora)
export async function usarUnicaBA(op, id, t = null) {
  if (id === 'furtivoBA') return furtivo(op);
  if (id === 'traerBA') return traer(op);
  if (id === 'pechraBA') { empezarPechra(op); return true; }
  if (id === 'energizarBA' || id === 'largaVistaBA') {
    h.snapshot(); pagar(op, id);
    if (id === 'energizarBA') op.energiaBA = tray.tp; else ponerEfecto(op, id, op, OPS);
    contar(id === 'energizarBA' ? N().logEnergizar(op.name) : N().logLargaVista(op.name), false); sonar('ardid'); h.redibujar();
    return true;
  }
  const c = objetivosBA(op, id), U = T.unicas[id];
  if (!t) {
    const k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(o => ({ ...etiqueta(o), detalle: `${vida(o)} · ${T.ficha.stat.lpa} ${o.apl}` })), volver()] });
    t = c.find(o => o.id === k);
  }
  if (!t) return false;
  h.snapshot(); pagar(op, id);
  contar(darApoyo(t, lpaBloqueado(t)) ? N().logOjos(op.name, t.name) : N().logOjosNada(t.name)); sonar('ardid'); h.redibujar();
  return true;
}

/* ---------- Ataque furtivo (Acechador) ---------- */
// Los dos golpes seguidos: el primero que da en ese combate va con otro
reglasOp.push(op => op.furtivoBA ? { maestria: () => {} } : null);
const alcanceFurtivo = op => RULES.moves.primary.allow(op);
async function furtivo(op) {
  const d = await mover(op, { max: alcanceFurtivo(op), cargar: true, trepa: true, rotulo: [T.unicas.furtivoBA.nombre, T.colocar.pa(2)], texto: N().furtivoPista(op.name), log: N().logFurtivo });
  return d !== null && rematarFurtivo(op);
}
// Ya cargó: paga, deja que respondan a la carga y combate. Lo comparte la computadora
export async function rematarFurtivo(op, blanco = null) {
  pagar(op, 'furtivoBA'); op.used.push('charge'); sonar('ardid');
  for (const f of alMover) f(op, ['charge'], true);
  await esperarXV(); await esperarBA();
  const c = enemigosEn(op);
  if (!op.alive || !c.length) { h.redibujar(); return true; }
  let e = c.includes(blanco) ? blanco : [...c].sort((a, b) => a.wounds - b.wounds)[0];
  if (c.length > 1 && !esDeLaIA(op.team)) { const id = await elegirOpcion({ titulo: T.unicas.furtivoBA.nombre, quien: op.name, texto: N().furtivoQuien, porDefecto: e.id, opciones: c.map(etiqueta) }); e = c.find(o => o.id === id) || e; }
  op.furtivoBA = true; op.used.push('fight');
  try { await h.luchar({ by: op.id, at: e.id, gratis: true }); } finally { delete op.furtivoBA; }
  if (op.alive && !esDeLaIA(op.team)) state.sel = op;
  h.redibujar();
  return true;
}

/* ---------- Traer (Mastín de guerra) ---------- */
export const marcadoresAMano = op => { op.traerBA = true; try { return h.accionesMision(op).filter(id => (id === 'misionRecoger' || id === 'misionDejar') && puedeUnica(op, id, OPS, tray).ok); } finally { delete op.traerBA; } };
const maxTraer = (op, tipo) => { const m = (tipo === 'dash' ? RULES.moves.secondary : RULES.moves.primary).allow(op); return op.reaccion ? Math.min(2, m) : m; };
// Recoge o deja por el camino, gratis. Devuelve true si hizo algo
async function marcadorAlPaso(op, primero = false) {
  const l = marcadoresAMano(op);
  if (!l.length) return false;
  const id = await elegirOpcion({ titulo: T.unicas.traerBA.nombre, quien: op.name, texto: primero ? N().traerAntes : N().traerQue, porDefecto: 'no',
    opciones: [...l.map(x => ({ id: x, etiqueta: T.unicas[x].nombre })), { id: 'no', etiqueta: primero ? N().traerMueve : N().traerNada }] });
  return l.includes(id) && hacerAlPaso(op, id);
}
export async function hacerAlPaso(op, id) { op.traerBA = true; try { return await h.hacerMision(op, id); } finally { delete op.traerBA; } }
async function traer(op) {
  const tipos = tiposTraer(op);
  let tipo = tipos[0];
  if (tipos.length > 1) {
    tipo = await elegirOpcion({ titulo: T.unicas.traerBA.nombre, quien: op.name, texto: T.unicas.traerBA.corto, porDefecto: 'no', opciones: [...tipos.map(t => ({ id: t, etiqueta: T.mover.nombre[t], detalle: pulg(maxTraer(op, t)) })), volver()] });
    if (!tipos.includes(tipo)) return false;
  }
  const max = maxTraer(op, tipo), listo = () => { if (!listo.ya) { listo.ya = true; empezarTraer(op, tipo); } };
  if (marcadoresAMano(op).length) { h.snapshot(); if (await marcadorAlPaso(op, true)) listo(); }
  const d = await mover(op, { max, trepa: tipo === 'reposition', rotulo: [T.unicas.traerBA.nombre, listo.ya ? '' : T.colocar.pa(1)], texto: N().traerPista(op.name, max), log: N().logTraer });
  if (d === null) { h.redibujar(); return !!listo.ya; }
  listo();
  for (const f of alMover) f(op, [tipo], false);
  const resto = Math.round((max - d) * 10) / 10;
  if (op.alive && await marcadorAlPaso(op) && resto >= 0.5) await mover(op, { max: resto, trepa: tipo === 'reposition', rotulo: [T.unicas.traerBA.nombre, ''], texto: N().traerSigue(op.name, resto), log: N().logTraer });
  if (op.alive) state.sel = op;
  h.redibujar();
  return true;
}
// Lo que cuesta: 1 PA, y cuenta como ese movimiento
export function empezarTraer(op, tipo) { pagar(op, 'traerBA'); op.used.push(tipo); sonar('ardid'); }

/* ---------- Marcado para la caza (Rastreador): el marcador de Pech'ra ---------- */
let pone = null;                                        // el Rastreador que lo está colocando
function empezarPechra(op) {
  pone = op.id;
  state.target = null; state.mode = 'pechraBA';
  h.hint(N().pechraPista);
  vista.aMapa2D(); h.redibujar();
}
const quienPone = () => OPS.find(o => o.id === pone && o.alive) || null;
const enMuro = (x, y) => { const c = G && G.cls[Math.floor(y / GRES) * G.nx + Math.floor(x / GRES)]; return c === C_WALL || c === C_HEAVY; };
const finPechra = () => { const op = quienPone(); pone = null; state.mode = null; if (op) state.sel = op; h.hint(T.ayuda.inicio); };
export function ponerPechra(op, x, y, z) {
  h.snapshot(); pagar(op, 'pechraBA');
  const quedan = (tray.marcadores || []).filter(m => !(m.tipo === 'pechra' && m.equipo === op.team)), m = nuevoMarcador('pechra', x, y, { equipo: op.team, dueno: op.id, z, datos: { act: act(op) } }, quedan);
  tray.marcadores = m ? [...quedan, m] : quedan;
  const e = B.rivales(op.team).filter(o => B.pechraSobre(op.team, o));
  contar(N().logPechra(op.name, e.map(o => o.name).join(', ')), false); sonar('ardid'); h.redibujar();
}
export const colocacionPechra = {
  tipo: 'pechra', nombre: () => T.marcadores.pechra, coste: () => T.colocar.pa(1),
  valida: (x, y) => { const op = quienPone(), z = B.pisoEn(x, y); return !op ? N().pechraNo : !z && enMuro(x, y) ? N().pechraMuro : B.sitioPechra(op, x, y, z) ? null : N().pechraNo; },
  hacer: (x, y) => { const op = quienPone(); if (op) ponerPechra(op, x, y, B.pisoEn(x, y)); finPechra(); },
  volver: finPechra,
};

/* =========================================== al elegir blanco: las balas =========================================== */
MOMENTOS.push('contraatacar', 'balaBA', 'cargaBA');
const arma = ctx => WPN[ctx.arma0 || ctx.a.weapon];
for (const [id, clave, nombre, ia] of [
  ['perforante', 'perforanteBA', 'Bala perforante', ctx => ctx.b.save <= 4],
  ['toxinas', 'toxinasBA', 'Bala de toxinas', ctx => ctx.b.apl >= 3 && !ctx.b.aturdido],
]) for (const momento of ['elegirBlanco', 'balaBA']) registrarDisparador({
  id: `${id}${momento === 'balaBA' ? 'Rapida' : ''}BA`, ardid: nombre, momento, gratis: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && esBA(ctx.a) && ctx.a.team !== ctx.b.team && !ctx.a.balaBA && B.admiteBala(arma(ctx)) && B.puedeObjeto(ctx.a, clave),
  ia, yaNo: () => h.hint(N().unaBala),
  efecto: ctx => { B.gastarObjeto(ctx.a, clave); ctx.a.balaBA = clave; h.registro(N().logBala[clave](ctx.a.name), true); },
});
// Se acabó la acción de Disparar de `a` (también si al final no disparó)
export const finDisparoBA = a => { if (a) delete a.balaBA; };
// Disparó de verdad: las flechas energizadas ya se gastaron
export function trasDisparoBA(a, k) { if (esBA(a) && B.esArco(WPN[k])) delete a.energiaBA; }

/* ---------- Desenfundado rápido (Pistolero) ---------- */
const alcanzados = ctx => [ctx.b.id, ...(distanciaRegla((arma(ctx) || { rules: [] }).rules, 'Blast') ? h.secundarios(ctx.a, ctx.b, arma(ctx), ctx.shot || {}).map(x => x.id) : [])];
const contesta = ctx => ctx.combate || !ctx.b || ctx.a.team === ctx.b.team ? null : B.pistoleroPara(ctx.a, alcanzados(ctx));
registrarDisparador({
  id: 'rapidoBA', ardid: 'Desenfundado rápido', momento: 'elegirBlanco', gratis: true, deFicha: true,
  quien: ctx => 1 - ctx.a.team, condicion: ctx => !!tray && B.juegaBA(1 - ctx.a.team) && !!contesta(ctx), ia: () => true,
  efecto: async ctx => {
    const p = contesta(ctx), a = ctx.a;
    if (!p) return;
    p.rapidoTP = tray.tp;
    if (p.order === 'conceal') { p.order = 'engage'; h.registro(T.orden.log(p.name, p.order)); }
    contar(N().logRapido(p.name, a.name));
    const sh = B.tiroRapido(p, a), mano = p.weapon;
    p.rapidoBA = true; p.weapon = B.PISTOLAS;
    try {
      await h.ventana('balaBA', { a: p, b: a });
      await h.secuencias(p, { w: B.PISTOLAS, at: a.id, sinPrincipal: true }, [{ id: a.id, acc: sh.accurate || 0, obsc: !!sh.obscured, cover: !!sh.save, ...(sh.vantage ? { alto: true } : {}) }], false, 'Desenfundado rápido');
    } finally { delete p.rapidoBA; delete p.balaBA; p.weapon = mano; }
    if (!a.alive) {                                  // cayó antes de disparar: se acabó su activación
      state.target = null; if (state.sel === a) state.sel = null;
      const suya = a.ready && !a.reaccion;
      if (suya) h.pasarTurno(a.team);
      await h.asentado(); await h.revisar();
      if (suya && !esDeLaIA(a.team)) { h.redibujar(); control.alComprobarFin(); control.alTerminarActivacion(); }
    } else await h.asentado();
  },
});

/* =========================================== en combate =========================================== */
// Emboscada salvaje: el que defiende, apostado y pegado a terreno, resuelve el primer dado
registrarDisparador({
  id: 'emboscadaBA', ardid: A.emboscada, momento: 'contraatacar',
  quien: ctx => ctx.b.team, condicion: ctx => esBA(ctx.b) && ctx.a.team !== ctx.b.team && ctx.b.ready && B.juntoATerreno(ctx.b), ia: () => true,
  efecto: ctx => { ctx.b.primeroBA = true; contar(N().logEmboscada(ctx.b.name)); },
});
defensorPrimero.push((a, b) => !!b.primeroBA);
export const finCombateBA = b => { if (b) delete b.primeroBA; };
// Duelista feroz (Cortapieles): fuera de línea, tras las repeticiones y antes del primer golpe; en línea, al acabar (lo aplica trasCombate)
function heridasDuelista(est, die) {
  return B.fallosDuelista(est).map(p => {
    const v = est.vida[1 - p.quien], semilla = v.alive ? danarVida(est, 1 - p.quien, p.dmg, die) : null, paso = { quien: p.quien, tipo: 'duelista', dmg: p.dmg, ...(semilla ? { semilla } : {}) };
    est.pasos.push(paso);
    return paso;
  });
}
export function duelistaBA(est, die) {
  const pasos = heridasDuelista(est, die);
  if (!est.vida[0].alive || !est.vida[1].alive) est.fin = true;
  return pasos;
}
trasCombate.push((est, die) => { heridasDuelista(est, die); });
export const textoPasosBA = (pasos, a, b) => (pasos || []).filter(p => p.tipo === 'duelista').map(p => ' ' + N().logDuelista((p.quien ? b : a).name, (p.quien ? a : b).name, p.dmg)).join('');
// Asalto salvaje (Cortapieles): la primera vez que combate en su activación, otro combate gratis contra el mismo
registrarDisparador({
  id: 'asaltoBA', ardid: 'Asalto salvaje', momento: 'trasCombatir', gratis: true, deFicha: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => claveBA(ctx.a) === 'cortapieles' && ctx.a.alive && !!ctx.b && ctx.b.alive && B.enSuActivacion(ctx.a) && ctx.a.asaltoBA !== act(ctx.a) && enControl(ctx.a, ctx.b),
  ia: () => true,
  efecto: async ctx => { ctx.a.asaltoBA = act(ctx.a); contar(N().logAsalto(ctx.a.name, ctx.b.name), false); await h.asentado(); await h.luchar({ by: ctx.a.id, at: ctx.b.id, gratis: true }); },
});
// y si no lo quiso la primera vez, ya no sale en la segunda (con un Combatir de más)
export function trasCombatirBA(a) { if (claveBA(a) === 'cortapieles' && B.enSuActivacion(a) && a.asaltoBA === undefined) a.asaltoBA = act(a); }

/* ---------- Malhumorado (Mastín de guerra) ---------- */
// Combaten contra otro teniéndolo a él a mano: puede ponerse en medio
const estorbo = ctx => ctx.combate && ctx.a.team !== ctx.b.team && B.juegaBA(1 - ctx.a.team) ? B.suyos(1 - ctx.a.team).find(o => esMastin(o) && o.id !== ctx.b.id && enControl(ctx.a, o)) || null : null;
registrarDisparador({
  id: 'malhumoradoBA', ardid: 'Malhumorado', momento: 'elegirBlanco', gratis: true, deFicha: true,
  quien: ctx => ctx.b.team, condicion: ctx => !!estorbo(ctx), ia: ctx => !esMastin(ctx.b) && (ctx.b.wounds <= 6 || claveBA(ctx.b) === 'negociamuertes') && estorbo(ctx).wounds >= 4,
  efecto: ctx => { ctx.sustituto = estorbo(ctx); contar(N().logMalhumorado(ctx.sustituto.name, ctx.b.name)); },
});
// Un enemigo terminó de Cargar contra un compañero a 3″ o menos del Mastín, que está libre: carga contra él
const defensores = e => { const l = enemigosEn(e).filter(o => esBA(o) && o.team !== e.team); return !l.length ? [] : B.suyos(1 - e.team).filter(m => esMastin(m) && !enemigosEn(m).length && l.some(o => o.id !== m.id && opGap(o, m) <= B.ALCANCE_MASTIN + 1e-9) && !!sitioCarga(m, e)); };
// Dónde acabaría cargando `m` contra `e` con `max`″: [x, y, capa], o null
export function sitioCarga(m, e, max = RULES.moves.charge.allow(m)) {
  const R = opR(m), capa = opLayer(e), a0 = Math.atan2(m.y - e.y, m.x - e.x);
  useBase(R);
  for (const g of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) for (const s of [0.4, 0.8]) {
    const d = R + opR(e) + s, p = nearestFree(e.x + Math.cos(a0 + g) * d, e.y + Math.sin(a0 + g) * d, m.id, capa, 0.5);
    if (!p || !enControl({ ...m, x: p[0], y: p[1], z: e.z || 0 }, e)) continue;
    const r = planRoute(m, p[0], p[1], 0, max, max, true, capa);
    if (r && !r.partial && !clampPath(r, max).clamped) return [p[0], p[1], capa];
  }
  return null;
}
let flujo = null;                                       // quien mueve (la computadora) espera a que termine
export const esperarBA = () => flujo || Promise.resolve();
alMover.push((op, tipos) => {
  if (!tray || h.enLinea() || tray.ini === null || flujo || !tipos.includes('charge') || !op.alive || !B.juegaBA(1 - op.team)) return;
  if (!candidatos(tray, 'cargaBA', { op }).length) return;
  flujo = (async () => { if (!esDeLaIA(1 - op.team)) await h.asentado(); if (op.alive) await h.ventana('cargaBA', { op }); })()
    .catch(e => console.error('Bandaestirpe Acechante:', e)).finally(() => { flujo = null; });
});
registrarDisparador({
  id: 'defiendeBA', ardid: 'Malhumorado', momento: 'cargaBA', gratis: true, deFicha: true,
  quien: ctx => 1 - ctx.op.team, condicion: ctx => defensores(ctx.op).length > 0, ia: () => true,
  efecto: async ctx => {
    const e = ctx.op, antes = state.sel;
    for (const m of defensores(e)) {
      if (!e.alive || !m.alive) break;
      const max = RULES.moves.charge.allow(m);
      let fue = false;
      if (esDeLaIA(m.team)) { const p = sitioCarga(m, e); fue = !!p && !!ganchos.moverLibre && ganchos.moverLibre(m, p[0], p[1], max, N().logDefiende, null, true, true); await h.asentado(); }
      else fue = await mover(m, { max, cargar: true, trepa: true, rotulo: [T.mover.nombre.charge, T.mover.destino.gratis], valida: aqui => enControl(aqui, e) ? null : 'mastinSitio', texto: N().defiendePista(m.name, e.name), log: N().logDefiende }) !== null;
      if (fue && m.order === 'conceal') { m.order = 'engage'; h.registro(T.orden.pasaATrabarse(m.name)); }
    }
    state.sel = esDeLaIA(e.team) ? null : antes && antes.alive ? antes : null; state.target = null;
    h.redibujar();
  },
});

/* =========================================== al caer alguien =========================================== */
const asesino = op => OPS.find(o => o.id === op.incapacitadoPor) || null;
registrarDisparador({
  id: 'vengarBA', ardid: A.vengar, momento: 'incapacitado',
  quien: ctx => ctx.op.team,
  condicion: ctx => { const k = asesino(ctx.op); return esBA(ctx.op) && !ctx.op.alive && !!k && k.alive && k.team !== ctx.op.team && !B.vengarA(ctx.op.team) && B.suyos(ctx.op.team).length > 0; },
  ia: ctx => asesino(ctx.op).wounds >= 5,
  efecto: ctx => { const k = asesino(ctx.op); B.ponerVenganza(ctx.op.team, k.id); contar(N().logVengar(k.name)); },
});
// Mientras se resuelve un disparo (Área, Ráfaga, Salva), la presa caída espera: se elige otra al acabar la acción
let disparando = false;
export const empezarDisparoBA = () => { disparando = true; };
export const acabarDisparoBA = () => { disparando = false; };
// Cayó la presa marcada: Chillido de victoria y otra presa
export async function trasPresaBA() {
  if (disparando || !tray) return;
  for (const s of [0, 1]) {
    const p = B.presaDe(s);
    if (!p || p.alive) continue;
    B.ponerPresa(s, null);
    const n = B.deClave(s, 'negociamuertes');
    if (!n) continue;
    const ia = esDeLaIA(s) || h.enLinea(), c = B.paraVictoria(s), sigue = B.rivales(s).length > 0;
    if (c.length) {
      if (!ia) await h.asentado();
      const mejor = [...c].sort((x, y) => PRIORIDAD.indexOf(claveBA(x)) - PRIORIDAD.indexOf(claveBA(y)))[0];
      const id = ia ? mejor.id : await elegirOpcion({ titulo: N().victoria, quien: n.name, texto: N().victoriaTexto(p.name), porDefecto: 'no', opciones: [...c.map(etiqueta), { id: 'no', etiqueta: N().ninguno }] });
      const o = c.find(x => x.id === id);
      if (o) { o.victoriaBA = true; contar(N().logVictoria(n.name, o.name)); sonar('ardid'); }
    }
    if (sigue) await elegirPresa(s, true);
    h.redibujar();
  }
}
// a quién le sirve más repetir un dado para siempre
const PRIORIDAD = ['largavista', 'cazaarquero', 'tiradorPesado', 'pistolero', 'sangrefria', 'acechador', 'negociamuertes', 'rastreador', 'combatiente', 'cortapieles', 'mastin'];

/* =========================================== fase de estrategia =========================================== */
export const tienePresa = s => B.juegaBA(s) && !!B.deClave(s, 'negociamuertes');
// La que elegiría la computadora: la que más de los suyos ven, y mejor si está herida o es peligrosa
export function mejorPresa(s) {
  const mios = B.suyos(s), nota = e => mios.reduce((n, o) => n + (B.ve(o, e) ? 1 : opGap(o, e) <= 10 ? 0.5 : 0), 0) + 0.15 * (e.apl || 0) + 1.5 * (1 - e.wounds / e.maxW) - 0.03 * e.wounds;
  return B.rivales(s).map(e => [e, nota(e)]).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || null;
}
// Ordenar la muerte: a quién marcan. otra: cayó la anterior. true si quedó marcado
export async function elegirPresa(s, otra = false) {
  const c = B.rivales(s);
  if (!tienePresa(s) || !c.length) return false;
  let e = null;
  if (esDeLaIA(s) || (otra && h.enLinea())) e = mejorPresa(s);
  else {
    const ya = B.presaDe(s), id = await elegirOpcion({ titulo: N().presa, quien: B.deClave(s, 'negociamuertes').name, texto: otra ? N().presaOtra : N().presaTexto, porDefecto: 'no',
      opciones: [...c.map(o => ({ ...etiqueta(o), ...(ya && ya.id === o.id ? { detalle: `${vida(o)} · ${N().presaYa}` } : {}) })), { id: 'no', etiqueta: otra ? N().ninguno : T.vespid.volver }] });
    e = c.find(o => o.id === id) || null;
  }
  if (!e) return false;
  h.snapshot(); B.ponerPresa(s, e.id);
  contar(N().logPresa(TEAMNAME[s], e.name), false); sonar('ardid'); h.redibujar();
  return true;
}
// Acechante en la Preparación: cambia (o devuelve) la orden de un trabado
export function cambiarOrdenPI(s, id) {
  const op = B.trabados(s).find(o => o.id === id);
  if (!op) return false;
  h.snapshot();
  if (!B.alternarOrdenPI(s, op)) { h.hint(N().ordenTope); return false; }
  h.registro(T.orden.log(op.name, op.order)); h.redibujar();
  return true;
}
// Acechante al tocarle reaccionar: cambia la orden de uno y le toca al rival
export function acechar(op) {
  if (!B.puedeAcechar(op)) return false;
  h.snapshot();
  op.order = op.order === 'engage' ? 'conceal' : 'engage';
  contar(N().logAcecha(op.name, op.order), false);
  h.pasarTurno(op.team); state.target = null; h.redibujar();
  control.alTerminarActivacion();
  return true;
}
// Pantalla de ardides de tiroteo (inicio.js): los cuatro salen en la partida; aquí se dice cuándo
export const motivoArdidBA = (lado, nombre) => B.juegaBA(lado) && N().cuando[nombre] ? N().cuando[nombre] : null;

/* =========================================== en su activación: Carne, Trofeo, Escabullirse y Hurtar =========================================== */
export async function comerCarne(op) {
  if (!B.puedeCarne(op)) return false;
  h.snapshot();
  const listo = B.listoBA(op); B.gastarObjeto(op, 'carneBA');
  const v = Math.ceil(d6() / 2), antes = op.wounds;
  op.wounds = Math.min(op.maxW, op.wounds + v + 1);
  op.used.push('carneBA');                            // ya es el agente activado; su orden aún se elige
  h.registro(N().logCarne(op.name, v + 1, op.wounds - antes, listo), true); sonar('ardid'); h.redibujar();
  if (!esDeLaIA(op.team)) await ensenarDado({ titulo: T.equipo.nombre.carneBA, quien: op.name, dados: [v], texto: N().cura(op.wounds - antes, op.wounds, op.maxW) });
  h.redibujar();
  return true;
}
export function cobrarTrofeo(op) {
  if (!B.puedeTrofeo(op)) return false;
  h.snapshot();
  tray.trofeoBA = [0, 1].map(i => i === op.team || !!(tray.trofeoBA || [])[i]);
  op.trofeoBA = true; op.apl += 1; op.ap += 1; op.used.push('trofeoBA');
  contar(N().logTrofeo(op.name)); sonar('ardid'); h.redibujar();
  return true;
}
// Escabullirse: el botón lo prepara; el PM se gasta al confirmar el Retroceder
const retrocede = op => enemigosEn(op).length > 0 && puede(sinPagar(op), 'fallBack', OPS).ok;
export const puedeEscabullirse = op => esBA(op) && enMesa(op) && B.enSuActivacion(op) && ardidLibreBA(op.team, A.escabullirse) && retrocede(op) && op.ap >= 1;
ajustesCoste.push((op, accion, coste) => accion === 'fallBack' && state.escabulleBA === op.id && B.enSuActivacion(op) && ardidLibreBA(op.team, A.escabullirse) ? coste - 1 : undefined);
export function alternarEscabullirse(op) {
  state.escabulleBA = state.escabulleBA === op.id ? null : op.id; state.drag = null;
  state.moveType = state.escabulleBA ? 'fallBack' : 'reposition';
  h.hint(state.escabulleBA ? N().escabullePista(op.name) : N().escabulleNo); h.redibujar();
}
alMover.push((op, tipos) => { if (state.escabulleBA !== op.id || !tipos.includes('fallBack')) return; state.escabulleBA = null; pagarPM(op.team, A.escabullirse); });
// Hurtar: solo se ofrece si ahora mismo le abre una acción que sin él no puede hacer
const misiones = op => h.accionesMision(op).filter(id => id !== 'misionDejar' && puedeUnica(op, id, OPS, tray).ok);
export function abreHurtar(op) {
  if (!esBA(op) || !enMesa(op) || !B.enSuActivacion(op) || op.hurtaBA === act(op) || !ardidLibreBA(op.team, A.hurtar) || op.ap < 1) return [];
  const sin = misiones(op);
  op.hurtaBA = act(op);
  try { return misiones(op).filter(id => !sin.includes(id) && (!esMastin(op) || id === 'misionRecoger')); } finally { delete op.hurtaBA; }
}
export function hurtar(op) {
  h.snapshot();
  if (!pagarPM(op.team, A.hurtar)) return false;
  op.hurtaBA = act(op);
  contar(N().logHurtar(op.name), false); h.redibujar();
  return true;
}

/* =========================================== lo que dura y lo que se ve =========================================== */
// Lo que se acaba al terminar cualquier activación o reacción (terminarActivacion, panels.js; antes de contar la activación)
export function finActivacionBA(op) {
  if (!esBA(op)) return;
  finDisparoBA(op);
  if (op.trofeoBA) { op.apl = Math.max(1, op.apl - 1); delete op.trofeoBA; }
  for (const k of ['hurtaBA', 'furtivoBA', 'traerBA', 'asaltoBA']) delete op[k];
  if (state.escabulleBA === op.id) state.escabulleBA = null;
}
// Una ruta confirmada que aprovechó Brincar (input.js)
export function usarBrinco(op) { op.brincoBA = act(op); return N().logBrinca(op.name); }
// Antes de cada pintado: el marcador de Pech'ra que ya no vale
export function vigilarBA() {
  if (!tray || state.replay) return;
  for (const m of B.marcadoresPechra()) if (B.pechraCaduca(m)) { tray.marcadores = quitar(tray.marcadores, m.id); h.registro(N().logPechraFin); }
}
// Lo que contó en la tirada, para el registro y los sellos de la escena de combate
export function notasBA(a, b, w, shot = null) {
  if (!a || !b || a.team === b.team) return [];
  const out = [];
  if (esBA(a)) {
    const p = B.presaDe(a.team), v = B.vengarA(a.team);
    if (v && v.id === b.id) out.push('vengarBA'); else if ((p && p.id === b.id) || a.victoriaBA) out.push('presaBA');
    if (a.balaBA) out.push(a.balaBA);
    if (shot && shot.kind === 'concealed' && buscadoraAplica(w, shot) && B.pechraSobre(a.team, b)) out.push('pechraBA');
  }
  if (claveBA(b) === 'sangrefria' && w.dmgC > w.dmgN) out.push('robustoBA');
  return out;
}
// Al empezar una partida
export function prepararBA(esGranada) {
  for (const k of ['presaBA', 'vengarBA', 'ordenBA', 'perforanteBA', 'toxinasBA', 'carneBA', 'listoBA']) tray[k] = [null, null];
  tray.trofeoBA = [false, false]; disparando = false; pone = null; state.escabulleBA = null;
  for (const o of OPS) if (esMastin(o)) { o.weapons = o.weapons.filter(k => !esGranada(k)); if (!o.weapons.includes(o.weapon)) o.weapon = o.weapons[0]; delete o.granadas; }      // Bestia: solo las armas de su ficha
}
// Lo que se ve de cada agente, suyo o enemigo: [{ id, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosBA(op) {
  if (!tray || !enMesa(op)) return [];
  const E = N().estado, out = [], pon = id => out.push({ id, titulo: E[id][0], texto: E[id][1] }), r = 1 - op.team;
  if (B.juegaBA(r)) {
    const p = B.presaDe(r), v = B.vengarA(r);
    if (p && p.id === op.id) pon('presa');
    if (v && v.id === op.id) pon('venganza');
    if (B.pechraSobre(r, op)) pon('pechra');
  }
  if (!esBA(op)) return out;
  if (op.victoriaBA) pon('victoria');
  if (B.energizado(op)) pon('energia');
  if (B.conLargaVista(op)) pon('vista');
  if (op.trofeoBA) pon('trofeo');
  if (op.hurtaBA === act(op) && op.ready) pon('hurta');
  return out;
}
export const etiquetasBA = op => estadosBA(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');
// Los sitios libres a `max`″ o menos, fuera de zonas de control enemigas (la computadora)
export function sitiosLibres(op, max, trepa = false) {
  const R = opR(op), capa = opLayer(op), out = [];
  useBase(R);
  for (const d of [max - 0.05, max * 0.6]) for (let k = 0; k < 16; k++) {
    const a = Math.PI * k / 8, p = nearestFree(op.x + Math.cos(a) * d, op.y + Math.sin(a) * d, op.id, capa, 0.5);
    if (!p || foesNear(p[0], p[1], op.team, op.id, R, op.z || 0).length) continue;
    const r = planRoute(op, p[0], p[1], 0, trepa ? max : -1, max, false, capa);
    if (r && !r.partial && !clampPath(r, max).clamped) out.push(p);
  }
  return out;
}

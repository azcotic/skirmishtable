/**
 * La Legión de los Condenados en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y dados a la vista. Las reglas puras
 * (reserva, Manifestación, Piromortis) están en src/game/legion.js; lo que se toca y se dibuja en el mapa, en src/ui/legion-mapa.js; la
 * computadora, en src/ui/legion-ia.js. Textos en src/i18n/es.js (T.legion, T.ardidDesc, T.equipo).
 *
 * Piromortis: nivel 2, LPA 3 y reaccionar con cualquier orden; nivel 3, dos Disparar (uno con bólter) o dos Combatir y +1 a los dos
 *   Daños; nivel 4, chequeo de desmaterializarse al acabar la activación en que incapacitó a alguien (finActivacionLC).
 * Ardides de estrategia: Proyectiles de condenación, Fuerza sobrenatural (los dos cambian el arma), Rencor ardiente (tras tirar, antes de
 *   repetir) y Apariciones inmortales (inicio.js). De tiroteo: Sembrar el miedo (al incapacitar), Mártires eternos (al acabar la
 *   activación), Formas espectrales (botón de la barra; input.js, planAtraviesa) y La ira del Emperador (tras tirar).
 * Equipo: Proyectiles Aparición (al disparar), Lector del Tarot imperial (inicio.js), Sellos de execración (ardides.js, sellosExtra) y
 *   Llamas fantasmales (al cargar un enemigo).
 * Fichas: Anclado en la realidad, Aura de hierro (la misma de los Ángeles), Vexila Mortis (botón, y ventana al materializarse), Portador
 *   del icono, Vanguardia llameante y Venganza llameante (legion-mapa.js).
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos. En línea funcionan la reserva, los
 *   marcadores, la Vexila, los niveles y el chequeo de desmaterializarse (con los dados compartidos).
 */
import { enControl } from '../engine/control.js';
import { TEAMNAME, WPN } from '../config.js';
import { ajustesArma, critDesde, d6, reglasOp } from '../engine/dice.js';
import { aturdir, danarAgente } from '../engine/efectos.js';
import { opGap, opR } from '../engine/geometry.js';
import { BH, BW, DROPZONES, OPS } from '../engine/world.js';
import { aplExtraObjetivo } from '../engine/objetivos.js';
import { effMove } from '../engine/dice.js';
import { alMover, dobleAtaque, ordenAlReaccionar, puede, reaccionaOculto, sinPesada } from '../game/acciones.js';
import { MOMENTOS, activar, candidatos, registrarDisparador } from '../game/disparadores.js';
import { enTerritorio, geometria } from '../game/misiones.js';
import * as L from '../game/legion.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { habilidadDisponible, sellosExtra, ven } from './ardides.js';
import { control, esDeLaIA } from './control.js';
import { alCaer, alIncapacitar } from './nemesis.js';
import { celebrarRelanzo, elegirOpcion, elegirRelanzo } from './tirada.js';
import { sonar } from './sonido.js';
import { vibrar } from './tacto.js';

export const ARDID_LC = {
  condenacion: 'Proyectiles de condenación', rencor: 'Rencor ardiente', apariciones: 'Apariciones inmortales', fuerza: 'Fuerza sobrenatural',
  miedo: 'Sembrar el miedo', martires: 'Mártires eternos', formas: 'Formas espectrales', ira: 'La ira del Emperador',
};
export const COSTE_LC = 1;
const A = ARDID_LC, N = () => T.legion;
const { esLC, claveLC, enMesa, nivel, activoLC, equipoLC } = L;
const d3 = v => Math.ceil(v / 2);

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, ventana: async () => [],
  asentado: async () => {}, pasarTurno: () => {}, revisar: () => {}, rollFor: () => null, rolled: () => {}, fairNote: () => '', registrarMovimiento: () => {} };
export function conectarLegion(t, ayudas) { tray = t; Object.assign(h, ayudas); L.conectarReglasLC(t); }
export const trayLC = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreLC = (s, n) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= COSTE_LC;

/* =========================================== los dados, a la vista =========================================== */
// Los 1D3 de una regla ruedan sobre la mesa y caen; nadie tiene que tocar nada. malo(v): los que se pintan en rojo. Va en su propia capa
// (no en la tarjeta de decisiones), así no pisa una ventana que esté abierta.
const esc = s => String(s).replace(/<[^>]+>/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function mostrarDados({ titulo, quien, dados, malo = () => false, texto, ms = 1500 }) {
  if (typeof document === 'undefined' || !dados.length) return Promise.resolve();
  for (const v of document.querySelectorAll('.lc-dados')) v.remove();
  const e = document.createElement('div'), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  e.className = 'lc-dados'; e.setAttribute('role', 'status');
  const caras = rueda => dados.map((v, i) => `<span class="tdado${rueda ? ' rueda' : malo(v) ? ' lc-malo cae' : ' cae'}" style="--n:${i}">${rueda ? 1 + (v + i) % 3 : v}</span>`).join('');
  const pinta = rueda => { e.innerHTML = `<b>${esc(titulo)}</b><small>${esc(quien)}</small><div class="tdados">${caras(rueda)}</div><p>${rueda ? '&nbsp;' : esc(texto)}</p>`; };
  pinta(!quieto); document.body.appendChild(e); sonar('dados');
  return new Promise(fin => setTimeout(() => {
    pinta(false);
    const mal = dados.some(malo);
    sonar(mal ? 'baja' : 'pv'); vibrar(mal ? [40, 50, 80] : 25);
    setTimeout(() => { e.classList.add('sale'); fin(); setTimeout(() => e.remove(), 700); }, ms);
  }, quieto ? 0 : 560));
}

/* =========================================== Piromortis =========================================== */
reaccionaOculto.push(op => nivel(op) >= 2);
ordenAlReaccionar.push(op => claveLC(op) === 'sargento');                                       // Anclado en la realidad
dobleAtaque.push(op => nivel(op) >= 3);
sinPesada.push(op => claveLC(op) === 'incinerador' && L.enSuLlegada(op));                       // Vanguardia llameante
aplExtraObjetivo.push(op => claveLC(op) === 'anciano' ? 1 : 0);                                 // Portador del icono
reglasOp.push(op => claveLC(op) === 'sargento' ? { aura: !!habilidadDisponible(op, 'danoNormal') } : null);   // Aura de hierro
const tieneRegla = (w, r) => w.rules.some(x => x.split(' ')[0] === r);
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || !esLC(a)) return w;
  const n = nivel(a);
  let x = w;
  const con = r => { x = { ...x, rules: [...x.rules, r] }; };
  if (n >= 3) x = { ...x, dmgN: x.dmgN + 1, dmgC: x.dmgC + 1 };
  if (modo === 'disparo' && L.esBolter(w)) {
    if (b && b.team !== a.team && activoLC(a.team, A.condenacion) && n >= b.apl && critDesde(x.rules) > 5) con('Lethal 5+');
    if (a.aparicion) { if (!tieneRegla(x, 'Saturate')) con('Saturate'); con('1" Devastating 1'); }
  }
  if (modo === 'combate' && w.type === 'M' && activoLC(a.team, A.fuerza) && x.atk < 5) x = { ...x, atk: x.atk + 1 };   // no al contraatacar
  return x;
});
// Cada enemigo que incapacita cuenta para el chequeo del nivel 4
alCaer.push((asesino, victima) => { if (esLC(asesino) && asesino.team !== victima.team) asesino.bajasLC = (asesino.bajasLC || 0) + 1; });

const cercaYVisibles = op => OPS.filter(e => enMesa(e) && e.team !== op.team && opGap(op, e) <= L.ALCANCE_FUEGO + 1e-9 && ven(op, e));
// Los que tienen que tirar el chequeo al acabar esta activación (también quien mató al contraatacar en la del rival)
const porChequear = () => OPS.filter(o => esLC(o) && enMesa(o) && o.bajasLC > 0 && nivel(o) >= 4);
let hecho = '';                                     // la activación cuyo final ya se resolvió
const claveFin = op => [tray.tp, op.id, op.activaciones || 0, !!op.reaccion].join();
const puedeMartires = op => esLC(op) && op.alive && !op.reaccion && op.order === 'engage' && enMesa(op) && ardidLibreLC(op.team, A.martires) && cercaYVisibles(op).length > 0;
export const hayFinLC = op => !!tray && !h.enLinea() && hecho !== claveFin(op) && (porChequear().length > 0 || (puedeMartires(op) && candidatos(tray, 'finLC', { op }).length > 0));
// Antes de terminar una activación o reacción: el chequeo de desmaterializarse y, si lo aguanta, Mártires eternos
export async function finLC(op) {
  hecho = claveFin(op);
  await h.asentado();
  for (const o of porChequear()) await chequear(o);
  if (puedeMartires(op)) await h.ventana('finLC', { op });
  h.redibujar();
}
const partesDano = danos => danos.map(d => N().sufre(d.op.name, d.d) + (d.op.alive ? '' : T.heridas.incapacitado)).join(' ');
async function chequear(op) {
  const n = op.bajasLC, cola = Array.from({ length: n }, d6), en = cercaYVisibles(op), dados = cola.map(d3), cae = dados.includes(1);
  op.bajasLC = 0;
  await mostrarDados({ titulo: N().chequeo, quien: op.name, dados, malo: v => v === 1, texto: cae ? N().chequeoCae : N().chequeoAguanta, ms: 1700 });
  const r = L.desmaterializar(op, n, en, () => cola.length ? cola.shift() : d6());
  for (const x of r.danos) if (!x.op.alive) alIncapacitar(op, x.op);
  op.bajasLC = 0;
  contar(N().logChequeo(op.name, dados.join(', '), cae) + (cae ? ' ' + partesDano(r.danos) : ''));
  h.redibujar(); h.revisar();
}
// En línea: con los dados compartidos y sin ventanas, al terminar la activación (panels.js, terminarActivacion)
function chequeoEnLinea(op) {
  const n = op.bajasLC, en = cercaYVisibles(op).map(e => e.id);
  h.rollFor({ k: 'desmaterialLC', by: op.id, n, en, tp: tray.tp }, (die, done, num) => {
    const r = L.desmaterializar(op, n, en.map(id => OPS.find(o => o.id === id)).filter(Boolean), die);
    contar(N().logChequeo(op.name, r.dados.join(', '), r.falla) + (r.falla ? ' ' + partesDano(r.danos) : '') + h.fairNote(num));
    h.rolled(num, done);
  });
}
// Lo que se acaba al terminar cualquier activación o reacción (terminarActivacion, panels.js)
export function finActivacionLC(op) {
  if (h.enLinea()) for (const o of porChequear()) chequeoEnLinea(o);
  for (const o of OPS) if (o.bajasLC) delete o.bajasLC;
  delete op.aparicion;
}
MOMENTOS.push('finLC', 'materializa', 'trasTirarLC', 'llamasLC');
registrarDisparador({
  id: 'martiresEternos', ardid: A.martires, momento: 'finLC',
  quien: ctx => ctx.op.team,
  condicion: ctx => puedeMartires(ctx.op),
  ia: ctx => { const en = cercaYVisibles(ctx.op); return ctx.op.wounds > 3 && (en.length > 1 || en.some(e => e.wounds <= 2)); },
  efecto: async ctx => {
    const op = ctx.op, lista = [op, ...cercaYVisibles(op)], cola = lista.map(d6);
    await mostrarDados({ titulo: A.martires, quien: op.name, dados: cola.map(d3), texto: lista.map((o, i) => `${o.id}: ${d3(cola[i])}`).join(' · ') });
    const danos = lista.map((o, i) => { danarAgente(o, d3(cola[i]), d6); if (!o.alive && o !== op) alIncapacitar(op, o); return { op: o, d: d3(cola[i]) }; });
    op.bajasLC = 0;
    contar(N().logMartires(op.name) + ' ' + partesDano(danos));
    h.redibujar(); h.revisar();
  },
});

/* =========================================== Vexila Mortis =========================================== */
const ancianoDe = s => OPS.find(o => o.team === s && enMesa(o) && claveLC(o) === 'anciano') || null;
const sinActuar = op => !(op.used || []).length && op.ap >= op.apl;
// recien: acaba de materializarse. SUPUESTO: el Anciano se ve y está a 6″ de sí mismo, así que también puede usarla sobre él
export function puedeVexila(op, recien = false) {
  if (!tray || !enMesa(op) || !op.ready || op.reaccion || !L.puedeSubir(op) || L.usadoPI('vexilaTP', op.team) || !(recien || sinActuar(op))) return false;
  const an = ancianoDe(op.team);
  return !!an && (an === op || (opGap(an, op) <= L.ALCANCE_VEXILA + 1e-9 && ven(an, op)));
}
function ponerVexila(op) {
  L.marcarPI('vexilaTP', op.team);
  op.vexilaTP = tray.tp;
  L.sincronizarNivel(op);
  contar(N().logVexila(op.name, nivel(op)), false); sonar('ardid');
}
export function usarVexila(op) { if (!puedeVexila(op)) return; h.snapshot(); ponerVexila(op); h.redibujar(); }
registrarDisparador({
  id: 'vexilaMaterializa', ardid: 'Vexila Mortis', momento: 'materializa', gratis: true, deFicha: true,
  quien: ctx => ctx.op.team, condicion: ctx => puedeVexila(ctx.op, true), ia: ctx => nivel(ctx.op) < 3, efecto: ctx => ponerVexila(ctx.op),
});
registrarDisparador({                               // la computadora, al activar a un agente; a ti te sale como botón
  id: 'vexilaActiva', ardid: 'Vexila Mortis', momento: 'inicioActivacion', gratis: true, deFicha: true,
  quien: ctx => esDeLaIA(ctx.op.team) ? ctx.op.team : null, condicion: ctx => puedeVexila(ctx.op), ia: ctx => nivel(ctx.op) < 3, efecto: ctx => ponerVexila(ctx.op),
});

/* =========================================== tras tirar los dados de ataque =========================================== */
// ¿Está `e` en el territorio de `s`? (basta con parte de la peana)
const enMiTerritorio = (s, e) => DROPZONES.length > 1 && enTerritorio(geometria(BW, BH, DROPZONES), s, e.x, e.y, -opR(e));
/**
 * Un agente de la Legión acaba de tirar sus dados de ataque (secuenciaDisparo y doFight, panels.js), antes de las repeticiones:
 * Rencor ardiente (solo al disparar o combatir) y La ira del Emperador (también al contraatacar).
 * d: { op, rival, modo: 'disparo' | 'combate' | 'contraataque', roll, hit, w, fijos: Set | null, die }
 * Devuelve { w, fijos, cambio }: el arma (con la repetición que gane), los dados que ya no se repiten y si algún dado cambió.
 */
export async function trasTirarLC(d) {
  let { w, fijos } = d, cambio = false;
  const { op, rival, roll, hit, die } = d, cd = critDesde(w.rules), exito = v => v !== 1 && (v >= cd || v >= hit), critico = v => v !== 1 && v >= cd;
  const puedeR = () => roll.dice.map((v, i) => !exito(v) && !(fijos && fijos.has(i)));
  const exitos = roll.dice.filter(exito).length + (roll.acc || 0);
  if (d.modo !== 'contraataque' && rival.team !== op.team && L.puntosRencor(op.team) > 0 && exitos < nivel(op) && puedeR().some(Boolean)) {
    const libres = roll.dice.map((v, i) => i).filter(i => puedeR()[i]), quedan = L.puntosRencor(op.team);
    const is = esDeLaIA(op.team) ? [libres.sort((x, y) => roll.dice[x] - roll.dice[y])[0]]
      : await elegirRelanzo({ regla: 'Balanced', nombre: N().rencorTitulo(quedan), quien: op.name, arma: w.name, dados: roll.dice, exito: roll.dice.map(exito), puede: puedeR(), fuera: { seguros: roll.acc } });
    if (Array.isArray(is) && is.length) {
      const antes = [...roll.dice], i = is[0];
      L.anotar('rencorLC', op.team, L.cuenta('rencorLC', op.team) + 1);
      roll.dice[i] = die(); cambio = true;
      fijos = new Set([...(fijos || []), i]);
      h.registro(N().logRencor(op.name, antes[i], roll.dice[i], L.puntosRencor(op.team)), true);
      if (!esDeLaIA(op.team)) await celebrarRelanzo({ titulo: A.rencor, quien: op.name, antes, dados: roll.dice, cuales: [i], exito, critico, fuera: { seguros: roll.acc } });
    }
  }
  if (puedeR().some(Boolean) && enMiTerritorio(op.team, rival)) {
    const ctx = { op, rival, fallos: puedeR().filter(Boolean).length, regla: null };
    await h.ventana('trasTirarLC', ctx);
    if (ctx.regla && !w.rules.includes(ctx.regla)) {
      w = { ...w, rules: [...w.rules, ctx.regla] };
      roll.porRepetir = { regla: ctx.regla, puede: puedeR() };        // lo elige el jugador (repetirPorArma)
    }
  }
  return { w, fijos, cambio };
}
registrarDisparador({
  id: 'iraEmperador', ardid: A.ira, momento: 'trasTirarLC',
  quien: ctx => ctx.op.team, condicion: ctx => esLC(ctx.op) && ctx.fallos > 0,
  ia: ctx => ctx.fallos >= 2,
  efecto: ctx => { ctx.regla = L.enSuLlegada(ctx.op) ? 'Relentless' : 'Ceaseless'; h.registro(N().logIra(ctx.op.name, ctx.regla === 'Relentless'), true); },
});

/* =========================================== ardides de tiroteo =========================================== */
const asustables = v => L.cercaDe(v, L.ALCANCE_MIEDO).filter(o => o.team === v.team && !o.aturdido && (ven(v, o) || ven(o, v)));
registrarDisparador({
  id: 'sembrarMiedo', ardid: A.miedo, momento: 'incapacitado',
  quien: ctx => { const k = OPS.find(o => o.id === ctx.op.incapacitadoPor); return esLC(k) && k.team !== ctx.op.team ? k.team : null; },
  condicion: ctx => !ctx.op.alive && asustables(ctx.op).length > 0,
  ia: ctx => asustables(ctx.op).some(o => o.ready),
  efecto: async ctx => {
    const c = asustables(ctx.op), k = OPS.find(o => o.id === ctx.op.incapacitadoPor);
    let e = [...c].sort((a, b) => b.ready - a.ready || b.apl - a.apl || b.wounds - a.wounds)[0];
    if (c.length > 1 && !esDeLaIA(k.team)) {
      const id = await elegirOpcion({ titulo: A.miedo, quien: k.name, texto: N().miedoElige(ctx.op.name), porDefecto: e.id,
        opciones: c.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H · ${T.ficha.stat.lpa} ${o.apl}` })) });
      e = c.find(o => o.id === id) || e;
    }
    contar(aturdir(e, ['Stun'], 1) ? N().logMiedo(e.name) : N().logMiedoNada(e.name), false);
    h.redibujar();
  },
});
// Formas espectrales: el movimiento se prepara con el botón y el PM se gasta al confirmarlo (input.js). Dura esa acción
const pagadaFormas = op => ((tray.ardidesT || [])[op.team] || []).includes(A.formas) && op.formasTP === tray.tp;
export const puedeFormas = op => !!tray && esLC(op) && enMesa(op) && op.ready && !op.reaccion && (pagadaFormas(op) || ardidLibreLC(op.team, A.formas));
export const maxFormas = (op, tipo) => tipo === 'dash' ? 3 : Math.max(4, effMove(op) - 2) + (tipo === 'charge' ? 2 : 0);
export function pagarFormas(op) {
  if (!pagadaFormas(op)) activar(tray, op.team, A.formas, false, COSTE_LC);
  delete op.formasTP; state.atraviesa = null;
  return N().logFormas(op.name);
}
const puedeMoverse = op => ['reposition', 'dash', 'fallBack', 'charge'].some(a => puede(op, a, OPS).ok);
export const formasAhora = op => puedeFormas(op) && puedeMoverse(op);
export function alternarFormas(op) {
  state.atraviesa = state.atraviesa === op.id ? null : op.id; state.drag = null;
  h.hint(state.atraviesa ? N().formasPista : N().formasNo); h.redibujar();
}
// Pantalla de ardides de tiroteo (inicio.js): null si no es de este comando; el motivo por el que ahora no, o '' si se puede
export function motivoArdidLC(lado, nombre) {
  if (![A.miedo, A.martires, A.formas, A.ira].includes(nombre) || !L.juegaLC(lado)) return null;
  if (!ardidLibreLC(lado, nombre)) return N().sinArdid;
  const op = state.sel;
  return nombre === A.formas && op && op.team === lado && formasAhora(op) ? '' : N().cuando[nombre];
}
export const ardidDesdePantallaLC = () => { if (state.sel && state.atraviesa !== state.sel.id) alternarFormas(state.sel); };

/* =========================================== equipo =========================================== */
registrarDisparador({
  id: 'proyectilesAparicion', ardid: 'Proyectiles Aparición', momento: 'elegirBlanco', gratis: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && esLC(ctx.a) && equipoLC(ctx.a.team, 'proyectilesAparicion') && !L.usadoPI('aparicionTP', ctx.a.team) && L.esBolter(WPN[ctx.a.weapon]),
  ia: () => true,
  efecto: ctx => { L.marcarPI('aparicionTP', ctx.a.team); ctx.a.aparicion = true; h.registro(N().logAparicion(ctx.a.name), true); },
});
export function finDisparoLC(op) { if (op) delete op.aparicion; }       // dura esa acción de Disparar
sellosExtra.push((op, equipo) => esLC(op) && equipo(op.team, 'sellosExecracion') ? N().logSellos(op.name) : null);
// Llamas fantasmales: un enemigo acaba de Cargar junto a uno de la Legión. La computadora que carga espera a que se resuelva
let quemando = null;
export const esperarLlamas = () => quemando || Promise.resolve();
const cercados = op => OPS.filter(o => enMesa(o) && esLC(o) && o.team !== op.team && enControl(op, o));
alMover.push((op, tipos) => {
  const s = 1 - op.team;
  if (!tray || h.enLinea() || tray.ini === null || !tipos.includes('charge') || !op.alive || !equipoLC(s, 'llamasFantasmales') || L.usadoPI('llamasTP', s) || !cercados(op).length) return;
  if (!tray.pve && !candidatos(tray, 'llamasLC', { op }).length) return;
  quemando = (async () => {
    await h.asentado();
    if (!op.alive || !cercados(op).length) return;
    if (tray.pve) await quemar(op); else await h.ventana('llamasLC', { op });   // contra el entorno, sola: su turno no se para a preguntar
  })().catch(e => console.error('Legión de los Condenados:', e)).finally(() => { quemando = null; });
});
async function quemar(op) {
  L.marcarPI('llamasTP', 1 - op.team);
  const v = d6();
  await mostrarDados({ titulo: T.equipo.nombre.llamasFantasmales, quien: op.name, dados: [d3(v)], texto: N().sufreCorto(d3(v)), ms: 1100 });
  danarAgente(op, d3(v), d6);
  if (!op.alive && cercados(op)[0]) op.incapacitadoPor = cercados(op)[0].id;
  contar(N().logLlamas(op.name, d3(v)) + (op.alive ? '' : T.heridas.incapacitado));
  if (!op.alive) { h.pasarTurno(op.team); if (state.sel === op) state.sel = null; }
  h.redibujar(); h.revisar();
  if (!op.alive) { control.alComprobarFin(); control.alTerminarActivacion(); }
}
registrarDisparador({
  id: 'llamasFantasmales', ardid: 'Llamas fantasmales', momento: 'llamasLC', gratis: true,
  quien: ctx => 1 - ctx.op.team, condicion: ctx => ctx.op.alive && !L.usadoPI('llamasTP', 1 - ctx.op.team), ia: () => true,
  efecto: ctx => quemar(ctx.op),
});

/* =========================================== fase de estrategia =========================================== */
// Lector del Tarot imperial, al empezar cada fase de estrategia: 3D6; dos iguales, 1 PM. Se acaba con tres iguales o al ganar 2 PM
export const tarotDe = s => { const t = tray && (tray.tarotLC || [])[s]; return t && t.tp === tray.tp ? t : null; };
export function tirarTarot(s) {
  if (!tray || !L.juegaLC(s) || !equipoLC(s, 'lectorTarot') || tarotDe(s)) return;
  const antes = (tray.tarotLC || [])[s];
  if (antes && antes.fin) return;
  const dados = [d6(), d6(), d6()], iguales = 4 - new Set(dados).size, pm = iguales >= 2 ? 1 : 0, total = ((antes && antes.total) || 0) + pm;
  tray.tarotLC = [0, 1].map(i => i === s ? { tp: tray.tp, dados, pm, total, fin: iguales === 3 || total >= 2 } : (tray.tarotLC || [])[i] ?? null);
  tray.cp[s] += pm;
  h.registro(N().logTarot(TEAMNAME[s], dados.join(' '), pm, tray.tarotLC[s].fin), !!pm);
}
// Apariciones inmortales: un agente en la mesa recupera hasta su nivel de Piromortis. true si se usó
const sanables = s => OPS.filter(o => enMesa(o) && o.team === s && esLC(o) && o.wounds < o.maxW);
export const haySanables = s => sanables(s).length > 0;
export const cura = op => Math.min(op.maxW - op.wounds, nivel(op));
export function sanar(op) { const n = cura(op); op.wounds += n; contar(N().logSana(op.name, n), false); sonar('ardid'); }
export async function aparicionesInmortales(s) {
  const c = sanables(s).sort((a, b) => cura(b) - cura(a) || a.wounds - b.wounds);
  if (!c.length) return false;
  const id = await elegirOpcion({ titulo: A.apariciones, quien: TEAMNAME[s], texto: N().sanaElige, porDefecto: 'no',
    opciones: [...c.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H · ${N().sanaCuanto(cura(o))}` })), { id: 'no', etiqueta: T.vespid.volver }] });
  const op = c.find(o => o.id === id);
  if (!op) return false;
  sanar(op);
  return true;
}

/* =========================================== lo demás =========================================== */
// Antes de cada pintado: la LPA del nivel de cada uno
export function vigilarLC() { if (tray) for (const o of OPS) if (o.alive && o.deployed !== false && esLC(o)) L.sincronizarNivel(o); }
// Al empezar una partida
export const prepararLC = () => { for (const k of ['manifLC', 'rencorLC', 'tarotLC', 'vexilaTP', 'aparicionTP', 'llamasTP']) tray[k] = [null, null]; hecho = ''; };
// Se materializó en este punto de inflexión: «Deshacer activación» no puede devolverlo a la reserva (sí el Deshacer de siempre)
export const llegoAhora = op => esLC(op) && op.llegoTP === tray.tp;
export const motivoReserva = op => op && op.reserva && L.esperaReserva(op) ? N().espera(op.name) : null;

// Lo que se ve de cada agente: [{ id, n?, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosLC(op) {
  if (!tray || !esLC(op) || !op.alive || op.deployed === false) return [];
  const E = N().estado, n = nivel(op), out = [{ id: 'nivel', n, titulo: E.nivel(n), texto: E.nivelTexto.slice(0, n).join(' ') }];
  if (op.reserva) out.push({ id: 'reserva', titulo: E.reserva[0], texto: E.reserva[1] });
  if (op.vexilaTP === tray.tp) out.push({ id: 'vexila', titulo: E.vexila[0], texto: E.vexila[1] });
  if (enMesa(op) && L.puntosRencor(op.team) > 0) out.push({ id: 'rencor', n: L.puntosRencor(op.team), titulo: E.rencor[0], texto: E.rencor[1] });
  return out;
}
export const etiquetasLC = op => estadosLC(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');

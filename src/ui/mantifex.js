/**
 * Los Mántifex en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y acciones únicas. Las reglas puras (TÚNEL, bajo tierra)
 * están en src/game/mantifex.js; lo que se toca y se dibuja en el mapa, en src/ui/mantifex-mapa.js; la computadora, en
 * src/ui/mantifex-ia.js. Textos en src/i18n/es.js (T.mantifex, T.ardidDesc, T.equipo, T.unicas).
 *
 * Reglas de facción: Excavar (acción única, y libre al reaccionar), TÚNEL e Instintos de depredador (dos Combatir por activación;
 *   reaccionan con cualquier orden, que pueden cambiar).
 * Ardides de estrategia: Muerte desde abajo, Emergencia entrelazada (el defensor ve sus dados y elige), Desaparición sibilina y
 *   Acechadores desde el túnel. De tiroteo: Evasión serpenteante (botón de Habilidad), Horror subterráneo (al empezar un combate: el
 *   defensor resuelve primero), Golpe cavador (al excavar) y Frenesí de muerte (al quedar incapacitado).
 * Equipo: cromatoesporas, sentidosAgudizados (inicio.js), sangreAcida (src/engine/dice.js, rasgo `acida`), carneMetamorfica.
 * Fichas: Cresta neurodepredadora, Enlace sináptico, Emboscada subterránea, Cazador hipersensorial, Comportamiento instintivo,
 *   Cascarón reforzado, Machacar* (src/engine/dice.js), Veneno*, Embestida tóxica y Saco dorsal distendido.
 * Lo que pide decisiones a mitad de una tirada o de una activación solo ocurre fuera de línea, como en los demás comandos.
 *
 * SUPUESTOS: Veneno se gana si un éxito crítico del arma hizo daño (texto en inglés; el PDF en español dice «algún daño con éxito», mal traducido), y solo
 *   una ficha por agente (el PDF en español dice «dos» en la Embestida tóxica, pero solo «si no tenía»). «Combatir» en Muerte desde
 *   abajo es solo cuando ataca. Emboscada subterránea: en un movimiento doble (Reposicionarse y Correr) se mira al terminar.
 */
import { enControl } from '../engine/control.js';
import { TEAMNAME } from '../config.js';
import { ajustesArma, ajustesDefensa, clasificarDefensa, d6, effSave, reduceMove, reglasOp, repiteDefensaValor, sinRepetirDefensa, sinRepetirTodo } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { opGap } from '../engine/geometry.js';
import { OPS } from '../engine/world.js';
import { saleCargando } from '../engine/movement.js';
import { ajusteAplTotal } from '../engine/objetivos.js';
import { camuflaje, firmaBlancos } from '../engine/shots.js';
import { ajustesCoste, alMover, cargarOculto, cargarTrabado, combatirDoble, ordenAlReaccionar, reaccionaOculto, vetoAccion } from '../game/acciones.js';
import { MOMENTOS, activar, candidatos, registrarDisparador } from '../game/disparadores.js';
import { UNICAS, paExtraUnica, paUnica, unicasExtra, vetoUnica } from '../game/unicas.js';
import { cargasDe } from '../game/misiones.js';
import * as M from '../game/mantifex.js';
import { RULES } from '../rules/index.js';
import { T, pulg } from '../i18n/es.js';
import { state } from '../state.js';
import { ven } from './ardides.js';
import { control, esDeLaIA } from './control.js';
import { ganchos } from './saurios-plan.js';
import { alIncapacitar } from './nemesis.js';
import { celebrarRelanzo, elegirOpcion, elegirRelanzo } from './tirada.js';

export const ARDID_MX = {
  muerte: 'Muerte desde abajo', emergencia: 'Emergencia entrelazada', sibilina: 'Desaparición sibilina', acechadores: 'Acechadores desde el túnel',
  evasion: 'Evasión serpenteante', horror: 'Horror subterráneo', cavador: 'Golpe cavador', frenesi: 'Frenesí de muerte',
};
const A = ARDID_MX, N = () => T.mantifex;
const { esMX, claveMX, enMesa, enTunel, activoMX, equipoMX, juegaMX } = M;
const d3 = () => Math.ceil(d6() / 2);

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, ventana: async () => [],
  asentado: async () => {}, pasarTurno: () => {}, revisar: () => {}, terminar: () => {}, luchar: async () => {}, rollFor: () => null, rolled: () => {}, fairNote: () => '',
  usarUnica: () => {}, mision: () => null, empezarSalida: () => {}, emboscadaIA: async () => {}, puedeEmboscarIA: () => false };
export function conectarMantifex(t, ayudas) { tray = t; Object.assign(h, ayudas); M.conectarReglasMX(t); }
export const trayMX = () => tray;
const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const enemigosEn = op => OPS.filter(e => enMesa(e) && e.team !== op.team && enControl(op, e));
const dado = (op, n) => Array.from({ length: n }, d3);

/* =========================================== Instintos de depredador =========================================== */
combatirDoble.push(esMX);
reaccionaOculto.push(esMX);
ordenAlReaccionar.push(esMX);

/* =========================================== bajo tierra y Excavar =========================================== */
vetoAccion.push(op => op.bajoTierra ? (op.reserva ? 'reserva' : 'bajoTierra') : null);   // reserva: Legión de los Condenados
reduceMove.push(op => op && op.excavo === 1 ? 2 : 0);
const hizoMision = op => (op.used || []).some(u => u.startsWith('unica:mision'));
const hizo = (op, id) => (op.used || []).includes('unica:' + id);
paExtraUnica.push((op, id) => {
  if (id === 'excavar') return op.reaccion ? -1 : 0;                                   // reaccionando, Excavar es libre
  return UNICAS[id].mision && id !== 'misionDejar' && M.crestaCerca(op) ? 1 : 0;       // Cresta neurodepredadora
});
vetoUnica.push((op, id) => {
  if (op.reserva) return 'reserva';
  if (op.bajoTierra && id !== 'excavar' && id !== 'embestidaToxica') return 'bajoTierra';
  if (UNICAS[id].mision && esMX(op) && op.reaccion && hizo(op, 'excavar')) return 'reaccionExcavo';
  if (!UNICAS[id].mantifex) return null;
  if (id === 'excavar') {
    if (hizo(op, id)) return 'yaHecha';
    if (op.reaccion && hizoMision(op)) return 'reaccionMision';
    const m = h.mision();
    if (m && cargasDe(m, op.id).length) return 'excavarCarga';
    if (op.bajoTierra) return !M.marcasTunel(op.team).length ? 'sinTunel' : M.sitiosSalida(op).length ? null : 'sinSitioTunel';
    return enTunel(op) ? null : 'fueraTunel';
  }
  if (id === 'embestidaToxica') return hizo(op, id) ? 'yaHecha' : op.golpeCav ? 'golpeCavador' : blancosEmbestida(op).length ? null : 'sinBlancoEmbestida';
  if (id === 'sacoDorsal') return hizo(op, id) ? 'yaHecha' : null;
  return null;
});
function pagarUnica(op, id) { op.ap -= paUnica(op, id); op.used.push('unica:' + id); }
const anotarExcavar = (op, como) => { op.excavo = como; op.excavoTP = tray.tp; };

// Golpe cavador: 1D3+1 a cada enemigo en su zona de control, antes de bajar o después de salir
MOMENTOS.push('excavar', 'emboscada');
registrarDisparador({
  id: 'golpeCavador', ardid: A.cavador, momento: 'excavar',
  quien: ctx => ctx.op.team,
  condicion: ctx => esMX(ctx.op) && ctx.op.alive && !hizo(ctx.op, 'embestidaToxica') && enemigosEn(ctx.op).length > 0,
  ia: () => true,
  efecto: ctx => { ctx.op.golpeCav = true; danarCerca(ctx.op, enemigosEn(ctx.op), () => { const d = d3(); return [d + 1, `${d} + 1`]; }, N().logCavador(ctx.op.name)); },
});
function danarCerca(op, lista, tira, titulo) {
  const partes = lista.map(e => {
    const [n, txt] = tira();
    danarAgente(e, n, d6);
    if (!e.alive) alIncapacitar(op, e);
    return N().sufre(e.name, n, txt) + (e.alive ? '' : T.heridas.incapacitado);
  });
  contar(titulo + ' ' + partes.join(' '));
  setTimeout(() => h.revisar(), 40);
}
const ventanaExcavar = async op => { if (!h.enLinea() && tray.ini !== null && candidatos(tray, 'excavar', { op }).length) await h.ventana('excavar', { op }); };

// Baja al TÚNEL (acción única)
export async function enterrarse(op) {
  h.snapshot();
  pagarUnica(op, 'excavar');
  state.target = null; state.lastShot = null;
  await ventanaExcavar(op);
  if (!op.alive) { h.redibujar(); return; }
  bajarYa(op);
  h.redibujar();
}
export function bajarYa(op) { M.bajar(op); anotarExcavar(op, 2); contar(N().logBaja(op.name)); }
// Sale del TÚNEL en (x, y) (lo confirma src/ui/mantifex-mapa.js)
export async function salirDelTunel(op, x, y) {
  h.snapshot();
  pagarUnica(op, 'excavar');
  M.subir(op, x, y); anotarExcavar(op, 1);
  state.sel = op; state.target = null; state.lastShot = null;
  contar(N().logSale(op.name, pulg(RULES.moves.primary.allow(op))));
  h.redibujar();
  await ventanaExcavar(op);
  h.redibujar();
}

/* =========================================== acciones únicas =========================================== */
// A quién puede embestir el Garravil: visible y a 2″ (si está trabado, solo a los de su zona de control); bajo tierra, a quien esté en su TÚNEL
export function blancosEmbestida(op) {
  if (op.bajoTierra) return OPS.filter(e => enMesa(e) && e.team !== op.team && enTunel(e, op.team));
  const zona = enemigosEn(op);
  return zona.length ? zona : OPS.filter(e => enMesa(e) && e.team !== op.team && opGap(op, e) <= M.ALCANCE_EMBESTIDA + 1e-9 && ven(op, e));
}
export function darVenenoMX(a, b) { if (!b || !b.alive || b.venenoMX === 0 || b.venenoMX === 1) return false; b.venenoMX = a.team; return true; }
export async function embestir(op, elegido = null) {
  const c = blancosEmbestida(op), U = T.unicas.embestidaToxica;
  let e = elegido || c[0];
  if (!elegido && c.length > 1) {
    const id = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: op.bajoTierra ? N().embestidaAbajo : N().embestidaElige, porDefecto: null,
      opciones: [...c.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })), { id: 'no', etiqueta: T.vespid.volver }] });
    e = c.find(o => o.id === id);
  }
  if (!e) return;
  h.snapshot();
  const why = h.rollFor({ k: 'embestidaMX', by: op.id, at: e.id, tp: tray.tp, n: op.activaciones || 0 }, (die, done, n) => {
    pagarUnica(op, 'embestidaToxica');
    const d = Math.ceil(die() / 2);
    danarAgente(e, d + 2, die);
    const ficha = darVenenoMX(op, e);
    if (!e.alive) alIncapacitar(op, e);
    contar(N().logEmbestida(op.name, e.name, d, ficha) + (e.alive ? '' : T.heridas.incapacitado) + h.fairNote(n));
    h.rolled(n, done);
  });
  if (why) h.hint(why);
}
unicasExtra.push(op => esMX(op) && op.alive && op.ready && !op.bajoTierra && !op.evasion && ardidLibre(op.team, A.evasion) ? ['evasionSerpenteante'] : []);
export async function usarUnicaMX(op, id) {
  if (id === 'excavar') { if (op.bajoTierra) h.empezarSalida(op); else await enterrarse(op); return; }
  if (id === 'embestidaToxica') { await embestir(op); h.redibujar(); return; }
  if (id === 'sacoDorsal') {
    h.snapshot();
    pagarUnica(op, id);
    op.saco = true; M.ponerArmasMX(op);
    contar(N().logSaco(op.name), false); h.redibujar(); return;
  }
  if (id === 'evasionSerpenteante') { usarEvasion(op); h.redibujar(); }
}
// Saco dorsal distendido: se vacía al disparar el proyectil venenoso
export function finDisparoMX(a, arma) { if (a && a.saco && M.esProyectil(arma)) { delete a.saco; M.ponerArmasMX(a); h.registro(N().logSacoVacio(a.name)); } }

/* =========================================== armas =========================================== */
const herido = b => b.wounds < b.maxW;
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || (!esMX(a) && !esMX(b))) return w;
  let x = w;
  const con = r => { const k = r.split(' ')[0]; if (!x.rules.some(q => q.split(' ')[0] === k)) x = { ...x, rules: [...x.rules, r] }; };
  if (esMX(a)) {
    if (w.type === 'M' && modo === 'combate' && activoMX(a.team, A.muerte)) {                                  // Muerte desde abajo
      if (enTunel(a)) con('Ceaseless');
      if (a.excavo) con('Balanced');
    }
    if (claveMX(a) === 'combatiente' && b && b.team !== a.team && (herido(b) || b.retroTP === tray.tp)) con('Lethal 5+');   // Comportamiento instintivo
  }
  if (claveMX(b) === 'demoledor' && (x.dmgN >= 4 || x.dmgC >= 4))                                               // Cascarón reforzado
    x = { ...x, dmgN: x.dmgN >= 4 ? x.dmgN - 1 : x.dmgN, dmgC: x.dmgC >= 4 ? x.dmgC - 1 : x.dmgC };
  return x;
});
alMover.push((op, tipos) => { if (tray && tipos.includes('fallBack')) op.retroTP = tray.tp; });
reglasOp.push(op => esMX(op) && equipoMX(op.team, 'sangreAcida') ? { acida: true } : null);
cargarOculto.push(op => claveMX(op) === 'tremula' && !!op.excavo);                                              // Cazador hipersensorial

/* ---------- Veneno* ---------- */
const POISON = 'Ravener Poison*';
export const trasDisparoMX = (a, b, r) => esMX(a) && r.w && r.w.rules.includes(POISON) && r.critDano && darVenenoMX(a, b) ? ' ' + N().ficha(b.name) : '';
export function trasCombateMX(a, b, r) {
  let t = '';
  for (const [yo, rival, w, q] of [[a, b, r.wa, 0], [b, a, r.wb, 1]])
    if (esMX(yo) && w && w.rules.includes(POISON) && (r.pasos || []).some(p => p.quien === q && p.tipo === 'golpe' && p.con === 'crit' && p.dmg > 0) && darVenenoMX(yo, rival)) t += ' ' + N().ficha(rival.name);
  for (const p of r.pasos || []) {
    const yo = p.quien ? b : a, otro = p.quien ? a : b;
    if (p.traga) t += ' ' + T.campana.engulle(yo.name, otro.name, p.traga.v, p.traga.ok);      // Engullir* (Red Terror)
    if (p.machaca) t += ' ' + N().machaca(yo.name, p.machaca.yo, p.machaca.rival, p.machaca.mas);
    if (p.acida) t += ' ' + N().acida(otro.name, yo.name, p.acida.v, p.acida.ok)
      + (!p.acida.semilla ? '' : ' ' + (p.acida.semilla.rudo ? T.lobos.rudo(yo.name) : T.combateSL.semilla(yo.name, p.acida.semilla.dado, p.acida.semilla.ok)))
      + (!p.acida.furia ? '' : ' ' + (p.acida.furia === 'gana' ? T.fellgor.furiaGana(yo.name) : T.fellgor.furiaCae(yo.name)));
  }
  return t;
}
// Al activarse: 1D3 de daño a quien tenga la ficha y, con Carne metamórfica, un Mántifex recupera hasta 1D3 heridas
const empezo = o => (o.used && o.used.length) || o.ap < o.apl;
const conVeneno = o => (o.venenoMX === 0 || o.venenoMX === 1) && o.venenoMXTP !== tray.tp;
// (llego: si estaba herido justo antes de su primera acción; lo que reciba en ella no cuenta)
const conCarne = o => esMX(o) && equipoMX(o.team, 'carneMetamorfica') && o.carneTP !== tray.tp && !!o.llego && herido(o);
let tirando = false;
export function comprobarMX() {   // renderCard (panels.js), como los demás venenos
  if (tirando || !tray) return;
  const op = OPS.find(o => o.alive && o.deployed !== false && o.ready && !o.reaccion && empezo(o) && h.controla(o) && (conVeneno(o) || conCarne(o)));
  if (!op) return;
  tirando = true;
  const veneno = conVeneno(op), carne = conCarne(op);
  setTimeout(() => {
    const why = h.rollFor({ k: 'mantifex', by: op.id, at: op.id, tp: tray.tp, veneno, carne }, (die, done, n) => {
      tirando = false;
      if (!op.alive) { done(); return; }
      let t = '';
      if (carne) { const d = Math.ceil(die() / 2), antes = op.wounds; op.carneTP = tray.tp; op.wounds = Math.min(op.maxW, op.wounds + d); t += N().logCarne(op.name, d, op.wounds - antes) + ' '; }
      if (veneno) { const d = Math.ceil(die() / 2); op.venenoMXTP = tray.tp; danarAgente(op, d, die); t += N().logVeneno(op.name, d); }
      h.registro(t.trim() + (op.alive ? '' : T.heridas.incapacitado) + h.fairNote(n), true, true);
      h.rolled(n, done);
      if (!op.alive) { h.pasarTurno(op.team); control.alTerminarActivacion(); h.redibujar(); }
    });
    if (why) tirando = false;
  }, 0);
}

/* =========================================== defensa =========================================== */
// Camuflaje de cromatoesporas: si guarda una salvación por cobertura, guarda otra (un dado menos que tirar). No se suma a la mejora por
// terreno aventajado (what.alto). what.croma: esos dados ya vienen sin el guardado
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!esMX(b) || !w || w.type !== 'R' || !dfn.cover || ctx.what.alto || !equipoMX(b.team, 'cromatoesporas')) return null;
  if (ctx.what.croma) return { norm: dfn.norm + 1, guardados: (dfn.guardados || 0) + 1, nota: 'croma' };
  if (!(dfn.dice || []).length) return null;
  ctx.what.croma = true;
  const fuera = clasificarDefensa(dfn.dice.slice(-1), effSave(b), false);
  return { dice: dfn.dice.slice(0, -1), crit: dfn.crit - fuera.crit, norm: dfn.norm - fuera.norm + 1, guardados: (dfn.guardados || 0) + 1, nota: 'croma' };
});
// Acechadores desde el túnel: a más de 2″ de quien dispara, en el TÚNEL está tras cobertura (como terreno ligero)
camuflaje.push((b, gap) => esMX(b) && gap > 2 + 1e-9 && activoMX(b.team, A.acechadores) && enTunel(b));
firmaBlancos.push(() => [0, 1].map(s => activoMX(s, A.acechadores) ? 'ac' + s + M.marcasTunel(s).map(m => `${m.x},${m.y}`).join(' ') : '').join(''));
// Cresta neurodepredadora: ni dados de ataque ni de defensa se repiten a 3″ de un Primus enemigo; y su bando cuenta 1 LPA menos al
// disputar un marcador
sinRepetirTodo.push(op => M.crestaCerca(op));
sinRepetirDefensa.push(op => M.crestaCerca(op));
ajusteAplTotal.push((s, quienes) => quienes.some(o => M.crestaCerca(o)) ? -1 : 0);
// Emergencia entrelazada. En línea se resuelve sola: el resultado fallado más repetido (en el TÚNEL)
const conEmergencia = b => esMX(b) && activoMX(b.team, A.emergencia);
repiteDefensaValor.push((b, dados, salv, what, exito = v => v === 6 || (v !== 1 && v >= salv)) => {
  if (!h.enLinea() || !conEmergencia(b) || !enTunel(b)) return null;
  const f = dados.filter(v => !exito(v));
  return f.length ? f.sort((x, y) => f.filter(v => v === y).length - f.filter(v => v === x).length)[0] : null;
});
// Fuera de línea: el defensor ve sus dados y elige (secuenciaDisparo, panels.js). salva: cómo salva (salvaCon de dice.js).
// Devuelve { dados, repetidos } o null
export async function relanzoEmergencia(b, dados, die, salva) {
  if (!tray || h.enLinea() || !conEmergencia(b) || M.crestaCerca(b)) return null;
  const pasos = [...(enTunel(b) ? ['Ceaseless'] : []), ...(b.excavoTP === tray.tp ? ['Balanced'] : [])], hechos = new Set(), ia = esDeLaIA(b.team);
  for (const regla of pasos) {
    const puede = dados.map((v, i) => !salva.exito(v) && !hechos.has(i));
    if (!puede.some(Boolean)) continue;
    let is;
    if (ia) {
      const libres = dados.map((v, i) => i).filter(i => puede[i]), n = v => libres.filter(i => dados[i] === v).length, v = dados[[...libres].sort((x, y) => n(dados[y]) - n(dados[x]))[0]];
      is = regla === 'Ceaseless' ? libres.filter(i => dados[i] === v) : libres.slice(0, 1);
    } else is = await elegirRelanzo({ regla, quien: b.name, arma: A.emergencia, dados, exito: dados.map(salva.exito), puede });
    if (!Array.isArray(is) || !is.length) continue;
    const antes = [...dados];
    for (const i of is) { dados[i] = die(); hechos.add(i); }
    h.registro(N().logEmergencia(b.name, is.map(i => antes[i]).join(' '), is.map(i => dados[i]).join(' ')), true);
    if (!ia) await celebrarRelanzo({ titulo: A.emergencia, quien: b.name, antes, dados, cuales: is, exito: salva.exito, critico: salva.critico });
  }
  return hechos.size ? { dados, repetidos: hechos } : null;
}

/* =========================================== ardides de tiroteo =========================================== */
export const COSTE_MX = 1;
const ardidLibre = (s, n) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= COSTE_MX;
// Evasión serpenteante: hasta el final de su activación o reacción, Retroceder cuesta 1 PA menos y puede Cargar estando trabado
ajustesCoste.push((op, accion) => accion === 'fallBack' && op.evasion ? 1 : undefined);
cargarTrabado.push(op => !!op.evasion);
saleCargando.push(op => !!op.evasion);
function usarEvasion(op) {
  if (!ardidLibre(op.team, A.evasion)) { h.hint(N().sinArdid); return false; }
  h.snapshot();
  if (!activar(tray, op.team, A.evasion, false, COSTE_MX)) return false;
  op.evasion = true;
  contar(T.ventanaArdid.log(TEAMNAME[op.team], A.evasion, COSTE_MX) + ' ' + N().logEvasion(op.name), false);
  return true;
}
// Pantalla de ardides de tiroteo (inicio.js): null si no es de este comando; el motivo por el que ahora no, o '' si se puede
export function motivoArdidMX(lado, nombre) {
  if (![A.evasion, A.horror, A.cavador, A.frenesi].includes(nombre) || !juegaMX(lado)) return null;
  if (!ardidLibre(lado, nombre)) return N().sinArdid;
  if (nombre !== A.evasion) return N().cuando[nombre];
  const op = state.sel;
  return op && op.team === lado && esMX(op) && op.ready && enMesa(op) && !op.evasion ? '' : N().cuando[nombre];
}
export const ardidDesdePantallaMX = () => usarEvasion(state.sel);
registrarDisparador({
  id: 'horrorSubterraneo', ardid: A.horror, momento: 'combatir',
  quien: ctx => ctx.est && ctx.b ? ctx.b.team : null,
  condicion: ctx => !!ctx.est && esMX(ctx.b) && ctx.b.alive && ctx.a.alive && ctx.a.team !== ctx.b.team && enTunel(ctx.b)
    && ctx.est.pools[1].crit + ctx.est.pools[1].norm > 0 && ctx.est.pools[0].crit + ctx.est.pools[0].norm > 0,
  ia: () => true,
  efecto: ctx => { ctx.est.turno = 1; contar(N().logHorror(ctx.b.name)); },
});
const junto = op => OPS.filter(e => enMesa(e) && e.team !== op.team && enControl(op, e));
registrarDisparador({
  id: 'frenesiMuerte', ardid: A.frenesi, momento: 'incapacitado',
  quien: ctx => ctx.op.team,
  condicion: ctx => esMX(ctx.op) && !ctx.op.alive && !ctx.op.bajoTierra && junto(ctx.op).length > 0,
  ia: () => true,
  efecto: ctx => {
    const n = ctx.op.saco ? 2 : 1;
    danarCerca(ctx.op, junto(ctx.op), () => { const d = dado(ctx.op, n); return [d.reduce((a, b) => a + b, 0), d.join(' + ')]; }, N().logFrenesi(ctx.op.name, n));
  },
});

/* =========================================== fase de estrategia =========================================== */
const primusDe = s => OPS.find(o => o.team === s && o.alive && claveMX(o) === 'primus') || null;
export const tieneEnlace = s => !!tray && !!primusDe(s);
export const enlaceUsado = s => (tray.enlaceTP || [])[s] === tray.tp;
// Enlace sináptico: 1D6 contra el punto de inflexión: el doble o más, 1 PM; menos, ese daño al Primus
export function enlaceSinaptico(s) {
  const p = primusDe(s);
  if (!p || enlaceUsado(s)) return;
  tray.enlaceTP = [0, 1].map(i => i === s ? tray.tp : (tray.enlaceTP || [])[i] ?? null);
  const v = d6(), que = v >= 2 * tray.tp ? 'pm' : v < tray.tp ? 'dano' : 'nada';
  if (que === 'pm') tray.cp[s] += 1;
  if (que === 'dano') danarAgente(p, v, d6);
  contar(N().logEnlace(p.name, v, tray.tp, que) + (p.alive ? '' : T.heridas.incapacitado), que !== 'nada');
}
// Desaparición sibilina: un agente en la mesa hace un Excavar libre (baja); si está a 2″ o menos del TÚNEL, antes puede Retroceder o
// Reposicionarse gratis (tiene que acabar en el TÚNEL). true si se usó
const candidatosSibilina = s => OPS.filter(o => enMesa(o) && o.team === s && esMX(o) && M.gapTunel(o, s) <= 2 + 1e-9 && !(h.mision() && cargasDe(h.mision(), o.id).length));
export const haySibilina = s => candidatosSibilina(s).length > 0;
export async function sibilina(s) {
  const c = candidatosSibilina(s);
  if (!c.length) return false;
  const id = await elegirOpcion({ titulo: A.sibilina, quien: TEAMNAME[s], texto: N().sibilinaElige, porDefecto: 'no',
    opciones: [...c.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H · ${enTunel(o) ? N().enTunel : N().aTunel(pulg(Math.max(0, M.gapTunel(o, s))))}` })), { id: 'no', etiqueta: T.vespid.volver }] });
  const op = c.find(o => o.id === id);
  if (!op) return false;
  let mover = !enTunel(op);
  if (!mover) {
    const q = await elegirOpcion({ titulo: A.sibilina, quien: op.name, texto: N().sibilinaComo, porDefecto: 'ya',
      opciones: [{ id: 'ya', etiqueta: N().sibilinaYa }, { id: 'mover', etiqueta: N().sibilinaMover }] });
    mover = q === 'mover';
  }
  if (mover) {
    let llego = false;
    if (!ganchos.recolocar) return false;
    await new Promise(fin => ganchos.recolocar({ op, max: RULES.moves.primary.allow(op), lejos: null, atraviesa: enemigosEn(op).length > 0, trepa: true, texto: N().sibilinaPista(op.name),
      valida: aqui => enTunel({ ...aqui, z: aqui.z || 0 }) ? null : 'acabaEnTunel', alAterrizar: () => { llego = true; }, alTerminar: fin, log: (n, d) => N().logSibilinaMueve(n, pulg(d)) }));
    if (!llego && !enTunel(op)) return false;
  }
  M.bajar(op); op.excavoTP = tray.tp;
  contar(N().logBaja(op.name));
  state.sel = null; h.redibujar();
  return true;
}
// Sentidos agudizados (equipo, una vez por batalla): repetir el D6 de la iniciativa con alguien bajo tierra y un enemigo a 5″ del TÚNEL
export const puedeSentidos = s => !!tray && juegaMX(s) && equipoMX(s, 'sentidosAgudizados') && !(tray.sentidosMX || [])[s] && M.enterrados(s).length > 0
  && OPS.some(e => enMesa(e) && e.team !== s && M.gapTunel(e, s) <= 5 + 1e-9);
export const gastarSentidos = s => { tray.sentidosMX = [0, 1].map(i => i === s || !!(tray.sentidosMX || [])[i]); };

/* =========================================== Emboscada subterránea =========================================== */
// flujo: quien mueve (la computadora) espera a que termine la interrupción
let flujo = null;                                  // { promesa, fin }
export const esperarEmboscada = () => (flujo ? flujo.promesa : Promise.resolve(false));
const cerrarFlujo = v => { const f = flujo; flujo = null; if (f) f.fin(v); };
const guadanaDe = s => OPS.find(o => o.team === s && o.alive && o.bajoTierra && claveMX(o) === 'tremula' && (o.ready || !o.reacciono)) || null;
registrarDisparador({
  id: 'emboscadaSubterranea', ardid: 'Emboscada subterránea', momento: 'emboscada', gratis: true,
  quien: ctx => ctx.T.team, condicion: ctx => ctx.op.alive && ctx.T.alive && ctx.T.bajoTierra,
  ia: ctx => h.puedeEmboscarIA(ctx.T, ctx.op),
  efecto: ctx => empezarEmboscada(ctx.T, ctx.op),
});
// Un agente acaba de moverse con una acción (landDrag, input.js). pulgadas: las del último movimiento de la acción
export function trasMoverEnemigo(op, pulgadas) {
  if (!tray || h.enLinea() || tray.ini === null || flujo || M.emboscadaDe() || !op.alive || pulgadas <= 2 + 1e-9) return;
  const s = 1 - op.team, G = guadanaDe(s);
  if (!G || (tray.emboscadaTP || [])[s] === tray.tp || M.gapTunel(op, s) > 2 + 1e-9 || !M.sitiosSalida(G).length) return;
  if (!candidatos(tray, 'emboscada', { op, T: G }).length) return;
  if (esDeLaIA(s) && !h.puedeEmboscarIA(G, op)) return;
  let fin;
  flujo = { promesa: new Promise(r => { fin = r; }), fin: v => fin(v) };
  (async () => {
    if (!esDeLaIA(s)) await h.asentado();
    if (op.alive && G.alive) await h.ventana('emboscada', { op, T: G });
    if (!M.emboscadaDe()) cerrarFlujo(false);
  })();
}
const CAMPOS = ['x', 'y', 'z', 'order', 'ready', 'ap', 'used', 'disparadas', 'reaccion', 'reacciono', 'bajoTierra', 'excavo', 'excavoTP', 'weapon', 'evasion', 'golpeCav'];
async function empezarEmboscada(G, enemigo) {
  h.snapshot();
  tray.emboscada = { tp: tray.tp, sig: G.id, contra: enemigo.id, hecho: false, antes: JSON.parse(JSON.stringify(Object.fromEntries(CAMPOS.map(k => [k, G[k]])))) };
  if (!G.ready) Object.assign(G, { ready: true, ap: 1, used: [], disparadas: [], reaccion: true, reacciono: true });
  contar(N().logEmboscada(G.name, enemigo.name, !!G.reaccion));
  const ia = esDeLaIA(G.team);
  control.jugando = ia;                             // manda quien interrumpe, aunque la activación sea de la computadora
  state.sel = ia ? null : G; state.target = null; state.lastShot = null; state.drag = null; state.mode = null;
  h.redibujar();
  if (ia) { try { await h.emboscadaIA(G, enemigo); } finally { control.jugando = false; h.redibujar(); } return; }
  h.empezarSalida(G);
  h.hint(N().emboscadaPista(enemigo.name));
}
// Atacó a quien la provocó: la condición está cumplida
export function anotarAtaqueMX(a, b) { const e = M.emboscadaDe(); if (e && a && b && e.sig === a.id && e.contra === b.id) e.hecho = true; }
export const motivoOtroMX = (a, b) => { if (!M.otroEnEmboscada(a, b)) return null; const e = OPS.find(o => o.id === M.emboscadaDe().contra); return e ? N().emboscadaSolo(e.name) : null; };
const usada = e => {
  const G = OPS.find(o => o.id === e.sig), enemigo = OPS.find(o => o.id === e.contra), s = G ? G.team : 1 - enemigo.team;
  tray.emboscadaTP = [0, 1].map(i => i === s ? tray.tp : (tray.emboscadaTP || [])[i] ?? null);
  tray.emboscada = null;
  if (enemigo && enemigo.alive && enemigo.ready) { tray.emboscadaDebe = enemigo.id; state.sel = esDeLaIA(enemigo.team) ? null : enemigo; contar(N().emboscadaSigue(enemigo.name), false); }
};
// Al terminar la activación o reacción de la Guadaña sin haber atacado: se cancela y vuelve como estaba (true)
export function cancelaEmboscada(op) {
  const e = M.emboscadaDe();
  if (!e || e.sig !== op.id) return false;
  const enemigo = OPS.find(o => o.id === e.contra);
  if (e.hecho || !enMesa(enemigo)) return false;
  for (const k of CAMPOS) if (e.antes[k] === undefined || e.antes[k] === null) delete op[k]; else op[k] = e.antes[k];
  if (!op.used) op.used = [];
  tray.emboscada = null; state.mode = null; state.propuesta = null; state.target = null;
  state.sel = esDeLaIA(enemigo.team) ? null : enemigo;
  contar(N().emboscadaCancela(op.name), false);
  cerrarFlujo(true);
  return true;
}
// Lo que se acaba al terminar una activación o reacción (terminarActivacion, panels.js)
export function finActivacionMX(op) {
  delete op.excavo; delete op.evasion; delete op.golpeCav;
  const e = M.emboscadaDe();
  if (e && e.sig === op.id) { usada(e); setTimeout(() => cerrarFlujo(true), 0); }
}
// ¿A quién le toca después? Si a `op` lo interrumpieron, la Guadaña ya gastó la activación de su bando: vuelve a tocarle al de `op`
export function debeTurnoMX(op) { if (!tray || tray.emboscadaDebe !== op.id) return false; tray.emboscadaDebe = null; return true; }
// Antes de cada pintado: si llega herido a su activación (Carne metamórfica), armas del saco, y la interrupción si la Guadaña cayó a mitad (o se deshizo)
export function vigilarMX() {
  if (!tray) return;
  for (const o of OPS) if (o.alive && esMX(o)) { M.ponerArmasMX(o); if (o.ready && !empezo(o)) { if (herido(o)) o.llego = true; else delete o.llego; } }
  const e = M.emboscadaDe();
  if (e) { const G = OPS.find(o => o.id === e.sig); if (!G || !G.alive) { h.pasarTurno(G ? G.team : 0); usada(e); cerrarFlujo(true); } }
  else if (flujo && flujo.empezada) cerrarFlujo(true);
  if (flujo && e) flujo.empezada = true;
}
// Al empezar una partida
export const prepararMX = () => { for (const k of ['emboscadaTP', 'enlaceTP']) tray[k] = [null, null]; tray.sentidosMX = [false, false]; tray.emboscada = null; tray.emboscadaDebe = null; };
// Fin de la batalla: los que siguen bajo tierra quedan incapacitados
export function finBatallaMX() {
  for (const o of OPS) if (o.alive && o.bajoTierra && !o.reserva) { o.alive = false; o.wounds = 0; o.incapacitadoPor = o.id; o.finalOfrecido = true; h.registro(N().logSepultado(o.name), true); }
}
// Repetir también con Equilibrada después de Incesante (Muerte desde abajo da las dos)
export const equilibradaDespues = (op, regla, w) => esMX(op) && regla === 'Ceaseless' && w.rules.includes('Balanced');

/* =========================================== lo que se ve =========================================== */
export const etiquetasMX = op => [op.bajoTierra && !op.reserva ? `<span class="tag">${N().tagBajo}</span>` : '', esMX(op) && enTunel(op) ? `<span class="tag">${N().enTunel}</span>` : '',
  op.saco ? `<span class="tag">${T.unicas.sacoDorsal.nombre}</span>` : '', op.evasion ? `<span class="tag">${A.evasion}</span>` : '',
  op.venenoMX === 0 || op.venenoMX === 1 ? `<span class="tag warn">${N().tagVeneno}</span>` : ''].filter(Boolean).map(t => ' ' + t).join('');

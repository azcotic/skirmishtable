/**
 * Efectos de los Aguijones Alados Véspid en la partida (reglas sin DOM en src/game/vespid.js; perfiles en
 * src/data/teams/aguijones-vespid.js). Se conecta a los mismos ganchos que los demás comandos. Textos en src/i18n/es.js
 * (T.vespid, T.ardidDesc, T.equipo, T.unicas).
 *
 * Reglas de facción: Comunión (puntos en tray.comunion, a la vista en el marcador; el botón de Disparar, la barra de Cargar y las
 * acciones de misión dicen lo que cuestan y se confirman antes de gastar), Carga de neutrones y Volar (el vuelo lo planifica
 * src/ui/input.js: está activado por defecto y el botón «Volar» lo apaga).
 * Ardides de estrategia (tray.ardides[bando]): Exoesqueleto endurecido, Agilidad aérea (gancho ignoraDadoNormal de dice.js),
 * Depredadores aerotransportados y Aguijón. De tiroteo: Ocelos y Vuelo raudo (botones de Habilidad, o su ventana), Sobrecarga de
 * neutrones y Veneno agresivo (ventana al ir a hacer daño).
 * Equipo de facción: neuroestimulante, convergencia, acelerador, agresividad.
 * Fichas: Casco de comunión, Entrar en comunión, Dron evasivo, Guía aérea, Fragmento y Bombardeo de neutrones, Ingenio espectral,
 * Camuflado, Asalto con antorcha celeste e Instintos de combatiente.
 *
 * SUPUESTOS: la repetición de Comunión es una por secuencia de disparo (cada blanco de Área o de la antorcha es una secuencia); el
 * Combatiente que ya usó Certera 1 puede cambiarla por la repetición (el éxito guardado se tira como un dado más); el Casco paga solo
 * si está libre, y la ventana deja elegir punto o casco; Sobrecarga de neutrones pide que algún crítico no se haya bloqueado.
 */
import { enControl, puntoEnControl } from '../engine/control.js';
import { CTRL, TEAMCOL, TEAMNAME, WPN } from '../config.js';
import { ajustesArma, ajustesDefensa, bonoCarga, bonoCorrer, certera, ignoraDadoNormal, numero, sumaMove } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { opLayer, placeBlocked, planRoute, clampPath, useBase } from '../engine/movement.js';
import { layerZ } from '../engine/grid.js';
import { elevado, firmaBlancos, noValidoLejos, SHOT_KINDS, shotsFrom, sinBlancoEnCobertura } from '../engine/shots.js';
import { aplExtraObjetivo } from '../engine/objetivos.js';
import { OPS } from '../engine/world.js';
import { puede, vetoAccion } from '../game/acciones.js';
import { activar, registrarDisparador, silenciado, silenciar } from '../game/disparadores.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { UNICAS, alcanceUnica, efectoEn, ponerEfecto, puedeUnica, unicasExtra, vetoUnica } from '../game/unicas.js';
import * as V from '../game/vespid.js';
import { conPropulsor } from '../game/sucesores.js';
import { vuelaDE } from '../game/delirio.js';
import { opcionesDe } from '../data/teams/index.js';
import { ajusteBlanco, ajusteCarga, armaVetada, vuelanSiempre } from '../ai/facil.js';
import { RULES } from '../rules/index.js';
import { T, pulg } from '../i18n/es.js';
import { state } from '../state.js';
import { ven } from './ardides.js';
import { control, esDeLaIA } from './control.js';
import { ganchos } from './saurios-plan.js';
import { celebrarRelanzo, elegirDado, elegirOpcion } from './tirada.js';

export const COSTE_ARDID_VESPID = 1;
export const ARDID_V = {
  exo: 'Exoesqueleto endurecido', agilidad: 'Agilidad aérea', depredadores: 'Depredadores aerotransportados', aguijon: 'Aguijón',
  ocelos: 'Ocelos', raudo: 'Vuelo raudo', sobrecarga: 'Sobrecarga de neutrones', veneno: 'Veneno agresivo',
};
// ayudas que presta panels.js (sin importarlo: evita ciclos)
let tray = null, h = { registro: () => {}, redibujar: () => {}, hint: () => {}, snapshot: () => {}, aMapa2D: () => {}, proponer: () => {}, asentado: async () => {},
  quemar: async () => {}, rollFor: () => null, rolled: () => {}, fairNote: () => '', enLinea: () => false, controla: () => true, pasarTurno: () => {}, unica: async () => {}, accionesMision: () => [] };
export const conectarVespid = (t, ayudas) => { tray = t; Object.assign(h, ayudas || {}); };

const X = () => T.vespid;
const activo = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
const equipo = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
const vivo = o => !!o && o.alive && o.deployed !== false;
const d3 = () => 1 + Math.floor(Math.random() * 3);
const enemigosEn = op => OPS.filter(e => vivo(e) && e.team !== op.team && enControl(op, e));
const act = op => op.activaciones || 0;
export const esAlado = op => V.esVespid(op) || conPropulsor(op) || vuelaDE(op);      // y el Propulsor de salto (Sucesores Recuperadores) y los alados de los Caballeros del Delirio
export const juegaVespid = s => OPS.some(o => o.team === s && V.esVespid(o));

/* =========================================== Comunión =========================================== */
export const puntos = s => ((tray && tray.comunion) || [0, 0])[s] || 0;
// el contador del marcador de arriba (hud.js)
export const comunionHUD = s => juegaVespid(s) && tray && tray.comunion ? { n: puntos(s), corto: X().corto, titulo: X().hud(TEAMNAME[s], puntos(s)) } : null;
// Fase de estrategia (inicio.js, al fijar la iniciativa): se pierden los que quedaran y se ganan los nuevos
export function comunionAlEmpezarPI() {
  if (!tray || ![0, 1].some(juegaVespid)) { if (tray) delete tray.comunion; return; }
  tray.comunion = [0, 0];
  for (const s of [0, 1]) {
    const r = V.ganarComunion(s, OPS, d3, equipo(s, 'neuroestimulante'));
    if (!r) continue;
    tray.comunion[s] = r.total;
    h.registro(X().logGana(TEAMNAME[s], r.dados, r.elegido, r.dron, r.total), true, true);
  }
}
// Con qué puede pagar ahora un punto: 'convergencia' (equipo, solo misión), 'casco' (Himenóptero, gratis una vez por activación), 'punto'
export function formasDePago(op, mision = false) {
  const f = [];
  if (!tray) return f;
  if (mision && equipo(op.team, 'convergencia') && (tray.convergencia || [])[op.team] !== tray.tp) f.push('convergencia');
  if (V.claveDe(op) === 'himenoptero' && op.ready && !op.reaccion && op.cascoAct !== act(op)) f.push('casco');
  if (puntos(op.team) > 0) f.push('punto');
  return f;
}
// Paga (después del snapshot de la acción) y lo cuenta en el registro
export function cobrar(op, forma) {
  if (!forma || !tray) return;
  if (forma === 'convergencia') { tray.convergencia = tray.convergencia || [null, null]; tray.convergencia[op.team] = tray.tp; }
  else if (forma === 'casco') op.cascoAct = act(op);
  else { tray.comunion = tray.comunion || [0, 0]; tray.comunion[op.team] = Math.max(0, tray.comunion[op.team] - 1); }
  h.registro(X().logPaga[forma](op.name, puntos(op.team)));
}
// Pregunta cómo pagar (y confirma): 'punto' | 'casco' | 'convergencia' | null (volver). La computadora paga con lo que menos le cuesta.
export async function elegirPago(op, { titulo, texto, mision = false }) {
  const formas = formasDePago(op, mision);
  if (!formas.length) return null;
  if (esDeLaIA(op.team)) return formas[0];
  const id = await elegirOpcion({ titulo, quien: op.name, texto, porDefecto: 'no',
    opciones: [...formas.map(f => ({ id: f, etiqueta: X().pagar[f](puntos(op.team)) })), { id: 'no', etiqueta: X().volver }] });
  return formas.includes(id) ? id : null;
}

/* ---------- Disparar ---------- */
const nombres = l => l.map(e => e.name).join(', ');
// Lo que cuesta dispararle a `b`: null si es gratis, o { cercanos, formas }
export function comunionDisparo(a, b) {
  if (!tray || !a || !b || !V.vespidNoDron(a) || V.disparoLibre(a, b, OPS)) return null;
  return { cercanos: V.masCercanos(a, OPS), formas: formasDePago(a) };
}
// el botón de Disparar de la barra dice el costo antes de tocarlo (acciones.js)
export const botonDisparo = (a, b) => {
  const c = comunionDisparo(a, b);
  return !c ? {} : c.formas.length ? { sub: X().boton[c.formas[0]], cls: ['con-costo'] } : { sub: X().boton.punto, estado: 'atenuado' };
};
export const sinPuntosDisparo = (a, b) => { const c = comunionDisparo(a, b); return c && !c.formas.length ? X().sinPuntosDisparo(b.name, nombres(c.cercanos)) : null; };
// Antes de tirar: { ok, forma }. ok false: el jugador vuelve atrás o no hay puntos.
export async function pagoDisparo(a, b) {
  const c = comunionDisparo(a, b);
  if (!c) return { ok: true, forma: null };
  if (!c.formas.length) return { ok: false, forma: null };
  const forma = await elegirPago(a, { titulo: X().disparoTitulo, texto: X().disparoTexto(b.name, nombres(c.cercanos)) });
  return { ok: !!forma, forma };
}
// Lo que lleva la tirada: con el punto ya gastado, el Combatiente pierde su Certera 1 (Instintos de combatiente)
export const queDisparo = (a, forma) => !forma ? {} : { com: forma, ...(V.claveDe(a) === 'combatiente' ? { sinCerteraArma: true } : {}) };

// Repetir un dado de ataque por 1 punto, viendo la tirada (solo fuera de línea). Cambia atk.dice; true si cambió algo.
export async function repeticionComunion({ a, w, what, atk, exito, critico, fijos, vista, die }) {
  if (!tray || !V.vespidNoDron(a) || h.enLinea()) return false;
  const formas = formasDePago(a), nombre = X().repNombre, ia = esDeLaIA(a.team);
  const libre = i => !(fijos && fijos.has(i)) && !(atk.repetidos || []).includes(i);
  if (!formas.length || !atk.dice.some((v, i) => !exito(v) && libre(i))) return false;
  const instinto = V.claveDe(a) === 'combatiente' && !what.sinCerteraArma && numero(w.rules, 'Accurate') > 0;
  let i, forma = formas[0];
  if (ia) {
    if (instinto || puntos(a.team) < 2) return false;      // se guarda el último para elegir blanco o para la misión
    i = atk.dice.findIndex((v, k) => !exito(v) && libre(k));
  } else {
    if (silenciado(tray, a.team, nombre)) return false;
    i = await elegirDado({ titulo: nombre, quien: a.name, comando: '3356062570', vista, texto: X().repTexto(formas[0] === 'casco', puntos(a.team), instinto),
      dados: atk.dice, exito: atk.dice.map(exito), critico: atk.dice.map(critico), puede: atk.dice.map((v, k) => libre(k)), fuera: { seguros: atk.acc }, no: X().repNo, callar: T.repeticion.noAvisar });
    if (i === 'silencio') { silenciar(tray, a.team, nombre); return false; }
    if (i === null || i === undefined) return false;
  }
  const previos = [...atk.dice];
  cobrar(a, forma);
  atk.dice[i] = die();
  atk.repetidos = [...(atk.repetidos || []), i];
  if (instinto) { what.sinCerteraArma = true; atk.acc = certera(what, w); atk.dice.push(die()); }   // renuncia a Certera 1: el dado que estaba guardado se tira
  h.registro(X().logRep(a.name, previos[i], atk.dice[i]), true);
  if (!ia) await celebrarRelanzo({ titulo: nombre, quien: a.name, antes: previos, dados: atk.dice, cuales: [i], exito, critico, fuera: { seguros: atk.acc } });
  return true;
}

/* ---------- Cargar ---------- */
// ¿Alcanza `op` a `e` con un Cargar, volando o a pie? (con la peana de op; memoria por posiciones)
let memoCarga = { clave: null, si: new Map() };
export let cruzaMuro = () => false;
export const conectarMuros = f => { cruzaMuro = f; };
export const alcanceVuelo = (op, tipo) => {
  const M = RULES.moves, m = tipo === 'dash' ? M.secondary.allow(op) : tipo === 'charge' ? M.charge.allow(op) - 2 : M.primary.allow(op);
  return op.reaccion ? Math.min(2, m) : m;
};
function alcanzaCarga(op, e) {
  const clave = tray.tp + '|' + OPS.map(o => `${o.id}${o.alive ? '' : 'x'}${o.x.toFixed(2)},${o.y.toFixed(2)},${o.z || 0}`).join(';') + op.id + op.wounds;
  if (memoCarga.clave !== clave) memoCarga = { clave, si: new Map() };
  if (memoCarga.si.has(e.id)) return memoCarga.si.get(e.id);
  const R = opR(op), capa = opLayer(e), z = layerZ(capa), vuelo = alcanceVuelo(op, 'charge'), pie = op.reaccion ? Math.min(2, RULES.moves.charge.allow(op)) : RULES.moves.charge.allow(op);
  const junta = R + opR(e), d0 = dist(op.x, op.y, e.x, e.y);
  let si = false;
  if (d0 <= Math.max(vuelo, pie) + junta + CTRL) {
    useBase(R);
    const a0 = Math.atan2(op.y - e.y, op.x - e.x), sitios = [];
    for (const g of [CTRL - 0.05, 0.4]) for (let k = 0; k < 16; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8, x = e.x + Math.cos(a) * (junta + g), y = e.y + Math.sin(a) * (junta + g);
      if (!placeBlocked(x, y, op.id, capa)) sitios.push([x, y]);
    }
    si = sitios.some(([x, y]) => dist(op.x, op.y, x, y) <= vuelo + 1e-6 && !cruzaMuro(op.x, op.y, x, y));
    if (!si) for (const [x, y] of sitios.slice(0, 3)) {
      const ruta = planRoute(op, x, y, 0, pie, pie, true, capa);
      if (!ruta || ruta.partial || clampPath(ruta, pie).clamped) continue;
      if (enControl({ ...op, x, y, z }, e)) { si = true; break; }
    }
  }
  memoCarga.si.set(e.id, si);
  return si;
}
export const cargaLibre = op => V.masCercanosCarga(op, OPS, e => alcanzaCarga(op, e));
// Lo que cuesta acabar un Cargar junto a `foes`: null si es gratis, o { cercanos, formas }
export function comunionCarga(op, foes) {
  if (!tray || !V.vespidNoDron(op) || !foes || !foes.length) return null;
  const lejos = Math.min(...foes.map(e => opGap(op, e)));
  if (!OPS.some(e => vivo(e) && e.team !== op.team && opGap(op, e) < lejos - 1e-6)) return null;   // ninguno más cerca: no hace falta medir
  const libres = cargaLibre(op);
  if (!libres.length || foes.some(e => libres.some(l => l.id === e.id))) return null;
  return { cercanos: libres, formas: formasDePago(op) };
}
// planDrag (input.js) lo llama al terminar de planear: anota el costo en el plan. true si lo cambió
export function anotarCarga(d) {
  d.comunion = null;
  if (!d.valid || d.libre || !d.p1 || d.p1.type !== 'charge') return false;
  d.comunion = comunionCarga(d.op, d.foes);
  if (d.comunion && !d.comunion.formas.length) { d.valid = false; d.why = 'sinComunion'; }
  return !!d.comunion;
}
export const pagoCarga = d => elegirPago(d.op, { titulo: X().cargaTitulo, texto: X().cargaTexto(nombres(d.foes), nombres(d.comunion.cercanos)) });

/* ---------- acciones de misión y Recoger marcador ---------- */
const pideComunion = (op, id) => V.vespidNoDron(op) && !!UNICAS[id] && !!UNICAS[id].mision && id !== 'misionDejar';
export const etiquetaMision = (op, id) => pideComunion(op, id) ? X().etiqueta[formasDePago(op, true)[0] || 'punto'] : '';
let pagoMision = null;     // { op, id, forma } elegido por el jugador justo antes de hacerla
// true: adelante (con su pago elegido); false: el jugador vuelve
export async function prepararMision(op, id) {
  pagoMision = null;
  if (!pideComunion(op, id)) return true;
  const forma = await elegirPago(op, { titulo: T.unicas[id].nombre, texto: X().misionTexto, mision: true });
  if (!forma) return false;
  pagoMision = { op: op.id, id, forma };
  return true;
}
let ordenCasco = false;    // la acción la ordena el Casco: ni el equipo ni el casco la pagan
export function cobrarMision(op, id) {   // misionjuego.js, después del snapshot
  if (!pideComunion(op, id)) return;
  const p = pagoMision && pagoMision.op === op.id && pagoMision.id === id ? pagoMision.forma : null;
  pagoMision = null;
  cobrar(op, ordenCasco ? 'punto' : p || formasDePago(op, true)[0]);
}
vetoUnica.push((op, id) => {
  if (!V.esVespid(op)) return null;
  if (V.esDron(op)) return id === 'guiaAerea' || id === 'vueloRaudo' ? null : 'dronEvasivo';
  if (pideComunion(op, id) && !ordenCasco && !formasDePago(op, true).length) return 'sinComunion';
  if (id === 'cascoComunion') {
    if (op.cascoAct === act(op)) return 'cascoUsado';
    if (puntos(op.team) < 2) return 'cascoPuntos';
    if (!ordenables(op).length) return 'cascoNadie';
  }
  if (id === 'asaltoAntorcha') {
    const r = puede(op, 'reposition', OPS);
    if (!r.ok && r.motivo !== 'sinPA') return 'ganchoMovido';
    if ((op.used || []).includes('reposition')) return 'ganchoMovido';
    if ((op.used || []).includes('shoot')) return 'yaDisparo';
    if (op.raudoPI === tray.tp) return 'vueloRaudo';
  }
  return null;
});

/* =========================================== armas y defensa =========================================== */
const zonaLibre = op => !enemigosEn(op).length;
// Guía aérea: ¿un Dron amigo con el efecto, sin enemigos en su zona de control, tiene a `a` a 6″ o menos y ve a los dos?
const guiado = (a, b) => OPS.some(d => V.esDron(d) && vivo(d) && d.team === a.team && d.id !== a.id && efectoEn(d, 'guiaAerea', OPS) && zonaLibre(d)
  && opGap(d, a) <= alcanceUnica(d, 'guiaAerea') + 1e-9 && ven(d, a) && ven(d, b));
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray) return w;
  let x = w;
  const con = r => { const k = r.split(' ')[0]; if (!x.rules.some(q => q.split(' ')[0] === k)) x = { ...x, rules: [...x.rules, r] }; };
  if (V.esVespid(a)) {
    if (V.esDeNeutrones(w) && V.seMovioPI(a, tray.tp)) con('Piercing 1');                                      // Carga de neutrones
    if (activo(a.team, ARDID_V.depredadores) && V.seMovioAct(a)) con('Balanced');                              // Depredadores aerotransportados
    if (w.name === 'Garras' && activo(a.team, ARDID_V.aguijon)) { con('Lethal 5+'); con('Shock'); x = { ...x, hit: Math.max(2, x.hit - 1) }; }   // Aguijón
    if (V.claveDe(a) === 'combatiente' && V.esDeNeutrones(w)) con('Accurate 1');                               // Instintos de combatiente (ver sinCerteraArma)
    if (w.type === 'M' && modo === 'combate' && V.vespidNoDron(a) && equipo(a.team, 'agresividad')) con('Ceaseless');
    if (w.type === 'R' && modo === 'disparo' && b && b.team !== a.team && guiado(a, b)) { con('Saturate'); con('Lethal 5+'); }   // Guía aérea
  }
  if (V.vespidNoDron(b) && w.type === 'M' && x.dmgN >= 4 && activo(b.team, ARDID_V.exo)) x = { ...x, dmgN: x.dmgN - 1 };          // Exoesqueleto endurecido
  // Dron evasivo y Camuflado: se ignora Penetración (Camuflado, no si es un blanco secundario de Área: b.sec)
  if (modo === 'disparo' && w.type === 'R' && b && (V.esDron(b) || (V.esVespid(b) && V.claveDe(b) === 'cepasombria' && !b.sec)) && x.rules.some(r => /^Piercing/.test(r)))
    x = { ...x, rules: x.rules.filter(r => !/^Piercing/.test(r)) };
  return x;
});
// Camuflado (Cepasombría): sus salvaciones por cobertura se guardan como éxitos críticos
ajustesDefensa.push((dfn, b, w) => V.esVespid(b) && V.claveDe(b) === 'cepasombria' && !b.sec && w && w.type === 'R' && dfn.cover && dfn.norm > 0
  ? { norm: dfn.norm - 1, crit: dfn.crit + 1, nota: 'camuflado' } : null);
// Agilidad aérea: con 5+ en 1D6 ignora un dado normal que iba a hacerle daño (uno por secuencia), si quien dispara reacciona o se movió
// en esta activación. Los dados quedan en `what`: si la tirada se vuelve a resolver, salen los mismos.
const MOVER = ['reposition', 'dash', 'charge', 'fallBack'];
ignoraDadoNormal.push((b, n, what, die) => {
  if (!V.esVespid(b) || !activo(b.team, ARDID_V.agilidad)) return null;
  const a = OPS.find(o => o.id === what.by);
  if (!a || !(a.reaccion || (a.used || []).some(u => MOVER.includes(u)))) return null;
  what.agilDados = what.agilDados || [];
  for (let i = 0; i < n; i++) {
    if (what.agilDados[i] === undefined) what.agilDados[i] = die();
    if (what.agilDados[i] >= 5) return { ignora: 1, nota: 'agilidad:' + what.agilDados[i] };
  }
  return { ignora: 0, nota: 'agilidadNo:' + what.agilDados.slice(0, n).join(' ') };
});

/* ---------- movimiento ---------- */
bonoCorrer.push(op => V.vespidNoDron(op) && equipo(op.team, 'acelerador') ? 1 : 0);
bonoCarga.push(op => V.vespidNoDron(op) && equipo(op.team, 'acelerador') ? 1 : 0);
sumaMove.push(op => op && op.raudo && op.raudo.act === act(op) && op.ready ? op.raudo.d : 0);   // Vuelo raudo, hasta que se Reposicione
// landDrag (input.js) y los movimientos libres: marca que se movió o voló, gasta Vuelo raudo y mira la Lluvia de neutrones por el camino
export function trasMover(op, vuelo, ruta, tipo) {
  if (!tray) return;
  if (V.esVespid(op)) {
    V.marcarMovido(op, tray.tp, vuelo);
    if (tipo === 'reposition') delete op.raudo;
  }
  if (op.reaccion || op.lluviaPI === tray.tp || !ruta || !ruta.length) return;
  const pts = ruta.map(p => [p[0], p[1]]);
  if (vuelo ? [pts[0], pts[pts.length - 1]].some(p => V.bajoLluvia(op, tray.marcadores, [p])) : V.bajoLluvia(op, tray.marcadores, pts)) op.lluviaPend = tray.tp;
}

/* ---------- lo que el Dron no puede, y las armas y ardides que lo cambian ---------- */
vetoAccion.push((op, accion) => {
  if (!V.esVespid(op) || !tray) return null;
  if (accion === 'shoot' && V.esDron(op)) return 'dronEvasivo';
  if ((accion === 'shoot' || accion === 'fight') && op.raudoPI === tray.tp) return 'vueloRaudo';
  if ((accion === 'charge' || accion === 'fallBack') && op.raudo && op.raudo.act === act(op)) return 'vueloRaudoAntes';
  if (accion === 'shoot' && WPN[op.weapon] && WPN[op.weapon].rules.includes('Skytorch*')) return 'antorchaCeleste';
  return null;
});
aplExtraObjetivo.push(op => V.esDron(op) ? -1 : 0);                                              // Dron evasivo: su LPA cuenta 1 menos
sinBlancoEnCobertura.push(b => V.esDron(b) && b.order === 'conceal' ? 'dron' : false);           // (a 2″ o menos no hay cobertura)
noValidoLejos.push((b, gap) => V.esVespid(b) && V.claveDe(b) === 'cepasombria' && b.order === 'conceal' && gap > 6 + 1e-9 ? 'espectral' : false);
// Ocelos: hasta el final de su acción de Disparar, como si estuviera en terreno aventajado y 3″ más arriba
elevado.push(op => V.esVespid(op) && op.ocelos === act(op) ? V.ALTURA_OCELOS : 0);
firmaBlancos.push(() => OPS.filter(o => o.ocelos !== undefined && o.ocelos === act(o)).map(o => o.id).join(''));

/* =========================================== ardides de tiroteo =========================================== */
const ardidLibre = (s, n) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= COSTE_ARDID_VESPID;
unicasExtra.push(op => {
  if (!V.esVespid(op) || !op.alive || !op.ready || op.reaccion) return [];
  return [...(V.vespidNoDron(op) && V.voloAct(op) && ardidLibre(op.team, ARDID_V.ocelos) && op.ocelos !== act(op) && op.order === 'engage' ? ['ocelos'] : []),
    ...(!op.raudo && op.raudoPI !== tray.tp && ardidLibre(op.team, ARDID_V.raudo) && puede(op, 'reposition', OPS).ok ? ['vueloRaudo'] : [])];
});
const ponerOcelos = op => { op.ocelos = act(op); h.registro(X().logOcelos(op.name)); };
function ponerRaudo(op) {
  const d = d3();
  op.raudo = { act: act(op), d }; op.raudoPI = tray.tp;
  h.registro(X().logRaudo(op.name, d), true, true);
}
// Desde el botón de Habilidad o la pantalla de ardides. true si se usó
function usarArdid(op, nombre, efecto) {
  if (!ardidLibre(op.team, nombre)) { h.hint(X().sinArdid); return false; }
  h.snapshot();
  if (!activar(tray, op.team, nombre, false, COSTE_ARDID_VESPID)) return false;
  h.registro(T.ventanaArdid.log(TEAMNAME[op.team], nombre, COSTE_ARDID_VESPID));
  efecto(op);
  return true;
}
// Pantalla de ardides de tiroteo (inicio.js): null si no es de este comando; si lo es, el motivo por el que ahora no, o '' si se puede
export function motivoArdid(lado, nombre) {
  if (!Object.values(ARDID_V).includes(nombre) || !juegaVespid(lado)) return null;
  if (!ardidLibre(lado, nombre)) return X().sinArdid;
  const op = state.sel && state.sel.team === lado && V.esVespid(state.sel) ? state.sel : null;
  if (nombre === ARDID_V.ocelos || nombre === ARDID_V.raudo) {
    const id = nombre === ARDID_V.ocelos ? 'ocelos' : 'vueloRaudo';
    return op && unicasExtra.some(f => (f(op) || []).includes(id)) ? '' : nombre === ARDID_V.ocelos ? X().ocelosCuando : X().raudoCuando;
  }
  return X().seOfreceSola(nombre);
}
// lo usa el agente elegido
export function ardidDesdePantalla(nombre) {
  if (usarArdid(state.sel, nombre, nombre === ARDID_V.ocelos ? ponerOcelos : ponerRaudo) && nombre === ARDID_V.raudo) state.moveType = 'reposition';
}
// Ocelos también se ofrece al elegir un blanco trabado al que le daría Certera
registrarDisparador({
  id: 'ocelos', ardid: ARDID_V.ocelos, momento: 'elegirBlanco', coste: () => COSTE_ARDID_VESPID,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && V.vespidNoDron(ctx.a) && V.voloAct(ctx.a) && ctx.a.ocelos !== act(ctx.a) && ctx.b.order === 'engage'
    && (!ctx.shot || !ctx.shot.accurate) && (ctx.a.z || 0) + V.ALTURA_OCELOS - (ctx.b.z || 0) >= 2 - 1e-9,
  efecto: ctx => { ponerOcelos(ctx.a); ctx.reevaluar = true; },
});
registrarDisparador({
  id: 'sobrecargaNeutrones', ardid: ARDID_V.sobrecarga, momento: 'recibirDano', coste: () => COSTE_ARDID_VESPID,
  quien: ctx => ctx.a ? ctx.a.team : null,
  condicion: ctx => V.esVespid(ctx.a) && V.esDeNeutrones(ctx.w) && V.seMovioAct(ctx.a) && (ctx.criticos || 0) > 0 && opGap(ctx.a, ctx.b) <= 4 + 1e-9
    && ctx.r.dmg < ctx.b.wounds && !ctx.r.furia && !ctx.r.semilla,
  ia: ctx => tray.cp[ctx.a.team] >= 2 || ctx.b.wounds - ctx.r.dmg <= 2,
  efecto: ctx => { const d = d3(); ctx.r.dmg += d; ctx.r.notes.push('sobrecarga:' + d); h.registro(X().logSobrecarga(ctx.a.name, ctx.b.name, d)); },
});
registrarDisparador({
  id: 'venenoAgresivo', ardid: ARDID_V.veneno, momento: 'recibirDano', coste: () => COSTE_ARDID_VESPID,
  quien: ctx => ctx.a ? ctx.a.team : null,
  condicion: ctx => V.vespidNoDron(ctx.a) && ctx.w.type === 'M' && !!ctx.atacante && (ctx.criticos || 0) > 0 && ctx.b.alive,
  ia: ctx => tray.cp[ctx.a.team] >= 2 || ctx.b.wounds - ctx.r.dmg <= 3,
  efecto: ctx => { const d = d3(); ctx.r.sumar = d; h.registro(X().logVeneno(ctx.a.name, ctx.b.name, d)); },
});
// Entrar en comunión: el ardid de estrategia que eligió el Himenóptero cuesta 0 PM
const ardidDe = op => (opcionesDe(op).find(o => o.ardid) || {}).ardid;
export const costeVespid = (s, n, base) => juegaVespid(s) && V.ardidGratis(s, n, OPS, ardidDe) ? 0 : base;

/* =========================================== tras disparar =========================================== */
// Fragmento de neutrones: el blanco que sigue en pie y sufrió daño gana una ficha. Texto para el registro.
export function trasDisparoVespid(a, b, r) {
  if (!V.esVespid(a) || !r.w || !r.w.rules.includes('Neutron Fragment*') || !b.alive || !(r.dmg > 0)) return '';
  b.fragmentos = (b.fragmentos || 0) + 1;
  return X().fragmento(b.name, b.fragmentos);
}
export const finDisparo = a => { if (a && a.ocelos !== undefined) delete a.ocelos; };
// Bombardeo de neutrones: un marcador de Lluvia en la zona de control del blanco principal (también si cayó). Lo coloca el jugador y lo
// confirma; la computadora, en línea o al volver atrás, queda en el centro del blanco.
let lluvia = null;   // { op, b, resolve }
const R_LLUVIA = 0.394;
function dejarLluvia(op, x, y) {
  const m = nuevoMarcador('lluvia', x, y, { equipo: op.team, dueno: op.id }, tray.marcadores || []);
  if (m) { tray.marcadores = [...(tray.marcadores || []), m]; h.registro(X().logLluvia(op.name)); }
}
export const colocacionLluvia = { tipo: 'lluvia', nombre: () => X().lluviaNombre,
  valida: (x, y) => lluvia && puntoEnControl(lluvia.b, { x, y, z: lluvia.b.z }, R_LLUVIA) ? null : X().lluviaLejos,
  alcance: () => lluvia && { x: lluvia.b.x, y: lluvia.b.y, r: opR(lluvia.b) + CTRL + R_LLUVIA },
  hacer: (x, y) => cerrarLluvia(x, y), volver: () => { if (lluvia) cerrarLluvia(lluvia.b.x, lluvia.b.y); } };
function cerrarLluvia(x, y) {
  if (!lluvia) return;
  const { op, resolve } = lluvia;
  lluvia = null; state.mode = null; h.hint(T.ayuda.inicio);
  dejarLluvia(op, x, y); resolve();
}
export async function ponerLluvia(op, b, w) {
  if (!tray || !V.esVespid(op) || !w || !w.rules.includes('Neutron Bombardment*')) return;
  if (esDeLaIA(op.team) || h.enLinea()) { dejarLluvia(op, b.x, b.y); h.redibujar(); return; }
  await h.asentado();
  await new Promise(resolve => {
    lluvia = { op, b: { ...b }, resolve };
    h.aMapa2D(); state.mode = 'lluvia'; h.hint(X().lluviaPista);
    h.proponer('lluvia', b.x, b.y);
  });
  h.redibujar();
}

/* ---------- daño al activarse: fichas de Fragmento y Lluvia de neutrones ---------- */
const empezo = o => (o.used && o.used.length) || o.ap < o.apl;
const conLluvia = o => o.lluviaPI !== tray.tp && (o.lluviaPend === tray.tp || V.bajoLluvia(o, tray.marcadores));
let tirando = false;
export function comprobarNeutrones() {   // renderCard (panels.js), como el veneno de los demás comandos
  if (tirando || !tray) return;
  const op = OPS.find(o => vivo(o) && o.ready && !o.reaccion && empezo(o) && h.controla(o) && ((o.fragmentos > 0 && o.fragPI !== tray.tp) || conLluvia(o)));
  if (!op) return;
  tirando = true;
  const frag = op.fragmentos > 0 && op.fragPI !== tray.tp ? op.fragmentos : 0, llueve = conLluvia(op);
  const what = { k: 'neutrones', by: op.id, at: op.id, tp: tray.tp, frag, lluvia: llueve };
  setTimeout(() => {
    const why = h.rollFor(what, (die, done, n) => {
      tirando = false;
      if (!op.alive) { done(); return; }
      const f = Array.from({ length: frag }, () => Math.ceil(die() / 2)), l = llueve ? Math.ceil(die() / 2) : 0;
      if (frag) op.fragPI = tray.tp;
      if (llueve) { op.lluviaPI = tray.tp; delete op.lluviaPend; }
      danarAgente(op, f.reduce((a, b) => a + b, 0) + l, die);
      h.registro([frag ? X().logFragmentos(op.name, f) : '', llueve ? X().logCaeLluvia(op.name, l) : ''].filter(Boolean).join(' ') + (op.alive ? '' : T.heridas.incapacitado) + h.fairNote(n), true, true);
      h.rolled(n, done);
      if (!op.alive) { h.pasarTurno(op.team); control.alTerminarActivacion(); h.redibujar(); }   // cayó en plena activación: le toca al rival
    });
    if (why) tirando = false;
  }, 0);
}

/* =========================================== acciones únicas =========================================== */
// Casco de comunión: los amigos a 3″ o menos que podrían hacer ahora una acción de misión de 1 PA
const enPrestado = (o, f) => {   // como si estuviera activado y sin haber hecho nada, solo mientras se consulta o se hace
  const antes = { ready: o.ready, ap: o.ap, used: o.used, reaccion: o.reaccion };
  Object.assign(o, { ready: true, ap: 1, used: [], reaccion: false });
  const volver = () => Object.assign(o, antes);
  ordenCasco = true;
  let r;
  try { r = f(o); } catch (e) { ordenCasco = false; volver(); throw e; }
  if (r && r.finally) return r.finally(() => { ordenCasco = false; volver(); });
  ordenCasco = false; volver();
  return r;
};
const accionesOrdenables = o => enPrestado(o, x => h.accionesMision(x).filter(id => id !== 'misionDejar' && puedeUnica(x, id, OPS, tray).ok));
function ordenables(op) {
  if (ordenCasco) return [];
  return OPS.filter(o => vivo(o) && o.team === op.team && o.id !== op.id && V.vespidNoDron(o) && opGap(op, o) <= alcanceUnica(op, 'cascoComunion') + 1e-9 && accionesOrdenables(o).length > 0);
}
async function usarCasco(op) {
  const U = T.unicas.cascoComunion, cands = ordenables(op);
  const id = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: X().cascoTexto(puntos(op.team)), porDefecto: null,
    opciones: [...cands.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: accionesOrdenables(o).map(a => T.unicas[a].nombre).join(' · ') })), { id: 'no', etiqueta: X().volver }] });
  const o = cands.find(c => c.id === id);
  if (!o) return;
  let accs = accionesOrdenables(o), acc = accs[0];
  if (accs.length > 1) acc = await elegirOpcion({ titulo: U.nombre, quien: o.name, texto: X().cascoAccion(o.name), porDefecto: null, opciones: accs.map(a => ({ id: a, etiqueta: T.unicas[a].nombre })) });
  if (!accs.includes(acc)) return;
  h.snapshot();
  op.cascoAct = act(op); op.used.push('unica:cascoComunion');
  tray.comunion[op.team] -= 1;
  h.registro(X().logCasco(op.name, o.name));
  await enPrestado(o, x => h.unica(x, acc));
}
// Asalto con antorcha celeste: vuela hasta su Movimiento + 2″ (los PA se pagan al confirmar) y dispara contra todos los de la franja
function asaltoAntorcha(op) {
  if (!ganchos.recolocar) return;
  const max = RULES.moves.primary.allow(op) + V.EXTRA_ANTORCHA, x0 = op.x, y0 = op.y;
  ganchos.recolocar({ op, max, lejos: null, vuelo: true, antorcha: { x0, y0 }, texto: X().antorchaPista(op.name, pulg(max)), confirmar: X().antorchaQuemar,
    log: (n, d) => X().antorchaVuela(n, pulg(d)),
    alAterrizar: async o => {
      o.ap -= UNICAS.asaltoAntorcha.pa; o.used.push('unica:asaltoAntorcha', 'reposition', 'shoot');
      const lista = V.achicharrados(o, x0, y0, o.x, o.y, OPS);
      if (!lista.length) { h.registro(X().antorchaNadie, false, true); return; }
      h.registro(X().antorchaQuema(o.name, nombres(lista)));
      await h.quemar(o, 'av.antorcha', lista, X().antorchaRegla);
    } });
}
// a quién quemaría si aterriza donde apunta (la franja del mapa y la barra de abajo)
export function zonaAntorcha(d = state.drag) {
  const rc = state.recolocar;
  if (!rc || !rc.antorcha || !d || !d.path || !d.goal) return null;
  const { x0, y0 } = rc.antorcha, [x1, y1] = d.goal;
  return { x0, y0, x1, y1, R: opR(d.op), lista: V.achicharrados({ ...d.op, x: x1, y: y1 }, x0, y0, x1, y1, OPS), op: d.op };
}
export const resumenAntorcha = d => {
  const z = zonaAntorcha(d);
  if (!z) return null;
  const amigos = z.lista.filter(o => o.team === z.op.team);
  return [X().antorchaTitulo(z.lista.length), z.lista.length ? X().antorchaDetalle(z.lista.map(o => o.id).join(', '), amigos.map(o => o.id).join(', ')) : X().antorchaNadie];
};
export async function usarUnicaVespid(op, id) {
  if (id === 'cascoComunion') { await usarCasco(op); h.redibujar(); return; }
  if (id === 'asaltoAntorcha') { asaltoAntorcha(op); return; }
  if (id === 'ocelos') { usarArdid(op, ARDID_V.ocelos, ponerOcelos); h.redibujar(); return; }
  if (id === 'vueloRaudo') { if (usarArdid(op, ARDID_V.raudo, ponerRaudo)) state.moveType = 'reposition'; h.redibujar(); return; }
  if (id === 'guiaAerea') {
    h.snapshot();
    op.ap -= UNICAS.guiaAerea.pa; op.used.push('unica:guiaAerea');
    ponerEfecto(op, id, op, OPS);
    h.registro(X().logGuia(op.name));
    h.redibujar();
  }
}

/* =========================================== lo que se ve =========================================== */
export const etiquetasVespid = op => [op.fragmentos ? ` <span class="tag warn">${X().tagFragmentos(op.fragmentos)}</span>` : '',
  V.vespidNoDron(op) && tray && tray.comunion ? ` <span class="tag">${X().tagPuntos(puntos(op.team))}</span>` : ''].join('');
const OCRE = '#f0a02e', VERDE = '#7dff9a';
// Mapa 2D, encima de las sombras. k = { el, g, px, placa }
export function dibujarVespid({ el, g, px, placa }) {
  if (!tray) return;
  const rc = state.recolocar, quien = rc && rc.vuelo && OPS.find(o => o.id === rc.id);
  if (quien) el('circle', { cx: px(quien.x), cy: px(quien.y), r: px(rc.max), fill: '#ff5a2a', 'fill-opacity': .08, stroke: OCRE, 'stroke-width': 2.5, 'stroke-dasharray': '10 7', 'pointer-events': 'none' }, g);   // hasta dónde vuela
  // la franja que quemará la antorcha, y a quién
  const z = zonaAntorcha();
  if (z) {
    const f = { x1: px(z.x0), y1: px(z.y0), x2: px(z.x1), y2: px(z.y1), 'stroke-linecap': 'round', 'pointer-events': 'none' };
    el('line', { ...f, stroke: '#1a0803', 'stroke-width': px(2 * z.R) + 6, opacity: .5 }, g);
    el('line', { ...f, stroke: '#ff5a2a', 'stroke-width': px(2 * z.R), opacity: .5, 'data-antorcha': z.lista.length }, g);
    el('line', { ...f, stroke: '#ffd15c', 'stroke-width': px(z.R * .7), 'stroke-dasharray': '14 18', opacity: .75 }, g);
    for (const o of z.lista) {
      const amigo = o.team === z.op.team;
      el('circle', { cx: px(o.x), cy: px(o.y), r: px(opR(o)) + 7, fill: '#ff3a1a', 'fill-opacity': .3, stroke: amigo ? '#ffd15c' : '#ff5a2a', 'stroke-width': 5, 'pointer-events': 'none', 'data-quema': o.id }, g);
      if (amigo) placa(g, px(o.x), px(o.y), T.disparo.amigoEnArea, 'subir', { dy: px(opR(o)) + 26, escala: .8 });
    }
    return;
  }
  for (const o of OPS) if (V.esDron(o) && vivo(o) && efectoEn(o, 'guiaAerea', OPS) && zonaLibre(o))   // hasta dónde guía el Dron
    el('circle', { cx: px(o.x), cy: px(o.y), r: px(opR(o) + alcanceUnica(o, 'guiaAerea')), fill: 'none', stroke: TEAMCOL[o.team], 'stroke-width': 2, 'stroke-dasharray': '3 7', opacity: .8, 'pointer-events': 'none', 'data-guia': o.id }, g);
  const a = state.sel, d = state.drag && state.drag.active ? state.drag : null;
  if (!a || !V.vespidNoDron(a) || !vivo(a) || !a.ready || esDeLaIA(a.team) || state.recolocar) return;
  const marcar = (e, libre) => {
    const c = libre ? VERDE : OCRE;
    el('circle', { cx: px(e.x), cy: px(e.y), r: px(opR(e)) + 9, fill: 'none', stroke: c, 'stroke-width': libre ? 4 : 2.5, 'stroke-dasharray': libre ? 'none' : '5 4', 'pointer-events': 'none', 'data-comunion': libre ? 'libre' : 'punto' }, g);
    placa(g, px(e.x), px(e.y), libre ? X().mapaLibre : X().mapaPunto, libre ? 'piso' : 'subir', { dy: px(opR(e)) + 30, escala: .85 });
  };
  const carga = d ? d.p1 && d.p1.type === 'charge' : state.moveType === 'charge' && !state.mode && puede(a, 'charge', OPS).ok;
  if (carga) {
    const libres = cargaLibre(a), foes = d && d.op === a ? d.foes || [] : [];
    for (const e of libres) marcar(e, true);
    for (const e of foes) if (!libres.some(l => l.id === e.id)) marcar(e, false);
    return;
  }
  if (state.mode !== 'target' || (WPN[a.weapon] || {}).type !== 'R') return;
  el('circle', { cx: px(a.x), cy: px(a.y), r: px(opR(a) + V.ALCANCE_COMUNION), fill: 'none', stroke: OCRE, 'stroke-width': 2, 'stroke-dasharray': '10 7', opacity: .8, 'pointer-events': 'none' }, g);
  const libres = V.masCercanos(a, OPS);
  for (const s of shotsFrom({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a })) {
    const libre = libres.some(l => l.id === s.target.id);
    if (libre || SHOT_KINDS[s.kind].valid) marcar(s.target, libre);
  }
}
// La ficha de Fragmento de neutrones en el agente (board.js, renderOps)
export function dibujarFragmentos({ el, g: padre, px, derecho }, op) {
  if (!op.fragmentos) return;
  const g = derecho(el('g', { 'pointer-events': 'none' }, padre), px(op.x), px(op.y));   // arriba a la derecha en la pantalla, aunque el mapa esté girado
  const x = px(op.x + opR(op) * .82), y = px(op.y - opR(op) * .82), r = 9.5;
  el('polygon', { points: [0, 1, 2, 3, 4, 5].map(k => `${(x + r * Math.cos(k * Math.PI / 3)).toFixed(1)},${(y + r * Math.sin(k * Math.PI / 3)).toFixed(1)}`).join(' '), fill: OCRE, stroke: '#14110e', 'stroke-width': 1.5, 'data-fragmentos': op.fragmentos }, g);
  el('text', { x, y: y + 4, 'text-anchor': 'middle', fill: '#14110e', 'font-family': "'Big Shoulders',sans-serif", 'font-size': 12, 'font-weight': 800 }, g).textContent = '✦' + op.fragmentos;
}
// El marcador de Lluvia de neutrones: el radio de 2″ y el trébol del centro
export function dibujarLluvia({ el, g, px }, m) {
  const x = px(m.x), y = px(m.y), r = px(m.r), n = { 'pointer-events': 'none' };
  el('circle', { cx: x, cy: y, r: px(m.r + V.ALCANCE_LLUVIA), fill: OCRE, 'fill-opacity': .1, stroke: OCRE, 'stroke-width': 2, 'stroke-dasharray': '4 6', opacity: .9, 'data-lluvia': m.id ?? 'nueva', ...n }, g);
  el('circle', { cx: x, cy: y, r: r + 2, fill: '#14110e', stroke: m.equipo === 0 || m.equipo === 1 ? TEAMCOL[m.equipo] : OCRE, 'stroke-width': 2.5, ...n }, g);
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + k * 2 * Math.PI / 3, p = t => `${(x + r * .92 * Math.cos(a + t)).toFixed(1)} ${(y + r * .92 * Math.sin(a + t)).toFixed(1)}`;
    el('path', { d: `M${x} ${y}L${p(-.52)}A${r * .92} ${r * .92} 0 0 1 ${p(.52)}Z`, fill: OCRE, ...n }, g);
  }
  el('circle', { cx: x, cy: y, r: r * .24, fill: '#14110e', ...n }, g);
}

/* =========================================== la computadora =========================================== */
// Antes de mover ni disparar: null si no puede apuntarle (no le quedan puntos), o cuánto resta a la jugada gastar uno
ajusteBlanco.push((op, x, y, z, e) => {
  const aqui = { ...op, x, y, z };
  if (!V.vespidNoDron(op) || V.disparoLibre(aqui, e, OPS)) return 0;
  return formasDePago(op).length ? 1.5 : null;
});
ajusteCarga.push((op, e) => { const c = comunionCarga(op, [e]); return !c ? 0 : c.formas.length ? 1.5 : null; });
armaVetada.push((op, k, x, y) => k === 'av.rifleA' && dist(op.x, op.y, x, y) > 0.05);   // Rifle acelerador apuntado: Pesada
vuelanSiempre.push((op, x, y) => esAlado(op) && !cruzaMuro(op.x, op.y, x, y));
// Fase de estrategia: el ardid gratis de su Himenóptero y, si le sobran PM, otro más (guarda 1 PM para el tiroteo)
export function estrategiaVespidIA(s) {
  if (!juegaVespid(s) || !tray || !esDeLaIA(s)) return;
  tray.ardides = tray.ardides || [[], []];
  for (const n of [ARDID_V.depredadores, ARDID_V.agilidad, ARDID_V.aguijon, ARDID_V.exo].sort((a, b) => costeVespid(s, a, 1) - costeVespid(s, b, 1))) {
    const c = costeVespid(s, n, COSTE_ARDID_VESPID);
    if (tray.ardides[s].includes(n) || (c && (tray.cp[s] < 2 || tray.ardides[s].length >= 2))) continue;
    tray.cp[s] -= c; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(c ? T.canoptico.logIAArdid(TEAMNAME[s], n, c) : X().logGratis(TEAMNAME[s], n));
  }
}

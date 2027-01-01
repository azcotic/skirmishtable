/**
 * La campaña del Red Terror en la mesa: monta la misión, juega el turno de los ANJ carta a carta (src/pve/anj.js pone las reglas),
 * las dos acciones propias (Escanear y Escapar), la misión a la vista y el final. Los diálogos están en dialogo.js y los textos en
 * T.campana (src/i18n/es.js). Se conecta desde main.js con wirePVE().
 */
import { T } from '../i18n/es.js';
import { OBJ_R, WPN } from '../config.js';
import { BH, BW, KINDS, MAP, OBJECTIVES, OPS } from '../engine/world.js';

import { opR } from '../engine/geometry.js';
import { judgeShot } from '../engine/shots.js';
import { d6 } from '../engine/dice.js';
import { aturdir, danarAgente, finAturdido } from '../engine/efectos.js';
import { enDespliegue } from '../engine/deploy.js';
import { controlDe } from '../engine/objetivos.js';
import { blancoValidoCon, combatirDoble, enZonaDeControl, puedeReaccionar } from '../game/acciones.js';
import { modelosPara } from '../data/teams/index.js';
import { ajusteBlanco, mejorDisparo, planesDe } from '../ai/facil.js';
import { state } from '../state.js';
import { doFight, doShoot, endActivation, pasarTurno, snapshot, tray } from '../ui/panels.js';
import { antesDePintar, renderAll, senalesMapa } from '../ui/board.js';
import { three, view3D } from '../view3d/table3d.js';
import { accionesHooks } from '../ui/acciones.js';
import { registrarColocacion } from '../ui/colocar.js';
import { ven } from '../ui/ardides.js';
import { asentado } from '../ui/animar.js';
import { esperar } from '../ui/ritmo.js';
import { moverA } from '../ui/input.js';
import { ganchos } from '../ui/saurios-plan.js';
import { esperarXV } from '../ui/xv26.js';
import { esDronXV } from '../game/xv26.js';
import { control } from '../ui/control.js';
import { marcadorPropio } from '../ui/hud.js';
import { puedeActuar, turnoPropio } from '../ui/turno.js';
import { aviso, hint, logLine } from '../ui/dom.js';
import { sonar } from '../ui/sonido.js';
import { vibrar } from '../ui/tacto.js';
import { seguir } from '../ui/vista2d.js';
import { decisionAbierta, elegirOpcion } from '../ui/tirada.js';
import { retrato, setPick, syncBases, teamOf } from '../view3d/units.js';
import * as A from './anj.js';
import { decir, enseñarCarta, mostrarFinal, silencio, voz } from './dialogo.js';
import { apuntarMision, dificultadElegida, quedoMision } from './campana.js';
import { prepararCine, verCine } from './cine.js';
import { pintarGuia } from './guia.js';
import { AGUANTAR, ALCANCE_BALIZA, CARTAS_FIJAS, DANO_BOMBAS, GOLPE_FUERTE, OLEADA, VENTAJA, CARTAS_GUARIDA, FOSO, MISION, PIERDE_MAS, cartaDe, misionAnterior, siguienteMision } from './datos.js';

const C = () => T.campana;
const P = () => tray.pve || null;
const d3 = () => 1 + Math.floor(Math.random() * 3);
// Lo que se cuenta en esta misión o, si no tiene su versión, lo de siempre
const escena = k => ((C().episodio[P().mision] || {})[k]) || C().escena[k];
// Una frase suelta por la radio. El doctor Morn llega en el tercer episodio
const radio = k => { const l = C().radio[k].filter(([q]) => q !== 'morn' || P().mision > 2); if (l.length) voz(azar(l)); };
const azar = lista => lista[Math.floor(Math.random() * lista.length)];

combatirDoble.push(op => !!op.dosCombates);      // la carta 13 de la última misión

/* ---------- empezar ---------- */
export function prepararPVE(mision) {
  const aparte = A.barajar(Math.random, [], MISION[mision].aparte), dif = dificultadElegida();
  const pve = tray.pve = { mision, dif, tp: 1, mazo: A.barajar(Math.random, aparte), aparte, fuera: [], total: OPS.filter(o => o.team === 0 && !esDronXV(o)).length, escaneos: [], salvos: [], madriguera: null, vistos: {}, fin: null,
    fichas: 0, buscados: {}, guaridas: [], salta: 0, revisadas: [], falta: [1, 5, 7].includes(mision), oleada: false, volados: {}, vioTerror: false, seFue: false, quitadas: [], porQuitar: [], perdio: 0, baliza: null, golpes: 0, impacto: null, desafio: [] };
  const t = A.terror(), { mas, heridas } = A.dificultad(pve);
  Object.assign(t, { maxW: heridas, wounds: heridas, alive: true, ready: true, ap: t.apl, used: [], order: 'conceal', base: 100, regenera: 0 });
  delete t.deployed; delete t.muere; delete t.dosCombates;
  pve.restan = heridas;
  A.ponerComportamiento(t, false); A.enterrar(t);
  const zonas = MAP.zonas.anj.map((z, i) => i + 1);
  if (mision === 3) for (const zona of zonas) for (let k = 0; k < mas; k++) A.llegaTermagante(pve, { zona });
  if (mision === 4) for (let k = 0; k < 10 + mas; k++) A.llegaTermagante(pve);
  if (mision === 5) for (const zona of zonas) for (let k = d3() + mas; k > 0; k--) { const r = A.llegaTermagante(pve, { zona, arriba: true }); if (r) r.op.zona = zona; }
  if (mision === 2) { for (const zona of zonas) for (let k = d3(); k > 0; k--) A.llegaTermagante(pve, { zona }); for (let k = 0; k < mas; k++) A.llegaTermagante(pve); }
  if (mision === 6) {
    for (let k = d3() + 6 + mas; k > 0; k--) A.llegaTermagante(pve);
    for (const o of OPS) if (o.team === 0) o.parte = Math.floor(Math.random() * 4);      // separados: a cada uno le toca un cuarto
  }
  if (mision >= 7) refuerzos(pve);
  vestir();
}
// En cada fase de estrategia. Misión 7: 1D3+1 termagantes. Misión 8: 1D3 en cada zona. Misión 9: 1D3+2
function refuerzos(pve) {
  let n = 0;
  if (pve.mision === 9) {
    for (let k = d3() + 2 + A.dificultad(pve).mas; k > 0; k--) if (A.llegaTermagante(pve)) n++;
    return n;
  }
  if (pve.mision === 8) {
    MAP.zonas.anj.forEach((z, i) => { for (let k = d3(); k > 0; k--) if (A.llegaTermagante(pve, { zona: i + 1 })) n++; });
    for (let k = A.dificultad(pve).mas; k > 0; k--) if (A.llegaTermagante(pve)) n++;
    return n;
  }
  for (let k = d3() + 1 + A.dificultad(pve).mas; k > 0; k--) if (A.llegaTermagante(pve)) n++;
  return n;
}
// a cada ANJ, su modelo
function vestir() {
  syncBases();
  const suyos = OPS.filter(o => o.team === 1 && !A.esTerror(o));
  for (const [id, i] of Object.entries(modelosPara(suyos, teamOf(1)))) setPick(1, id, i);
}
// Lo que dicen al empezar: el saludo de Oriel a cada comando y, desde el segundo episodio, según cómo quedó el anterior
let sinCine = false;
export const repetirSinCine = () => { sinCine = true; };      // «Jugar otra vez»: directo a la mesa
export async function abrirMision(comando) {
  const pve = P(), n = pve.mision, E = C().episodio[n], salta = sinCine;
  sinCine = false; pve.comando = comando;
  if (!salta) { prepararCine(n, comando); await verCine(n, 'abre', comando); if (P() !== pve) return; }
  if (n === 1) return decir([...(C().llegan[comando] || C().llegan.otros), ...E.intro]);
  return decir([...E.antes[quedoMision(n === 5 ? 4 : misionAnterior(n)) ? 'gana' : 'pierde'], ...E.intro]);
}

/* ---------- los turnos ---------- */
// Los ANJ roban una carta cada vez que les toca, tengan o no a alguien apostado. El punto de inflexión acaba cuando no queda nadie apostado
turnoPropio.f = (ini, ultimo) => {
  const pve = P();
  if (!pve || state.leccion) return undefined;
  if (pve.fin) return null;
  const listos = s => OPS.some(o => o.alive && o.ready && o.team === s && o.deployed !== false);
  if (!listos(0) && !listos(1)) return null;
  const quiere = ultimo === null ? (ini === 1 ? 1 : 0) : 1 - ultimo;
  if (quiere === 1) return 1;
  return listos(0) || OPS.some(o => o.team === 0 && puedeReaccionar(o)) ? 0 : 1;
};

const nombre = op => `${op.id} ${(KINDS[op.kind] || {}).nombre || op.name}`;
// El turno de los ANJ: una carta. h: lo que presta ia.js { mostrar, atacarCon, sigo }
export async function jugarPVE(h) {
  const pve = P();
  if (!pve || pve.fin) return;
  await asentado(); await silencio();
  if (!h.sigo() || pve.fin) return;
  snapshot();
  imitar(pve);
  await bombas();
  await desafios(pve);
  await quitarCartas(pve);
  if (!h.sigo() || pve.fin || P() !== pve || A.resultado(pve)) return;
  let c = A.sacar(pve);
  for (let k = 0; c.hace === 'terror' && pve.seFue && k < 13; k++) c = A.sacar(pve);      // misión 2: ya no vuelve; se descarta y se roba otra
  if (c.hace === 'terror') pve.vioTerror = true;
  const callados = pve.mision === 1 && !pve.oleada;      // misión 1: nadie sale hasta la carta 1
  if (callados && c.n === 1) { await oleada(pve); if (!h.sigo() || P() !== pve || pve.fin) return; }
  if (c.hace === 'terror' && pve.salta) {      // Sin biodatos (Búsqueda): una vez, ignorar la carta y robar otra
    const S = C().busca.salta;
    if (await elegirOpcion({ titulo: S.titulo, quien: '', texto: S.texto(c.n), opciones: [{ id: true, etiqueta: S.si }, { id: false, etiqueta: S.no }], porDefecto: false })) {
      pve.salta = 0; logLine(C().log.salta(c.n), true); c = A.sacar(pve);
    }
    if (!h.sigo()) return;
  }
  const vivos = OPS.filter(o => (A.esTermagante(o) || (c.hace !== 'dos' && A.esEnjambre(o))) && o.alive), hace = c.llegaSiNo && !vivos.length ? 'llega' : c.hace;
  const nada = (callados && c.n !== 1) || (hace === 'terror' ? pve.falta || pve.seFue : hace !== 'llega' && hace !== 'tunel' && !vivos.some(o => o.ready));
  logLine(C().log.carta(c.n, nada ? C().carta.nada : C().carta[hace]));
  await enseñarCarta(c.n, nada ? C().carta.nada : C().carta[c.furia ? 'furia' : hace], hace === 'terror');
  if (!h.sigo()) return;
  let activado = null;
  if (nada) ;
  else if (hace === 'llega') await llega(pve);
  else if (hace === 'tunel') await llega(pve, true);
  else if (hace === 'terror') activado = await activarTerror(pve, h, c);
  else {
    activado = await activarMenor(vivos.filter(o => o.ready), h, c.fino);
    const otros = vivos.filter(o => o !== activado && o.alive && o.ready);
    if (hace === 'dos' && otros.length && P() === pve && !A.resultado(pve)) {
      if (activado && activado.alive) { finAturdido(activado); Object.assign(activado, { ready: false, used: [], ap: activado.apl }); }
      renderAll(); contarActivacion(); await bombas();
      if (P() !== pve || A.resultado(pve)) return;
      activado = await activarMenor(otros.filter(o => o.alive && o.ready), h);
    }
  }
  if (P() !== pve || pve.fin) return;
  await asentado();
  if (activado && activado.alive && activado.ready) return endActivation(activado);
  if (activado) { Object.assign(activado, { ready: false, used: [], ap: activado.apl }); contarActivacion(); }
  pasarTurno(1); renderAll();
  control.alTerminarActivacion();
}
// Misión 1: con la carta 1 salen todos de golpe
async function oleada(pve) {
  pve.oleada = true;
  for (let k = OLEADA + A.dificultad(pve).mas; k > 0; k--) A.llegaTermagante(pve);
  vestir(); renderAll(); sonar('chillido'); vibrar([80, 40, 120]);
  logLine(C().log.oleada, true);
  await enseñarCarta(1, C().carta.oleada, true);
  await decir(escena('oleada')); pve.vistos.termagante = 1;
}
async function llega(pve, tunel = false) {
  let alguno = false;
  for (let k = 0; k <= A.dificultad(pve).mas; k++) {      // uno, y más según la dificultad
    const bocas = tunel ? A.porSellar(pve) : [], r = A.llegaTermagante(pve, tunel && bocas.length ? { junto: azar(bocas) } : {});
    if (!r) break;
    alguno = true; vestir();
    renderAll(); seguir(r.op); sonar('chillido', { vol: 0.5 });
    logLine(tunel ? C().log.llegaTunel(nombre(r.op)) : C().log.llega(nombre(r.op), r.zona), true);
    await esperar(350);
  }
  if (!alguno) return;
  if (primera(pve, 'termagante')) await decir(escena('termagante')); else radio('llega');
  await esperar(600);
}
// ¿es la primera vez que pasa esto en la misión?
function primera(pve, que) { if (pve.vistos[que]) return false; pve.vistos[que] = 1; return true; }

/* ---------- Termagantes: disparar si puede, y si no buscar un sitio a cubierto desde el que pueda ---------- */
// Quien lleva un escaneo es el blanco que más daño te hace perder
ajusteBlanco.push((op, x, y, z, e) => tray.pve && A.esANJ(op) && tray.pve.escaneos.includes(e.id) ? -8 : 0);
// Cuál se activa: mirarlos a todos a fondo sería lento en el teléfono, así que primero se eligen los tres que más prometen
function prometen(listos) {
  const nota = op => {
    const c = A.cercano(op), g = c ? c.g : 30;
    if (enZonaDeControl(op, OPS).length) return 40;
    if (A.esEnjambre(op)) return g < 8 ? 45 : -g;
    const d = mejorDisparo(op, op.x, op.y);
    return d ? 50 + d.puntos : A.encerrado(op, P()) ? -60 : -g;
  };
  return listos.map(op => ({ op, n: nota(op) })).sort((a, b) => b.n - a.n).slice(0, 3).map(k => k.op);
}
const respiro = () => new Promise(r => setTimeout(r, 0));
// fino: durante esta activación, sus perforacarnes son Equilibradas (misión 1, cartas 1 a 7)
async function activarMenor(listos, h, fino = false) {
  if (!listos.length) return null;
  if (fino) {
    const antes = listos.map(o => [o, o.weapons, o.weapon]), cambia = k => k === 'td.perforacarnes' ? 'td.perforavoraz' : k;
    for (const o of listos) { o.weapons = o.weapons.map(cambia); o.weapon = cambia(o.weapon); }
    try { return await activarMenor(listos, h); } finally { for (const [o, l, w] of antes) { o.weapons = l; o.weapon = w; } }
  }
  const tres = prometen(listos);
  return A.esEnjambre(tres[0]) ? activarEnjambre(tres[0], h) : activarTermagante(tres.filter(o => !A.esEnjambre(o)), h);
}
/* ---------- Enjambre de Devoradores: Combatir, Cargar al más cercano o acercarse a cubierto ---------- */
async function activarEnjambre(op, h) {
  h.mostrar(op); renderAll();
  hint(C().activa(nombre(op)));
  await esperar(control.pausa);
  for (let k = 0; k < 3 && op.alive && op.ready && op.ap > 0 && !P().fin; k++) {
    const cerca = enZonaDeControl(op, OPS), hizo = u => op.used.includes(u);
    if (cerca.length) {
      if (hizo('fight')) break;
      await atacar(op, [...cerca].sort((a, b) => a.wounds - b.wounds || (b.ready ? 1 : 0) - (a.ready ? 1 : 0))[0], doFight, h);
      continue;
    }
    const planes = planesDe(op, Math.random, {}), lejos = f => { const c = A.cercano({ ...op, x: f.x, y: f.y }); return c ? c.g : 0; };
    const carga = !hizo('reposition') && !hizo('dash') && planes.filter(p => p.tipo === 'cargar').sort((a, b) => Math.hypot(a.pasos[0].x - op.x, a.pasos[0].y - op.y) - Math.hypot(b.pasos[0].x - op.x, b.pasos[0].y - op.y))[0];
    if (carga) {
      op.order = 'engage';
      const p = carga.pasos[0];
      if (!moverA(op, p.x, p.y, 'charge', p.capa || 0)) break;
      await asentado(); await esperarXV(); await esperar(control.pausa / 3);
      continue;
    }
    if (hizo('reposition') || hizo('charge')) break;
    op.order = 'conceal';
    const va = planes.filter(p => p.tipo === 'cubrirse').map(p => ({ p: p.pasos[0], n: lejos(p.pasos[0]) - 0.15 * p.puntos })).sort((a, b) => a.n - b.n)[0];
    if (!va || !moverA(op, va.p.x, va.p.y, 'reposition', va.p.capa || 0)) break;
    await asentado(); await esperar(control.pausa / 3);
    const c = A.cercano(op);      // y corre lo que pueda hacia él, sin acabar en su zona de control
    if (c && op.ap > 0 && c.g > 1.6) for (const d of [3, 2]) for (const giro of [0, 0.5, -0.5]) {
      if (op.used.includes('dash')) break;
      const a = Math.atan2(c.op.y - op.y, c.op.x - op.x) + giro, l = Math.min(d, c.g - 1.4);
      if (l > 0.4 && moverA(op, op.x + Math.cos(a) * l, op.y + Math.sin(a) * l, 'dash')) await asentado();
    }
    break;
  }
  return op;
}

const MUEVEN = ['reposition', 'dash', 'fallBack', 'charge'];
async function activarTermagante(listos, h) {
  const tipos = ['disparar', 'moverYDisparar', 'cubrirse', ...([2, 4].includes(P().mision) ? ['objetivo'] : [])];
  const deUno = op => {
    const planes = planesDe(op, Math.random, {}).filter(p => tipos.includes(p.tipo) && (!A.encerrado(op, P()) || p.pasos.every(s => s.x === undefined || A.enSuZona(op, s.x, s.y))));
    const c = A.cercano(op), fin = p => p.pasos.filter(s => s.x !== undefined).pop();
    for (const p of planes) { const f = fin(p); if (p.tipo === 'cubrirse' && f && c) p.puntos -= 0.25 * Math.hypot(f.x - c.op.x, f.y - c.op.y); if (p.tipo === 'disparar') p.puntos += 100; if (p.tipo === 'moverYDisparar') p.puntos += 50; }
    return planes.sort((a, b) => b.puntos - a.puntos);
  };
  const vistos = [];
  for (const op of listos) { vistos.push({ op, trabado: enZonaDeControl(op, OPS).length > 0, planes: deUno(op) }); await respiro(); }
  const mejores = vistos.sort((a, b) => (b.trabado ? 30 : 0) + (b.planes[0] ? b.planes[0].puntos : -99) - (a.trabado ? 30 : 0) - (a.planes[0] ? a.planes[0].puntos : -99));
  const { op, trabado, planes } = mejores[0];
  h.mostrar(op); renderAll();
  hint(C().activa(nombre(op)));
  await esperar(control.pausa);
  if (trabado) {      // Retroceder a cubierto: gasta sus 2 PA
    const c = A.cercano(op);
    const a0 = Math.atan2(op.y - c.op.y, op.x - c.op.x);
    for (const g of [5.5, 4, 2.5]) for (const k of [0, 1, -1, 2, -2, 3, -3]) { const a = a0 + k * Math.PI / 8;
      if (op.ap === op.apl && moverA(op, op.x + Math.cos(a) * g, op.y + Math.sin(a) * g, 'fallBack')) { await asentado(); return op; } }
    return op;
  }
  const plan = planes[0];
  if (!plan) return op;
  op.order = plan.pasos.some(p => p.accion === 'shoot') ? 'engage' : 'conceal';
  for (const p of plan.pasos) {
    if (!op.alive || !op.ready) break;
    if (p.x !== undefined) { if (!moverA(op, p.x, p.y, p.accion, p.capa || 0)) break; await asentado(); await esperarXV(); await esperar(control.pausa / 3); }
    else if (p.blanco.alive) { op.weapon = p.arma || op.weapons[0]; await atacar(op, p.blanco, doShoot, h); }
  }
  // disparó sin moverse: con lo que le queda se pone a cubierto
  if (op.alive && op.ready && op.ap > 0 && !op.used.some(u => MUEVEN.includes(u))) {
    const p = deUno(op).find(x => x.tipo === 'cubrirse'), m = p && p.pasos[0];
    if (m && moverA(op, m.x, m.y, m.accion, m.capa || 0)) { await asentado(); await esperarXV(); }
  }
  return op;
}
async function atacar(op, blanco, accion, h) {
  const pve = P(), antes = new Set(A.tuyos().map(o => o.id));
  op.order = 'engage';
  h.mostrar(op, blanco); renderAll();
  await esperar(control.pausa / 2);
  pve.blanco = blanco.id;
  try { await h.atacarCon(op, blanco, accion); } finally { pve.blanco = null; }
  await esperar(control.pausa / 3);
  const caidos = OPS.filter(o => o.team === 0 && !o.alive && antes.has(o.id));
  if (caidos.length && !A.resultado(pve) && A.tuyos().length * 2 <= pve.total && pve.mision > 2 && pve.vistos.baja && primera(pve, 'mitad')) await decir(C().momento.mitad);
  else if (caidos.length && !A.resultado(pve)) { if (primera(pve, 'baja')) await decir(escena('baja')(caidos[0].name)); else radio('baja'); }
  return caidos.length > 0;
}

/* ---------- el Red Terror ---------- */
// A quién ataca primero: al que antes puede hacer caer, y sobre todo a quien lleva un escaneo
const presa = (pve, o) => o.wounds - (pve.escaneos.includes(o.id) ? 20 : 0);
async function activarTerror(pve, h, carta) {
  const op = A.terror();
  Object.assign(op, { ready: true, ap: op.apl + (carta.furia ? 1 : 0), used: [], order: 'conceal' });
  if (carta.furia) { op.dosCombates = true; logLine(C().log.furia, true); }
  try { return await cazar(pve, h, carta, op); } finally { delete op.dosCombates; }
}
async function cazar(pve, h, carta, op) {
  if (carta.vuelve && !op.bajoTierra && !op.acecho) { A.ponerComportamiento(op, true); logLine(C().log.acecha, true); radio('acecha'); }
  if (op.bajoTierra && op.acecho) {
    if (op.regenera > 0) { op.regenera--; logLine(C().log.regenera, true); radio('regenera'); sonar('susurro'); await esperar(900); return op; }
    A.ponerComportamiento(op, false);
  }
  if (!op.bajoTierra) { h.mostrar(op); renderAll(); hint(C().activa(op.name)); await esperar(control.pausa); }
  let lento = 0;
  for (let k = 0; k < 6 && op.alive && op.ready && op.ap > 0 && !pve.fin; k++) {
    const hizo = u => op.used.includes(u), cerca = op.bajoTierra ? [] : enZonaDeControl(op, OPS), movido = hizo('reposition') || hizo('charge') || hizo('fallBack');
    if (op.acecho) {
      if (!cerca.length && A.puedeHundirse(op)) { await hundirse(op, pve); break; }
      const huida = cerca.length ? op.ap >= 2 && !movido && ['fallBack', op.move, 2] : !movido ? ['reposition', op.move, 1] : !hizo('dash') && !hizo('charge') && ['dash', 3, 1];
      const p = huida && A.sitioHuida(op, huida[1]);
      if (!p || Math.hypot(p.x - op.x, p.y - op.y) < 0.4) break;
      await excavar(op, huida[0], p, huida[2]);
      continue;
    }
    if (op.bajoTierra) {
      const p = pve.mision === 9 && !pve.esquina ? A.sitioEmerger(op, null, Math.random, A.esquinas()) || A.sitioEmerger(op, null) : A.sitioEmerger(op, pve.madriguera);
      if (!p) break;
      pve.esquina = true;
      await excavar(op, 'emerger', p, 1); pve.madriguera = null; lento = 2;
      logLine(C().log.emerge, true); sonar('rugido'); vibrar([80, 40, 120]);
      if (primera(pve, 'terror')) await decir(escena('terror')); else radio('emerge');
      if (pve.mision === 5) {      // Acorralado: si sale cerca de los tuyos, tiene 1 PA menos
        const v = d6() + d6(), c = A.cercano(op), cerca = !!c && c.g <= v;
        if (cerca) op.ap = Math.max(0, op.ap - 1);
        logLine(C().log.acorralado(v, cerca), cerca);
      }
      continue;
    }
    if (cerca.length && op.used.filter(u => u === 'fight').length < (op.dosCombates ? 2 : 1)) {
      const b = [...cerca].sort((x, y) => presa(pve, x) - presa(pve, y) || (y.ready ? 1 : 0) - (x.ready ? 1 : 0))[0];
      if (await atacar(op, b, doFight, h)) caprichoso(op);
      continue;
    }
    if (!cerca.length && !movido && !hizo('dash')) {
      const p = A.sitioCarga(op, op.move - lento + 2);
      if (p) { op.order = 'engage'; await excavar(op, 'charge', p, 1); continue; }
    }
    if (!cerca.length && !movido) {
      const p = A.sitioAcercarse(op, op.move - lento);
      if (p) { await excavar(op, 'reposition', p, 1); continue; }
    }
    if (!cerca.length && !hizo('shoot')) {
      const w = WPN['td.cola'], b = A.tuyos().map(o => ({ o, s: judgeShot({ x: op.x, y: op.y, z: 0, team: 1, op }, o) })).filter(x => blancoValidoCon(w, x.s)).sort((x, y) => presa(pve, x.o) - presa(pve, y.o))[0];
      if (b) { op.weapon = 'td.cola'; const cae = await atacar(op, b.o, doShoot, h); if (!op.acecho) op.weapon = 'td.fauces'; if (cae) caprichoso(op); if (hizo('shoot')) continue; }
    }
    if (!cerca.length && !hizo('dash') && !hizo('charge')) {
      const p = A.sitioAcercarse(op, 3);
      if (p) { await excavar(op, 'dash', p, 1); continue; }
    }
    break;
  }
  if (op.weapon === 'td.cola') op.weapon = op.weapons[0];
  return op;
}
// Depredador caprichoso: cuando hace caer a uno de los tuyos, se retira a acechar
function caprichoso(op) {
  const pve = P();
  if (op.acecho || !op.alive || !MISION[pve.mision].caprichoso || A.dificultad(pve).voraz) return;
  A.ponerComportamiento(op, true); logLine(C().log.caprichoso, true);
}
// Se mueve excavando: desaparece y sale en otro sitio, apartando a quien estorbe
async function excavar(op, accion, p, coste) {
  snapshot();
  op.used.push(accion); op.ap -= coste;
  if (!op.bajoTierra) { op.bajoTierra = true; renderAll(); sonar('impacto'); vibrar(40); await esperar(420); }
  A.colocar(op, p);
  const movidos = A.empujar(op);
  renderAll(); seguir(op); sonar('golpe'); vibrar(60);
  if (accion !== 'emerger') logLine(C().log.excava(C().accion[accion]));
  if (movidos.length) logLine(C().log.empuja(movidos.map(nombre).join(', ')), true);
  await asentado(); await esperar(control.pausa / 2);
}
async function hundirse(op, pve) {
  snapshot();
  pve.madriguera = { x: op.x, y: op.y };
  op.used.push('hundirse'); op.ap = 0; A.ganaFicha(op);
  if (op.muere) {      // misión 7: ya no le queda vida con la que esconderse
    pve.madriguera = null; Object.assign(op, { alive: false, wounds: 0, ready: false });
    renderAll(); sonar('rugido'); vibrar([80, 40, 200]); logLine(C().log.noLlega, true);
    return enseñarPerdida(pve);
  }
  A.enterrar(op);
  if (pve.mision === 2) { pve.seFue = true; pve.madriguera = null; op.ready = false; }      // espera su momento: en esta batalla no vuelve
  renderAll(); sonar('impacto'); vibrar([30, 30, 60]);
  logLine(pve.seFue ? C().log.seFue : C().log.hunde, true);
  if (A.resultado(pve)) return;
  await enseñarPerdida(pve);
  if (primera(pve, 'hunde')) await decir(escena('hunde')); else radio('hunde');
}
A.alGanarFicha.push(op => { const pve = P(); if (!pve) return; pve.fichas = (pve.fichas || 0) + 1; if (pve.mision === 7) desgastar(pve, op); if (pve.mision === 5) logLine(C().log.ficha(pve.fichas), true); });
// Misión 7, bestia herida: cada ficha le quita para siempre 1D6+4 heridas y te deja sacar una carta ya jugada del mazo
function desgastar(pve, op) {
  const n = d6() + PIERDE_MAS;
  pve.restan = Math.max(0, pve.restan - n); pve.perdio = (pve.perdio || 0) + n;
  op.maxW = Math.max(1, pve.restan); op.wounds = Math.min(op.wounds, op.maxW);
  if (!pve.restan) op.muere = true;
  pve.porQuitar.push(pve.fuera.filter(c => !CARTAS_FIJAS.includes(c)));
  logLine(C().log.pierde(n, pve.restan), true);
}
async function enseñarPerdida(pve) {
  const n = pve.perdio;
  if (!n || P() !== pve) return;
  pve.perdio = 0;
  await enseñarCarta('−' + n, pve.restan ? C().herida.quedan(pve.restan) : C().herida.nada, false, C().herida.titulo);
}
async function quitarCartas(pve) {
  while (pve.porQuitar && pve.porQuitar.length && !pve.fin) {
    const lista = pve.porQuitar.shift().filter(c => !pve.quitadas.includes(c)), Q = C().quitar;
    const tipos = ['terror', 'dos', 'llega', 'termagante'].map(k => ({ k, l: lista.filter(c => cartaDe(pve.mision, c).hace === k) })).filter(t => t.l.length);
    if (!tipos.length) continue;
    const k = tipos.length === 1 ? tipos[0].k : await elegirOpcion({ titulo: Q.titulo, quien: '', texto: Q.texto, opciones: tipos.map(t => ({ id: t.k, etiqueta: Q[t.k], detalle: Q.van(t.l.length) })), porDefecto: tipos[0].k });
    const c = (tipos.find(t => t.k === k) || tipos[0]).l[0];
    pve.quitadas.push(c);
    pve.mazo = pve.mazo.filter(x => x !== c); pve.fuera = pve.fuera.filter(x => x !== c);
    logLine(C().log.quitada(c, Q[cartaDe(pve.mision, c).hace]), true);
    if (tipos.length === 1) aviso(C().log.quitada(c, Q[tipos[0].k]), false, { clave: 'pve' });
    renderAll();
  }
}
A.avisoAguanta.push(op => {
  const pve = P();
  if (!pve) return null;
  if (pve.mision === 9) { const quien = control.jugando ? OPS.find(o => o.id === pve.blanco) : state.sel; if (quien && quien.team === 0) pve.desafio.push(quien.id); }
  setTimeout(async () => { await asentado(); sonar('rugido'); await enseñarPerdida(pve); if (primera(pve, 'aguanta')) decir(escena('aguanta')); else radio('aguanta'); }, 500);
  return ' ' + (op.regenera ? C().log.aguantaMas : C().log.aguanta);
});

/* ---------- Escanear y Escapar ---------- */
const puedeTocar = op => op.alive && op.ready && op.team === 0 && !op.anj && puedeActuar(op);
function botones(op) {
  const pve = P();
  if (!pve || pve.fin || op.team !== 0 || enDespliegue(OPS)) return [];
  if (pve.mision === 4) return botonBuscar(op, pve);
  if (pve.mision === 8) return botonBaliza(op, pve);
  if (pve.mision === 2) return botonVolar(op, pve);
  const salir = A.juntoASalida(op) ? [{ id: 'pvesalir', ico: 'mover', corto: C().escapar, activo: true, primero: true, title: C().escaparTitulo, hacer: () => escapar(op) }] : [];
  if (pve.mision === 1) return salir;
  if (pve.mision !== 3) return [];
  const lista = [], porque = porQueNoEscanea(op), max = A.maximoEscaneo(op);
  if (!pve.escaneos.includes(op.id)) lista.push({ id: 'pveescaner', ico: 'mision', corto: C().escanear, pa: 1, activo: !porque, primero: !porque, title: porque || C().escanearTitulo(max), hacer: () => escanear(op) });
  return [...lista, ...salir];
}
function porQueNoEscanea(op) {
  const pve = P(), m = C().motivo;
  if (!puedeTocar(op)) return m.turno;
  if (op.ap < 1) return m.sinPA;
  if ((op.used || []).includes('escaner')) return m.yaHecha;
  if (enZonaDeControl(op, OPS).length) return m.trabado;
  const x = A.motivoEscaneo(op, pve);
  return x ? m[x] : null;
}
async function escanear(op) {
  const no = porQueNoEscanea(op), pve = P();
  if (no) { hint(no); aviso(no, false, { siempre: true, clave: 'pve' }); return; }
  snapshot();
  const max = A.maximoEscaneo(op), v = d6(), ok = v <= max;
  op.ap -= 1; op.used.push('escaner');
  if (ok) pve.escaneos.push(op.id);
  sonar('dados');
  logLine(C().log.escaneo(op.name, v, max, ok), ok);
  renderAll();
  await enseñarCarta(v, ok ? C().escaneoOk : C().escaneoNo(max), !ok, C().escaner);
  if (ok) { sonar('ardid'); if (primera(pve, 'escaneo')) await decir(C().escena.escaneo); else radio('escaneo'); } else radio('falla');
  renderAll();
}
/* ---------- misión 2: sellar los túneles ---------- */
function porQueNoVuela(op, pve) {
  const m = C().motivo, t = A.tunelDe(op);
  if (!puedeTocar(op)) return m.turno;
  if (!t) return m.sinTunel;
  if (pve.volados[t.id]) return m.yaVolado;
  if (tray.tp < 2) return m.pronto;
  if (op.ap < 1) return m.sinPAVolar;
  if ((op.used || []).includes('volar')) return m.yaVolo;
  if (enZonaDeControl(op, OPS).length) return m.trabadoVolar;
  return controlDe(t, OPS).controla === 0 ? null : m.sinControl;
}
function botonVolar(op, pve) {
  const t = A.tunelDe(op);
  if (!t || pve.volados[t.id]) return [];
  const no = porQueNoVuela(op, pve);
  return [{ id: 'pvevolar', ico: 'mision', corto: C().volar, pa: 1, activo: !no, primero: !no, title: no || C().volarTitulo, hacer: () => volarTunel(op) }];
}
async function volarTunel(op) {
  const pve = P(), no = porQueNoVuela(op, pve), t = A.tunelDe(op);
  if (no) { hint(no); aviso(no, false, { siempre: true, clave: 'pve' }); return; }
  snapshot();
  op.ap -= 1; op.used.push('volar'); pve.volados[t.id] = 1;
  sonar('explosion'); vibrar([120, 60, 160]);
  const e = document.createElement('div'); e.className = 'pve-bombas'; document.body.appendChild(e); setTimeout(() => e.remove(), 1100);
  logLine(C().log.vuela(op.name, A.sellados(pve)), true); renderAll();
  if (A.resultado(pve)) return;
  await esperar(900);
  // lo que empuja la explosión: el Enjambre de Devoradores o, si ya está en la mesa, un termagante; sale tocado
  const sale = (!OPS.some(o => A.esEnjambre(o) && o.alive) && A.llegaEnjambre(t, true)) || (A.llegaTermagante(pve, { junto: t }) || {}).op;
  if (sale) {
    const n = d3() + 2;
    sale.deTunel = true; vestir(); danarAgente(sale, n, d6); renderAll(); seguir(sale); sonar('chillido');
    logLine(C().log.saleTunel(nombre(sale), n, !sale.alive), true);
  }
  if (P() === pve) { if (primera(pve, 'volado')) await decir(C().momento.volado); else radio('volado'); renderAll(); }
}
/* ---------- misión 4: Buscar en los túneles ---------- */
function porQueNoBusca(op, pve) {
  const m = C().motivo;
  if (!puedeTocar(op)) return m.turno;
  if (op.ap < 1) return m.sinPABuscar;
  if ((op.used || []).includes('buscar')) return m.yaBusco;
  if (enZonaDeControl(op, OPS).length) return m.trabadoBuscar;
  const x = A.motivoBuscar(op, pve);
  return x ? m[x] : null;
}
function botonBuscar(op, pve) {
  const t = A.tunelDe(op);
  if (!t || pve.buscados[t.id] || !pve.aparte.length) return [];
  const no = porQueNoBusca(op, pve);
  return [{ id: 'pvebuscar', ico: 'mision', corto: C().buscar, pa: 1, activo: !no, primero: !no, title: no || C().buscarTitulo, hacer: () => buscar(op) }];
}
/* ---------- misión 9: desafío heroico ---------- */
// Quien derriba al Red Terror tira 1D6, elige un premio de ese valor o menos y recupera tantas heridas como el dado
let cobrando = null;
const desafios = pve => cobrando ||= pve.desafio && pve.desafio.length && !pve.fin ? cobrar(pve).catch(e => console.error('Desafío heroico:', e)).finally(() => { cobrando = null; }) : null;
const ocupado = () => decisionAbierta() || state.recolocar || document.querySelector('.en-pelea, .en-combate, #voxdlg') || ['en-pelea', 'en-combate'].some(c => document.body.classList.contains(c));
async function cobrar(pve) {
  const D = C().desafio;
  while (pve.desafio.length && P() === pve && !pve.fin) {
    const op = OPS.find(o => o.id === pve.desafio.shift());
    await new Promise(r => setTimeout(r, 700)); await asentado();
    while (ocupado()) await new Promise(r => setTimeout(r, 200));
    if (!op || !op.alive || P() !== pve) continue;
    const v = d6(), cura = Math.min(v, op.maxW - op.wounds);
    sonar('dados'); await enseñarCarta(v, D.carta(op.name), false, D.titulo);
    const ops = [{ id: 'mirar', etiqueta: D.mirar, detalle: D.mirarD }, ...(v >= 3 && ganchos.recolocar ? [{ id: 'mover', etiqueta: D.mover, detalle: D.moverD }] : []), ...(v >= 5 && !op.heroico ? [{ id: 'lpa', etiqueta: D.lpa, detalle: D.lpaD }] : [])];
    const que = await elegirOpcion({ titulo: D.titulo, quien: op.name, texto: D.texto(v, cura), opciones: ops, porDefecto: ops[ops.length - 1].id });
    op.wounds += cura; logLine(C().log.desafio(op.name, v, cura, D[que]), true);
    if (que === 'lpa') { op.apl += 1; op.heroico = true; if (op.ready) op.ap += 1; sonar('ardid'); }
    if (que === 'mirar') {
      if (!pve.mazo.length) { pve.mazo = A.barajar(Math.random, A.fueraDelMazo(pve)); pve.fuera = []; }
      const c = pve.mazo[0], t = cartaDe(pve.mision, c);
      const va = await elegirOpcion({ titulo: D.mirar, quien: '', texto: D.carta2(c, C().carta[t.hace]), opciones: [{ id: 'fuera', etiqueta: D.fuera }, { id: 'encima', etiqueta: C().busca.encima }, { id: 'fondo', etiqueta: C().busca.fondo }], porDefecto: 'encima' });
      if (va !== 'encima') pve.mazo.shift();
      if (va === 'fuera') pve.fuera.push(c);
      if (va === 'fondo') pve.mazo.push(c);
    }
    renderAll();
    if (que === 'mover') {      // lo mueves tú, también en el turno de los ANJ
      const jugaba = control.jugando; control.jugando = false;
      await new Promise(fin => ganchos.recolocar({ op, max: 3, lejos: null, cargar: false, atraviesa: true, alTerminar: fin, texto: D.pista(op.name), log: (n, d) => D.logMueve(n, d) }));
      control.jugando = jugaba;
    }
    if (primera(pve, 'heroe')) await decir(C().momento.heroe);
    renderAll();
  }
}
/* ---------- misión 8: la baliza y el bombardeo ---------- */
function porQueNoBaliza(op, pve) {
  const m = C().motivo;
  if (!puedeTocar(op)) return m.turno;
  if (pve.baliza || pve.impacto) return m.yaBaliza;
  if (op.ap < 1) return m.sinPABaliza;
  if ((op.used || []).includes('baliza')) return m.yaPuso;
  return enZonaDeControl(op, OPS).length ? m.trabadoBaliza : null;
}
function botonBaliza(op, pve) {
  const no = porQueNoBaliza(op, pve);
  return [{ id: 'pvebaliza', ico: 'mision', corto: C().baliza, pa: 1, activo: !no, title: no || C().balizaTitulo, hacer: () => {
    const q = porQueNoBaliza(op, pve);
    if (q) { hint(q); aviso(q, false, { siempre: true, clave: 'pve' }); return; }
    quienBaliza = op.id; state.mode = 'balizaPVE'; state.target = null; hint(C().balizaTitulo); renderAll();
  } }];
}
let quienBaliza = null;
const conBaliza = () => OPS.find(o => o.id === quienBaliza) || null;
const colocacionBaliza = {
  tipo: 'ficha', nombre: () => C().baliza, coste: () => '1 PA',
  alcance: () => { const o = conBaliza(); return o && { x: o.x, y: o.y, r: opR(o) + ALCANCE_BALIZA }; },
  valida: (x, y) => { const o = conBaliza(), m = C().motivo; return !o ? ' ' : x < 0 || y < 0 || x > BW || y > BH || Math.hypot(x - o.x, y - o.y) - opR(o) > ALCANCE_BALIZA + 1e-9 ? m.balizaLejos : !ven(o, { x, y, z: 0, base: 20, team: -1, id: 'baliza' }) ? m.balizaNoVe : null; },
  volver: () => { quienBaliza = null; state.mode = null; },
  hacer: async (x, y) => {
    const op = conBaliza(), pve = P();
    quienBaliza = null; state.mode = null;
    if (!op || !pve || porQueNoBaliza(op, pve)) return;
    snapshot();
    const dado = d6();
    op.ap -= 1; op.used.push('baliza'); pve.baliza = { x: +x.toFixed(2), y: +y.toFixed(2), faltan: dado, dado };
    sonar('dados'); logLine(C().log.baliza(op.name, dado), true); renderAll();
    await enseñarCarta(dado, C().balizaCae(dado), false, C().baliza);
    if (P() === pve && primera(pve, 'baliza')) await decir(C().momento.baliza); else radio('baliza');
  },
};
// Cada activación o reacción que se completa acerca el golpe
function contarActivacion() {
  const pve = P(), b = pve && !state.leccion && !pve.fin && pve.baliza;
  if (!b || b.faltan <= 0) return;
  b.faltan--; renderAll();
  if (!b.faltan) bombas();
}
let cayendo = null;
const bombas = () => { const pve = P(); return cayendo ||= pve && pve.baliza && pve.baliza.faltan <= 0 && !pve.fin ? caer(pve).catch(e => console.error('Bombardeo:', e)).finally(() => { cayendo = null; }) : null; };
async function caer(pve) {
  const { x, y } = pve.baliza, tapa = document.createElement('div');
  tapa.className = 'pve-quieto'; document.body.appendChild(tapa);      // nadie actúa mientras caen
  try {
    await asentado();
    if (P() !== pve) return;
    const r = d6(), t = A.terror();
    pve.impacto = { x, y, r }; pve.baliza = null;
    seguir({ x, y }); renderAll(); sonar('dados');
    await enseñarCarta(r + '″', C().radioBombas, true, C().bombardeo);
    if (P() !== pve) return;
    const e = document.createElement('div'); e.className = 'pve-bombas'; document.body.appendChild(e); setTimeout(() => e.remove(), 1100);
    sonar('explosion'); vibrar([120, 60, 220]); setTimeout(() => sonar('explosion', { vol: .7 }), 260);
    const tocados = A.bajoBombas(x, y, r), L = C().log;
    logLine(L.bombas(r, tocados.length), true);
    let fuerte = 0;
    for (const o of tocados) {
      const n = d6() + d6();
      danarAgente(o, n, d6);
      if (o === t) { fuerte = n; pve.golpes += n; logLine(L.bombaTerror(n, Math.min(pve.golpes, DANO_BOMBAS)), true); }
      else logLine(L.bomba(nombre(o), n, !o.alive), !o.alive);
    }
    if (state.sel && !state.sel.alive) state.sel = state.target = null;
    renderAll(); await asentado(); await esperar(700);
    if (P() !== pve) return;
    pve.impacto = null;
    if (fuerte && pve.golpes < DANO_BOMBAS) {
      tapa.remove(); await enseñarCarta('−' + fuerte, C().llevas(pve.golpes, DANO_BOMBAS), false, C().herida.titulo);
      if (fuerte >= GOLPE_FUERTE) pve.porQuitar.push(pve.fuera.filter(c => !CARTAS_FIJAS.includes(c)));
      if (primera(pve, 'acierto')) await decir(C().momento.acierto); else radio('acierto');
    } else if (!fuerte && !A.resultado(pve)) { tapa.remove(); if (primera(pve, 'fallo')) await decir(C().momento.fallo); else radio('fallo'); }
  } finally { if (P() === pve) pve.impacto = null; tapa.remove(); renderAll(); }
}
let buscando = false;
async function buscar(op) {
  const pve = P(), no = porQueNoBusca(op, pve), B = C().busca;
  if (buscando) return;
  if (no) { hint(no); aviso(no, false, { siempre: true, clave: 'pve' }); return; }
  buscando = true;
  try {
    snapshot();
    const t = A.tunelDe(op), c = pve.aparte.shift(), guarida = CARTAS_GUARIDA.includes(c);
    op.ap -= 1; op.used.push('buscar');
    pve.fuera.push(c); pve.buscados[t.id] = c;      // al barajar, esa carta despierta al Red Terror
    if (guarida) pve.guaridas.push(t.id);
    logLine(C().log.busca(op.name, c, B[c].corto, guarida), guarida);
    renderAll(); sonar('dados');
    await enseñarCarta(c, B[c].corto, c === 11 || c === 12, B.titulo);
    if (primera(pve, 'busca')) await decir(escena('busca'));
    if (guarida) await decir(escena('guaridas')[pve.guaridas.length - 1]);
    if (pve.guaridas.length === 3 && primera(pve, 'tresGuaridas')) await decir(C().momento.tresGuaridas);
    else if (!guarida && primera(pve, 'vacio')) await decir(C().momento.vacio);
    if (c === 8) { pve.salta = 1; voz(B[8].voz); }
    if (c === 9 && pve.aparte.length) {
      const s = pve.aparte[0];
      if (await elegirOpcion({ titulo: B.rastro, quien: op.name, texto: B.siguiente(s, B[s].corto), opciones: [{ id: 'encima', etiqueta: B.encima }, { id: 'fondo', etiqueta: B.fondo }], porDefecto: 'encima' }) === 'fondo') pve.aparte.push(pve.aparte.shift());
    }
    if (c === 10) { const n = d3(); tray.cp[0] += n; logLine(C().log.pm(n), true); voz(B[10].voz); }
    if (c === 12) { const n = d3() + 1; danarAgente(op, n, d6); logLine(C().log.bioacido(op.name, n), true); sonar('golpe'); vibrar(80); voz(B[12].voz); }
    if (c === 13 && aturdir(op, ['Stun'], 1)) logLine(C().log.restos(op.name), true);
    if (c === 11) await devoradores(op, pve);
    if (P() === pve && !A.resultado(pve) && primera(pve, 'despierta')) await decir(C().momento.despierta);
    renderAll();
    if (!op.alive && !A.resultado(pve)) { state.sel = state.target = null; pasarTurno(0); renderAll(); control.alTerminarActivacion(); }      // cayó en plena activación
  } finally { buscando = false; }
}
// ¡Devoradores!: el Enjambre sale trabado con quien buscaba y combate gratis en el acto
async function devoradores(op, pve) {
  const e = A.llegaEnjambre(op);
  if (!e) return;
  vestir(); renderAll(); seguir(e); sonar('chillido');
  logLine(C().log.devoradores(op.name), true);
  await decir(escena('devoradores'));
  const antes = control.jugando;
  control.jugando = true;
  try { await doFight({ by: e.id, at: op.id, gratis: true }); await asentado(); } finally { control.jugando = antes; }
  Object.assign(e, { ready: false, used: [], ap: e.apl });
  if (op.alive) { state.sel = op; state.target = null; }
  if (P() === pve) renderAll();
}
// La computadora no la puntúa: se mira al acabar cada punto de inflexión (controls.js). true: la batalla termina aquí
control.pveCierra = async () => {
  const pve = P();
  if (!pve || pve.fin) return !!pve;
  if (pve.mision === 9 && tray.tp >= AGUANTAR && A.tuyos().length) {      // despegó la última nave: se puede terminar aquí o seguir
    await desafios(pve);
    const D = C().despega, antes = pve.aguanto;
    pve.aguanto = true; renderAll();
    if (!antes) { sonar('victoria'); await decir(C().momento.despega); }
    if (await elegirOpcion({ titulo: D.titulo, quien: '', texto: D.texto(tray.tp, A.tuyos().length), opciones: [{ id: 'fin', etiqueta: D.fin, detalle: D.finD }, { id: 'no', etiqueta: D.sigue, detalle: D.sigueD }], porDefecto: 'fin' }) === 'no') return false;
    pve.gana = true; renderAll();
    return true;
  }
  if (pve.mision === 6 && tray.tp >= 4 && A.reagrupados()) { pve.gana = true; renderAll(); return true; }
  if (pve.mision !== 4 || !A.cumpleGuaridas(pve, tray.tp)) return false;
  pve.gana = true; renderAll();
  return true;
};

/* ---------- misión 5: las zonas, con sorpresa ---------- */
function revisarZonas(pve) {
  if (enDespliegue(OPS)) return;
  for (const zona of A.zonasPorRevisar(pve)) {
    pve.revisadas.push(zona);
    const ultima = pve.revisadas.length === MAP.zonas.anj.length, c = pve.aparte.length ? pve.aparte.shift() : null, sale = pve.falta && (ultima || c === 13), mas = A.dificultad(pve).mas;
    if (c) pve.fuera.push(c);
    const nuevos = [];
    if (sale) {
      const t = A.terror(), p = A.sitioEmerger(t, null, Math.random, [MAP.zonas.anj[zona - 1]]) || A.sitioEmerger(t, null);
      pve.falta = false;
      if (p) { A.colocar(t, p); A.empujar(t); }
      MAP.zonas.anj.forEach((z, i) => { if (!pve.revisadas.includes(i + 1)) for (let k = d3() + mas; k > 0; k--) { const r = A.llegaTermagante(pve, { zona: i + 1, apostado: false }); if (r) { r.op.zona = i + 1; nuevos.push(r.op); } } });
      pve.fuera.push(...pve.aparte.splice(0));
    } else for (let k = d3() + mas; k > 0; k--) { const r = A.llegaTermagante(pve, { zona }); if (r) nuevos.push(r.op); }
    vestir();
    logLine(C().log.zona(zona, sale, nuevos.length), true);
    contarZona(pve, zona, sale);
  }
}
/* ---------- misión 7: el foso ---------- */
function revisarFoso(pve) {
  if (!pve.falta || enDespliegue(OPS) || !A.fosoALaVista()) return;
  const t = A.terror(), p = A.sitioEmerger(t, null, Math.random, [MAP.zonas.anj[FOSO - 1]]);
  if (!p) return;
  pve.falta = false; pve.vistos.terror = 1;
  A.colocar(t, p); A.empujar(t);
  Object.assign(t, { ready: true, ap: t.apl, used: [], order: 'conceal' });
  logLine(C().log.foso, true);
  (async () => { await asentado(); if (P() !== pve) return; sonar('rugido'); vibrar([80, 40, 120]); seguir(t); await decir(escena('sale')); })();
}
async function contarZona(pve, zona, sale) {
  await asentado();
  if (P() !== pve) return;
  sonar(sale ? 'rugido' : 'chillido'); vibrar(sale ? [80, 40, 120] : 60);
  seguir(sale ? A.terror() : { x: MAP.zonas.anj[zona - 1].x + 3, y: MAP.zonas.anj[zona - 1].y + 3 });
  if (sale) { pve.vistos.terror = 1; await decir(escena('sale')); } else if (primera(pve, 'zona')) await decir(escena('zona')); else radio('zona');
}

function escapar(op) {
  const pve = P();
  if (!puedeTocar(op) || !A.juntoASalida(op)) { hint(C().motivo.turno); return; }
  snapshot();
  if (!esDronXV(op)) pve.salvos.push(op.id);      // los drones XV26 no cuentan
  Object.assign(op, { alive: false, escapo: true, finalOfrecido: true, ready: false, used: [], x: op.x });
  logLine(C().log.escapa(op.name, pve.escaneos.includes(op.id)), true);
  state.sel = state.target = null; sonar('paso');
  pasarTurno(0); renderAll();
  if (A.resultado(pve)) return;
  if (pve.escaneos.includes(op.id) ? primera(pve, 'salvoDatos') : primera(pve, 'salvo')) voz(pve.escaneos.includes(op.id) ? C().radio.salvoDatos : C().radio.salvo);
  control.alTerminarActivacion();
}

/* ---------- lo que dicen cuando viene al caso ---------- */
// con las pantallas de estrategia abiertas no se habla: se espera a ver la mesa
const mesaLibre = async () => { while (!document.getElementById('inicio').hidden || document.querySelector('dialog[open]') || decisionAbierta()) await new Promise(r => setTimeout(r, 200)); };
async function alEmpezarPunto(pve) {
  const l = (C().turno[pve.mision] || {})[pve.tp], tp = pve.tp;
  if (!l || !primera(pve, 'turno' + tp)) return;
  await new Promise(r => setTimeout(r, 300)); await mesaLibre();
  if (P() === pve && !pve.fin && tray.tp === tp) decir(l);
}
function momentos(pve) {
  if (pve.fin || state.drag || control.jugando || enDespliegue(OPS) || A.resultado(pve)) return;
  const sel = state.sel, dice = que => { if (primera(pve, que)) setTimeout(async () => { await asentado(); await mesaLibre(); if (P() === pve && !pve.fin) decir(C().momento[que]); }, 250); };
  if ((pve.mision === 3 || (pve.mision === 1 && pve.oleada)) && sel && sel.team === 0 && sel.alive && A.juntoASalida(sel)) dice('cercaSalida');
  if (pve.mision === 7 && !pve.falta && pve.restan > 0 && pve.restan <= 10) dice('casi');
  if (pve.mision !== 4) return;
  if (sel && sel.team === 0 && sel.alive && sel.ready && A.tunelDe(sel) && !Object.keys(pve.buscados).length) dice('primerTunel');
  const c = A.guaridasTuyas(pve);
  if (pve.guaridas.length >= 3 && c < 2 && (pve.tuvo || 0) >= 2) dice('perdida');
  pve.tuvo = Math.max(pve.tuvo || 0, c);
}
// una vez por punto de inflexión, desde el episodio 2, la voz robada
function imitar(pve) { if (pve.mision > 3 && (pve.mision === 5 || pve.mision >= 7 || pve.guaridas.length === 3) && Math.random() < 0.35 && primera(pve, 'imita' + pve.tp)) radio('imita'); }

const rebarajar = pve => { pve.mazo = A.barajar(Math.random, A.fueraDelMazo(pve)); pve.fuera = []; };
// Misión 6: cada Disparar o Combatir, de quien sea, mete en el descarte una carta del Red Terror (vuelve al mazo al barajar)
function oyeRuido(pve) {
  for (const o of OPS) {
    const n = (o.used || []).filter(u => u === 'shoot' || u === 'fight').length, antes = o.ruido || 0;
    o.ruido = n;
    for (let k = antes; k < n && pve.aparte.length; k++) { const c = pve.aparte.splice(Math.floor(Math.random() * pve.aparte.length), 1)[0]; pve.fuera.push(c); logLine(C().log.ruido, true); if (primera(pve, 'ruido')) setTimeout(async () => { await asentado(); await mesaLibre(); if (P() === pve && !pve.fin) decir(C().momento.ruido); }, 900); }
  }
  if (!enDespliegue(OPS)) for (const o of OPS) if (o.parte !== undefined) delete o.parte;
}

/* ---------- lo que se revisa antes de pintar ---------- */
let acabando = false;
function vigilar() {
  const pve = P();
  if (!pve || state.leccion) return;
  if (pve.mision === 6 && !pve.fin) oyeRuido(pve);
  if (pve.tp !== tray.tp) { pve.tp = tray.tp;
    // se baraja todo, salvo: misión 1, hasta que sale la carta 1; misión 2, desde que entran las del Red Terror hasta que sale una
    if (pve.mision === 2 && pve.tp >= 2 && pve.aparte.length) { pve.aparte = []; rebarajar(pve); } else if (!(pve.mision === 1 && !pve.oleada) && !(pve.mision === 2 && pve.tp > 2 && !pve.vioTerror)) rebarajar(pve);
    if ((pve.mision >= 7 || pve.mision === 6 || (pve.mision === 1 && pve.oleada)) && !pve.fin) { const n = refuerzos(pve); if (n) { vestir(); logLine(C().log.refuerzos(n), true); } } alEmpezarPunto(pve); }      // cada fase de estrategia se baraja todo
  tray.cp[1] = 0; tray.vp = [0, 0];
  const t = A.terror();
  if (t && t.bajoTierra && t.alive) retrato(t);      // bajo tierra no se dibuja: se pide su imagen ya, para que al salir no sea una letra
  if (t) { t.apl = 2; if (t.ap > 2 && !t.dosCombates) t.ap = 2; }      // su LPA no cambia
  // mientras ninguna carta pueda despertarlo (misiones 4 y 5), el punto de inflexión no lo espera
  if (t && t.ready && t.bajoTierra && (pve.falta || pve.seFue || ![...pve.mazo, ...pve.fuera].some(c => cartaDe(pve.mision, c).hace === 'terror'))) t.ready = false;
  if (pve.mision === 5 && !pve.fin && !state.drag) revisarZonas(pve);
  if (pve.mision === 7 && !pve.fin && !state.drag) revisarFoso(pve);
  momentos(pve);
  if (pve.desafio && pve.desafio.length && !control.jugando && !pve.fin) setTimeout(() => { if (P() === pve && !control.jugando) desafios(pve); });
  if (!pve.fin && !acabando && A.resultado(pve)) { acabando = true; acabar(pve); }
}
async function acabar(pve) {
  try {
    await new Promise(r => setTimeout(r, 400)); await asentado();
    while (decisionAbierta() || document.body.classList.contains('en-pelea') || document.body.classList.contains('en-combate')) await new Promise(r => setTimeout(r, 200));
    const r = A.resultado(pve);
    if (!r || P() !== pve || pve.fin) return;
    pve.fin = r; apuntarMision(pve.mision, r === 'gana', pve.dif);
    renderAll(); sonar(r === 'gana' ? 'victoria' : 'derrota');
    const datos = pve.salvos.some(id => pve.escaneos.includes(id));
    await silencio(); await verCine(pve.mision, r);
    await decir(r === 'gana' ? escena('gana') : pve.mision !== 3 || !pve.salvos.length ? escena('nadie') : !datos ? C().escena.sinDatos : C().escena.pocos);
    mostrarFinal(r, filasFinal(pve, datos), C().tras[pve.mision][r], C().dificultad.niveles[pve.dif || 0].nombre, siguienteMision(pve.mision));
  } finally { acabando = false; }
}

function filasFinal(pve, datos) {
  const F = C().final, vivos = A.tuyos().length, f = A.hacenFalta(pve);
  if (pve.mision === 4) return [[pve.guaridas.length >= 3, F.guaridas(pve.guaridas.length)], [A.guaridasTuyas(pve) >= 2, F.control(A.guaridasTuyas(pve))], [vivos > 0, F.enPie(vivos, pve.total)]];
  if (pve.mision === 5) return [[pve.fichas >= A.FICHAS_FIN, F.fichas(Math.min(pve.fichas, A.FICHAS_FIN))], [vivos > 0, F.enPie(vivos, pve.total)]];
  if (pve.mision === 1) return [[pve.salvos.length >= f, F.salvos(pve.salvos.length, pve.total, f)]];
  if (pve.mision === 2) return [[!A.porSellar(pve).length, F.sellados(A.sellados(pve))], [vivos > 0, F.enPie(vivos, pve.total)]];
  if (pve.mision === 6) return [[!!pve.gana, pve.gana ? F.juntos : F.separados], [vivos > 0, F.enPie(vivos, pve.total)]];
  if (pve.mision === 9) return [[!!pve.aguanto, F.puntos(pve.aguanto ? tray.tp : tray.tp - 1, AGUANTAR)], [vivos > 0, F.enPie(vivos, pve.total)]];
  if (pve.mision === 8) return [[pve.golpes >= DANO_BOMBAS, F.bombas(Math.min(pve.golpes, DANO_BOMBAS), DANO_BOMBAS)], [vivos > 0, F.enPie(vivos, pve.total)]];
  if (pve.mision === 7) return [[pve.restan <= 0, pve.restan <= 0 ? F.muerto : F.vivo(pve.restan)], [vivos > 0, F.enPie(vivos, pve.total)]];
  return [[pve.salvos.length >= f, F.salvos(pve.salvos.length, pve.total, f)], [datos, datos ? F.datos : F.sinDatos]];
}

/* ---------- la misión a la vista: en el marcador de arriba ---------- */
marcadorPropio.f = () => {
  const pve = P(), h = C().hud;
  if (!pve || state.leccion) return null;
  const dato = (t, n, ok, va) => `<span class="mp-dato ${ok ? 'ok' : va ? 'va' : ''}"><small>${t}</small><b>${n}</b></span>`;
  if (pve.mision === 4) { const g = pve.guaridas.length, c = A.guaridasTuyas(pve); return { titulo: h.titulo, html: dato(h.guaridas, `${g}/3`, g >= 3, g) + dato(h.control, `${c}/2`, c >= 2, c) }; }
  if (pve.mision === 5) { const n = Math.min(3, pve.fichas); return { titulo: h.titulo, html: dato(h.zonas, `${pve.revisadas.length}/3`, !pve.falta, pve.revisadas.length) + dato(h.fichas, `${n}/3`, n >= 3, n) }; }
  if (pve.mision === 7) return { titulo: h.titulo, html: dato(h.restan, pve.restan, pve.restan <= 10, pve.fichas) + dato(h.quitadas, pve.quitadas.length, false, pve.quitadas.length) };
  if (pve.mision === 1) { const f = A.hacenFalta(pve), n = pve.salvos.length; return { titulo: h.titulo, html: dato(h.radar, pve.oleada ? OPS.filter(o => A.esTermagante(o) && o.alive).length : '…', false, pve.oleada) + dato(h.salvo, `${n}/${f}`, n >= f, n) }; }
  if (pve.mision === 2) { const n = A.sellados(pve); return { titulo: h.titulo, html: dato(h.sellados, `${n}/3`, n >= 3, n) + dato(h.pie, A.tuyos().length, false, false) }; }
  if (pve.mision === 6) { const n = A.tuyos().length, c = [...A.cuartos()].sort((a, b) => b.mios - a.mios || b.ventaja - a.ventaja)[0]; return { titulo: h.titulo, html: dato(h.juntos, `${c ? c.mios : 0}/${n}`, c && c.mios === n, c && c.mios > 1) + dato(h.ventaja, `${c ? c.ventaja : 0}/${VENTAJA}`, c && c.ventaja >= VENTAJA && !c.terror, c && c.ventaja > 0) }; }
  if (pve.mision === 9) { const v = A.tuyos().length; return { titulo: h.titulo, html: dato(h.aguanta, `${Math.min(tray.tp, AGUANTAR)}/${AGUANTAR}`, pve.aguanto, tray.tp > 1) + dato(h.pie, v, false, v <= 2) }; }
  if (pve.mision === 8) return { titulo: h.titulo, html: dato(h.bombas, `${Math.min(pve.golpes, DANO_BOMBAS)}/${DANO_BOMBAS}`, pve.golpes >= DANO_BOMBAS, pve.golpes) + dato(h.baliza, pve.baliza ? pve.baliza.faltan : '—', false, pve.baliza) };
  const fuera = pve.salvos.some(id => pve.escaneos.includes(id)), lleva = pve.escaneos.some(id => OPS.some(o => o.id === id && o.alive)), f = A.hacenFalta(pve), n = pve.salvos.length;
  return { titulo: h.titulo, html: `<span class="mp-dato ${fuera ? 'ok' : lleva ? 'va' : ''}"><small>${h.escaneo}</small><b>${fuera ? h.fuera : lleva ? h.mesa : h.no}</b></span><span class="mp-dato ${n >= f ? 'ok' : ''}"><small>${h.salvo}</small><b>${n}/${f}</b></span>` };
};
export function verMision() {
  const pve = P(), M = C().hoja, t = A.terror();
  if (!pve) return;
  document.getElementById('pvehoja')?.remove();
  const d = document.createElement('dialog'); d.id = 'pvehoja'; d.className = 'pve-hoja';
  const linea = (a, b) => `<li><b>${a}</b><span>${b}</span></li>`;
  const estado = !t ? '' : pve.seFue ? M.estado.seFue : pve.falta ? (pve.mision === 7 ? M.estado.foso : M.estado.falta) : t.bajoTierra ? (t.acecho ? M.estado.regenera(t.regenera || 0) : M.estado.abajo) : t.acecho ? M.estado.acecha : M.estado.caza(t.wounds, t.maxW);
  d.innerHTML = `<header><h2>${C().misiones[pve.mision].nombre}</h2><button type="button" class="pve-x" aria-label="${M.cerrar}">✕</button></header><div class="pve-cuerpo">` +
    `<p>${M.objetivo[pve.mision](A.hacenFalta(pve), pve.total)}</p><p>${M.dificultad(C().dificultad.niveles[pve.dif || 0].nombre)}</p>${(M.propias[pve.mision] || []).length ? `<h3>${M.mision}</h3><ul>${M.propias[pve.mision].map(([a, b]) => linea(a, b)).join('')}</ul>` : ''}` +
    `<h3>${M.mapa}</h3><ul class="pve-senas">${M.senas[pve.mision].map(([t, a, b]) => `<li class="${t}"><b>${a}</b><span>${b}</span></li>`).join('')}</ul>` +
    (pve.mision === 1 ? '' : `<h3>${M.terror}</h3><p>${estado}</p><ul>${[...(pve.mision === 7 ? [M.muere] : [M.noMuere]), ...M.reglas].map(([a, b]) => linea(a, b)).join('')}</ul>`) +
    `<h3>${M.mazo}</h3><ul class="pve-mazo">${['termagante', 'dos', 'llega', 'tunel', 'terror'].filter(k => MISION[pve.mision].cartas.some(c => c.hace === k)).map(k => [k, M.cartas[k]]).map(([k, n]) => linea(A.quedanCartas(pve, k), n)).join('')}</ul></div>`;
  d.addEventListener('click', ev => { if (ev.target === d || ev.target.closest('.pve-x')) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); d.showModal();
}

/* ---------- el mapa: cada cosa de la misión, con su color y su letrero ---------- */
function senalesMision() {
  const pve = P();
  if (!pve || !MAP) return [];
  const L = C().letrero, out = [], x = MAP.bordeSalida, zona = i => { const z = MAP.zonas.anj[i]; return [z.x, z.y, z.w, z.h]; };
  if (x) out.push({ rect: [x - 0.9, 0, 0.9, BH], tono: 'tuyo', texto: view3D && three ? L.salida : '' });      // en el mapa 2D la franja ya lo lleva escrito
  // misión 4: por buscar, guarida (suelta o tuya) o túnel vacío
  if (pve.mision === 4) for (const o of OBJECTIVES) {
    const g = pve.guaridas.indexOf(o.id), visto = !!pve.buscados[o.id], mia = g >= 0 && controlDe(o, OPS).controla === 0;
    out.push({ circulo: [o.x, o.y, OBJ_R + 0.35], tono: !visto ? 'hacer' : g < 0 ? 'nada' : mia ? 'tuyo' : 'meta', texto: !visto ? L.buscar : g < 0 ? L.vacio : mia ? L.guaridaTuya(g + 1) : L.guarida(g + 1) });
  }
  if (pve.mision === 2) for (const o of OBJECTIVES) { const ya = pve.volados[o.id]; out.push({ circulo: [o.x, o.y, OBJ_R + 0.35], tono: ya ? 'nada' : 'hacer', texto: ya ? L.sellado : L.volar }); }
  // misión 6: los cuatro cuartos; solo se resalta el que tiene más de los tuyos (en verde, si es seguro)
  if (pve.mision === 6) { const l = A.cuartos(), mas = [...l].sort((a, b) => b.mios - a.mios || b.ventaja - a.ventaja)[0]; for (const c of l) { const bien = c.ventaja >= VENTAJA && !c.terror && c.mios > 0; out.push({ rect: [c.z.x + 0.15, c.z.y + 0.15, c.z.w - 0.3, c.z.h - 0.3], tono: c !== mas ? 'nada' : bien ? 'tuyo' : 'hacer', texto: L.cuarto(c.i + 1, c.mios, bien) }); } }
  if (pve.mision === 5) MAP.zonas.anj.forEach((z, i) => { if (!pve.revisadas.includes(i + 1)) out.push({ rect: zona(i), tono: 'hacer', texto: L.revisar }); });
  if (pve.mision === 7 && pve.falta) out.push({ rect: zona(FOSO - 1), tono: 'meta', texto: L.foso });
  if (pve.baliza) out.push({ circulo: [pve.baliza.x, pve.baliza.y, 0.75], tono: 'hacer', texto: L.baliza(pve.baliza.faltan) });
  if (pve.impacto) out.push({ circulo: [pve.impacto.x, pve.impacto.y, pve.impacto.r], tono: 'meta', texto: L.bombas });
  if (pve.madriguera) out.push({ circulo: [pve.madriguera.x, pve.madriguera.y, 1.1], tono: 'meta', texto: L.madriguera });
  return out;
}

const motivoGuia = op => P().mision === 3 ? porQueNoEscanea(op) : P().mision === 8 ? porQueNoBaliza(op, P()) : P().mision === 2 ? porQueNoVuela(op, P()) : porQueNoBusca(op, P());
export function wirePVE() {
  antesDePintar.push(vigilar, () => pintarGuia(P(), tray.tp, motivoGuia, verMision)); senalesMapa.push(senalesMision); accionesHooks.extra.push(botones); accionesHooks.finActivacion.push(contarActivacion);
  registrarColocacion('balizaPVE', colocacionBaliza);
  // «Misión» del menú: en la campaña enseña la suya
  document.addEventListener('click', ev => {
    if (!P() || state.leccion || !ev.target.closest || !ev.target.closest('[data-tab="mision"], #misionhud, #hudbug')) return;
    ev.stopPropagation(); ev.preventDefault();
    if (document.getElementById('menubtn')?.getAttribute('aria-expanded') === 'true') document.getElementById('menubtn').click();
    verMision();
  }, true);
}

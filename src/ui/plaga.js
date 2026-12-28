/**
 * Efectos de los Marines de Plaga sobre las tiradas, ardides y equipo de facción (reglas de ficha en
 * src/game/plaga.js; perfiles en src/data/teams/marines-plaga.js). Se conecta a los mismos ganchos que
 * src/ui/unicas.js y src/ui/ardides.js. Textos en src/i18n/es.js (T.plaga, T.ardidDesc, T.equipo).
 *
 * Ardides de estrategia (tray.ardides[bando], valen todo el punto de inflexión):
 * - Contagio: un enemigo contagiado (con ficha de Veneno de este bando a 3″ o menos de un Marine de Plaga amigo y
 *   visible, o a 3″ o menos de un Portaicono amigo y visible; la visibilidad vale en cualquier sentido) tiene
 *   -2″ de Movimiento e Impactar 1 peor (no se acumula con estar lesionado). Con el Icono del contagio (un Portaicono
 *   en el territorio rival) cuesta 0 PM. El territorio rival es la mitad de la mesa más cercana a la zona de descenso enemiga.
 * - Lentos y mortíferos: armas con Incesante al disparar o combatir en una activación (no en una reacción) en la que no se haya
 *   movido más de 3″ (op.movido), y siempre al contraatacar.
 * - Nube de moscas: marcador (tipo 'nube' de tray.marcadores, 1″ de radio) que ofusca a los Marines de Plaga amigos enteros dentro frente a
 *   tiradores a más de 3″; se retira al empezar el siguiente punto de inflexión.
 * - Nurgletes: un enemigo a 3″ o menos de un Marine de Plaga amigo (7″ si tiene ficha) resta 1 de LPA hasta el final de su
 *   siguiente activación (la misma mecánica de Aturdidora, que no se acumula).
 * Ardides de tiroteo (src/game/disparadores.js): Veneno virulento, Final ponzoñoso (momento 'incapacitado'), Robustez
 *   enfermiza (efecto 'robustez' hasta el final de la activación del atacante) y Maldición de la podredumbre (al disparar y al
 *   combatir en su activación, no al contraatacar). Veneno virulento también se ofrece antes de Disparar o Combatir, para que
 *   el blanco ya tenga la ficha al empezar la acción (Tóxica).
 * Equipo de facción (tray.equipoFaccion[bando]): campanas, granadasPlaga (src/game/granadas.js), municionPlaga, ventilacion
 *   (panels.js, comprobarVenenoPlaga).
 */
import { ajustesArma, ajustesDefensa, d6, danarVida, empeoraImpactar, ignoraLesion, reduceMove, reglasOp } from '../engine/dice.js';
import { alPerderHeridas, aturdir, danarAgente, quitarAturdido } from '../engine/efectos.js';
import { opGap } from '../engine/geometry.js';
import { BH, BW, OPS, DROPZONES } from '../engine/world.js';
import { distanciaAZona } from '../engine/deploy.js';
import { SHOT_KINDS, judgeShot, ofuscado } from '../engine/shots.js';
import { registrarDisparador } from '../game/disparadores.js';
import { esArmaBolter } from '../data/teams/index.js';
import { aplicarToxica, bendicion, claveDe, darVeneno, esPlaga, lento, tieneVeneno, venenoDe } from '../game/plaga.js';
import { dentroDeHumo, esGranadero } from '../game/granadas.js';
import { marcadoresDe, nuevoMarcador } from '../game/marcadores.js';
import { alternativasUnica, efectoEn } from '../game/unicas.js';
import { T } from '../i18n/es.js';
import { elegirOpcion } from './tirada.js';
import { ven } from './ardides.js';
import { state } from '../state.js';

export const COSTE_ARDID_PLAGA = 1;   // todo ardid cuesta 1 PM salvo que diga otra cosa (Reglas básicas)
export const ARDID_P = {
  contagio: 'Contagio', lentos: 'Lentos y mortíferos', nube: 'Nube de moscas', nurgletes: 'Nurgletes',
  virulento: 'Veneno virulento', final: 'Final ponzoñoso', robustez: 'Robustez enfermiza', maldicion: 'Maldición de la podredumbre',
};
export const ESTRATEGIA_PLAGA = [ARDID_P.contagio, ARDID_P.lentos, ARDID_P.nube, ARDID_P.nurgletes];
export const RADIO_NUBE = 1;

let tray = null, registro = () => {}, redibujar = () => {}, hint = () => {};
let aMapa2D = () => {};   // pasa a la vista 2D si está la mesa 3D (el toque para colocar solo se recoge en el mapa 2D)
export const conectarPlaga = (t, log, render, pista, vista2D) => { tray = t; registro = log; if (render) redibujar = render; if (pista) hint = pista; if (vista2D) aMapa2D = vista2D; };
const activo = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
const equipo = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
const vivos = s => OPS.filter(o => o.alive && o.deployed !== false && o.team === s);
const plagaDe = s => vivos(s).filter(esPlaga);
const cerca = (a, b, d) => opGap(a, b) <= d + 1e-9 && (ven(a, b) || ven(b, a));

/* ---------- reglas de ficha ---------- */
// Asquerosamente resistentes (src/engine/dice.js); con Robustez enfermiza resta siempre 1, sin tirar
reglasOp.push(op => esPlaga(op) ? { asqueroso: efectoEn(op, 'robustez', OPS) ? 'siempre' : true } : null);
// Fortaleza repugnante (Combatiente): al dispararle, los 5+ de sus dados de defensa son éxitos críticos
ajustesDefensa.push((dfn, b, w) => {
  if (!b || !esPlaga(b) || claveDe(b) !== 'combatiente' || !w || w.type !== 'R') return null;
  const dados = dfn.dice || [];
  const crit = dados.filter(v => v >= 5).length;
  const norm = dados.filter(v => v !== 1 && v >= b.save && v < 5).length + (dfn.cover ? 1 : 0);
  return crit === dfn.crit && norm === dfn.norm ? null : { crit, norm, nota: 'fortaleza' };
});

// Bendición del Abuelo también con el daño que no sale de una tirada de ataque (Veneno, Miasma, Mayal, minas…). Las tiradas las
// cuenta panels.js (efectosPlaga). En línea no se aplica (cambiaría heridas del otro bando).
let enLinea = () => false;
export const conectarBendicion = f => { enLinea = f; };
alPerderHeridas.push((op, n) => {
  if (!tray || enLinea() || !tieneVeneno(op)) return;
  for (const c of bendicion(OPS, op, n, tray.tp)) registro(T.plaga.logBendicion(c.op.name, c.curadas));
});
// Miasma venenoso: además de los enemigos visibles a 7″ o menos, cualquiera que sea un blanco válido, sin importar la distancia
alternativasUnica.push((op, o, id) => id === 'miasmaVenenoso' && !!SHOT_KINDS[judgeShot({ x: op.x, y: op.y, z: op.z || 0, team: op.team, op }, o).kind].valid);

/* ---------- armas: Tóxica, Granadero, Munición de plaga, Lentos y mortíferos ---------- */
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a) return w;
  let x = aplicarToxica(w, a, b);
  if (esPlaga(a)) {
    const copia = () => x === w ? (x = { ...w, rules: [...w.rules] }) : x;
    const tiene = r => x.rules.some(y => y === r || y.startsWith(r + ' '));
    if (w.name === 'Granada de plaga' && esGranadero(a) && !tiene('Toxic')) copia().rules.push('Toxic');   // el Bombardero la tiene Tóxica
    if (w.type === 'R' && equipo(a.team, 'municionPlaga') && esArmaBolter(w))        // Munición de plaga: Severa y Veneno
      for (const r of ['Severe', 'Poison']) if (!tiene(r)) copia().rules.push(r);
    if (activo(a.team, ARDID_P.lentos) && !tiene('Ceaseless')
      && (modo === 'contraataque' || ((modo === 'disparo' || modo === 'combate') && !a.reaccion && lento(a))))
      copia().rules.push('Ceaseless');
  }
  return x;
});

/* ---------- equipo: Campanas de la plaga ---------- */
ignoraLesion.push(op => esPlaga(op) && equipo(op.team, 'campanas'));

/* ---------- Ventilación de veneno ----------
 * Al activarse un agente enemigo a 3″ o menos de algún Marine de Plaga amigo: sin ficha, 1D3 y con 3 la recibe; con ficha,
 * sufre 1D3 en lugar de 1. Devuelve el bando de quien tiene Ventilación y está cerca (o null). */
export function ventilacionDe(op) {
  for (const s of [0, 1]) {
    if (s === op.team || !equipo(s, 'ventilacion')) continue;
    if (tieneVeneno(op) && op.venenoPlaga !== s) continue;
    if (plagaDe(s).some(p => opGap(p, op) <= 3 + 1e-9)) return s;
  }
  return null;
}

/* ---------- Contagio ---------- */
export function contagiado(b) {
  if (!tray || !b) return false;
  for (const s of [0, 1]) {
    if (s === b.team || !activo(s, ARDID_P.contagio)) continue;
    const mios = plagaDe(s);
    if (venenoDe(b, s) && mios.some(o => cerca(o, b, 3))) return true;
    if (mios.some(o => claveDe(o) === 'portaicono' && cerca(o, b, 3))) return true;
  }
  return false;
}
reduceMove.push(op => contagiado(op) ? 2 : 0);
empeoraImpactar.push(op => contagiado(op));
// ¿El Portaicono (Icono del contagio) está en el territorio del oponente? (la mitad de la mesa más cercana a su zona de descenso)
const enTerritorioRival = op => {
  const propia = DROPZONES.find(d => d.team === op.team), rival = DROPZONES.find(d => d.team !== op.team);
  return !!propia && !!rival && distanciaAZona(op.x, op.y, rival) < distanciaAZona(op.x, op.y, propia);
};
// Lo que cuesta usar un ardid de estrategia: 1 PM los de Marines de Plaga; Contagio 0 con el Icono
export function costeEstrategia(lado, nombre, porDefecto = 1) {
  if (!ESTRATEGIA_PLAGA.includes(nombre)) return porDefecto;
  if (nombre === ARDID_P.contagio && plagaDe(lado).some(o => claveDe(o) === 'portaicono' && enTerritorioRival(o))) return 0;
  return COSTE_ARDID_PLAGA;
}

/* ---------- Nube de moscas ---------- */
// ofusca a un Marine de Plaga amigo entero dentro de una nube frente a un tirador a más de 3″
ofuscado.push((ojo, blanco, gap) => gap > 3 && esPlaga(blanco) && dentroDeHumo(blanco, marcadoresDe('nube', tray && tray.marcadores).filter(n => n.equipo === blanco.team)));
let nubePend = null, alColocar = () => {}, alVolver = () => {};
export const colocacionNube = { tipo: 'nube', nombre: ARDID_P.nube, coste: () => T.colocar.pm(1), valida: (x, y) => x < 0 || y < 0 || x > BW || y > BH ? T.colocar.fuera : null,
  hacer: (x, y) => colocarNube(x, y), volver: () => { nubePend = null; state.mode = null; hint(T.ayuda.inicio); alVolver(); } };
export const nubeEnCurso = () => nubePend;
// alCancelar: volvió atrás sin colocarla (quien la pidió devuelve los PM)
export function pedirNube(lado, alTerminar, alCancelar) {
  alVolver = alCancelar || (() => {});
  nubePend = lado; alColocar = alTerminar || (() => {});
  state.mode = 'nube'; hint(T.plaga.colocaNube);
  aMapa2D();
}
export function colocarNube(x, y) {
  if (nubePend == null) return false;
  const resto = (tray.marcadores || []).filter(m => !(m.tipo === 'nube' && m.equipo === nubePend));
  const nube = nuevoMarcador('nube', x, y, { equipo: nubePend }, resto);
  if (!nube) return true;
  tray.marcadores = [...resto, nube];
  const lado = nubePend; nubePend = null; state.mode = null; hint(T.ayuda.inicio);
  registro(T.plaga.logNube(lado)); redibujar(); alColocar();
  return true;
}
export function quitarNube(lado) {
  if (tray && tray.marcadores) tray.marcadores = tray.marcadores.filter(m => !(m.tipo === 'nube' && m.equipo === lado));
  if (nubePend === lado) { nubePend = null; state.mode = null; }
}

/* ---------- Nurgletes ---------- */
export const objetivosNurgletes = lado => OPS.filter(o => o.alive && o.deployed !== false && o.team !== lado && !o.aturdido
  && plagaDe(lado).some(p => opGap(p, o) <= (venenoDe(o, lado) ? 7 : 3) + 1e-9));
export async function usarNurgletes(lado) {
  const objetivos = objetivosNurgletes(lado);
  if (!objetivos.length) return false;
  const id = await elegirOpcion({ titulo: ARDID_P.nurgletes, quien: T.plaga.quien(lado), texto: T.ardidDesc[ARDID_P.nurgletes], porDefecto: null,
    opciones: [...objetivos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })), { id: null, etiqueta: T.plaga.nurgletesVolver }] });
  const t = objetivos.find(o => o.id === id);
  if (!t) return false;              // volvió atrás: quien lo pidió devuelve los PM
  const ok = aturdir(t, ['Stun'], 1);
  tray.nurglete = { ...(tray.nurglete || {}), [lado]: ok ? t.id : null };
  registro(ok ? T.plaga.logNurgletes(t.name) : T.plaga.logNurgletesNada(t.name));
  return true;
}
export function quitarNurgletes(lado) {
  const id = tray && tray.nurglete && tray.nurglete[lado], t = OPS.find(o => o.id === id);
  if (t) quitarAturdido(t);
  if (tray && tray.nurglete) delete tray.nurglete[lado];
}

/* ---------- ardides de tiroteo ---------- */
// Veneno virulento: un enemigo a 3″ o menos, o a 7″ o menos y visible, recibe una ficha
const objetivosVirulento = op => OPS.filter(o => o.alive && o.deployed !== false && o.team !== op.team && !tieneVeneno(o)
  && (opGap(op, o) <= 3 + 1e-9 || (opGap(op, o) <= 7 + 1e-9 && ven(op, o))));
// (al ir a Disparar o Combatir, 'elegirBlanco' trae a: quien ataca, b: su blanco, que se propone primero)
for (const momento of ['inicioActivacion', 'elegirBlanco', 'finActivacion', 'reaccion']) registrarDisparador({
  id: 'virulento-' + momento, ardid: ARDID_P.virulento, momento, coste: () => COSTE_ARDID_PLAGA,
  quien: ctx => (ctx.op || ctx.a).team,
  condicion: ctx => { const op = ctx.op || ctx.a; return esPlaga(op) && op.alive && objetivosVirulento(op).length > 0; },
  efecto: async ctx => {
    const op = ctx.op || ctx.a, lista = objetivosVirulento(op).sort((x, y) => (y === ctx.b) - (x === ctx.b));
    const id = await elegirOpcion({ titulo: ARDID_P.virulento, quien: op.name, texto: T.ardidDesc[ARDID_P.virulento], porDefecto: lista[0].id,
      opciones: lista.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
    const t = lista.find(o => o.id === id) || lista[0];
    if (darVeneno(op, t)) registro(T.plaga.logVirulento(op.name, t.name));
  },
});
// Final ponzoñoso: al quedar incapacitado un Marine de Plaga, cada enemigo a 3″ o menos y visible: ficha o, si ya tiene, 1 de daño
const enemigosFinal = op => OPS.filter(o => o.alive && o.deployed !== false && o.team !== op.team && opGap(op, o) <= 3 + 1e-9 && ven(op, o));
registrarDisparador({
  id: 'final', ardid: ARDID_P.final, momento: 'incapacitado', coste: () => COSTE_ARDID_PLAGA,
  quien: ctx => ctx.op.team,
  condicion: ctx => esPlaga(ctx.op) && !ctx.op.alive && enemigosFinal(ctx.op).length > 0,
  efecto: ctx => {
    const op = ctx.op, partes = [];
    for (const o of enemigosFinal(op)) {
      if (tieneVeneno(o)) { danarAgente(o, 1, d6); partes.push(T.plaga.finalDano(o.name) + (o.alive ? '' : T.heridas.incapacitado)); }
      else { darVeneno(op, o); partes.push(T.plaga.finalFicha(o.name)); }
    }
    registro(T.plaga.logFinal(op.name, partes), true, true);
  },
});
// Robustez enfermiza: un dado de ataque que hace daño a un Marine de Plaga amigo; resta 1 sin tirar hasta el final de esa activación
registrarDisparador({
  id: 'robustez', ardid: ARDID_P.robustez, momento: 'recibirDano', coste: () => COSTE_ARDID_PLAGA,
  quien: ctx => ctx.b.team,
  condicion: ctx => esPlaga(ctx.b) && !efectoEn(ctx.b, 'robustez', OPS) && ctx.r.dmg > 0 && ((ctx.normales > 0 && ctx.w.dmgN >= 3) || (ctx.criticos > 0 && ctx.w.dmgC >= 3)),
  efecto: ctx => {
    const dados = (ctx.w.dmgN >= 3 ? ctx.normales || 0 : 0) + (ctx.w.dmgC >= 3 ? ctx.criticos || 0 : 0);
    const k = +((ctx.r.notes.find(n => /^asqueroso:/.test(n)) || '').split(':')[1] || 0);
    ctx.r.dmg = Math.max(0, ctx.r.dmg - Math.max(0, dados - k)); ctx.r.asqSiempre = true; ctx.r.notes.push('robustez');
    ctx.b.fx = [...(ctx.b.fx || []), { id: 'robustez', de: ctx.a.id, act: ctx.a.activaciones || 0 }];
    registro(T.plaga.logRobustez(ctx.b.name));
  },
});
// Maldición de la podredumbre (al disparar): cada 3 que saque el rival en defensa le hace 1 de daño y no cuenta como éxito
const alcanceMaldicion = (a, b) => opGap(a, b) <= 3 + 1e-9 || (venenoDe(b, a.team) && opGap(a, b) <= 7 + 1e-9);
registrarDisparador({
  id: 'maldicion', ardid: ARDID_P.maldicion, momento: 'trasDefensa', coste: () => COSTE_ARDID_PLAGA,
  quien: ctx => ctx.a.team,
  condicion: ctx => esPlaga(ctx.a) && ctx.b.alive && alcanceMaldicion(ctx.a, ctx.b) && (ctx.r.dfn.dice || []).includes(3),
  efecto: ctx => {
    const n = ctx.r.dfn.dice.filter(v => v === 3).length;
    ctx.r.dfn.dice = ctx.r.dfn.dice.map(v => v === 3 ? 1 : v);     // un 3 no se puede guardar como éxito
    danarAgente(ctx.b, n, d6);
    registro(T.plaga.logMaldicion(ctx.b.name, n) + (ctx.b.alive ? '' : T.heridas.incapacitado));
  },
});
// Maldición de la podredumbre (al combatir, no al contraatacar): tras tirar el rival sus dados de ataque, cada 3 le hace
// 1 de daño y ese dado no cuenta como éxito ni se puede repetir (se fija para Repetición de mando). ctx.k: el lado del Marine de Plaga.
const rivalDe = ctx => ctx.b, propioDe = ctx => ctx.a;
registrarDisparador({
  id: 'maldicion-combate', ardid: ARDID_P.maldicion, momento: 'trasAtaqueCombate', coste: () => COSTE_ARDID_PLAGA,
  quien: ctx => propioDe(ctx).team,
  condicion: ctx => ctx.k === 0 && esPlaga(propioDe(ctx)) && propioDe(ctx).alive && rivalDe(ctx).alive && alcanceMaldicion(propioDe(ctx), rivalDe(ctx))
    && ctx.lados[1 - ctx.k][2].dice.includes(3),
  efecto: ctx => {
    const j = 1 - ctx.k, [, op, roll, hit, w] = ctx.lados[j];
    const n = roll.dice.filter(v => v === 3).length;
    roll.dice.forEach((v, i) => { if (v === 3) { roll.dice[i] = 1; ctx.fijos[j].add(i); } });   // fallo y sin repetir
    ctx.reclasificar(j, roll, hit, w);
    danarVida(ctx.est, j, n);
    registro(T.plaga.logMaldicion(op.name, n));
  },
});

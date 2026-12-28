/**
 * Psíquico Colectivo de los Caballeros Grises: los poderes colectivos y las acciones psíquicas de los agentes, sobre los
 * ganchos de las tiradas (reglas sin DOM en src/game/caballeros.js; los ardides, en src/ui/ardides.js). Textos en
 * src/i18n/es.js (T.caballeros, T.unicas).
 *
 * Poderes colectivos (0 PA, 1 PPC, una vez por punto de inflexión cada uno, en todo el comando):
 * - Resguardo hexagrámico: hasta el final del punto de inflexión, cuando le disparan, un dado de ataque que le haría daño se
 *   ignora (la defensa gana un éxito crítico); en combate, el rival pierde un éxito al empezar (un crítico si tiene).
 * - Mano de martillo: hasta el final de su activación, sus armas de combate tienen Desgarradora e Incesante.
 * - Resurgir psíquico: un amigo herido, visible y a 6″ o menos, recupera 1D3+1 heridas.
 * - Tortura mental: hasta el final del punto de inflexión, quien le dispare, combata con él o le contraataque repite sus
 *   críticos (src/engine/dice.js, repiteCriticos).
 * Acciones psíquicas (1 PPC además de sus PA): Llama purificadora (Purificador), Premonición (Prognosticador), Puntería
 * astral (Purgador), Maestría némesis (Duelista: en esta activación, su primer golpe de un combate va seguido de otro) y
 * Paso disforme (Interceptor: con el botón 🪽 se teletransporta al Reposicionarse o Retroceder, src/ui/input.js).
 * Armadura de plata verdadera (equipo, gambito en la pantalla de ardides): la Penetración contra un agente baja 1.
 */
import { ajustesArma, ajustesCombate, ajustesDefensa, reglasOp, repiteCriticos, trasCombate } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { opGap } from '../engine/geometry.js';
import { ofuscado } from '../engine/shots.js';
import { OPS } from '../engine/world.js';
import { COLECTIVOS, PUNTERIA, bendicionLibre, claveDe, darDon, esCG, llamaPurificadora, pagarPPC, prepararPPC, puntosPPC, vetoPPC } from '../game/caballeros.js';
import { UNICAS, objetivosUnica, vetoUnica } from '../game/unicas.js';
import { ven } from './ardides.js';
import { elegirOpcion } from './tirada.js';
import { T } from '../i18n/es.js';

let tray = null, h = { snapshot: () => {}, hint: () => {}, registro: () => {} };
export const conectarCaballeros = (t, ayudas) => { tray = t; Object.assign(h, ayudas || {}); };
const C = () => T.caballeros;
// una marca { tp, act } puesta en este punto de inflexión
const vigentePI = m => !!tray && !!m && m.tp === tray.tp;
// ¿sigue en la misma activación? (activaciones solo sube al terminarla)
const enEstaActivacion = (op, marca) => !!marca && !!tray && marca.tp === tray.tp && marca.act === (op.activaciones || 0);

/* ---------- PPC ---------- */
// Al fijar la iniciativa (src/ui/inicio.js): los PPC de cada bando, al registro. Con un solo 6 en el Don del Emperador, quien
// controla el bando elige PPC o PM (preguntar(bando) dice si se le pregunta; si no, PPC). alTerminar(): para redibujar.
export async function ppcAlEmpezarPI(nombreBando, logLine, preguntar = () => false, alTerminar = () => {}) {
  if (!tray) return;
  const res = prepararPPC(tray, OPS);
  for (const [s, n, pm] of res) logLine(C().logPPC(nombreBando(s), n, pm));
  for (const [s, , , elige] of res) {
    if (!elige) continue;
    const que = preguntar(s) ? (await elegirOpcion({ titulo: C().don.titulo, quien: nombreBando(s), texto: C().don.texto, porDefecto: 'ppc',
      opciones: [{ id: 'ppc', etiqueta: C().don.ppc }, { id: 'pm', etiqueta: C().don.pm }] })) || 'ppc' : 'ppc';
    darDon(tray, s, que);
    logLine(C().don.log(nombreBando(s), que));
  }
  if (res.some(r => r[3])) alTerminar();
}
vetoUnica.push((op, id, t) => esCG(op) ? vetoPPC(op, id, t) : null);
// etiqueta del panel del agente: los PPC que le quedan al comando
export const etiquetasCG = op => esCG(op) && op.alive && tray && tray.ppc ? ` <span class="tag">${C().tagPPC(puntosPPC(tray, op.team))}</span>` : '';

/* ---------- efectos ---------- */
// Resguardo hexagrámico: contra disparos, la defensa gana un éxito crítico (bloquea un dado de ataque cualquiera)
ajustesDefensa.push((dfn, b, w) => b && esCG(b) && w && w.type === 'R' && vigentePI(b.resguardo)
  ? { crit: dfn.crit + 1, nota: 'resguardo' } : null);
// Resguardo hexagrámico en combate: al empezar, el rival pierde un éxito (un crítico si tiene)
ajustesCombate.push(est => {
  for (const i of [0, 1]) {
    const op = est.ops && est.ops[i], q = est.pools[1 - i];
    if (!esCG(op) || !vigentePI(op.resguardo) || q.crit + q.norm === 0) continue;
    if (q.crit > 0) q.crit--; else q.norm--;
    (est.resguardo = est.resguardo || [false, false])[i] = true;   // para el duelo en pantalla
    h.registro(C().resguardoCombate(op.name));
  }
});
// Maestría némesis: en esta activación, su primer golpe en un combate va seguido de otro (src/engine/dice.js, aplicarCombate)
// (o, si la eligió al empezar un combate como defensor o al contraatacar, en ese combate: ofrecerMaestria)
const maestriaLista = op => !!op.maestria && (op.maestria.combate ? vigentePI(op.maestria) : enEstaActivacion(op, op.maestria));
reglasOp.push(op => esCG(op) && maestriaLista(op) ? { maestria: () => { op.maestria = null; } } : null);
trasCombate.push(est => { for (const o of est.ops || []) if (o && o.maestria && o.maestria.combate) o.maestria = null; });
// Al empezar un combate (src/ui/panels.js): si el Duelista puede usar la Maestría y no la tiene lista, se le pregunta a quien lo
// controla (preguntar(bando)); así vale también al defenderse o al contraatacar.
export async function ofrecerMaestria(op, preguntar) {
  if (!tray || !esCG(op) || !op.alive || claveDe(op) !== 'duelista' || maestriaLista(op) || vetoPPC(op, 'maestriaNemesis', tray)) return;
  if (!preguntar(op.team)) return;
  const r = await elegirOpcion({ titulo: T.unicas.maestriaNemesis.nombre, quien: op.name, texto: C().maestriaPregunta, porDefecto: 'no',
    opciones: [{ id: 'si', etiqueta: C().maestriaSi }, { id: 'no', etiqueta: C().maestriaNo }] });
  if (r !== 'si') return;
  op.maestria = { tp: tray.tp, combate: true }; op.maestriaTP = tray.tp;
  pagarPPC(op, 'maestriaNemesis', tray);
  h.registro(C().log.maestriaCombate(op.name) + C().quedan(puntosPPC(tray, op.team)));
}
// Armadura de plata verdadera (gambito): la Penetración contra el agente elegido baja 1 en este punto de inflexión
const menosPenetracion = w => {
  let cambio = false;
  const rules = w.rules.map(r => { const m = /^(Piercing(?: Crits)?) (d+)$/.exec(r); if (!m) return r; cambio = true; return +m[2] > 1 ? `${m[1]} ${+m[2] - 1}` : null; }).filter(Boolean);
  return cambio ? { ...w, rules } : w;
};
export const conPlata = b => !!b && esCG(b) && !!tray && !!tray.plata && !!tray.plata[b.team] && tray.plata[b.team].tp === tray.tp && tray.plata[b.team].op === b.id;
ajustesArma.push((w, a, b) => w && conPlata(b) ? menosPenetracion(w) : w);
// ¿Tiene el bando la Armadura de plata verdadera? y la elección del agente (pantalla de ardides de estrategia)
export const bandoConPlata = s => !!tray && ((tray.equipoFaccion || [])[s] || []).includes('plataVerdadera') && OPS.some(o => o.team === s && esCG(o) && o.alive);
export const plataElegida = s => !!tray && !!tray.plata && !!tray.plata[s] && tray.plata[s].tp === tray.tp;
export async function elegirPlata(s, nombreBando) {
  const vivos = OPS.filter(o => o.team === s && esCG(o) && o.alive && o.deployed !== false);
  const id = await elegirOpcion({ titulo: C().plata.titulo, quien: nombreBando, texto: C().plata.texto, porDefecto: null,
    opciones: vivos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
  const t = vivos.find(o => o.id === id);
  if (!t) return false;
  tray.plata = tray.plata || [null, null]; tray.plata[s] = { tp: tray.tp, op: t.id };
  h.registro(C().plata.log(t.name));
  return true;
}
// Paso disforme (Interceptor): con el botón 🪽 se teletransporta al Reposicionarse o Retroceder (src/ui/input.js, planVuelo)
export const puedePaso = op => esCG(op) && claveDe(op) === 'interceptor' && !!tray && !vetoPPC(op, 'pasoDisforme', tray)
  && !enEstaActivacion(op, op.paso);
export function pagarPaso(op) {
  op.paso = { tp: tray.tp, act: op.activaciones || 0 };
  pagarPPC(op, 'pasoDisforme', tray);
  return C().log.pasoDisforme(op.name) + C().quedan(puntosPPC(tray, op.team));
}
// Tortura mental
repiteCriticos.push((a, b) => !!b && esCG(b) && vigentePI(b.tortura));
// Premonición: ofuscado ante disparos desde más de 6″
ofuscado.push((ojo, b, gap) => !!b && esCG(b) && vigentePI(b.premonicionCG) && gap > 6 + 1e-9);
// Mano de martillo (armas de combate) y Puntería astral (armas a distancia), solo en esa activación
ajustesArma.push((w, a) => {
  if (!w || !a || !esCG(a)) return w;
  const anadir = [];
  if (w.type === 'M' && enEstaActivacion(a, a.manoMartillo)) anadir.push('Rending', 'Ceaseless');
  if (w.type === 'R' && enEstaActivacion(a, a.punteria)) anadir.push(a.punteria.regla);
  const nuevas = anadir.filter(r => !w.rules.some(x => x === r || x.startsWith(r.replace(/ \d\+?$/, '') + ' ')));
  return nuevas.length ? { ...w, rules: [...w.rules, ...nuevas] } : w;
});

/* ---------- acciones ---------- */
// ayudas = { rollFor, fairNote, rolled, renderAll, logLine, revisarFinal } (las presta src/ui/panels.js)
export async function usarUnicaCG(op, id, ayudas) {
  const U = T.unicas[id], marca = { tp: tray.tp, act: op.activaciones || 0 };
  // Bendición sanctica: con PPC, se pregunta si se gasta (sin PPC, se gasta sola)
  let conBendicion = false;
  if (COLECTIVOS.includes(id) && bendicionLibre(op, tray) && puntosPPC(tray, op.team) >= 1) {
    const r = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: C().bendicionPregunta, porDefecto: null,
      opciones: [{ id: 'ppc', etiqueta: C().bendicionNo }, { id: 'bendicion', etiqueta: C().bendicionSi }] });
    if (!r) return;
    conBendicion = r === 'bendicion';
  }
  const pagar = () => {
    op.ap -= UNICAS[id].pa; op.used.push('unica:' + id); op.psiPI = [...(op.psiPI || []), 'u:' + id];
    const bendicion = pagarPPC(op, id, tray, conBendicion);
    return bendicion ? C().bendicion : C().quedan(puntosPPC(tray, op.team));
  };
  const elegir = async (objetivos, texto = U.desc) => {
    if (!objetivos.length) { h.hint(T.unicas.sinObjetivos); return null; }
    const id2 = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto, porDefecto: null,
      opciones: objetivos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
    return objetivos.find(o => o.id === id2) || null;
  };
  if (id === 'maestriaNemesis') {
    h.snapshot();
    op.maestria = marca; op.maestriaTP = tray.tp;
    ayudas.logLine(C().log.maestriaNemesis(op.name) + pagar());
    ayudas.renderAll();
    return;
  }
  if (id === 'resguardo' || id === 'tortura' || id === 'manoMartillo') {
    h.snapshot();
    op[id] = marca;
    ayudas.logLine(C().log[id](op.name) + pagar());
    ayudas.renderAll();
    return;
  }
  if (id === 'punteriaAstral') {
    const regla = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.desc, porDefecto: null,
      opciones: PUNTERIA.map(r => ({ id: r, etiqueta: C().punteriaRegla[r] })) });
    if (!regla) return;
    h.snapshot();
    op.punteria = { ...marca, regla };
    ayudas.logLine(C().log.punteriaAstral(op.name, C().punteriaRegla[regla]) + pagar());
    ayudas.renderAll();
    return;
  }
  if (id === 'premonicionCG') {
    const t = await elegir(objetivosUnica(op, id, OPS, ven));
    if (!t) return;
    h.snapshot();
    t.premonicionCG = marca;
    ayudas.logLine(C().log.premonicionCG(op.name, t.name) + pagar());
    ayudas.renderAll();
    return;
  }
  if (id === 'resurgir') {
    const t = await elegir(objetivosUnica(op, id, OPS, ven));
    if (!t) return;
    h.snapshot();
    const what = { k: 'resurgir', by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = ayudas.rollFor(what, (die, done, n) => {
      const d = Math.ceil(die() / 2), antes = t.wounds;
      t.wounds = Math.min(t.maxW, t.wounds + d + 1);
      const resto = pagar();
      ayudas.logLine(C().log.resurgir(op.name, t.name, d, t.wounds - antes) + resto + ayudas.fairNote(n), true, true);
      ayudas.rolled(n, done);
    });
    if (why) h.hint(why);
    return;
  }
  if (id === 'llamaPurificadora') {
    const t = await elegir(objetivosUnica(op, id, OPS, ven));
    if (!t) return;
    // el blanco y los demás enemigos a 2″ o menos de él que este agente ve
    const blancos = [t, ...OPS.filter(o => o.alive && o.deployed !== false && o.team !== op.team && o !== t
      && opGap(o, t) <= 2 + 1e-9 && ven(op, o))];
    h.snapshot();
    const what = { k: 'llamaPurificadora', by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = ayudas.rollFor(what, (die, done, n) => {
      const resto = pagar(), partes = [];
      for (const b of blancos) {
        const r = llamaPurificadora(die);
        if (r.dano) danarAgente(b, r.dano, die);
        partes.push(C().llamaUno(b.name, r.dados, r.dano) + (b.alive ? '' : T.heridas.incapacitado));
      }
      ayudas.logLine(C().log.llamaPurificadora(op.name) + ' ' + partes.join(' ') + resto + ayudas.fairNote(n), true, true);
      ayudas.rolled(n, done);
      ayudas.revisarFinal();
    });
    if (why) h.hint(why);
    return;
  }
}

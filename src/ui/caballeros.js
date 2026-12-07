/**
 * Psíquico Colectivo de los Caballeros Grises: los poderes colectivos y las acciones psíquicas de los agentes, sobre los
 * ganchos de las tiradas (reglas sin DOM en src/game/caballeros.js; los ardides, en src/ui/ardides.js). Textos en
 * src/i18n/es.js (T.caballeros, T.unicas).
 *
 * Poderes colectivos (0 PA, 1 PPC, una vez por punto de inflexión cada uno, en todo el comando):
 * - Resguardo hexagrámico: hasta el final del punto de inflexión, cuando le disparan, un dado de ataque que le haría daño se
 *   ignora (la defensa gana un éxito crítico). SUPUESTO: en combate, aún no.
 * - Mano de martillo: hasta el final de su activación, sus armas de combate tienen Desgarradora e Incesante.
 * - Resurgir psíquico: un amigo herido, visible y a 6″ o menos, recupera 1D3+1 heridas.
 * - Tortura mental: hasta el final del punto de inflexión, quien le dispare, combata con él o le contraataque repite sus
 *   críticos (src/engine/dice.js, repiteCriticos).
 * Acciones psíquicas (1 PPC además de sus PA): Llama purificadora (Purificador), Premonición (Prognosticador) y Puntería
 * astral (Purgador). Paso disforme (Interceptor) y Maestría némesis (Duelista) quedan pendientes.
 */
import { ajustesArma, ajustesDefensa, repiteCriticos } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { opGap } from '../engine/geometry.js';
import { ofuscado } from '../engine/shots.js';
import { OPS } from '../engine/world.js';
import { PUNTERIA, esCG, llamaPurificadora, pagarPPC, prepararPPC, puntosPPC, vetoPPC } from '../game/caballeros.js';
import { UNICAS, objetivosUnica, vetoUnica } from '../game/unicas.js';
import { ven } from './ardides.js';
import { elegirOpcion } from './tirada.js';
import { T } from '../i18n/es.js';

let tray = null, h = { snapshot: () => {}, hint: () => {} };
export const conectarCaballeros = (t, ayudas) => { tray = t; Object.assign(h, ayudas || {}); };
const C = () => T.caballeros;
// una marca { tp, act } puesta en este punto de inflexión
const vigentePI = m => !!tray && !!m && m.tp === tray.tp;
// ¿sigue en la misma activación? (activaciones solo sube al terminarla)
const enEstaActivacion = (op, marca) => !!marca && !!tray && marca.tp === tray.tp && marca.act === (op.activaciones || 0);

/* ---------- PPC ---------- */
// Al fijar la iniciativa (src/ui/inicio.js): los PPC de cada bando. Devuelve las líneas del registro.
export function ppcAlEmpezarPI(nombreBando) {
  if (!tray) return [];
  return prepararPPC(tray, OPS).map(([s, n, pm]) => C().logPPC(nombreBando(s), n, pm));
}
vetoUnica.push((op, id, t) => esCG(op) ? vetoPPC(op, id, t) : null);
// etiqueta del panel del agente: los PPC que le quedan al comando
export const etiquetasCG = op => esCG(op) && op.alive && tray && tray.ppc ? ` <span class="tag">${C().tagPPC(puntosPPC(tray, op.team))}</span>` : '';

/* ---------- efectos ---------- */
// Resguardo hexagrámico: contra disparos, la defensa gana un éxito crítico (bloquea un dado de ataque cualquiera)
ajustesDefensa.push((dfn, b, w) => b && esCG(b) && w && w.type === 'R' && vigentePI(b.resguardo)
  ? { crit: dfn.crit + 1, nota: 'resguardo' } : null);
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
  const pagar = () => {
    op.ap -= UNICAS[id].pa; op.used.push('unica:' + id); op.psiPI = [...(op.psiPI || []), 'u:' + id];
    const bendicion = pagarPPC(op, id, tray);
    return bendicion ? C().bendicion : C().quedan(puntosPPC(tray, op.team));
  };
  const elegir = async (objetivos, texto = U.desc) => {
    if (!objetivos.length) { h.hint(T.unicas.sinObjetivos); return null; }
    const id2 = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto, porDefecto: null,
      opciones: objetivos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
    return objetivos.find(o => o.id === id2) || null;
  };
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

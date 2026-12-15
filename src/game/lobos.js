/**
 * Reglas de los Exploradores Lobo (sin DOM). Textos en src/i18n/es.js (T.lobos); perfiles en src/data/teams/exploradores-lobo.js;
 * efectos sobre tiradas, ardides y acciones en src/ui/lobos.js.
 *
 * Con nuestras palabras:
 *  - Tormenta elemental (regla de facción, gambito estratégico): el bando coloca (o mueve) su marcador de Tormenta en cualquier
 *    punto de la mesa. Un agente completamente a 6″ o menos en horizontal de él está "completamente dentro de tu TORMENTA".
 *    Los Exploradores Lobo pueden Cargar con orden de ocultarse si terminan dentro de su Tormenta.
 *  - Astartes a la caza: la regla Astartes (dos Disparar o dos Combatir; reaccionar con cualquier orden). Si los dos disparos
 *    son con plasma, el segundo cuesta 1 PA más (astartesPlasma en src/game/acciones.js).
 *  - Mina de disrupción (Maestro Trampero): un marcador que, la primera vez que queda en la zona de control de otro agente,
 *    se retira, le resta 1 al LPA hasta el final de su siguiente activación y le hace 2D3+3 de daño (1D3+6 si la mina está
 *    completamente a 6″ o menos del marcador de Tormenta).
 *  - Lanzar las runas (Sacerdote Rúnico Escaldo): antes de la batalla, 3D6. Con algún 5-6, +1 PM; cada 1-4 da una Repetición
 *    de mando gratis en ese punto de inflexión.
 */
import { CTRL } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { KINDS } from '../engine/world.js';
import { marcadoresDe, nuevoMarcador } from './marcadores.js';

export const COMANDO = '3604255424';
export const RADIO_TORMENTA = 6;

export const esLobo = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
export const esFenrisiano = op => esLobo(op) && claveDe(op) === 'loboFenrisiano';
// "EXPLORADOR LOBO (salvo LOBO FENRISIANO)": equipo de facción y algunos ardides
export const loboNoFenrisiano = op => esLobo(op) && !esFenrisiano(op);

/* ---------- Tormenta ---------- */
export const tormentaDe = (equipo, marcadores) => marcadoresDe('tormenta', marcadores).find(m => m.equipo === equipo) || null;
// ¿Está `op` completamente dentro de la Tormenta del bando `equipo`? (entero a 6″ o menos en horizontal del marcador)
export function enTormenta(op, equipo, marcadores) {
  const m = tormentaDe(equipo, marcadores);
  return !!m && !!op && dist(op.x, op.y, m.x, m.y) + opR(op) <= RADIO_TORMENTA + 1e-9;
}
// Coloca (o mueve) la Tormenta de un bando: la lista nueva de marcadores, o null si no se pudo
export function ponerTormenta(equipo, x, y, marcadores) {
  const resto = (marcadores || []).filter(m => !(m.tipo === 'tormenta' && m.equipo === equipo));
  const t = nuevoMarcador('tormenta', x, y, { equipo }, resto);
  return t ? [...resto, t] : null;
}

/* ---------- Mina de disrupción ---------- */
export const minaDe = (equipo, marcadores) => marcadoresDe('minaDisrupcion', marcadores).find(m => m.equipo === equipo) || null;
// ¿Se puede dejar la mina en (x, y)? A 1″ o menos del Trampero (su zona de control) y fuera de la de todo enemigo
export function puedeDejarMina(trampero, x, y, ops) {
  const enZona = o => dist(o.x, o.y, x, y) - opR(o) <= CTRL + 1e-9;
  return enZona(trampero) && !ops.some(o => o.alive && o.deployed !== false && o.team !== trampero.team && enZona(o));
}
// El primer agente (no el Trampero que la puso) que tiene la mina en su zona de control, o null
export const quienActivaMina = (mina, ops) => !mina ? null
  : ops.find(o => o.alive && o.deployed !== false && o.id !== (mina.datos || {}).trampero && dist(o.x, o.y, mina.x, mina.y) - opR(o) <= CTRL + 1e-9) || null;
// Daño de la mina: 2D3+3, o 1D3+6 si está completamente a 6″ o menos de la Tormenta de su bando. `d3()` da 1D3.
export function danoMina(mina, marcadores, d3) {
  const t = tormentaDe(mina.equipo, marcadores);
  const cerca = !!t && dist(mina.x, mina.y, t.x, t.y) + (mina.r || 0) <= RADIO_TORMENTA + 1e-9;
  return { cerca, dados: cerca ? [d3()] : [d3(), d3()] };
}
export const totalMina = m => m.dados.reduce((s, v) => s + v, 0) + (m.cerca ? 6 : 3);

/* ---------- Bálsamos curativos ---------- */
// Un Explorador Lobo amigo herido en la zona de control del Portacolmillos (no él mismo)
export const objetivosBalsamos = (op, ops) => ops.filter(o => o.alive && o.deployed !== false && o.id !== op.id && o.team === op.team
  && esLobo(o) && o.wounds < o.maxW && opGap(op, o) <= CTRL + 1e-9);

/* ---------- Lanzar las runas ---------- */
// Tres D6 -> { pm: 1 si alguno es 5-6, gratis: { [punto de inflexión 1-4]: Repeticiones de mando gratis } }
export function lanzarRunas(dados) {
  const gratis = {};
  for (const v of dados) if (v >= 1 && v <= 4) gratis[v] = (gratis[v] || 0) + 1;
  return { dados: [...dados], pm: dados.some(v => v >= 5) ? 1 : 0, gratis };
}

/* ---------- Astucia lupina (Jefe de Manada) ----------
 * Una vez por batalla, después de la tirada de iniciativa, si el Jefe de Manada está en la zona de aniquilación (desplegado y en
 * pie), su bando puede repetir su D6. `usada`: si el bando ya la gastó (tray.astucia[bando]). */
export const puedeAstucia = (ops, bando, usada) => !usada
  && ops.some(o => o.alive && o.deployed !== false && o.team === bando && esLobo(o) && claveDe(o) === 'jefeManada');

/* ---------- Sin parar (Lobo Fenrisiano, gambito estratégico) ----------
 * Una vez por batalla, si su LPA es 2 o más, hace una acción libre de Cargar, Retroceder o Reposicionarse; hasta el final de su
 * siguiente activación tiene −1 LPA y no puede volver a hacer esa misma acción (SUPUESTO: "esas acciones" = la que hizo).
 * op.sinParar = { accion, act: activaciones terminadas al usarlo }; op.sinParaUsado: ya lo usó en la batalla. */
export const ACCIONES_SIN_PARAR = ['charge', 'fallBack', 'reposition'];
export const puedeSinParar = op => esFenrisiano(op) && op.alive && op.deployed !== false && !op.sinParaUsado && op.apl >= 2;
// Las que puede hacer desde donde está: con un enemigo en su zona de control, solo Retroceder; si no, Cargar o Reposicionarse
export function accionesSinParar(op, ops) {
  const trabado = ops.some(o => o.alive && o.deployed !== false && o.team !== op.team && opGap(op, o) <= CTRL + 1e-9);
  return trabado ? ['fallBack'] : ['charge', 'reposition'];
}
export function aplicarSinParar(op, accion) {
  op.sinParar = { accion, act: op.activaciones || 0 }; op.sinParaUsado = true;
  op.apl = Math.max(1, op.apl - 1); op.ap = Math.min(op.ap ?? op.apl, op.apl);
}
// Al terminar una activación suya: si ya terminó la siguiente a Sin parar, recupera el LPA. true si se acabó ahora.
export function finSinParar(op) {
  if (!op || !op.sinParar || (op.activaciones || 0) <= op.sinParar.act) return false;
  op.apl += 1; delete op.sinParar;
  return true;
}

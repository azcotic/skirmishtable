/**
 * Reglas del Aquelarre Disforme (sin DOM) que no son tiradas: Flujo temporal y Apéndice mutante.
 * Textos en src/i18n/es.js (T.unicas); los ganchos se conectan en src/ui/unicas.js.
 *
 * Con nuestras palabras:
 *  - Flujo temporal (acción psíquica, 1 PA): un agente amigo a 6″ o menos y visible; se deja un marcador donde está. Al final
 *    de su siguiente activación vuelve a ese marcador y el marcador se retira.
 *    SUPUESTOS: el marcador se pone en el centro de su peana (no "junto a" él en otro punto); solo vuelve si cabe (no se solapa
 *    con otra peana) y si el sitio está fuera de la zona de control de los enemigos; si no, se queda donde está; el marcador se
 *    retira igual. No elige al propio Hechicero (como el resto de acciones sobre un amigo).
 *  - Apéndice mutante (Don de Tzeentch): un enemigo en su zona de control no le impide las acciones de misión (ni Recoger o
 *    Dejar marcador), y una vez por activación una de ellas le cuesta 1 PA menos.
 */
import { enControl } from '../engine/control.js';
import { opGap } from '../engine/geometry.js';
import { opcionesDe } from '../data/teams/index.js';
import { nuevoMarcador } from './marcadores.js';

/* ---------- Flujo temporal ---------- */
// La lista nueva de marcadores con el de `t` (el anterior de ese agente, si había, se quita); null si no se pudo crear
export function ponerFlujo(op, t, marcadores) {
  const resto = (marcadores || []).filter(m => !(m.tipo === 'flujo' && m.dueno === t.id));
  const m = nuevoMarcador('flujo', t.x, t.y, { equipo: op.team, dueno: t.id, z: t.z || 0, datos: { act: t.activaciones || 0, de: op.id } }, resto);
  return m ? [...resto, m] : null;
}
// Al terminar una activación de `op` (ya contada en op.activaciones): si era la siguiente a Flujo temporal, vuelve al marcador.
// Devuelve null si no le toca, o { lista: marcadores sin el suyo, vuelve: si se movió }. Mueve al agente (op.x, op.y, op.z).
export function flujoAlTerminar(op, marcadores, ops) {
  const m = (marcadores || []).find(x => x.tipo === 'flujo' && x.dueno === op.id);
  if (!m || (op.activaciones || 0) <= ((m.datos || {}).act ?? 0)) return null;
  const lista = marcadores.filter(x => x !== m), aqui = { ...op, x: m.x, y: m.y, z: m.z || 0 };
  const otros = ops.filter(o => o.alive && o.deployed !== false && o.id !== op.id);
  const vuelve = !otros.some(o => opGap(aqui, o) < -1e-9) && !otros.some(o => o.team !== op.team && enControl(aqui, o));
  if (vuelve) { op.x = m.x; op.y = m.y; op.z = m.z || 0; }
  return { lista, vuelve };
}
// Marcadores de Flujo temporal de agentes que ya no están en la mesa: se retiran
export const limpiarFlujos = (marcadores, ops) => (marcadores || []).filter(m => m.tipo !== 'flujo'
  || ops.some(o => o.id === m.dueno && o.alive && o.deployed !== false));

/* ---------- Apéndice mutante ---------- */
export const tieneApendice = op => opcionesDe(op).some(o => o.apendice);

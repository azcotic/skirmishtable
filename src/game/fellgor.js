/**
 * Reglas de los Expoliagores Impíos (sin DOM). Textos en src/i18n/es.js (T.fellgor); perfiles en src/data/teams/fellgor.js;
 * efectos sobre las tiradas, ardides y equipo en src/ui/fellgor.js.
 *
 * Furia asesina (regla de facción), con nuestras palabras:
 *  - op.furia = true cuando el agente tiene una ficha de Furia asesina de su bando; op.furiaGolpes cuenta los golpes
 *    normales que ha recibido con la ficha (el segundo lo incapacita, aunque sean de acciones de Combatir distintas).
 *  - Sin ficha, el daño que lo incapacitaría no lo hace: le deja 1 herida (SUPUESTO: el texto no dice cuántas), gana la
 *    ficha, se descartan los dados de ataque que queden y una orden de ocultarse pasa a trabarse.
 *  - Con ficha: está lesionado (el Combatiente no puede estarlo), no puede tener orden de ocultarse, no puede recoger
 *    marcadores, hacer acciones únicas (salvo Golpe circular) ni de misión (salvo Abrir brecha y Operar portillo) y para
 *    controlar marcadores su LPA cuenta 1 (marcadores: pendiente). Solo queda incapacitado si termina su activación o
 *    reacción, o por los golpes y disparos descritos (src/engine/dice.js: resolverDisparo, danarVida).
 * Los números del motor viven en src/engine/dice.js y efectos.js; aquí van las reglas que no dependen de una tirada.
 */
import { KINDS } from '../engine/world.js';
import { opGap } from '../engine/geometry.js';
import { danarAgente } from '../engine/efectos.js';

export const COMANDO = '3464059773';
export const esFellgor = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
export const tieneFuria = op => !!op && !!op.furia;

// El agente gana la ficha (ya tiene 1 herida como mínimo): una orden de ocultarse pasa a trabarse. true si cambió la orden.
export function ganarFuria(op) {
  op.furia = true; op.furiaGolpes = 0;
  if (op.order === 'conceal') { op.order = 'engage'; return true; }
  return false;
}
// Tras una tirada: si el agente tiene la ficha no puede estar oculto. true si cambió la orden.
export function sincronizarFuria(op) {
  if (op && op.furia && op.alive && op.order === 'conceal') { op.order = 'engage'; return true; }
  return false;
}
// Al terminar su activación o reacción con la ficha, queda incapacitado. true si cae ahora.
export function caeAlTerminar(op) {
  if (!op || !op.alive || !op.furia) return false;
  op.wounds = 0; op.alive = false;
  return true;
}
// Los que cuentan como incapacitados para el rival (puntos de operaciones de asesinato) al ganar una ficha: pendiente
export const cuentaComoBaja = op => !!op && (!op.alive || (esFellgor(op) && !!op.furia));

// ¿Puede hacer esta acción única con la ficha de Furia asesina? Solo el Golpe circular (SUPUESTO: en la hoja del Vándalo
// la acción se llama Golpe circular y en la regla de facción, "Golpe de barrido")
export const unicaConFuria = id => id === 'golpeCircular';

/* ---------- acciones únicas ---------- */
// Golpe circular (Vándalo): 1D3+1 de daño a cada otro agente a 2″ o menos y visible
export const ALCANCE_GOLPE = 2;
// `ven(a, b)`: visibilidad; d3(): 1D3. Devuelve [{ op, d3, dano }]
export function golpeCircular(op, ops, ven, d3, die = null) {
  const out = [];
  for (const o of ops) {
    if (!o.alive || o.deployed === false || o.id === op.id || opGap(op, o) > ALCANCE_GOLPE + 1e-9 || !ven(op, o)) continue;
    const v = d3(), dano = v + 1;
    danarAgente(o, dano, die);
    out.push({ op: o, d3: v, dano });
  }
  return out;
}
// Rejuvenecimiento apoplético (Chamán): 2D3 heridas, o 6 si el agente ha incapacitado a un enemigo luchando
export const ALCANCE_REJUVENECIMIENTO = 6;
export const rejuvenecimiento = (op, d1, d2) => op.mataCombate ? 6 : Math.ceil(d1 / 2) + Math.ceil(d2 / 2);
// A latigazos (Domador): alcance de su efecto
export const ALCANCE_LATIGAZOS = 3;

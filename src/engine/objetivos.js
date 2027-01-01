/**
 * Control de objetivos (sin DOM): quién controla cada marcador de objetivo de la mesa.
 * Regla (Reglas breves de Kill Team, en nuestras palabras): un agente disputa un marcador si está en su zona de
 * control (a 1″ del borde del marcador y viéndolo); lo controla el bando cuyos agentes sumen más LPA en esa zona. Con la
 * misma suma, nadie lo controla (queda disputado). Solo cuentan los agentes vivos y desplegados.
 *
 * `mover` (opcional) pone a un agente en otra posición, para que la IA compare jugadas sin tocar la mesa:
 * { id, x, y } y, si hace falta, { z, apl }.
 */
import { OBJECTIVES, OPS } from './world.js';
import { OBJ_R } from '../config.js';
import { puntoEnControl } from './control.js';

// Reglas que cambian cómo cuenta un agente para controlar marcadores:
//  aplExtraObjetivo: (agente) => LPA que se le suma (Portaicono del Ventrilokar); excluidoDeObjetivos: (agente) => true si no cuenta
//  (Arrancadle la piel del Robapieles)
export const aplExtraObjetivo = [];
export const excluidoDeObjetivos = [];
// ajusteAplTotal: (bando, sus agentes que disputan el marcador, el marcador) => lo que cambia el LPA total de ese bando en él (Cresta neurodepredadora,
//  Interferidores de redes)
export const ajusteAplTotal = [];
export const totalApl = (apl, quienes, marcador = null) => apl.map((n, s) => quienes[s].length ? Math.max(0, n + ajusteAplTotal.reduce((a, f) => a + (f(s, quienes[s], marcador) || 0), 0)) : n);
// enRangoMision: (agente, objetivo) => true si, para las acciones de misión, el agente cuenta como en su zona de control aunque
//  no lo esté (Control de nodo de obeliscos del Geomante: mide desde uno de sus nodos)
export const enRangoMision = [];
// hurtaControl: (agente) => true si, para las acciones de misión y Recoger, le basta con disputar el marcador (Hurtar de la Bandaestirpe Acechante)
export const hurtaControl = [];
// Lo mismo, pero solo para Recoger marcador (Herramientas de excavación de los Sucesores Recuperadores)
export const hurtaRecoger = [];
// controlForzado: (objetivo, apl, ops) => 0 | 1 | null para fijar quién lo controla, o undefined para no cambiar nada
// (los Nodos de obeliscos del Círculo Canóptico)
export const controlForzado = [];
// ¿Está `op` (en x, y; por defecto donde está) en la zona de control de `obj`? La altura cuenta: los marcadores están en la
// mesa (obj.z: a la altura de quien los lleva), así que desde un piso superior no se controlan.
export const enRangoDe = (op, obj, x = op.x, y = op.y) =>
  puntoEnControl(x === op.x && y === op.y ? op : { ...op, x, y }, obj, OBJ_R);

// Para un objetivo: { apl: [LPA del bando 0, LPA del bando 1], controla: 0 | 1 | null }
export function controlDe(obj, ops = OPS, mover = null) {
  let apl = [0, 0];
  const quienes = [[], []];
  for (const o of ops) {
    if (!o.alive || o.deployed === false) continue;
    const m = mover && mover.id === o.id ? { ...o, ...mover } : o;
    if (excluidoDeObjetivos.some(f => f(m))) continue;
    if (enRangoDe(m, obj, m.x, m.y)) { quienes[o.team].push(m); apl[o.team] += (m.apl || 0) + aplExtraObjetivo.reduce((s, f) => s + (f(m) || 0), 0); }
  }
  apl = totalApl(apl, quienes, obj);
  let controla = apl[0] > apl[1] ? 0 : apl[1] > apl[0] ? 1 : null;
  for (const f of controlForzado) { const c = f(obj, apl, ops); if (c !== undefined) { controla = c; break; } }
  return { apl, controla };
}
// Todos los objetivos de la mesa: [{ obj, apl, controla }]
export const controlDeTodos = (ops = OPS, objetivos = OBJECTIVES, mover = null) =>
  objetivos.map(obj => ({ obj, ...controlDe(obj, ops, mover) }));
// Cuántos objetivos controla el bando `team`
export const objetivosControlados = (team, ops = OPS, objetivos = OBJECTIVES, mover = null) =>
  controlDeTodos(ops, objetivos, mover).filter(c => c.controla === team).length;
// El objetivo que `op` está disputando (en su posición) y controla su bando, o null
export const objetivoControladoPor = (op, ops = OPS, objetivos = OBJECTIVES) =>
  objetivos.find(o => enRangoDe(op, o) && controlDe(o, ops).controla === op.team) || null;
// ¿Está `op` en la zona de control de algún objetivo?
export const enObjetivo = (op, objetivos = OBJECTIVES) => objetivos.find(o => enRangoDe(op, o)) || null;

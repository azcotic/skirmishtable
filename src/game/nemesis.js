/**
 * Reglas de la Garra Némesis (sin DOM). Textos en src/i18n/es.js (T.reglasFaccion, T.ardidDesc, T.equipo).
 *
 * Ataviados de medianoche (regla de facción), con nuestras palabras: cuando un enemigo dispara a un agente de la Garra
 * Némesis, este cuenta como ofuscado si se cumplen las dos cosas:
 *  - está a más de 8″ de todos los agentes enemigos que lo ven (incluido quien dispara);
 *  - está a 1″ o menos de terreno pesado que no esté por debajo de él, o parte de su peana está bajo terreno aventajado.
 * Simplificaciones: el terreno pesado se busca en el suelo (los muros y el terreno pesado de la mesa); "bajo terreno
 * aventajado" = en el suelo, debajo de un piso superior.
 */
import { ofuscado } from '../engine/shots.js';
import { canSee } from '../engine/sight.js';
import { opGap, opR } from '../engine/geometry.js';
import { C_HEAVY, C_WALL, G, GRES, LEVELS, floorAt } from '../engine/grid.js';
import { KINDS, OPS } from '../engine/world.js';

export const COMANDO_GN = '3352828814';
export const esGarraNemesis = op => !!(op && KINDS[op.kind] && KINDS[op.kind].comando === COMANDO_GN);

// ¿Hay terreno pesado (o muro) a 1″ o menos del borde de su peana? Solo en el suelo: lo de un piso de arriba está "por
// encima", y lo que pisa un agente en un piso superior está por debajo de él.
export function cercaDeTerrenoPesado(op) {
  if (!G || (op.z || 0) > 0) return false;
  const alcance = opR(op) + 1, r = Math.ceil(alcance / GRES) + 1, ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  for (let j = Math.max(0, cj - r); j <= Math.min(G.ny - 1, cj + r); j++)
    for (let i = Math.max(0, ci - r); i <= Math.min(G.nx - 1, ci + r); i++) {
      const c = G.cls[j * G.nx + i];
      if (c !== C_WALL && c !== C_HEAVY) continue;
      if (Math.hypot((i + 0.5) * GRES - op.x, (j + 0.5) * GRES - op.y) - GRES * 0.71 <= alcance) return true;
    }
  return false;
}
// ¿Está en el suelo, con la peana (su centro o su borde) debajo de un piso superior?
export function bajoAventajado(op) {
  if ((op.z || 0) > 0 || !LEVELS.length) return false;
  const R = opR(op), puntos = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]];
  return LEVELS.some(L => puntos.some(([dx, dy]) => floorAt(L, op.x + dx, op.y + dy)));
}
// Ataviados de medianoche: ¿cuenta como ofuscado `op` ante un disparo a `distancia`″?
export function ataviados(op, distancia) {
  if (!esGarraNemesis(op) || !(distancia > 8)) return false;
  const visto = OPS.some(e => e.alive && e.deployed !== false && e.team !== op.team && opGap(e, op) <= 8 + 1e-9 && canSee(e, op));
  if (visto) return false;
  return cercaDeTerrenoPesado(op) || bajoAventajado(op);
}
ofuscado.push((ojo, blanco, gap) => ataviados(blanco, gap));

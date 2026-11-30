/**
 * Pelea en la puerta (acción especial de mapa de Kill Zone Volkus), sin DOM.
 *
 * Las puertas de las Fortalezas y las Ruinas grandes son terreno accesible (src/engine/grid.js,
 * G.acc): se atraviesan pagando 1″ más, pero la peana no cabe en ellas. Si hay un enemigo al otro
 * lado y no cabe una peana, el agente que ha terminado un movimiento en contacto de peana con la
 * puerta puede Combatir contra un enemigo que esté a 2″ o menos al otro lado.
 *
 * Aquí solo está la lógica; el botón de la interfaz la consultará (ver `puede(op, "fight")` en
 * acciones.js, que ya la acepta como alternativa a la zona de control).
 *
 * Simplificaciones: "terminar un movimiento" = haber hecho Reposicionarse, Correr, Cargar o
 * Retroceder en esta activación; "no hay hueco" se da siempre, porque las celdas de la puerta
 * bloquean la peana. La distancia de 2″ se mide entre peanas, en línea recta.
 */
import { opGap, opR } from '../engine/geometry.js';
import { CTRL } from '../config.js';
import { C_LIGHT, C_WALL, G, GRES, gridWalk } from '../engine/grid.js';

export const ALCANCE_PUERTA = 2;       // ″ al otro lado de la puerta
const CONTACTO = 0.12;                 // ″ de holgura para contar "en contacto de peana" con la puerta
const MOVIMIENTOS = ['reposition', 'dash', 'charge', 'fallBack'];

// ¿Toca la peana de `op` alguna celda de terreno accesible? -> [x, y] de la más cercana, o null
export function puertaEnContacto(op) {
  if (!G || !G.acc || (op.z || 0) > 0) return null;
  const R = opR(op), ri = Math.ceil((R + CONTACTO) / GRES) + 1, ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  let best = null, bd = Infinity;
  for (let j = Math.max(0, cj - ri); j <= Math.min(G.ny - 1, cj + ri); j++)
    for (let i = Math.max(0, ci - ri); i <= Math.min(G.nx - 1, ci + ri); i++) {
      if (!G.acc[j * G.nx + i]) continue;
      const x = (i + 0.5) * GRES, y = (j + 0.5) * GRES, d = Math.hypot(x - op.x, y - op.y) - GRES / 2;
      if (d <= R + CONTACTO && d < bd) { bd = d; best = [x, y]; }
    }
  return best;
}
// ¿La recta entre dos puntos solo atraviesa terreno accesible (y al menos una celda)?
export function cruzaSoloPuerta(x1, y1, x2, y2) {
  let acc = false, otro = false;
  gridWalk(x1, y1, x2, y2, k => {
    const c = G.cls[k];
    if (c < C_WALL || c > C_LIGHT) return false;
    if (G.acc[k]) { acc = true; return false; }
    otro = true; return true;
  });
  return acc && !otro;
}
// Enemigos contra los que `op` puede pelear en la puerta -> {ok, motivo, objetivos}
export function peleaEnPuerta(op, ops) {
  const no = motivo => ({ ok: false, motivo, objetivos: [] });
  if (!op || !G || !G.acc) return no('sinPuerta');
  if (!(op.used || []).some(a => MOVIMIENTOS.includes(a))) return no('puertaSinMovimiento');
  if (!puertaEnContacto(op)) return no('sinPuerta');
  const objetivos = ops.filter(o => o.alive && o.team !== op.team && (o.z || 0) === (op.z || 0)
    && opGap(op, o) > CTRL + 1e-9 && opGap(op, o) <= ALCANCE_PUERTA + 1e-9 && cruzaSoloPuerta(op.x, op.y, o.x, o.y));
  return objetivos.length ? { ok: true, objetivos } : no('puertaSinEnemigo');
}

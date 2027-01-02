/**
 * Combatir en puerta (acción de Kill Zone Volkus), sin DOM.
 *
 * Las puertas de las Fortalezas y las Ruinas grandes son terreno accesible (src/engine/grid.js, G.acc): se atraviesan pagando 1″ más,
 * pero la peana no cabe en ellas. Un agente cuya peana toca una puerta, sin enemigos en su zona de control, puede Combatir contra un
 * enemigo que esté en el suelo, al otro lado y a 2″ o menos de esa puerta (no hace falta que se haya movido antes).
 *
 * Es una acción de Volkus: la puerta de la ruina grande de Armageddon también es accesible, pero en esa zona no existe.
 *
 * Aquí solo está la lógica; la barra de acciones la consulta (ver `puede(op, "fight")` en acciones.js y relevancia.js).
 */
import { enControl } from '../engine/control.js';
import { opR } from '../engine/geometry.js';
import { C_LIGHT, C_WALL, FEATS, G, GRES, gridWalk } from '../engine/grid.js';
import { ARMAGEDDON_PIECES } from '../data/armageddon-pieces.js';

export const ALCANCE_PUERTA = 2;       // ″ al otro lado de la puerta
const CONTACTO = 0.12;                 // ″ de holgura para contar "en contacto de peana" con la puerta

// ¿Toca la peana de `op` alguna celda de terreno accesible? -> [x, y] de la más cercana, o null
export function puertaEnContacto(op) {
  if (!G || !G.acc || (op.z || 0) > 0) return null;
  const R = opR(op), ri = Math.ceil((R + CONTACTO) / GRES) + 1, ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  let best = null, bd = Infinity;
  for (let j = Math.max(0, cj - ri); j <= Math.min(G.ny - 1, cj + ri); j++)
    for (let i = Math.max(0, ci - ri); i <= Math.min(G.nx - 1, ci + ri); i++) {
      if (!G.acc[j * G.nx + i] || ARMAGEDDON_PIECES.names[(FEATS[G.fid[j * G.nx + i]] || {}).piece]) continue;
      const x = (i + 0.5) * GRES, y = (j + 0.5) * GRES, d = Math.hypot(x - op.x, y - op.y) - GRES / 2;
      if (d <= R + CONTACTO && d < bd) { bd = d; best = [x, y]; }
    }
  return best;
}
const bloquea = k => G.cls[k] >= C_WALL && G.cls[k] <= C_LIGHT;
// Las celdas de la puerta (accesibles y contiguas) a la que pertenece el punto [x, y]
function celdasDePuerta([x, y]) {
  const k0 = Math.floor(y / GRES) * G.nx + Math.floor(x / GRES), vis = new Set([k0]), pila = [k0];
  while (pila.length) {
    const c = pila.pop(), i = c % G.nx, j = (c / G.nx) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj, q = jj * G.nx + ii;
      if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.ny || !G.acc[q] || vis.has(q)) continue;
      vis.add(q); pila.push(q);
    }
  }
  return [...vis].map(k => [(k % G.nx + 0.5) * GRES, ((k / G.nx | 0) + 0.5) * GRES]);
}
// ¿Está `o` a 2″ o menos de la puerta, sin nada que no sea la puerta entre los dos?
const junto = (o, celdas) => celdas.some(([x, y]) => Math.hypot(x - o.x, y - o.y) - opR(o) <= ALCANCE_PUERTA + 1e-9 && !gridWalk(o.x, o.y, x, y, k => bloquea(k) && !G.acc[k]));
// ¿Están `a` y `b` a lados distintos?: la recta entre los dos topa con la puerta o con el muro
const separados = (a, b) => !!gridWalk(a.x, a.y, b.x, b.y, bloquea);
// Enemigos contra los que `op` puede pelear en la puerta -> {ok, motivo, objetivos}
export function peleaEnPuerta(op, ops) {
  const no = motivo => ({ ok: false, motivo, objetivos: [] });
  if (!op || !G || !G.acc) return no('sinPuerta');
  const toca = puertaEnContacto(op);
  if (!toca) return no('sinPuerta');
  const celdas = celdasDePuerta(toca);
  const objetivos = ops.filter(o => o.alive && o.deployed !== false && !o.bajoTierra && o.team !== op.team && !(o.z > 0)
    && !enControl(op, o) && separados(op, o) && junto(o, celdas));
  return objetivos.length ? { ok: true, objetivos } : no('puertaSinEnemigo');
}

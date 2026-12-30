/**
 * Engagement range: two enemy operatives that see each other and whose bases are within control range of each
 * other (Kill Team: 1″, base edge to base edge) are engaged. A normal move can't end
 * there; only a Charge can, and a Charge must.
 */
import { BASE_R, CTRL } from '../config.js';
import { dist, gap3, opR } from './geometry.js';
import { ALTO_CONTROL, esAlto, vistaDeZona } from './control.js';
import { OPS } from './world.js';

// enemies of `team` that a base of radius r at (x, y), standing z inches up, would be engaged with
// (a wall between the two keeps them apart: see control.js)
export function foesNear(x, y, team, excludeId = null, r = BASE_R, z = 0) {
  const yo = excludeId ? OPS.find(o => o.id === excludeId) : null, alto = esAlto(yo);
  return OPS.filter(o => {
    if (o.alive && o.team !== team && !o.bajoTierra && (alto || esAlto(o))) {      // Red Terror: 1″ en horizontal y 6″ en vertical
      const dz = Math.abs((o.z || 0) - z), v = dz > 0.5 ? null : vistaDeZona(o, opR(o), r, z);
      return dist(x, y, o.x, o.y) - r - opR(o) <= CTRL + 1e-9 && dz <= ALTO_CONTROL && (!v || v.ve(x, y));
    }
    if (!o.alive || o.team === team || o.id === excludeId ||
      gap3(dist(x, y, o.x, o.y) - r - opR(o), Math.abs((o.z || 0) - z)) > CTRL + 1e-9) return false;
    const v = vistaDeZona(o, opR(o), r, z);
    return !v || v.ve(x, y);
  });
}
// every engaged pair on the board, [a, b] with a on team 0
export function engagements() {
  const out = [];
  for (const a of OPS) if (a.alive && a.team === 0)
    for (const b of foesNear(a.x, a.y, 0, a.id, opR(a), a.z || 0)) out.push([a, b]);
  return out;
}

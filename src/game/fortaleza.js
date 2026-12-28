/**
 * Combate urbano de Kill Zone Volkus: las dos reglas que dependen de estar dentro de una Fortaleza. Sin DOM.
 *  - Fortaleza compacta: un arma con Área, Ráfaga o Devastadora con distancia tiene también Letal 5+ si su blanco (cada uno por
 *    separado, también los secundarios) está por completo dentro de una Fortaleza y en el suelo o en un escalón de tiro.
 *  - Fortaleza guarnecida: quien contraataca desde dentro de una Fortaleza a un enemigo que no lo está resuelve primero.
 * «Por completo dentro» = toda la peana dentro del rectángulo que ocupa la pieza (sus cuatro muros lo cierran), en cualquier piso.
 */
import { MAP } from '../engine/world.js';
import { FEATS, GRES, tableroAPieza } from '../engine/grid.js';
import { opR } from '../engine/geometry.js';
import { FINE_PIECES } from '../data/fine-pieces.js';
import { VOLKUS_PIECES } from '../data/volkus-pieces.js';
import { ajustesArma, critDesde, defensorPrimero, devastadora, distanciaRegla } from '../engine/dice.js';

const esFortaleza = f => !!f && f.pi !== undefined && VOLKUS_PIECES.names[f.piece] === 'Stronghold';
export function enFortaleza(op) {
  if (!op || !MAP || !MAP.place) return false;
  const R = opR(op);
  return FEATS.some(f => {
    if (!esFortaleza(f)) return false;
    const [, x0, z0, nx, nz] = FINE_PIECES[f.piece], p = MAP.place[f.pi];
    for (let i = 0; i < 16; i++) {
      const t = i * Math.PI / 8, [u, v] = tableroAPieza(p, op.x + Math.cos(t) * R, op.y + Math.sin(t) * R);
      if (u < x0 || v < z0 || u > x0 + nx * GRES || v > z0 + nz * GRES) return false;
    }
    return true;
  });
}
const deArea = w => { const d = devastadora(w.rules); return distanciaRegla(w.rules, 'Blast') !== null || distanciaRegla(w.rules, 'Torrent') !== null || !!(d && d.dist); };
export const compacta = (w, b) => !!w && w.type === 'R' && !!b && !(b.z > 0) && deArea(w) && enFortaleza(b);
export const conCompacta = (w, b) => compacta(w, b) && critDesde(w.rules) > 5
  ? { ...w, rules: [...w.rules.filter(r => !r.startsWith('Lethal')), 'Lethal 5+'], compacta: true } : w;
ajustesArma.push((w, a, b, modo) => modo === 'disparo' ? conCompacta(w, b) : w);

export const guarnecida = (a, b) => enFortaleza(b) && !enFortaleza(a);
defensorPrimero.push(guarnecida);

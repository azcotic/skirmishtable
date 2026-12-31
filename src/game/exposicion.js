/**
 * Quién podría disparar a un agente si termina en un sitio: desde donde está cada enemigo ahora, y desde donde llegaría con su movimiento
 * si todavía no se ha activado (Reposicionarse, y Correr si le queda PA para Disparar: threatAllow). Es lo que delata a un agente oculto
 * pegado a un muro: el muro solo cubre si queda entre los dos, y al rival le basta con abrirse hacia un lado.
 *
 * Usa las rutas del mapa de amenazas (engine/threat.js) y juzga cada tiro como el juego (judgeShot). Las posiciones del enemigo se prueban
 * cada PASO pulgadas, así que un ángulo muy justo puede escaparse. No cuenta los ardides, las granadas ni las habilidades de movimiento.
 */
import { WPN } from '../config.js';
import { judgeShot } from '../engine/shots.js';
import { foesNear } from '../engine/engage.js';
import { opGap, opR } from '../engine/geometry.js';
import { layerZ } from '../engine/grid.js';
import { threatAllow, threatMapPasos } from '../engine/threat.js';
import { OPS } from '../engine/world.js';
import { agotada, alcanceArma, blancoValidoCon, buscadoraAplica } from './acciones.js';
import { esGranadaArma } from './granadas.js';
import { esXV } from './xv26.js';

const PASO = 0.7;
const armas = (e, movido) => (e.weapons || []).filter(k => {
  const w = WPN[k], r = w && w.rules || [];
  return w && w.type === 'R' && !esGranadaArma(k) && !r.includes('Explosive*') && !r.includes('Skytorch*') && !agotada(e, k)
    && !(movido && r.some(x => x.startsWith('Heavy') && x !== 'Heavy (Reposition only)'));
});

// Por qué el tiro vale contra alguien que esperaba estar a salvo
function motivo(sh, yo, w) {
  if (yo.order !== 'conceal') return 'trabarse';
  if (esXV(yo)) return 'sigilo';                 // a 3″ o menos los Campos de sigilo no valen: más lejos no habría tiro
  if (sh.range <= 2 + 1e-9) return 'cerca';
  if (buscadoraAplica(w, sh)) return 'buscadora';
  return sh.vantage ? 'altura' : sh.inCover ? 'regla' : 'angulo';
}
// El tiro de `e` a `yo` desde (x, y, z): { x, y, z, por, d } | null
function tiro(e, yo, ks, x, y, z) {
  const op = { ...e, x, y, z, order: 'engage' }, sh = judgeShot({ x, y, z, team: e.team, op }, yo);
  const k = ks.find(q => blancoValidoCon(WPN[q], sh));
  return k ? { x, y, z, por: motivo(sh, yo, WPN[k]), d: sh.range } : null;
}

// Generador (un `yield` cada pocas posiciones, para no parar la pantalla). `yo`: copia del agente donde terminaría, con su orden.
// -> { ahora: [{ e, x, y, z, por, d }], luego: [igual, desde donde se movería] }
export function* exposicion(yo) {
  const r = { ahora: [], luego: [] }, quedan = [];
  for (const e of OPS) {
    if (!e.alive || e.team === yo.team || e.bajoTierra || e.deployed === false) continue;
    const ks = armas(e, false);
    if (!ks.length) continue;
    const t = foesNear(e.x, e.y, e.team, yo.id, opR(e), e.z || 0).length ? null : tiro(e, yo, ks, e.x, e.y, e.z || 0);
    if (t) r.ahora.push({ e, ...t }); else if (e.ready) quedan.push(e);
    yield;
  }
  if (!quedan.length) return r;
  const mapa = yield* threatMapPasos(yo);
  for (const e of quedan) {
    const F = mapa.fields[mapa.foes.indexOf(e)], ks = armas(e, true), cap = threatAllow(e).close;
    if (!F || !ks.length || cap <= 0) continue;
    const alc = Math.max(...ks.map(k => alcanceArma(WPN[k]))), vistos = new Map();
    for (let k = 0; k < F.S0; k++) {
      if (!F.closed[k] || F.g[k] > cap + 1e-9) continue;
      const x = F.X(k), y = F.Y(k), l = F.lay(k), c = l + '|' + Math.round(x / PASO) + '|' + Math.round(y / PASO), v = vistos.get(c);
      if (!v || F.g[k] < v.g) vistos.set(c, { x, y, z: layerZ(l), g: F.g[k] });
    }
    let n = 0;
    for (const p of [...vistos.values()].sort((a, b) => a.g - b.g)) {
      if (++n % 6 === 0) yield;
      const aqui = { ...e, x: p.x, y: p.y, z: p.z };
      if (opGap(aqui, yo) > alc || opGap(aqui, yo) < 1) continue;
      if (OPS.some(o => o.alive && o.id !== e.id && o.id !== yo.id && !o.bajoTierra && Math.abs((o.z || 0) - p.z) < 1 && opGap(aqui, o) < 0)) continue;
      const t = tiro(e, yo, ks, p.x, p.y, p.z);
      if (!t || foesNear(p.x, p.y, e.team, yo.id, opR(e), p.z).length) continue;
      r.luego.push({ e, ...t });
      break;
    }
  }
  return r;
}

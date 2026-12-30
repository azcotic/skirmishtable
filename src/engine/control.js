/**
 * Zona de control: algo está en la zona de control de un agente si está a 1″ o menos de él Y es visible para él; entre agentes es
 * mutua. Dos enemigos con un muro en medio no están trabados. En Volkus, para esto, las puertas y las partes de menos de 2″ de alto
 * de las Fortalezas no tapan la vista.
 *
 * La vista se juzga por celdas de la cuadrícula (el centro de la celda de cada uno), así lo que ve quien planea una ruta y lo que se
 * comprueba al terminar el movimiento es siempre lo mismo, y da igual cuál de los dos pregunte.
 */
import { CTRL } from '../config.js';
import { dist, gap3, opGap, opR } from './geometry.js';
import { C_HEAVY, C_WALL, FEATS, G, GRES, gridWalk, SCAN_SLACK } from './grid.js';
import { VOLKUS_PIECES } from '../data/volkus-pieces.js';

// (ADENTRO se calcula al usarlo: estos módulos se importan en círculo y al cargar SCAN_SLACK puede no existir todavía)
const PUNTOS = 12, OJOS = 1.4, BAJO_FORTALEZA = 2;
const CIRCULO = Array.from({ length: PUNTOS }, (_, i) => [Math.cos(i * 2 * Math.PI / PUNTOS), Math.sin(i * 2 * Math.PI / PUNTOS)]);
const esFortaleza = f => !!f && f.pi !== undefined && VOLKUS_PIECES.names[f.piece] === 'Stronghold';
// ¿Tapa la celda k la vista entre dos que están a la altura `pie`?
function tapa(k, pie) {
  const c = G.cls[k];
  if ((c !== C_WALL && c !== C_HEAVY) || G.acc[k]) return false;
  const alto = G.zq[k] / 2 - pie;
  return alto >= OJOS && (alto >= BAJO_FORTALEZA || !esFortaleza(FEATS[G.fid[k]]));
}
// alguna línea libre entre las dos peanas, con cada una en el centro de su celda (el orden no importa: siempre se traza igual)
function seVen(ka, ra, kb, rb, pie) {
  const ADENTRO = 0.02 + SCAN_SLACK;
  if (kb < ka) return seVen(kb, rb, ka, ra, pie);
  const nx = G.nx, ax = (ka % nx + 0.5) * GRES, ay = ((ka / nx | 0) + 0.5) * GRES, bx = (kb % nx + 0.5) * GRES, by = ((kb / nx | 0) + 0.5) * GRES;
  const ia = Math.max(0, ra - ADENTRO), ib = Math.max(0, rb - ADENTRO), mira = k => tapa(k, pie);
  if (!gridWalk(ax, ay, bx, by, mira)) return true;
  for (const [c, s] of CIRCULO) for (const [d, t] of CIRCULO)
    if (!gridWalk(ax + ia * c, ay + ia * s, bx + ib * d, by + ib * t, mira)) return true;
  return false;
}

let memo = new Map(), deG = null;
export function olvidarControl() { memo.clear(); deG = G; }   // cambió el terreno (buildNav lo llama)
// Desde qué celdas una peana de radio R, a la altura z, vería a `o` {x, y, z?} de radio r estando en su zona de control.
// null: no hay nada cerca que tape, se ve desde todas. Si no: { ve(x, y), borde(x, y), orillas() }
export function vistaDeZona(o, r, R, z = 0) {
  if (!G) return null;
  if (deG !== G) olvidarControl();
  const nx = G.nx, ny = G.ny, ci = Math.floor(o.x / GRES), cj = Math.floor(o.y / GRES);
  if (ci < 0 || cj < 0 || ci >= nx || cj >= ny) return null;
  const pie = Math.min(z, o.z || 0), clave = `${ci},${cj},${r.toFixed(3)},${R.toFixed(3)},${pie}`;
  let m = memo.get(clave);
  if (m !== undefined) return m;
  const n = Math.ceil((r + R + CTRL) / GRES) + 2, i0 = Math.max(0, ci - n), i1 = Math.min(nx - 1, ci + n), j0 = Math.max(0, cj - n), j1 = Math.min(ny - 1, cj + n);
  let hay = false;
  for (let j = j0; j <= j1 && !hay; j++) for (let i = i0; i <= i1; i++) if (tapa(j * nx + i, pie)) { hay = true; break; }
  if (!hay) m = null;
  else {
    const w = i1 - i0 + 1, vistas = new Int8Array(w * (j1 - j0 + 1)), ko = cj * nx + ci;
    const celda = (i, j) => {
      if (i < i0 || j < j0 || i > i1 || j > j1) return true;
      const q = (j - j0) * w + i - i0;
      return (vistas[q] || (vistas[q] = seVen(j * nx + i, R, ko, r, pie) ? 1 : -1)) > 0;
    };
    const vecina = (i, j) => celda(i + 1, j) || celda(i - 1, j) || celda(i, j + 1) || celda(i, j - 1);
    let orillas = null;
    m = {
      ve: (x, y) => celda(Math.floor(x / GRES), Math.floor(y / GRES)),
      // la ve, o está pegada a una celda desde la que la ve: por ahí se entra a la zona desde detrás de un muro
      borde: (x, y) => { const i = Math.floor(x / GRES), j = Math.floor(y / GRES); return celda(i, j) || vecina(i, j); },
      // las celdas escondidas pegadas a una que sí ve, dentro del alcance de la zona -> [[x, y]]
      orillas: () => {
        if (orillas) return orillas;
        orillas = [];
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5) * GRES, y = (j + 0.5) * GRES, d = dist(x, y, o.x, o.y);
          if (d < r + R || d > r + R + CTRL || celda(i, j) || !vecina(i, j)) continue;
          orillas.push([x, y]);
        }
        return orillas;
      },
    };
  }
  if (memo.size > 600) memo.clear();
  memo.set(clave, m);
  return m;
}
// Enemigos cuya zona de control no estorba los movimientos de un agente (Machakado de la Peña de Noblez): (enemigo, agente) => true
export const noEstorba = [];
export const estorba = (enemigo, op) => !noEstorba.some(f => f(enemigo, op));
const loVe = (a, b, r) => { const v = vistaDeZona(b, r, opR(a), a.z || 0); return !v || v.ve(a.x, a.y); };
// ¿Están los agentes `a` y `b` cada uno en la zona de control del otro?
// Agentes enormes (Red Terror): su zona de control llega a 1″ en horizontal y 6″ en vertical, para él y contra él. (agente) => true
export const agenteAlto = [];
export const esAlto = op => !!op && agenteAlto.some(f => f(op));
export const ALTO_CONTROL = 6;
export const enControl = (a, b) => {
  if (!a.bajoTierra && !b.bajoTierra && (esAlto(a) || esAlto(b))) {
    const dz = Math.abs((a.z || 0) - (b.z || 0));
    return dist(a.x, a.y, b.x, b.y) - opR(a) - opR(b) <= CTRL + 1e-9 && dz <= ALTO_CONTROL && (dz > 0.5 || loVe(a, b, opR(b)));
  }
  return opGap(a, b) <= CTRL + 1e-9 && loVe(a, b, opR(b));
};
// ¿Está el punto o marcador `p` {x, y, z?} de radio `r` en la zona de control de `a`?
export const puntoEnControl = (a, p, r = 0) =>
  gap3(dist(a.x, a.y, p.x, p.y) - opR(a) - r, Math.abs((a.z || 0) - (p.z || 0))) <= CTRL + 1e-9 && loVe(a, p, r);

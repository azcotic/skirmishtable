/**
 * Los Caballeros del Delirio sobre el mapa (reglas en src/game/delirio.js; ventanas y tiradas en src/ui/delirio.js): El Decreto del Rey se propone
 * tocando un objetivo o un enemigo y se confirma con Colocar / Volver (src/ui/colocar.js); el marcador del Trono, la marca de la Bestia, los demás
 * estados de cada ficha y los botones de la barra (Grito de Locura y Carga Imparable).
 */
import { S, TEAMCOL } from '../config.js';
import { dist } from '../engine/geometry.js';
import { T } from '../i18n/es.js';
import { mayControl } from '../net/sync.js';
import { state } from '../state.js';
import * as D from '../game/delirio.js';
import { proponer } from './colocar.js';
import { esDeLaIA } from './control.js';
import { estadosDE, fijarDecreto, h, ofreceImparable, puedeGrito, usarGrito, usarImparable } from './delirio.js';
import { porQueNoActua } from './turno.js';
import { vista } from './vista.js';

const N = () => T.delirio;

/* ---------- colocar el Decreto ---------- */
let pide = null, cual = null;      // pide: { s, fin }; cual: la opción que se está enseñando
const acabar = ok => { const p = pide; pide = null; cual = null; state.mode = null; h.hint(T.ayuda.inicio); if (p) p.fin(ok); };
export const colocacionDecreto = {
  tipo: 'tronoDE', coste: () => N().gratis, nombre: () => cual ? (cual.obj ? N().elTrono : N().laBestia) : N().decreto,
  // siempre cae en lo más cercano al toque: un objetivo o un enemigo
  ajusta: (x, y) => { cual = pide ? D.opcionesDecreto(pide.s).sort((a, b) => dist(a.x, a.y, x, y) - a.r - (dist(b.x, b.y, x, y) - b.r))[0] || null : null; return cual ? [cual.x, cual.y] : [x, y]; },
  forma: () => cual ? { r: cual.r } : {},
  valida: () => cual ? null : N().decretoNada, detalle: () => cual ? (cual.obj ? N().tronoDetalle(h.nombreObjetivo(cual.obj.id)) : N().bestiaDetalle(cual.op.name)) : null,
  volver: () => acabar(false),
  hacer: () => { const s = pide && pide.s, d = cual; if (d) { h.snapshot(); fijarDecreto(s, d.id); } acabar(!!d); },
};
// Devuelve true si se colocó
export function pedirDecreto(s) {
  return new Promise(fin => {
    pide = { s, fin }; cual = null;
    state.target = null; state.mode = 'decretoDE';
    vista.aMapa2D(); h.hint(N().decretoPista);
    const ya = D.decretoDe(s), d = ya && (ya.obj || ya.op);
    if (d) proponer('decretoDE', d.x, d.y); else h.redibujar();
  });
}

/* ---------- lo que se ve ---------- */
// Siluetas propias, 24 × 24
const CORONA = 'M2 6l5 4.500L12 3l5 7.500L22 6l-2 12H4zM4 19.500h16V22H4z';
const CALAVERA = 'M12 2c5.200 0 8.500 3.400 8.500 8 0 2.600-1.200 4.500-3 5.600V19l-2 2h-1.800v-2.500h-1V21h-1.400v-2.500h-1V21H8.500l-2-2v-3.400c-1.800-1.100-3-3-3-5.600 0-4.600 3.300-8 8.500-8zM8.600 9a2.100 2.100 0 1 0 0 4.200 2.100 2.100 0 1 0 0-4.200zM15.400 9a2.100 2.100 0 1 0 0 4.200 2.100 2.100 0 1 0 0-4.200z';
const GARRAS = 'M4 2c1 7 2 13 4 20 1-7 0-14-4-20zM11 2c1 7 1 13 1 20 2-7 2-14-1-20zM18 2c0 7-1 13-3 20 4-6 5-13 3-20z';
const COPA = 'M5 3h14c0 6-2 9.500-5.500 10.500V18H17v3H7v-3h3.500v-4.500C7 12.500 5 9 5 3z';
const ONDAS = 'M3 9h4l6-5v16l-6-5H3zM16 8c2 2 2 6 0 8l-1-1c1-2 1-4 0-6zM19 5c4 4 4 10 0 14l-1-1c3-4 3-8 0-12z';
const DIBUJO = { bestia: CALAVERA, decreto: CORONA, eco: CORONA, frenesi: GARRAS, grito: ONDAS, ilusion: COPA };
// En la mesa, siempre a la vista: la Bestia sobre el enemigo, y a quien amplía el Decreto. Lo demás, en la franja del agente
const FONDO = { bestia: ['#8a1420', '#ffe08a', '♛'], eco: ['#6a4a12', '#ffe08a', '♕'], frenesi: ['#7a1f2a', '#ffd6c8', '✹'] };
export const marcasDE = op => estadosDE(op).filter(e => FONDO[e.id]).map(e => ({ lado: 'der', fill: FONDO[e.id][0], color: FONDO[e.id][1], d: DIBUJO[e.id], texto: '', glifo: FONDO[e.id][2], titulo: e.titulo }));
export const iconosDE = op => estadosDE(op).map(e => ({ k: 'de:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" fill-rule="evenodd" d="${DIBUJO[e.id]}"/></svg>`, ini: '', cls: 'enuso', titulo: e.titulo, texto: e.texto }));
// Mientras se elige la Bestia, un halo a su alrededor: el marcador queda debajo de su ficha
export function capasDE() {
  const p = state.propuesta, q = v => (v * S).toFixed(1);
  if (!p || p.modo !== 'decretoDE' || !cual || !cual.op) return [];
  const r = cual.r + 0.9;
  return [{ d: `M${q(cual.x - r)} ${q(cual.y)}a${q(r)} ${q(r)} 0 1 0 ${q(2 * r)} 0a${q(r)} ${q(r)} 0 1 0 ${q(-2 * r)} 0z`, fill: '#ffc02e', opacidad: 0.55, borde: '#8a1420', nombre: 'bestia' }];
}
// El marcador del Trono (board.js): una corona sobre el objetivo
export function dibujarTrono({ el, g: padre, px: P }, m) {
  const x = P(m.x), y = P(m.y), r = P(0.5), g = el('g', { 'pointer-events': 'none', 'data-trono': m.equipo ?? '' }, padre), k = r * 1.700 / 24;
  el('circle', { cx: x, cy: y, r: r + 4, fill: '#2a1408', stroke: TEAMCOL[m.equipo] || '#e8b83a', 'stroke-width': 3 }, g);
  el('path', { d: CORONA, fill: '#ffd24a', transform: `translate(${(x - 12 * k).toFixed(1)} ${(y - 12 * k).toFixed(1)}) scale(${k.toFixed(3)})` }, g);
}

/* ---------- los botones de la barra (accionesHooks.extra) ---------- */
export function botonesDE(op) {
  if (!op || !D.esDE(op) || !op.alive || !op.ready || !mayControl(op) || esDeLaIA(op.team) || h.enLinea() || porQueNoActua(op)) return [];
  const out = [], S = N().boton, pon = (id, hacer) => out.push({ id: 'de-' + id, ico: 'habilidad', corto: S[id][0], sub: T.acciones.ardidPM(1), title: S[id][1], hacer });
  if (puedeGrito(op)) pon('grito', () => usarGrito(op));
  if (ofreceImparable(op)) pon('imparable', () => usarImparable(op));
  return out;
}

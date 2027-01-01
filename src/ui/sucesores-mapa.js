/**
 * Los Sucesores Recuperadores sobre el mapa (reglas en src/game/sucesores.js; ventanas y tiradas en src/ui/sucesores.js): las fichas de Agravio y los
 * demás estados en cada ficha, el dibujo de sus cuatro marcadores y el botón de Los Ancestros nos observan en la barra.
 */
import { TEAMCOL } from '../config.js';
import { T } from '../i18n/es.js';
import { mayControl } from '../net/sync.js';
import * as S from '../game/sucesores.js';
import { esDeLaIA } from './control.js';
import { estadosRE, h, puedeAncestros, usarAncestros } from './sucesores.js';
import { porQueNoActua } from './turno.js';

const N = () => T.sucesores;
// Siluetas propias, 24 × 24
const PUNO = 'M4 9c0-1.500 1-2.500 2.500-2.500S9 7 9 7s.500-1.500 2.200-1.500S13.500 7 13.500 7s.600-1.200 2.200-1.200S18 7.500 18 7.500s2.500-.5 2.500 2.500v3.500C20.500 18 17.500 20.500 13 20.500c-5 0-7.500-2.500-8.500-6H3v-3zM6.500 10.500v2h11v-2z';
const ONDAS = 'M10.500 10h3l2.500 12h-3l-1-5-1 5H8zM12 5.500A2.500 2.500 0 1 1 12 10.500 2.500 2.500 0 1 1 12 5.500zM5.500 2l1.500 1.500a6.500 6.500 0 0 0 0 9L5.500 14a8.500 8.500 0 0 1 0-12zM18.500 2a8.500 8.500 0 0 1 0 12L17 12.500a6.500 6.500 0 0 0 0-9zM2 5l1 1L21 21l-1.500 1.500L1 6.500z';
const OJO = 'M2 12c4-6 16-6 20 0-4 6-16 6-20 0zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7z';
const RUNA = 'M11 2h2v6l5-4v3l-5 4v2l5-4v3l-5 4v6h-2v-6l-5-4V9l5 4v-2L6 7V4l5 4z';
const DIBUJO = { agravio: PUNO, interferido: ONDAS, avistado: OJO, ancestros: RUNA };
const FONDO = { agravio: '#9a3a12', interferido: '#3a4f78', avistado: '#1f6a68' };
// En la mesa, siempre a la vista: lo que cuelga de un enemigo (el Agravio, con su número). Lo demás, en la franja del agente
export const marcasRE = op => estadosRE(op).filter(e => FONDO[e.id]).map(e => ({ lado: 'der', fill: FONDO[e.id], color: '#fff0cc', d: e.n > 1 ? null : DIBUJO[e.id], texto: e.n > 1 ? String(e.n) : '', glifo: e.n > 1 ? `◎${e.n}` : '◎', titulo: e.titulo }));
export const iconosRE = op => estadosRE(op).map(e => ({ k: 're:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" fill-rule="evenodd" d="${DIBUJO[e.id]}"/></svg>`, ini: e.n || '', cls: 'enuso', titulo: e.titulo, texto: e.texto }));

/* ---------- los marcadores (board.js): el dibujo y, muy tenue, las 3″ en las que cuentan ---------- */
const MARCA = {
  ataqueRE: ['#e0603a', 'M3 2l3.500.500L17 13l2-2 1.500 1.500-2.800 2.800L22 19.600 19.600 22l-4.300-4.300-2.800 2.800L11 19l2-2L2.500 6.500z'],
  defensaRE: ['#4a90d8', 'M12 1l9 3v7.500c0 5.500-3.600 9.500-9 11.500-5.400-2-9-6-9-11.500V4zM12 4.500 6 6.500v5c0 3.700 2.300 6.500 6 8z'],
  escaneoRE: ['#58d0c0', OJO],
  vayrRE: ['#4ab0b8', 'M9 1h6v3h-2v2.200A8 8 0 1 1 11 6.200V4H9zM12 9a5 5 0 1 0 5 5h-5z'],
};
export const esMarcaRE = tipo => !!MARCA[tipo];
export function dibujarMarcaRE({ el, g: padre, px: P }, m) {
  const [color, d] = MARCA[m.tipo], x = P(m.x), y = P(m.y), r = P(m.r), g = el('g', { 'pointer-events': 'none', 'data-marca-re': m.tipo }, padre), k = r * 2.1 / 24;
  el('circle', { cx: x, cy: y, r: P(m.r + S.ALCANCE_MARCA), fill: color, 'fill-opacity': 0.07, stroke: color, 'stroke-width': 1.5, 'stroke-opacity': 0.45 }, g);
  el('circle', { cx: x, cy: y, r: r + 3, fill: '#1c150e', stroke: TEAMCOL[m.equipo] || color, 'stroke-width': 2.5 }, g);
  el('path', { d, fill: color, 'fill-rule': 'evenodd', transform: `translate(${(x - 12 * k).toFixed(1)} ${(y - 12 * k).toFixed(1)}) scale(${k.toFixed(3)})` }, g);
}

/* ---------- el botón de la barra (accionesHooks.extra) ---------- */
export function botonesRE(op) {
  if (!op || !S.esRE(op) || !op.alive || !op.ready || !mayControl(op) || esDeLaIA(op.team) || h.enLinea() || porQueNoActua(op) || !puedeAncestros(op)) return [];
  const [corto, title] = N().boton.ancestros;
  return [{ id: 're-ancestros', ico: 'habilidad', corto, sub: T.acciones.ardidPM(1), title, hacer: () => usarAncestros(op) }];
}

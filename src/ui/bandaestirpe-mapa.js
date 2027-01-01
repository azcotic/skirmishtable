/**
 * La Bandaestirpe Acechante sobre el mapa (reglas en src/game/bandaestirpe.js; ventanas y tiradas en src/ui/bandaestirpe.js): la presa marcada y los
 * demás estados en cada ficha, el dibujo del marcador de Pech'ra y los botones de la barra (Carne, Trofeo, Escabullirse y Hurtar).
 */
import { TEAMCOL } from '../config.js';
import { T } from '../i18n/es.js';
import { mayControl } from '../net/sync.js';
import { state } from '../state.js';
import * as B from '../game/bandaestirpe.js';
import { abreHurtar, alternarEscabullirse, cobrarTrofeo, comerCarne, estadosBA, h, hurtar, puedeEscabullirse } from './bandaestirpe.js';
import { esDeLaIA } from './control.js';
import { porQueNoActua } from './turno.js';

const N = () => T.bandaestirpe;
const MIRA = 'M11 1h2v3.100A8 8 0 0 1 19.900 11H23v2h-3.100A8 8 0 0 1 13 19.900V23h-2v-3.100A8 8 0 0 1 4.100 13H1v-2h3.100A8 8 0 0 1 11 4.100zM12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z';
const AVE = 'M12 8.500C9.500 4 5.500 3 1.500 4.500c2 1.200 3 2.800 3.500 5 .6 2.600 2.700 4.300 5.300 4.800L8.500 20l3.500-2 3.500 2-1.800-5.700c2.600-.5 4.700-2.200 5.300-4.800.5-2.200 1.500-3.800 3.500-5-4-1.500-8-.5-10.500 4z';
const DIBUJO = { presa: MIRA, venganza: 'M12 2l2.600 7.400L22 12l-7.400 2.600L12 22l-2.600-7.400L2 12l7.400-2.600z', pechra: AVE, victoria: 'M4 10v4h4l7 5V5L8 10zM17 8l4-3v3zM17 11h5v2h-5zM17 16l4 3v-3z', energia: 'M13 1L5 13h6l-2 10 10-13h-6z',
  vista: 'M2 12c4-6 16-6 20 0-4 6-16 6-20 0zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 1 0 0-7z', trofeo: 'M12 2C7 2 4 5.500 4 10c0 3 1.500 5 3.500 6V20h9v-4c2-1 3.500-3 3.500-6 0-4.500-3-8-8-8zM8.500 9a2 2 0 1 1 0 4 2 2 0 1 1 0-4zM15.500 9a2 2 0 1 1 0 4 2 2 0 1 1 0-4z', hurta: 'M7 11V5h2v5h1V3h2v7h1V4h2v7h1V7h2v8c0 4-2.500 6-6 6s-5-1.500-7-5l-2-4 2-1z' };
const FONDO = { presa: '#b5541a', venganza: '#9a2016', pechra: '#2f6b6b' };
// En la mesa, siempre a la vista: lo que cuelga de un enemigo. Lo demás, en la franja del agente
export const marcasBA = op => estadosBA(op).filter(e => FONDO[e.id]).map(e => ({ lado: 'der', fill: FONDO[e.id], color: '#fff0cc', d: DIBUJO[e.id], texto: '', glifo: '◎', titulo: e.titulo }));
export const iconosBA = op => estadosBA(op).map(e => ({ k: 'ba:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" fill-rule="evenodd" d="${DIBUJO[e.id]}"/></svg>`, ini: '', cls: 'enuso', titulo: e.titulo, texto: e.texto }));

// El marcador de Pech'ra (board.js): un ave con las alas abiertas y, muy tenue, la zona de control en la que cuenta
export function dibujarPechra({ el, g: padre, px: P }, m) {
  const x = P(m.x), y = P(m.y), r = P(m.r), g = el('g', { 'pointer-events': 'none', 'data-pechra': m.id || 'nuevo' }, padre), k = r * 2.300 / 24;
  el('circle', { cx: x, cy: y, r: P(m.r + 1), fill: '#e0a020', 'fill-opacity': 0.08, stroke: '#e0a020', 'stroke-width': 1.5, 'stroke-opacity': 0.5 }, g);
  el('circle', { cx: x, cy: y, r: r + 3, fill: '#14210e', stroke: TEAMCOL[m.equipo] || '#e0a020', 'stroke-width': 2.5 }, g);
  el('path', { d: AVE, fill: '#ffd890', transform: `translate(${(x - 12 * k).toFixed(1)} ${(y - 12 * k).toFixed(1)}) scale(${k.toFixed(3)})` }, g);
}

/* ---------- los botones de la barra (accionesHooks.extra) ---------- */
export function botonesBA(op) {
  if (!op || !B.esBA(op) || !op.alive || !op.ready || !mayControl(op) || esDeLaIA(op.team) || h.enLinea() || porQueNoActua(op)) return [];
  const out = [], S = N().boton, pon = (id, ico, sub, hacer, mas = {}) => out.push({ id: 'ba-' + id, ico, corto: S[id][0], sub, title: S[id][1], hacer, ...mas });
  if (B.puedeCarne(op)) pon('carne', 'habilidad', B.listoBA(op) ? N().listoCorto : N().unaPorPI, () => comerCarne(op));
  if (puedeEscabullirse(op)) pon('escabullirse', 'habMover', T.acciones.ardidPM(1), () => alternarEscabullirse(op), { activo: state.escabulleBA === op.id, explica: true });
  if (B.puedeTrofeo(op)) pon('trofeo', 'habilidad', N().unaPorBatalla, () => cobrarTrofeo(op));
  if (abreHurtar(op).length) pon('hurtar', 'habilidad', T.acciones.ardidPM(1), () => hurtar(op));
  return out;
}

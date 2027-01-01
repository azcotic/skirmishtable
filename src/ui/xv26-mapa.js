/**
 * Las Exoarmaduras XV26 Sigilo sobre el mapa (reglas en src/game/xv26.js; ventanas y tiradas en src/ui/xv26.js): colocar el marcador de
 * Emboscada (Colocar / Volver; hasta confirmar no se gasta el PM), su dibujo y el de la baliza, las marcas de las fichas (en sigilo, marcado,
 * qué Certera da Kauyon) y el botón de Propulsores al máximo.
 */
import { TEAMCOL } from '../config.js';
import { T } from '../i18n/es.js';
import { dist } from '../engine/geometry.js';
import * as X from '../game/xv26.js';
import { alternarPropulsores, colocarEmboscada, estadosXV, h, propulsoresAhora } from './xv26.js';
import { vista } from './vista.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { mayControl } from '../net/sync.js';
import { porQueNoActua } from './turno.js';
import { sonar } from './sonido.js';

const N = () => T.xv26;

/* =========================================== el marcador de Emboscada =========================================== */
let pide = null;                                        // { s, fin }: quién coloca y qué hacer al acabar
// Promesa: true si lo colocó, false si volvió atrás
export function pedirEmboscada(s) {
  if (!X.sitiosEmboscada(s).length) { h.hint(N().emboscadaSinSitio); return Promise.resolve(false); }
  return new Promise(fin => {
    pide = { s, fin };
    state.sel = null; state.target = null; state.mode = 'emboscadaXV';
    h.hint(N().emboscadaPista);
    vista.aMapa2D(); h.redibujar();
  });
}
const cerrar = ok => { const p = pide; pide = null; state.mode = null; h.hint(T.ayuda.inicio); if (p) p.fin(ok); };
export const colocacionEmboscada = {
  tipo: 'emboscadaXV', nombre: () => T.marcadores.emboscadaXV, coste: () => T.colocar.pm(1),
  ajusta: (x, y) => {
    if (!pide || !X.motivoEmboscada(pide.s, x, y)) return [x, y];
    let mejor = [x, y], dm = 1.6;
    for (const q of X.sitiosEmboscada(pide.s)) { const d = dist(q[0], q[1], x, y); if (d < dm) { dm = d; mejor = q; } }
    return mejor;
  },
  valida: (x, y) => { const m = pide && X.motivoEmboscada(pide.s, x, y); return m ? N().emboscadaNo[m] : null; },
  zonas: () => pide ? X.sitiosEmboscada(pide.s).map(([x, y]) => [x - 0.25, y - 0.25, 0.5, 0.5]) : [],
  hacer: (x, y) => { if (!pide) return; const ok = colocarEmboscada(pide.s, x, y); if (ok) sonar('ardid'); cerrar(ok); },
  volver: () => cerrar(false),
};
// La computadora: donde más enemigos podrían acabar, en su mitad y cerca de un objetivo o de la línea del centro
export function emboscadaSola(s) {
  const l = X.sitiosEmboscada(s), r = X.rivales(s);
  if (!l.length || !r.length) return false;
  const vale = ([x, y]) => r.reduce((v, e) => { const d = dist(x, y, e.x, e.y); return v + (d < 9 ? 9 - d : 0); }, 0) + Math.random();
  const mejor = l.map(p => [p, vale(p)]).sort((a, b) => b[1] - a[1])[0][0];
  return colocarEmboscada(s, ...mejor);
}

/* =========================================== el dibujo =========================================== */
const MIRA = 'M12 2v5M12 17v5M2 12h5M17 12h5';
// El marcador de Emboscada (board.js): una mira y, muy tenue, sus 2″
export function dibujarEmboscada({ el, g: padre, px: P }, m) {
  const x = P(m.x), y = P(m.y), r = P(m.r), col = TEAMCOL[m.equipo] || '#ffb04a', g = el('g', { 'pointer-events': 'none', 'data-emboscada': m.id || 'nuevo' }, padre);
  el('circle', { cx: x, cy: y, r: P(m.r + X.ALCANCE_EMBOSCADA), fill: '#ffb04a', 'fill-opacity': 0.08, stroke: '#ffb04a', 'stroke-width': 1.5, 'stroke-opacity': 0.55 }, g);
  el('circle', { cx: x, cy: y, r: r + 3, fill: '#0d1418', stroke: col, 'stroke-width': 2.5 }, g);
  const k = r * 2.1 / 24;
  const t = `translate(${(x - 12 * k).toFixed(1)} ${(y - 12 * k).toFixed(1)}) scale(${k.toFixed(3)})`;
  el('circle', { cx: 12, cy: 12, r: 6.5, fill: 'none', stroke: '#ffd89a', 'stroke-width': 2.4, transform: t }, g);
  el('path', { d: MIRA, fill: 'none', stroke: '#ffd89a', 'stroke-width': 2.4, 'stroke-linecap': 'round', transform: t }, g);
}
const OJO = 'M2 12c4-6 16-6 20 0-1.6 2.400-4.400 4-7.200 4.400L8.200 9.800a4.500 4.500 0 0 0 5.600 6.700C9 17 4.400 15.200 2 12zM3.200 4.600l1.700-1.700 16 16-1.700 1.700z';
const PUNTO = 'M12 3l2.400 6.600L21 12l-6.600 2.400L12 21l-2.400-6.600L3 12l6.600-2.400z';
const DIBUJO = { sigilo: OJO, telemetria: PUNTO, marcado: PUNTO, fotones: 'M12 1l2 7 7-2-5 5 5 5-7-2-2 7-2-7-7 2 5-5-5-5 7 2z', libre: 'M4 8h16v3H4zM9 11h6v5H9zM11 16h2v5h-2z', vinculo: 'M7 8a4 4 0 1 0 0 8h4v-2H7a2 2 0 1 1 0-4h4V8zM17 8h-4v2h4a2 2 0 1 1 0 4h-4v2h4a4 4 0 1 0 0-8z' };
const FONDO = { sigilo: '#24424a', telemetria: '#c22a14', marcado: '#8a3a1c', fotones: '#7a6a1c', libre: '#2f5b6b', kauyon: '#b5741a' };
// Lo de los enemigos (marcado, Certera de Kauyon) solo mientras eliges qué hacer con una XV26, o en la ficha elegida
const seVe = (op, e) => ['sigilo', 'fotones', 'libre', 'telemetria'].includes(e.id) || (e.id !== 'vinculo' && !!state.sel && (state.sel === op || (X.esXV(state.sel) && state.sel.team !== op.team)));
export const marcasXV = op => estadosXV(op).filter(e => seVe(op, e)).map(e => ({ lado: e.id === 'sigilo' ? 'izq' : 'der', fill: FONDO[e.id], color: '#e9fbff',
  d: DIBUJO[e.id] || null, texto: e.id === 'kauyon' ? String(e.n) : '', glifo: e.id === 'kauyon' ? 'C' + e.n : '◌', titulo: e.titulo }));
// Para la franja del agente elegido: los mismos estados, como iconos que se explican al tocarlos
const MIRILLA = 'M11 1h2v3.100A8 8 0 0 1 19.900 11H23v2h-3.100A8 8 0 0 1 13 19.900V23h-2v-3.100A8 8 0 0 1 4.100 13H1v-2h3.100A8 8 0 0 1 11 4.100zM12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z';
export const iconosXV = op => estadosXV(op).map(e => ({ k: 'xv:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" fill-rule="evenodd" d="${DIBUJO[e.id] || MIRILLA}"/></svg>`, ini: e.n || '', cls: 'enuso', titulo: e.titulo, texto: e.texto }));

/* =========================================== los botones de la barra (accionesHooks.extra) =========================================== */
export function botonesXV(op) {
  if (!op || !X.esXV(op) || !op.alive || !op.ready || !mayControl(op) || esDeLaIA(op.team) || porQueNoActua(op) || h.enLinea() || !propulsoresAhora(op)) return [];
  return [{ id: 'propulsores', ico: 'volar', corto: N().propulsoresCorto, sub: T.acciones.ardidPM(1), explica: true, title: N().propulsoresTitulo, activo: state.propulsores === op.id, hacer: () => alternarPropulsores(op) }];
}

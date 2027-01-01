/**
 * Los Rastreadores sobre el mapa (reglas en src/game/rastreadores.js; ventanas y tiradas en src/ui/rastreadores.js): las fichas de marcador
 * telemétrico y los demás estados en cada agente, el alcance del Inhibidor de gravedad, la nota de lo que frena al moverse y el botón de
 * Veterano del Aguerrido.
 */
import { T, pulg } from '../i18n/es.js';
import { opR, px } from '../engine/geometry.js';
import { OPS } from '../engine/world.js';
import { mayControl } from '../net/sync.js';
import { state } from '../state.js';
import * as X from '../game/rastreadores.js';
import { alternarVeterano, arteDelPI, estadosRA, puedeVeterano } from './rastreadores.js';
import { esDeLaIA } from './control.js';
import { porQueNoActua } from './turno.js';

const N = () => T.rastreadores;
const MIRA = 'M11 1h2v3.100A8 8 0 0 1 19.900 11H23v2h-3.100A8 8 0 0 1 13 19.900V23h-2v-3.100A8 8 0 0 1 4.100 13H1v-2h3.100A8 8 0 0 1 11 4.100zM12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z';
const DIBUJO = { marcas: MIRA, montka: 'M4 4l8 8-8 8v-4l4-4-4-4zM12 4l8 8-8 8v-4l4-4-4-4z', kauyon: 'M2 12c4-6 16-6 20 0-1.600 2.400-4.400 4-7.200 4.400L8.200 9.800a4.500 4.500 0 0 0 5.600 6.700C9 17 4.400 15.200 2 12z', induccion: 'M13 1L5 13h6l-2 10 10-13h-6z',
  acelera: 'M13 1L5 13h6l-2 10 10-13h-6z', gravedad: 'M11 2h2v12l4-4 1.500 1.500L12 18l-6.500-6.500L7 10l4 4zM4 20h16v2H4z', vinculo: 'M7 8a4 4 0 1 0 0 8h4v-2H7a2 2 0 1 1 0-4h4V8zM17 8h-4v2h4a2 2 0 1 1 0 4h-4v2h4a4 4 0 1 0 0-8z', piloto: 'M4 8h16v3H4zM9 11h6v5H9zM11 16h2v5h-2z' };
const FONDO = { marcas: '#c22a14', induccion: '#2f6b8a', acelera: '#2f6b8a', gravedad: '#5a3f8a', piloto: '#2f5b6b' };
// En la mesa, siempre a la vista: las fichas (con su número), la gravedad que lo frena y el dron con su campo encendido. Lo demás, en la franja
export const marcasRA = op => estadosRA(op).filter(e => FONDO[e.id]).map(e => ({ lado: 'der', fill: FONDO[e.id], color: '#fff3e0', d: e.n ? null : DIBUJO[e.id], texto: e.n ? String(e.n) : '', glifo: e.n ? `◎${e.n}` : '◌', titulo: e.titulo }));
export const iconosRA = op => estadosRA(op).map(e => ({ k: 'ra:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" fill-rule="evenodd" d="${DIBUJO[e.id] || MIRA}"/></svg>`, ini: e.n || '', cls: 'enuso', titulo: e.titulo, texto: e.texto }));

// Hasta dónde llega un círculo de r pulgadas alrededor de la peana de `o`, en px del mapa
const circulo = (o, r) => { const x = px(o.x), y = px(o.y), R = px(opR(o) + r); return `M${(x - R).toFixed(1)} ${y.toFixed(1)}a${R.toFixed(1)} ${R.toFixed(1)} 0 1 0 ${(2 * R).toFixed(1)} 0a${R.toFixed(1)} ${R.toFixed(1)} 0 1 0 ${(-2 * R).toFixed(1)} 0z`; };
// El Inhibidor de gravedad (6″) y el campo del acelerador (3″): solo con el dron elegido, o mientras mueves a alguien a quien frena
export function capasRA() {
  const s = state.sel, out = [];
  if (!s || !s.alive) return out;
  for (const d of OPS) {
    if (!X.enMesa(d)) continue;
    if (X.claveRA(d) === 'antigravedad' && (d === s || (d.team !== s.team && mayControl(s) && !esDeLaIA(s.team) && s.ready))) out.push({ d: circulo(d, X.ALCANCE_GRAVEDAD), fill: '#8a62d0', opacidad: 0.13, borde: '#b294ec', nombre: N().estado.gravedad[0] });
    if (X.claveRA(d) === 'acelerador' && (d === s || (X.acelerando(d) && X.esRA(s) && d.team === s.team))) out.push({ d: circulo(d, X.ALCANCE_ESCOLTA), fill: '#5ab4d8', opacidad: 0.13, borde: '#8fd4ee', nombre: N().estado.acelera[0] });
  }
  return out;
}
// La barra del destino: lo que se gasta de más por moverse cerca del MV33 enemigo (d.gravedad lo pone input.js)
export const notaDestinoRA = d => d && d.gravedad ? N().gravedad(pulg(d.gravedad)) : '';

export function botonesRA(op) {
  if (!op || !X.esRA(op) || !mayControl(op) || esDeLaIA(op.team) || porQueNoActua(op) || !puedeVeterano(op)) return [];
  const otro = arteDelPI(op.team) === 'montka' ? 'kauyon' : 'montka';
  return [{ id: 'veterano', ico: 'habilidad', corto: N().arte[otro], sub: N().veteranoCorto, explica: true, title: N().veteranoTitulo(N().arte[otro]), activo: X.arteDe(op) === otro, hacer: () => alternarVeterano(op) }];
}

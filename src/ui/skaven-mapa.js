/**
 * La Marea Skaven sobre el mapa (reglas en src/game/skaven.js; ventanas y tiradas en src/ui/skaven.js): los estados en cada ficha y los botones de
 * Voluntad de la Rata Cornuda y Estofado Skaven en la barra, antes de la primera acción.
 */
import { T } from '../i18n/es.js';
import { mayControl } from '../net/sync.js';
import * as S from '../game/skaven.js';
import { esDeLaIA } from './control.js';
import { costeVoluntad, estadosSK, h, puedeEstofado, puedeVoluntad, usarEstofado, usarVoluntad } from './skaven.js';
import { porQueNoActua } from './turno.js';

const N = () => T.skaven;
// Siluetas propias, 24 × 24
const ESCUDO_ROTO = 'M12 1l9 3v7.500c0 5.500-3.600 9.500-9 11.500-5.400-2-9-6-9-11.500V4zM13 4l-3.500 6 4 1.500L10 19l7-9-4.500-1.500L15 4.600z';
const FLECHA = 'M2 9h11V4l9 8-9 8v-5H2z';
const RATA = 'M3 14c0-5 4-8 9-8 2 0 3 .5 4.500 1.500L19 6l.5 3c1.500 1.200 2.500 2.700 2.500 4.500l-4 2.500H9c-1 2 1 3 3 3v2c-5 0-7-2.500-5.500-5.500C4.500 15.500 3 15 3 14zM18 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z';
const LLAMA = 'M12 1c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2.500 3 4.500 1.500-2 2-5 1-9.500zM12 14c-1.500 1.500-2 2.300-2 3.500a2 2 0 0 0 4 0c0-1.200-.5-2-2-3.500z';
const OLLA = 'M5 9h14v2h2v2h-2c0 5-2.500 8-7 8s-7-3-7-8H3v-2h2zM8 2h2v5H8zM13 3h2v4h-2z';
const DIBUJO = { marchita: ESCUDO_ROTO, ruina: FLECHA, acorralada: RATA, consume: LLAMA, sobrecarga: LLAMA, estofado: OLLA };
const FONDO = { marchita: '#4a7a1e' };
// En la mesa, siempre a la vista: lo que le cuelga a un enemigo (Marchitar). Lo demás, en la franja del agente
export const marcasSK = op => estadosSK(op).filter(e => FONDO[e.id]).map(e => ({ lado: 'der', fill: FONDO[e.id], color: '#eaffc8', d: DIBUJO[e.id], texto: '', glifo: '◈', titulo: e.titulo }));
export const iconosSK = op => estadosSK(op).map(e => ({ k: 'sk:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" fill-rule="evenodd" d="${DIBUJO[e.id]}"/></svg>`, ini: '', cls: 'enuso', titulo: e.titulo, texto: e.texto }));

export function botonesSK(op) {
  if (!op || !S.esSK(op) || !op.alive || !op.ready || !mayControl(op) || esDeLaIA(op.team) || h.enLinea() || porQueNoActua(op)) return [];
  const out = [], B = N().boton;
  if (puedeVoluntad(op)) { const c = costeVoluntad(op); out.push({ id: 'sk-voluntad', ico: 'habilidad', corto: B.voluntad[0], sub: c ? T.acciones.ardidPM(c) : T.mover.destino.gratis, title: B.voluntad[1], hacer: () => usarVoluntad(op) }); }
  if (puedeEstofado(op)) out.push({ id: 'sk-estofado', ico: 'habCombate', corto: B.estofado[0], sub: B.estofado[2], title: B.estofado[1], hacer: () => usarEstofado(op) });
  return out;
}

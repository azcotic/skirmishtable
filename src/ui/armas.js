/**
 * Cómo se enseña un arma en toda la app: su dibujo (scripts/ardides-sprites.mjs, claves «w/Nombre») sobre el camuflaje del comando, y el
 * modo que su nombre trae entre paréntesis («Bólter pesado (concentrado)») siempre a la vista, en un rótulo aparte que no se recorta.
 */
import { WPN } from '../config.js';
import { KINDS } from '../engine/world.js';
import { ICONO } from './iconos.js';
import { spriteArma } from './sprites.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// «Rifle de plasma (sobrecarga)» → { base: 'Rifle de plasma', modo: 'sobrecarga' }
export function partesArma(nombre) {
  const m = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(nombre);
  return m ? { base: m[1], modo: m[2] } : { base: nombre, modo: '' };
}
const comandoDe = op => (KINDS[op && op.kind] || {}).comando;
// w: el arma; idComando: de qué comando es. Sin dibujo propio, el icono de disparo o de combate
export const iconoArma = (w, idComando, suelta) => spriteArma(partesArma(w.name).base, idComando, suelta) || (w.type === 'R' ? ICONO.distancia : ICONO.cuerpo);
export const iconoArmaDe = (op, w, suelta) => iconoArma(w, comandoDe(op), suelta);
const rotulo = modo => modo ? `<i class="ar-modo">${esc(modo)}</i>` : '';
// el nombre con su modo en un rótulo
export const nombreArma = w => { const { base, modo } = partesArma(w.name); return `<span class="ar-nom">${esc(base)}</span>${modo ? ' ' + rotulo(modo) : ''}`; };
// para un botón de la barra: el dibujo, el rótulo del modo y el nombre
export function botonArma(op, k) {
  const w = WPN[k], { base, modo } = partesArma(w.name);
  return { dibujo: iconoArmaDe(op, w, true), modo: rotulo(modo), corto: base };
}

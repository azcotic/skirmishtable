/**
 * Puertas marcadas por el usuario con el editor de la app (?editor=puertas, src/ui/editorpuertas.js).
 * Se guardan en el navegador (localStorage) y se aplican al construir el mundo; mientras no estén en
 * src/data/volkus-puertas.js (PUERTAS_PIEZA), son las que valen. Sin DOM: el motor las lee desde aquí.
 *
 * Forma: { clave de pieza: [[x0, z0, x1, z1], ...] } en el marco del trazado de la pieza (ver volkus-puertas.js).
 * Exportar/importar: JSON { "version": 1, "piezas": { ... } }, o el código `export const PUERTAS_PIEZA = { ... };`.
 */
import { PUERTAS_PIEZA } from './volkus-puertas.js';

export const CLAVE_PUERTAS = 'skirmishtable.puertas';
let usuario = null;

const rect = r => Array.isArray(r) && r.length === 4 && r.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000)
  && r[0] < r[2] && r[1] < r[3];
const redondea = r => r.map(n => +n.toFixed(3));
// Deja solo claves de pieza y rectángulos válidos (de cualquier fuente: almacenamiento, importación)
export function limpiarPuertas(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, lista] of Object.entries(o)) {
    if (!/^[0-9A-Za-z]{8,32}$/.test(k) || !Array.isArray(lista)) continue;
    const v = lista.filter(rect).map(redondea);
    if (v.length) out[k] = v;
  }
  return out;
}
export function puertasUsuario() {
  if (usuario) return usuario;
  usuario = {};
  try { usuario = limpiarPuertas(JSON.parse(localStorage.getItem(CLAVE_PUERTAS) || '{}')); } catch (e) { /* sin almacenamiento */ }
  return usuario;
}
// Sustituye las puertas del usuario (y las guarda en el navegador si puede)
export function fijarPuertasUsuario(o) {
  usuario = limpiarPuertas(o);
  try { localStorage.setItem(CLAVE_PUERTAS, JSON.stringify(usuario)); } catch (e) { /* sin almacenamiento */ }
  return usuario;
}
export const puertasDePieza = k => [...(PUERTAS_PIEZA[k] || []), ...(puertasUsuario()[k] || [])];

// Todas (repositorio + usuario), sin repetir: lo que hay que pegar en volkus-puertas.js
export function todasLasPuertas() {
  const out = {};
  for (const k of new Set([...Object.keys(PUERTAS_PIEZA), ...Object.keys(puertasUsuario())])) {
    const v = [];
    for (const r of puertasDePieza(k)) if (!v.some(q => q.every((n, i) => Math.abs(n - r[i]) < 1e-6))) v.push(r);
    if (v.length) out[k] = v;
  }
  return out;
}
// JSON listo para guardar o pasar a otra persona
export const exportarJSON = o => JSON.stringify({ version: 1, piezas: limpiarPuertas(o) }, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, '[$1, $2, $3, $4]');
// Código listo para pegar en src/data/volkus-puertas.js (sustituye el objeto PUERTAS_PIEZA)
export function exportarCodigo(o) {
  const l = Object.entries(limpiarPuertas(o)).map(([k, v]) => `  "${k}": [${v.map(r => `[${r.join(', ')}]`).join(', ')}],`);
  return `export const PUERTAS_PIEZA = {\n${l.join('\n')}\n};\n`;
}
// Lee lo que se exportó (JSON o código). -> {ok: true, piezas} | {ok: false, error: 'vacio'|'ilegible'|'sinPuertas'}
export function importarPuertas(texto) {
  const t = String(texto || '').trim();
  if (!t) return { ok: false, error: 'vacio' };
  let datos;
  try {
    const i = t.indexOf('{'), j = t.lastIndexOf('}');
    if (i < 0 || j < i) throw new Error('sin objeto');
    let cuerpo = t.slice(i, j + 1);
    try { datos = JSON.parse(cuerpo); } catch (e) {
      cuerpo = cuerpo.replace(/([{,]\s*)([A-Za-z0-9_]+)\s*:/g, '$1"$2":').replace(/,(\s*[}\]])/g, '$1');   // claves sin comillas y comas finales
      datos = JSON.parse(cuerpo);
    }
  } catch (e) { return { ok: false, error: 'ilegible' }; }
  const piezas = limpiarPuertas(datos && datos.piezas && typeof datos.piezas === 'object' ? datos.piezas : datos);
  return Object.keys(piezas).length ? { ok: true, piezas } : { ok: false, error: 'sinPuertas' };
}

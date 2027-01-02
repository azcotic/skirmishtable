/**
 * Asistencias en combate (regla básica): cada otro agente amigo que tiene al enemigo de ese combate en su zona de control, y a ningún
 * otro enemigo, mejora en 1 el Impactar de las armas de combate. Vale para el que combate y para el que contraataca.
 */
import { OPS } from '../engine/world.js';
import { ajustesArma } from '../engine/dice.js';
import { enZonaDeControl } from './acciones.js';

// Reglas por las que nadie puede asistir contra `b` (Especialistas en asedios): (b) => true
export const sinAsistirContra = [];
// Agentes que no asisten a nadie (Equipo de Arma Pesada de la Marea Skaven): (agente) => true
export const sinAsistir = [];
const presente = o => o.alive && o.deployed !== false && !o.bajoTierra;
export function asistentes(a, b, ops = OPS) {
  if (!a || !b || sinAsistirContra.some(f => f(b))) return [];
  return ops.filter(o => o.id !== a.id && o.team === a.team && presente(o) && !sinAsistir.some(f => f(o))).filter(o => {
    const z = enZonaDeControl(o, ops);
    return z.length === 1 && z[0].id === b.id;
  });
}
export function conAsistencia(w, a, b) {
  const n = w && w.type === 'M' && !w.asiste ? asistentes(a, b).length : 0;
  return n ? { ...w, hit: w.hit - n, asiste: n } : w;      // el tope de 2+ lo pone effHit, tras sumar la lesión
}
ajustesArma.push((w, a, b, modo) => (modo === 'combate' || modo === 'contraataque' ? conAsistencia(w, a, b) : w));

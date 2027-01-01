/**
 * Equipos guardados (sin DOM): la lista de equipos que el jugador guarda en su teléfono y su validación.
 * Se guarda en localStorage con la clave `skirmishtable.equipos` como { v: 1, equipos: [...] }.
 * Todo acceso al almacenamiento va con try/catch (modo privado, bloqueado o lleno): si falla, nada se rompe y las
 * funciones devuelven { ok: false, motivo }. Un JSON roto o de otra versión se ignora sin borrarlo (y no se pisa).
 * Un equipo (y también un recomendado, ver `recomendadosDe` en src/data/teams/index.js) tiene esta forma:
 *   { id, nombre, comando, creado, base?, agentes: [claves en orden], armas: { índice: clave de arma },
 *     faccion: { índice de agente: { id de la elección: id de la opción } }, equipo: [ids], granadas: { esp, exp },
 *     tacticas: [primaria, secundaria] | [], saurios: [Asterismo, Formación] | [null, null] }
 */
import { comandoPorId, eleccionesDe, validarComando } from '../data/teams/index.js';
import { topeEquipo, todoElEquipo } from './equipo.js';

export const CLAVE = 'skirmishtable.equipos';
export const VERSION = 1;
export const MAX_EQUIPOS = 20;
export const MAX_NOMBRE = 40;
const COMANDO_SAURIOS = '3272457903';

/* ---------- validación ---------- */
const entero = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
// ¿Cumple el equipo las reglas de su comando? Devuelve { ok, errores } con códigos (los textos, en es.js):
// ["comando"] · ["agente", clave] · ["faltan"|"sobran", n] · ["requiere", nombre] · ["maximo", nombre, max] · ["repetido", clave]
// · ["faccion", id] · ["falta", id de la elección, índice] · ["opcion", id, índice] · ["opcionRepetida", id, opción] ·
// ["equipo", id] · ["equipoLleno"] · ["granadas"] · ["tacticas"] · ["saurios"] · ["arma", índice] · ["nombre"]
// ctx.saurios = { asterismos, formaciones } (src/ui/saurios-plan.js) para comprobar el plan de los Saurios de Lustria.
export function validarEquipo(eq, ctx = {}) {
  const errores = [];
  if (!eq || typeof eq !== 'object') return { ok: false, errores: [['equipo']] };
  const c = comandoPorId(eq.comando);
  if (!c) return { ok: false, errores: [['comando']] };
  if (typeof eq.nombre !== 'string' || !eq.nombre.trim() || eq.nombre.length > MAX_NOMBRE) errores.push(['nombre']);
  const ag = Array.isArray(eq.agentes) ? eq.agentes : [];
  if (!Array.isArray(eq.agentes)) errores.push(['faltan', c.composicion ? c.composicion.selecciones : 6]);
  const malos = ag.filter(k => typeof k !== 'string' || !c.agentes[k]);
  for (const k of malos) errores.push(['agente', String(k)]);
  if (!malos.length && Array.isArray(eq.agentes)) errores.push(...validarComando(c, ag).errores);

  // elecciones de facción: cada agente que debe elegir, una opción válida; las "únicas" no se repiten en el comando
  const faccion = eq.faccion && typeof eq.faccion === 'object' ? eq.faccion : {};
  for (const [i, el] of Object.entries(faccion))
    if (!entero(+i, 0, ag.length - 1) || !el || typeof el !== 'object') errores.push(['faccion', i]);
  if (!malos.length) for (const e of eleccionesDe(c.id)) {
    const usadas = [];
    ag.forEach((k, i) => {
      if (!e.agentes.includes(k)) return;
      const id = (faccion[i] || {})[e.id];
      if (id === undefined) return errores.push(['falta', e.id, i]);
      if (!e.opciones.some(o => o.id === id)) return errores.push(['opcion', e.id, i]);
      if (e.unica && usadas.includes(id)) errores.push(['opcionRepetida', e.id, id]);
      if (e.distinta && eleccionesDe(c.id).some(q => q.id < e.id && q.distinta === e.distinta && (faccion[i] || {})[q.id] === id)) errores.push(['opcionRepetida', e.id, id]);      // mejoras de los Señores Dragoneros
      const o = e.opciones.find(x => x.id === id);
      if (o && o.max && usadas.filter(x => x === id).length >= o.max) errores.push(['opcionRepetida', e.id, id]);
      usadas.push(id);
    });
    for (const [i, el] of Object.entries(faccion))   // elecciones que el agente no tiene, o que no existen
      if (ag[i] && el && typeof el === 'object' && el[e.id] !== undefined && !e.agentes.includes(ag[i])) errores.push(['opcion', e.id, i]);
  }
  // opciones con un tope para todo el comando, aunque estén en elecciones distintas (blásteres fundidores de las XV26)
  for (const t of c.topes || []) if (Object.values(faccion).flatMap(el => Object.values(el || {})).filter(id => id === t.opcion).length > t.max) errores.push(['opcionRepetida', '', t.opcion]);
  for (const [i, el] of Object.entries(faccion)) if (ag[i] && el && typeof el === 'object')
    for (const eid of Object.keys(el)) if (!eleccionesDe(c.id).some(e => e.id === eid)) errores.push(['opcion', eid, i]);

  // armas distintas de la primera (índice de agente -> clave de arma de su ficha)
  for (const [i, w] of Object.entries(eq.armas || {}))
    if (!ag[i] || !c.agentes[ag[i]] || !c.agentes[ag[i]].armas.includes(w)) errores.push(['arma', i]);

  // equipo del comando: hasta topeEquipo(comando, agentes), sin repetir, del catálogo
  const equipo = Array.isArray(eq.equipo) ? eq.equipo : [];
  if (!Array.isArray(eq.equipo) && eq.equipo !== undefined) errores.push(['equipo', '']);
  const catalogo = todoElEquipo(c).map(e => e.id);
  for (const id of equipo) if (!catalogo.includes(id) || equipo.indexOf(id) !== equipo.lastIndexOf(id)) errores.push(['equipo', String(id)]);
  if (equipo.length > topeEquipo(c, ag)) errores.push(['equipoLleno']);
  const g = eq.granadas;
  if (g !== undefined && !(g && entero(g.esp, 0, 2) && entero(g.exp, 0, 2))) errores.push(['granadas']);

  // tácticas de capítulo: dos distintas si el comando las tiene
  const t = Array.isArray(eq.tacticas) ? eq.tacticas : [];
  if (c.tacticas) {
    if (t.length !== 2 || t[0] === t[1] || !t.every(x => c.tacticas.some(y => y.id === x))) errores.push(['tacticas']);
  } else if (t.length) errores.push(['tacticas']);

  // Gran Plan y Formación de los Saurios de Lustria
  const s = Array.isArray(eq.saurios) ? eq.saurios : [null, null];
  if (c.id === COMANDO_SAURIOS) {
    const sa = ctx.saurios;
    if (typeof s[0] !== 'string' || typeof s[1] !== 'string' || (sa && (!sa.asterismos.includes(s[0]) || !sa.formaciones.includes(s[1])))) errores.push(['saurios']);
  } else if (s.some(x => x !== null && x !== undefined)) errores.push(['saurios']);
  return { ok: !errores.length, errores };
}

/* ---------- almacenamiento ---------- */
const almacen = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
// Lee el contenido crudo: { estado: 'ok' | 'vacio' | 'version' | 'roto' | 'sin', equipos }
function leerCrudo() {
  const ls = almacen();
  if (!ls) return { estado: 'sin', equipos: [] };
  let txt;
  try { txt = ls.getItem(CLAVE); } catch (e) { return { estado: 'sin', equipos: [] }; }
  if (txt === null || txt === undefined || txt === '') return { estado: 'vacio', equipos: [] };
  try {
    const o = JSON.parse(txt);
    if (!o || typeof o !== 'object' || o.v !== VERSION || !Array.isArray(o.equipos)) return { estado: 'version', equipos: [] };
    return { estado: 'ok', equipos: o.equipos.filter(e => e && typeof e === 'object' && typeof e.id === 'string' && typeof e.nombre === 'string'
      && typeof e.comando === 'string' && Array.isArray(e.agentes)) };
  } catch (e) { return { estado: 'roto', equipos: [] }; }
}
function escribir(equipos) {
  const ls = almacen();
  if (!ls) return false;
  try { ls.setItem(CLAVE, JSON.stringify({ v: VERSION, equipos })); return true; } catch (e) { return false; }
}
// Puede escribirse si no hay nada, o lo que hay es de esta versión (un JSON de otra versión o roto no se pisa)
const escribible = r => r.estado === 'ok' || r.estado === 'vacio';

// Los equipos guardados (lista vacía si no hay, o si el almacenamiento falla o es de otra versión)
export const leerEquipos = () => leerCrudo().equipos;
export const equipoPorId = id => leerEquipos().find(e => e.id === id) || null;
export const contarEquipos = () => leerEquipos().length;

// Un id corto aleatorio que no esté en `usados`
export function nuevoId(usados = []) {
  let id;
  do id = 'e_' + Math.random().toString(36).slice(2, 8).padEnd(6, '0'); while (usados.includes(id));
  return id;
}
const limpiar = n => String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE);

// Guarda un equipo nuevo. datos: la forma de arriba (sin id ni creado). { ok: true, equipo } o { ok: false, motivo, errores? }
// motivo: 'invalido' (no cumple las reglas) · 'lleno' (ya hay MAX_EQUIPOS) · 'version' (hay datos de otra versión) · 'almacenamiento'
export function guardarEquipo(datos, ctx = {}) {
  const nombre = limpiar(datos && datos.nombre);
  const eq = { ...datos, nombre };
  const v = validarEquipo(eq, ctx);
  if (!v.ok) return { ok: false, motivo: 'invalido', errores: v.errores };
  const r = leerCrudo();
  if (r.estado === 'version' || r.estado === 'roto') return { ok: false, motivo: 'version' };
  if (r.estado === 'sin') return { ok: false, motivo: 'almacenamiento' };
  if (r.equipos.length >= MAX_EQUIPOS) return { ok: false, motivo: 'lleno' };
  const equipo = {
    id: nuevoId(r.equipos.map(e => e.id)), nombre, comando: eq.comando, creado: Date.now(),
    ...(typeof eq.base === 'string' ? { base: eq.base } : {}),
    agentes: [...eq.agentes], armas: { ...(eq.armas || {}) },
    faccion: JSON.parse(JSON.stringify(eq.faccion || {})), equipo: [...(eq.equipo || [])],
    granadas: eq.granadas ? { esp: eq.granadas.esp, exp: eq.granadas.exp } : { esp: 1, exp: 1 },
    tacticas: [...(eq.tacticas || [])], saurios: eq.saurios ? [...eq.saurios] : [null, null],
    ...(typeof eq.color === 'string' ? { color: eq.color } : {}),
  };
  return escribir([...r.equipos, equipo]) ? { ok: true, equipo } : { ok: false, motivo: 'almacenamiento' };
}

export function borrarEquipo(id) {
  const r = leerCrudo();
  if (!escribible(r) || !r.equipos.some(e => e.id === id)) return { ok: false, motivo: r.estado === 'sin' ? 'almacenamiento' : escribible(r) ? 'noExiste' : 'version' };
  return escribir(r.equipos.filter(e => e.id !== id)) ? { ok: true } : { ok: false, motivo: 'almacenamiento' };
}

export function renombrarEquipo(id, nombre) {
  const n = limpiar(nombre);
  if (!n) return { ok: false, motivo: 'nombre' };
  const r = leerCrudo();
  if (!escribible(r) || !r.equipos.some(e => e.id === id)) return { ok: false, motivo: r.estado === 'sin' ? 'almacenamiento' : escribible(r) ? 'noExiste' : 'version' };
  return escribir(r.equipos.map(e => e.id === id ? { ...e, nombre: n } : e)) ? { ok: true } : { ok: false, motivo: 'almacenamiento' };
}

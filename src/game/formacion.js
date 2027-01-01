/**
 * Lógica de la pantalla de formación de equipo (sin DOM; la interfaz está en src/ui/formacion.js).
 * Un "borrador" es un equipo en construcción, con la forma de un equipo guardado (src/game/equiposGuardados.js)
 * más `origen`: el id del equipo recomendado o guardado del que partió (null = personalizado, "propio" = armado desde cero).
 * Las reglas de selección de agentes (src/data/teams/index.js: puedeAnadir, validarComando) se cumplen siempre.
 */
import { comandoPorId, eleccionesDe, puedeAnadir, recomendadosDe, selecciones, validarComando } from '../data/teams/index.js';
import { alternarEquipo, equipoExtra, topeEquipo } from './equipo.js';
import { validarEquipo } from './equiposGuardados.js';

const copia = o => JSON.parse(JSON.stringify(o));
export const REPARTO_BASE = { esp: 1, exp: 1 };
export const COMANDO_SAURIOS = '3272457903';

// Un borrador vacío para un comando
export const borradorVacio = comandoId => ({ comando: comandoId, origen: 'propio', nombre: '', agentes: [], armas: {}, faccion: {}, equipo: [],
  granadas: { ...REPARTO_BASE }, tacticas: [], saurios: [null, null], color: null });

// Un borrador a partir de un equipo recomendado o guardado (copia profunda)
export function desdeEquipo(eq) {
  return { comando: eq.comando, origen: eq.id, nombre: eq.nombre || '', agentes: [...eq.agentes], armas: { ...(eq.armas || {}) },
    faccion: copia(eq.faccion || {}), equipo: [...(eq.equipo || [])], granadas: { ...REPARTO_BASE, ...(eq.granadas || {}) },
    tacticas: [...(eq.tacticas || [])], saurios: eq.saurios ? [...eq.saurios] : [null, null], color: eq.color || null };      // color: el de capítulo, no es una regla
}
// El primer recomendado del comando (lo que se ve al entrar a la formación); si no hay, uno vacío
export function borradorInicial(comandoId) {
  const r = recomendadosDe(comandoId)[0];
  return r ? desdeEquipo(r) : borradorVacio(comandoId);
}
export function recomendadoAlAzar(comandoId, rnd = Math.random) {
  const l = recomendadosDe(comandoId);
  return l.length ? desdeEquipo(l[Math.floor(rnd() * l.length)]) : borradorVacio(comandoId);
}
const personalizar = b => { if (b.origen !== 'propio') b.origen = null; return b; };

/* ---------- agentes ---------- */
export const comandoDe = b => comandoPorId(b.comando);
export const usadas = b => selecciones(comandoDe(b), b.agentes);

// Quita las elecciones y armas de agentes que ya no existen o ya no las tienen
function limpiar(b) {
  const c = comandoDe(b), els = eleccionesDe(c.id);
  for (const i of Object.keys(b.faccion)) {
    const k = b.agentes[i];
    if (!k) { delete b.faccion[i]; continue; }
    for (const id of Object.keys(b.faccion[i])) if (!els.some(e => e.id === id && e.agentes.includes(k))) delete b.faccion[i][id];
    if (!Object.keys(b.faccion[i]).length) delete b.faccion[i];
  }
  for (const i of Object.keys(b.armas)) {
    const a = b.agentes[i] && c.agentes[b.agentes[i]];
    if (!a || !a.armas.includes(b.armas[i]) || b.armas[i] === a.armas[0]) delete b.armas[i];
  }
  return b;
}
export function anadirAgente(b, clave) {
  const c = comandoDe(b);
  if (!c.agentes[clave] || !puedeAnadir(c, b.agentes, clave).ok) return false;
  b.agentes.push(clave);
  const i = b.agentes.length - 1;
  // un agente igual a otro que ya eligió (elecciones que no son "únicas") hereda su elección
  for (const e of eleccionesDe(c.id)) {
    if (e.unica || !e.agentes.includes(clave)) continue;
    const j = b.agentes.findIndex((k, n) => n !== i && k === clave && (b.faccion[n] || {})[e.id]);
    if (j >= 0 && !agotada(b, { e, i }, e.opciones.find(o => o.id === b.faccion[j][e.id]) || {})) b.faccion[i] = { ...(b.faccion[i] || {}), [e.id]: b.faccion[j][e.id] };
  }
  personalizar(b);
  return true;
}
// Quita el agente de la posición i y reordena lo que dependía de los índices
export function quitarAgente(b, i) {
  if (!(i >= 0 && i < b.agentes.length)) return false;
  const [clave] = b.agentes.splice(i, 1);
  const f = {}, a = {};
  for (const [n, v] of Object.entries(b.faccion)) if (+n !== i) f[+n > i ? +n - 1 : +n] = v;
  for (const [n, v] of Object.entries(b.armas)) if (+n !== i) a[+n > i ? +n - 1 : +n] = v;
  const c = comandoDe(b), pierde = equipoExtra(c, [...b.agentes, clave]) - equipoExtra(c, b.agentes);
  if (pierde > 0 && b.equipo.length > topeEquipo(c, b.agentes)) b.equipo.splice(topeEquipo(c, b.agentes));      // se fue el Sherpa: la última opción ya no cabe
  b.faccion = f; b.armas = a;
  limpiar(b); personalizar(b);
  return true;
}
// Quita el último agente de esa clave (el botón − de la lista)
export function quitarUno(b, clave) {
  const i = b.agentes.lastIndexOf(clave);
  return i >= 0 && quitarAgente(b, i);
}
// "Armar uno propio": sin agentes, ni elecciones, ni armas (el equipo y las tácticas se conservan)
export function vaciar(b) { Object.assign(b, { agentes: [], armas: {}, faccion: {}, origen: 'propio', nombre: '' }); return b; }

// El arma de un agente (clave) y cómo cambiarla
export const armaDe = (b, i) => { const a = comandoDe(b).agentes[b.agentes[i]]; return b.armas[i] || (a && a.armas[0]); };
export function cambiarArma(b, i, w) {
  const a = comandoDe(b).agentes[b.agentes[i]];
  if (!a || !a.armas.includes(w)) return false;
  if (w === a.armas[0]) delete b.armas[i]; else b.armas[i] = w;
  personalizar(b);
  return true;
}

/* ---------- habilidades: elecciones de facción (genéricas), tácticas y plan ---------- */
// Una entrada por agente y elección que le toca: { e, i }
export function porElegir(b) {
  const c = comandoDe(b);
  return eleccionesDe(c.id).flatMap(e => b.agentes.map((k, i) => e.agentes.includes(k) ? { e, i } : null).filter(Boolean));
}
// Las elecciones de arma (alguna opción trae `equipo`) las hace cada agente por su cuenta; las demás, los del mismo tipo juntos
const esDeArma = e => e.opciones.some(o => o.equipo);
// La opción de arma por defecto de un agente: la que lleva exactamente las armas de su ficha (undefined si ninguna coincide)
export function opcionPorDefecto(e, agente) {
  if (!esDeArma(e) || !agente) return undefined;
  const mismas = (x, y) => x.length === y.length && x.every(v => y.includes(v));
  const o = e.opciones.find(o => o.equipo && (e.parte ? o.equipo.every(v => agente.armas.includes(v)) : mismas(o.equipo, agente.armas)));
  return o ? o.id : undefined;
}
export const elegidoDe = (b, x) => (b.faccion[x.i] || {})[x.e.id] || opcionPorDefecto(x.e, comandoDe(b).agentes[b.agentes[x.i]]);
// Anota las armas por defecto de cada agente en el borrador (así cuentan como elegidas al validar, guardar y jugar)
export function completarArmas(b) {
  for (const x of porElegir(b)) {
    const d = opcionPorDefecto(x.e, comandoDe(b).agentes[b.agentes[x.i]]);
    if (d && !(b.faccion[x.i] || {})[x.e.id]) b.faccion[x.i] = { ...(b.faccion[x.i] || {}), [x.e.id]: d };
  }
  return b;
}
// Las armas que lleva el agente i del borrador: las de la opción de arma elegida (o la de su ficha) o, si no, las de su ficha
export function armasDe(b, i) {
  const c = comandoDe(b), k = b.agentes[i], a = c.agentes[k], partes = [];       // partes: el agente elige por separado (e.parte)
  const mas = eleccionesDe(c.id).flatMap(e => e.agentes.includes(k) ? (e.opciones.find(o => o.id === (b.faccion[i] || {})[e.id]) || {}).masArmas || [] : []);      // Ira de la roca
  if (mas.length) return [...a.armas, ...mas];
  for (const e of eleccionesDe(c.id)) {
    if (!e.agentes.includes(k) || !esDeArma(e)) continue;
    const id = (b.faccion[i] || {})[e.id] || opcionPorDefecto(e, a), o = e.opciones.find(x => x.id === id);
    if (o && o.equipo) { if (!e.parte) return o.equipo; partes.push(...o.equipo); }
  }
  return partes.length ? partes : a.armas;
}
// lo que ya eligieron los demás agentes en esa elección (si es "única", no se repite)
export const tomadas = (b, x) => porElegir(b).filter(y => y.e === x.e && y.i !== x.i).map(y => elegidoDe(b, y)).filter(Boolean);
// una opción con `max` (p. ej. el martillo daemon némesis: uno por comando) ya elegida esas veces por los demás
// o con un tope para todo el comando (campo `topes`: los blásteres fundidores de las XV26, repartidos en varias elecciones)
const enTope = (b, x, o) => { const t = (comandoDe(b).topes || []).find(q => q.opcion === o.id);
  return !!t && porElegir(b).filter(y => !(y.e === x.e && y.i === x.i) && elegidoDe(b, y) === o.id).length >= t.max; };
// Dos elecciones del mismo agente que salen de una misma lista (campo `distinta`: las mejoras de los Señores Dragoneros): sin repetir opción
const enOtra = (b, x, id) => !!x.e.distinta && eleccionesDe(b.comando).some(e => e.id !== x.e.id && e.distinta === x.e.distinta && (b.faccion[x.i] || {})[e.id] === id);
export const agotada = (b, x, o) => enOtra(b, x, o.id) || enTope(b, x, o) || (!!o.max && tomadas(b, x).filter(id => id === o.id).length >= o.max);
// los que eligen junto con x: él solo si la elección es "única" o de arma; si no, todos los del mismo tipo
export const mismos = (b, x) => x.e.unica || esDeArma(x.e) ? [x] : porElegir(b).filter(y => y.e === x.e && b.agentes[y.i] === b.agentes[x.i]);
// Los grupos que se muestran, una tarjeta por grupo: { e, miembros: [{e, i}...] }
export function gruposDeElecciones(b) {
  const grupos = [], vistos = new Set();
  for (const x of porElegir(b)) {
    const clave = x.e.id + ':' + x.i;
    if (vistos.has(clave)) continue;
    const m = mismos(b, x);
    for (const y of m) vistos.add(y.e.id + ':' + y.i);
    grupos.push({ e: x.e, miembros: m });
  }
  return grupos;
}
export const elegidoGrupo = (b, g) => elegidoDe(b, g.miembros[0]);
// opciones que ya no se pueden elegir para x: las de una elección "única" ya tomadas y las que llegaron a su `max` por comando
export const agotadas = (b, x) => { const ya = tomadas(b, x);
  return x.e.opciones.filter(o => (x.e.unica && ya.includes(o.id)) || enOtra(b, x, o.id) || enTope(b, x, o) || (o.max && ya.filter(id => id === o.id).length >= o.max)).map(o => o.id); };
export function elegirOpcion(b, grupo, id) {
  if (!grupo.e.opciones.some(o => o.id === id)) return false;
  if (grupo.e.unica && grupo.miembros.some(x => tomadas(b, x).includes(id))) return false;
  const o = grupo.e.opciones.find(x => x.id === id);
  if (grupo.miembros.some(x => agotada(b, x, o))) return false;
  for (const x of grupo.miembros) b.faccion[x.i] = { ...(b.faccion[x.i] || {}), [grupo.e.id]: id };
  personalizar(b);
  return true;
}
export function elegirTactica(b, orden, id) {   // orden 0 = primaria, 1 = secundaria (distintas)
  const c = comandoDe(b);
  if (!c.tacticas || !c.tacticas.some(t => t.id === id)) return false;
  const t = [b.tacticas[0] || null, b.tacticas[1] || null];
  if (t[1 - orden] === id) return false;
  t[orden] = id;
  b.tacticas = t[0] && t[1] ? t : (t[0] || t[1] ? t : []);
  personalizar(b);
  return true;
}
export function elegirPlan(b, orden, id, ctx) {   // orden 0 = asterismo, 1 = formación
  if (!(orden === 0 ? ctx.asterismos : ctx.formaciones).includes(id)) return false;
  b.saurios = [b.saurios[0] || null, b.saurios[1] || null]; b.saurios[orden] = id;
  personalizar(b);
  return true;
}
// ¿Qué secciones tiene la pestaña Habilidades en este comando? (si ninguna, la pestaña no aparece)
export const seccionesHabilidades = c => ({ elecciones: eleccionesDe(c.id).length > 0, tacticas: !!c.tacticas, plan: c.id === COMANDO_SAURIOS });
export const tieneHabilidades = c => { const s = seccionesHabilidades(c); return s.elecciones || s.tacticas || s.plan; };

/* ---------- equipo ---------- */
export function alternarEquipoB(b, id) {
  const nuevo = alternarEquipo(comandoDe(b), b.equipo, id, b.agentes);
  if (nuevo.length === b.equipo.length && nuevo.every((x, k) => x === b.equipo[k])) return false;
  b.equipo = nuevo; personalizar(b);
  return true;
}
export function repartirB(b, familia, n) {
  if (!['esp', 'exp'].includes(familia) || ![0, 1, 2].includes(n)) return false;
  b.granadas = { ...b.granadas, [familia]: n }; personalizar(b);
  return true;
}

/* ---------- estado ---------- */
// { ok, errores, agentes: {ok, errores, usadas, max}, pestanas: { agentes, habilidades } (true = falta algo) }
export function estado(b, ctx = {}) {
  const c = comandoDe(b);
  completarArmas(b);
  const ag = validarComando(c, b.agentes);
  const v = validarEquipo({ ...b, nombre: b.nombre || 'x' }, ctx);
  const faltaHab = v.errores.some(([t]) => ['falta', 'opcion', 'opcionRepetida', 'tacticas', 'saurios'].includes(t));
  return { ok: v.ok, errores: v.errores, agentes: ag, pestanas: { agentes: !ag.ok, habilidades: faltaHab && tieneHabilidades(c) } };
}
// El nombre con que se propone guardar el equipo
export function nombreSugerido(b, personalizado = 'Personalizado') {
  return `${comandoDe(b).nombre} · ${b.nombre || personalizado}`.slice(0, 40);
}
// Los datos para guardarEquipo (sin id ni creado)
export function datosParaGuardar(b, nombre) {
  completarArmas(b);
  return { nombre, comando: b.comando, base: typeof b.origen === 'string' && b.origen.startsWith('recomendado:') ? b.origen : undefined,
    agentes: [...b.agentes], armas: { ...b.armas }, faccion: copia(b.faccion), equipo: [...b.equipo], granadas: { ...b.granadas },
    tacticas: [...b.tacticas], saurios: [...b.saurios], ...(b.color ? { color: b.color } : {}) };
}
// Copia el borrador a la `eleccion` de inicio.js para el bando s
export function aplicarAEleccion(b, eleccion, s, etiqueta) {
  const c = comandoDe(b);
  completarArmas(b);
  eleccion.comando[s] = b.comando;
  eleccion.plantilla[s] = [...b.agentes];
  eleccion.config[s] = etiqueta || b.nombre || '';
  eleccion.faccion[s] = copia(b.faccion);
  eleccion.tacticas[s] = c.tacticas && b.tacticas.length === 2 ? [...b.tacticas] : [null, null];
  eleccion.saurios = eleccion.saurios || [[null, null], [null, null]];
  eleccion.saurios[s] = c.id === COMANDO_SAURIOS ? [b.saurios[0] || null, b.saurios[1] || null] : [null, null];
  eleccion.equipo[s] = [...b.equipo];
  eleccion.granadas[s] = { ...REPARTO_BASE, ...b.granadas };
  eleccion.color = [0, 1].map(i => i === s ? b.color || null : (eleccion.color || [])[i] || null);
  eleccion.armas = eleccion.armas || [{}, {}];
  eleccion.armas[s] = { ...b.armas };
}

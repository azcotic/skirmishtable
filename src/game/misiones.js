/**
 * Misiones (sin DOM, corre en Node): la operación crítica que se juega, las marcas que deja en los marcadores de
 * objetivo y los PV que da, con los topes. También la operación de asesinato (nota de asesinato, src/game/killop.js).
 * Reglas con nuestras palabras; los datos de cada operación en src/data/misiones.js.
 *
 * Estado de la misión (viaja en opsState.mision, src/ui/ops.js):
 *   { modo: 'preliminar' | 'aprobadas', op: id de la crítica | null, tirada: dado que la decidió | null,
 *     quien: bando que la tiró o robó | null, sencillo: true = además 1 PV por objetivo controlado (para aprender),
 *     asegurado: { idObjetivo: bando }, transmite: [idObjetivo], saqueado: [idObjetivo] (en este PI),
 *     pv: PV automáticos de la crítica [bando][PI], ases: notas de asesinato al final [[nota, extra] ×2] o null,
 *     notaFin: nota de asesinato de cada bando al final de cada PI (null si aún no terminó), notaVista: la última avisada }
 * Operación de asesinato: cada nota nueva da 1 PV al momento (y se pierde si un agente enemigo vuelve a la mesa y la nota
 * baja); al final del 4.º PI, +1 PV a quien tenga la nota más alta. Hasta el final se lleva «en vivo» (la nota actual).
 * Los PV a mano («Editar») siguen en opsState.score y se suman a estos; los topes cuentan los dos.
 *
 * Operaciones automáticas (las tres de las operaciones preliminares; también están en el mazo 2025):
 *  - Asegurar: acción (1 PA) en un objetivo que controlas: queda asegurado por tu bando hasta que el rival lo asegure.
 *    Al final de cada PI desde el 2.º: +1 PV si tienes alguno asegurado y +1 si tienes más asegurados que el rival.
 *  - Saquear: acción (1 PA) en un objetivo que controlas y que nadie saqueó en este PI: +1 PV al momento (máx. 2 por PI).
 *  - Transmisión: acción (1 PA) en un objetivo que controlas: transmite hasta el inicio del siguiente PI. Al final de cada
 *    PI desde el 2.º: +1 PV si controlas algún objetivo que transmite y +1 si controlas más de esos que el rival.
 * Ninguna acción de misión se puede hacer en el 1.er PI ni con un enemigo en tu zona de control (eso lo mira unicas.js).
 */
import { MAZO_CRITICAS_2025, MODOS, OPS_CRITICAS, OP_DE_ACCION, PI_TOTAL, PRELIMINARES, TOPE_OP } from '../data/misiones.js';
import { bonoFinal, gradoDeBajas } from './killop.js';

export const COL_CRIT = 0, COL_TAC = 1, COL_ASES = 2;   // columnas de la hoja a mano (score[bando][PI][col])

export const misionNueva = (modo = 'preliminar', sencillo = false) => ({
  modo: MODOS.includes(modo) ? modo : 'preliminar', op: null, tirada: null, quien: null, sencillo: !!sencillo,
  asegurado: {}, transmite: [], saqueado: [],
  pv: [[0, 0, 0, 0], [0, 0, 0, 0]],
  ases: null,
  notaFin: [[null, null, null, null], [null, null, null, null]],   // nota de asesinato al final de cada PI
  notaVista: [0, 0],                                                 // la última nota avisada (para el registro)
});
export const esAuto = id => !!(OPS_CRITICAS[id] && OPS_CRITICAS[id].auto);
export const accionDeOp = id => (OPS_CRITICAS[id] && OPS_CRITICAS[id].accion) || null;
export const opDeAccion = accion => OP_DE_ACCION[accion] || null;

// Decide la crítica: en el modo preliminar quien tiene la iniciativa tira 1D3; con las aprobadas se roba una carta del
// mazo 2025. `dado(n)` devuelve de 1 a n. Si ya hay una, no cambia. Devuelve la operación.
export function decidirOp(m, quien, dado) {
  if (m.op) return m.op;
  const mazo = m.modo === 'aprobadas' ? MAZO_CRITICAS_2025 : PRELIMINARES;
  const k = Math.max(1, Math.min(mazo.length, dado(mazo.length) | 0));
  m.op = mazo[k - 1]; m.tirada = k;
  m.quien = quien === 0 || quien === 1 ? quien : null;
  return m.op;
}

// Los objetivos donde `team` puede hacer la acción: `enRango` son los ids de los objetivos que el agente tiene en su
// zona de control y que su bando controla.
export function objetivosParaAccion(m, accion, team, enRango) {
  const op = opDeAccion(accion);
  if (!m || m.op !== op) return [];
  if (op === 'asegurar') return enRango.filter(id => m.asegurado[id] !== team);
  if (op === 'saquear') return enRango.filter(id => !m.saqueado.includes(id));
  if (op === 'transmision') return enRango.filter(id => !m.transmite.includes(id));
  return [];
}

// PV de la crítica de `team` (automáticos + a mano en la hoja `score`): en total y en el PI `tp` (1–4)
const piIdx = tp => Math.max(0, Math.min(PI_TOTAL - 1, (tp | 0) - 1));
export const pvCrit = (m, score, team) => (m && m.pv ? m.pv[team].reduce((a, v) => a + (v | 0), 0) : 0)
  + (score ? score[team].reduce((a, r) => a + (r[COL_CRIT] | 0), 0) : 0);
export const pvCritPI = (m, score, team, tp) => (m && m.pv ? m.pv[team][piIdx(tp)] | 0 : 0)
  + (score ? (score[team][piIdx(tp)] || [])[COL_CRIT] | 0 : 0);

// ¿Por qué no puede hacer la acción de misión? -> código de motivo (T.unicas.motivo) o null si puede
export function motivoAccion(m, accion, { tp, team, enRango, score }) {
  const op = opDeAccion(accion);
  if (!m || !op || m.op !== op) return 'misionOtra';
  if (tp <= 1) return 'misionPI1';
  if (!enRango.length) return 'misionSinObjetivo';
  if (!objetivosParaAccion(m, accion, team, enRango).length)
    return op === 'saquear' ? 'misionSaqueado' : op === 'asegurar' ? 'misionYaAsegurado' : 'misionYaTransmite';
  if (op === 'saquear' && (pvCritPI(m, score, team, tp) >= OPS_CRITICAS.saquear.topePI || pvCrit(m, score, team) >= TOPE_OP)) return 'misionTope';
  return null;
}

// Hace la acción en el objetivo `objId`: deja su marca y devuelve los PV que da al momento (antes de los topes)
export function aplicarAccion(m, accion, team, objId) {
  const op = opDeAccion(accion);
  if (op === 'asegurar') { m.asegurado = { ...m.asegurado, [objId]: team }; return 0; }
  if (op === 'saquear') { m.saqueado = [...m.saqueado, objId]; return 1; }
  if (op === 'transmision') { m.transmite = [...m.transmite, objId]; return 0; }
  return 0;
}

// Suma `n` PV automáticos de la crítica a `team` en el PI `tp`, respetando el tope de 6 por operación y el de la
// operación por PI (cuentan también los PV a mano de `score`). Devuelve lo sumado.
export function sumarCrit(m, score, team, tp, n) {
  const topePI = (OPS_CRITICAS[m.op] || {}).topePI;
  let libre = Math.max(0, TOPE_OP - pvCrit(m, score, team));
  if (topePI != null) libre = Math.min(libre, Math.max(0, topePI - pvCritPI(m, score, team, tp)));
  const v = Math.max(0, Math.min(n | 0, libre));
  m.pv[team][piIdx(tp)] += v;
  return v;
}

// Final de un PI (`tp` 1–4): los PV de la crítica de cada bando (antes de los topes) y cuántos objetivos cuentan.
// `control`: [{ id, controla: 0 | 1 | null }] de todos los objetivos de la mesa.
export function puntuarFinPI(m, tp, control) {
  const pv = [0, 0], cuenta = [0, 0];
  if (!m || !esAuto(m.op) || tp < 2) return { pv, cuenta };
  if (m.op === 'asegurar') {
    for (const [id, s] of Object.entries(m.asegurado)) if (control.some(c => c.id === id)) cuenta[s]++;
  } else if (m.op === 'transmision') {
    for (const c of control) if (m.transmite.includes(c.id) && (c.controla === 0 || c.controla === 1)) cuenta[c.controla]++;
  } else return { pv, cuenta };   // Saquear puntúa al momento
  for (const s of [0, 1]) pv[s] = (cuenta[s] > 0 ? 1 : 0) + (cuenta[s] > cuenta[1 - s] ? 1 : 0);
  return { pv, cuenta };
}

// Inicio de un PI nuevo: dejan de transmitir y se pueden volver a saquear
export function alNuevoPI(m) {
  if (!m) return;
  m.transmite = []; m.saqueado = [];
}

// Operación de asesinato: la nota de cada bando y el PV extra del final. `inicial` y `caidos`: agentes de cada bando
// al empezar y ya incapacitados. -> [[nota, extra], [nota, extra]]
export function pvAsesinato(inicial, caidos, conBono) {
  const notas = [0, 1].map(s => gradoDeBajas(inicial[1 - s], caidos[1 - s]));
  const b = conBono ? bonoFinal(notas) : [0, 0];
  return [0, 1].map(s => [notas[s], b[s]]);
}

// PV de asesinato de `team` ganados en cada PI (1–4): la nota al final de cada PI menos la del anterior; el PI en curso
// (sin nota final aún) usa la nota de ahora. -> [n, n, n, n] (pueden ser negativos si un agente enemigo volvió)
export function asesinatoPorPI(m, team, notaAhora, tpAhora) {
  const fin = (m && m.notaFin && m.notaFin[team]) || [];
  let antes = 0;
  return [0, 1, 2, 3].map(i => {
    const n = fin[i] != null ? fin[i] : i + 1 === tpAhora ? notaAhora : null;
    if (n == null) return 0;
    const d = n - antes; antes = n; return d;
  });
}

// La misión que llega de otro navegador o de un enlace: solo ids conocidos y valores pequeños.
export function limpiarMision(x) {
  const m = misionNueva(x && x.modo, x && x.sencillo);
  if (!x || typeof x !== 'object') return m;
  const okId = id => typeof id === 'string' && /^[\w-]{1,16}$/.test(id);
  if (typeof x.op === 'string' && Object.hasOwn(OPS_CRITICAS, x.op)) m.op = x.op;
  if (Number.isInteger(x.tirada) && x.tirada >= 1 && x.tirada <= MAZO_CRITICAS_2025.length) m.tirada = x.tirada;
  if (x.quien === 0 || x.quien === 1) m.quien = x.quien;
  if (x.asegurado && typeof x.asegurado === 'object' && !Array.isArray(x.asegurado))
    m.asegurado = Object.fromEntries(Object.entries(x.asegurado).filter(([k, v]) => okId(k) && (v === 0 || v === 1)).slice(0, 12));
  const lista = l => Array.isArray(l) ? [...new Set(l.filter(okId))].slice(0, 12) : [];
  m.transmite = lista(x.transmite); m.saqueado = lista(x.saqueado);
  const pv = v => Number.isInteger(v) && v >= 0 && v <= TOPE_OP ? v : 0;
  m.pv = [0, 1].map(s => [0, 1, 2, 3].map(i => pv(x.pv && x.pv[s] && x.pv[s][i])));
  if (Array.isArray(x.ases)) m.ases = [0, 1].map(s => [0, 1].map(i => pv(x.ases[s] && x.ases[s][i])));
  const nota = v => Number.isInteger(v) && v >= 0 && v <= 5 ? v : null;
  m.notaFin = [0, 1].map(s => [0, 1, 2, 3].map(i => nota(x.notaFin && x.notaFin[s] && x.notaFin[s][i])));
  m.notaVista = [0, 1].map(s => nota(x.notaVista && x.notaVista[s]) || 0);
  return m;
}

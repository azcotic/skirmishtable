/**
 * Misiones (sin DOM, corre en Node): la operación crítica que se juega, la táctica y la primaria de cada bando, las marcas
 * que dejan en los marcadores de objetivo, los marcadores de misión (en la mesa o cargados) y los PV que dan, con los
 * topes. También la operación de asesinato (nota de asesinato, src/game/killop.js).
 * Reglas con nuestras palabras; los datos de cada operación en src/data/misiones.js.
 *
 * Estado de la misión (viaja en opsState.mision, src/ui/ops.js):
 *   modo: 'preliminar' | 'aprobadas', op: id de la crítica | null, tirada, quien (bando que la tiró o robó),
 *   sencillo: además 1 PV por objetivo controlado (para aprender, no oficial),
 *   pv / pvTac: PV automáticos de la crítica / de la táctica [bando][PI],
 *   ases: notas de asesinato al final [[nota, extra] ×2] o null, notaFin: la nota al final de cada PI, notaVista,
 *   tac: [id | null ×2] táctica de cada bando (secreta hasta tacRev), prim: [0 crít. | 1 tác. | 2 asesinato | null ×2]
 *   (gambito del 1.er PI, secreta hasta el final: primRev),
 *   papel: { idObjetivo: 'centro' | 0 | 1 } (el central y el de cada jugador, en su territorio),
 *   bajas: agentes ya contados como incapacitados, cargas: marcadores de misión { id, tipo: 'obj' | 'intel' | 'recup' |
 *   'estandarte' | 'baliza' (Faro Celeste de las Exoarmaduras XV26), dueno, obj, x, y, lleva: id del agente que lo lleva | null },
 *   y las marcas de cada operación (ver misionNueva).
 * Los PV a mano («Editar») siguen en opsState.score y se suman a estos; los topes cuentan los dos.
 *
 * Operación de asesinato: cada nota nueva da 1 PV al momento (y se pierde si un agente enemigo vuelve a la mesa y la nota
 * baja); al final del 4.º PI, +1 PV a quien tenga la nota más alta. Hasta el final se lleva «en vivo» (la nota actual).
 *
 * Acciones de misión (1 PA salvo Reiniciar, 2): nunca en el 1.er PI ni con un enemigo en la zona de control del agente
 * (eso lo mira unicas.js). Recoger marcador (1 PA): un marcador que el agente controla, si no lleva ya otro (la primera
 * Inteligencia no cuenta); quien lo lleva lo disputa y lo controla. Dejar marcador (1 PA): en su zona de control, no en la
 * misma activación en que lo recogió. Si cae quien lo lleva, lo suelta donde estaba.
 */
import { MAZO_CRITICAS_2025, MODOS, OPS_CRITICAS, OPS_TACTICAS, OP_DE_ACCION, ACCIONES_MARCADOR, PI_TOTAL, PRELIMINARES, TOPE_OP } from '../data/misiones.js';
import { bonoFinal, gradoDeBajas } from './killop.js';

export const COL_CRIT = 0, COL_TAC = 1, COL_ASES = 2;   // columnas de la hoja a mano (score[bando][PI][col])
const cero4 = () => [[0, 0, 0, 0], [0, 0, 0, 0]];
const listas = () => [[], []];

export const misionNueva = (modo = 'preliminar', sencillo = false) => ({
  modo: MODOS.includes(modo) ? modo : 'preliminar', op: null, tirada: null, quien: null, sencillo: !!sencillo,
  asegurado: {}, transmite: [], saqueado: [],
  pv: cero4(),
  ases: null,
  notaFin: [[null, null, null, null], [null, null, null, null]],   // nota de asesinato al final de cada PI
  notaVista: [0, 0],                                                 // la última nota avisada (para el registro)
  // operaciones aprobadas: táctica y primaria de cada bando
  tac: [null, null], tacRev: [false, false], pvTac: cero4(), prim: [null, null], primRev: false,
  papel: {}, bajas: [], cargas: [], sig: 0,
  // en línea: las bajas ya contadas para la táctica de cada bando, el último PI que terminó y el último en que se puntuó la
  // táctica de cada bando (si el otro navegador no la conocía, la puntúa el de su dueño al recibir la jugada)
  bajasTac: listas(), finPI: 0, finTac: [0, 0],
  // críticas: El orbe, Datos (Compilar en este PI, compilaciones por bando), Descargar, Reiniciar (inertes y lo elegido
  // en el gambito), Reclamar propiedad (lo reclamado en este PI y los ya usados)
  orbe: null, datos: {}, compilado: [], compilados: [0, 0], descargado: [], inerte: [], reinicio: [null, null],
  reclamo: [null, null], reclamados: listas(),
  // tácticas: Plantar dispositivos, Recuperación (objetivos registrados), Explorar movimientos (vigilados), Flanco (el PI
  // anterior), Plantar estandarte, Mártires (fichas por objetivo y agentes ya contados), Enviado, Barrer y despejar,
  // Dominación (fichas por agente)
  dispositivo: listas(), buscado: listas(), vigilado: listas(), flancoAnt: [[false, false], [false, false]],
  estandartePuesto: [false, false], martir: {}, martirOps: [], enviado: [null, null], enviadoHeridas: [null, null], enviados: listas(),
  barrido: listas(), despejado: listas(), domina: {},
});
export const esAuto = id => !!(OPS_CRITICAS[id] && OPS_CRITICAS[id].auto);
export const accionesDeOp = id => ((OPS_CRITICAS[id] || OPS_TACTICAS[id] || {}).acciones) || [];
export const accionDeOp = id => accionesDeOp(id)[0] || null;
export const opDeAccion = accion => OP_DE_ACCION[accion] || null;
export const esMarcador = accion => ACCIONES_MARCADOR.includes(accion);
const aprobadas = m => !!m && m.modo === 'aprobadas';
// Lo secreto de un bando que el otro no conoce aún (en línea, o lo que «ve» la IA): la táctica, la primaria o el objetivo
// de Reiniciar están elegidos, pero no se sabe cuáles
export const OCULTO = '?';
export const tacticaDe = (m, team) => aprobadas(m) && m.tac && m.tac[team] !== OCULTO ? m.tac[team] || null : null;
export const tacOculta = (m, team) => !!m && !!m.tac && m.tac[team] === OCULTO;
// Una copia de la misión sin los secretos de `s` que aún no se revelaron (los cambia por OCULTO): lo que se manda al otro
// navegador y lo que ve la IA del bando rival. La elección de Reiniciar se oculta solo hasta que el rival elige la suya.
export function ocultarSecretos(m, s) {
  if (!m || (s !== 0 && s !== 1)) return m;
  const c = JSON.parse(JSON.stringify(m));
  if (c.tac && c.tac[s] && !(c.tacRev || [])[s]) c.tac[s] = OCULTO;
  if (c.prim && c.prim[s] !== null && c.prim[s] !== undefined && !c.primRev) c.prim[s] = OCULTO;
  if (c.reinicio && c.reinicio[s] && !c.reinicio[1 - s]) c.reinicio[s] = OCULTO;
  return c;
}
// Lo que llega de otro navegador trae OCULTO en lo secreto de `s` (el propio): se queda con lo que `s` sabe (`local`)
export function fusionarSecretos(llega, local, s) {
  if (!llega || (s !== 0 && s !== 1)) return llega;
  for (const k of ['tac', 'prim', 'reinicio']) if (llega[k] && llega[k][s] === OCULTO) {
    const v = local && local[k] ? local[k][s] : null;
    llega[k][s] = v === OCULTO || v === undefined ? null : v;
  }
  return llega;
}
// las acciones de misión que puede tener un agente de `team` según las operaciones (sin mirar si puede hacerlas ahora)
export function accionesMision(m, team, conMarcadores = false) {
  if (!m) return [];
  return [...accionesDeOp(m.op), ...accionesDeOp(tacticaDe(m, team)), ...(conMarcadores ? ACCIONES_MARCADOR : [])];
}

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
// Al decidir la crítica: el papel de cada objetivo y lo que la operación pone en la mesa (el orbe, en el central)
export function prepararOp(m, papel) {
  m.papel = { ...papel };
  if (m.op === 'orbe' && !m.orbe) m.orbe = Object.keys(m.papel).find(id => m.papel[id] === 'centro') || null;
}

/* ---------- geometría de la mesa: territorios, flancos y papel de los objetivos ---------- */
// geo = { w, h, eje: 'x' | 'y' (el eje que va de una zona de despliegue a la otra), bajo0: el bando 0 está del lado bajo,
// zonas: [rect0, rect1], territorio: el rectángulo del bando 0 si no es media mesa (última misión de la campaña); el resto es del rival }
export function geometria(w, h, zonas) {
  const z0 = zonas[0], z1 = zonas[1];
  const eje = z0.w >= w - 1e-6 && z1.w >= w - 1e-6 ? 'y' : 'x';
  const c = z => eje === 'x' ? z.x + z.w / 2 : z.y + z.h / 2;
  return { w, h, eje, bajo0: c(z0) <= c(z1), zonas: [z0, z1], territorio: z0.territorio || null };
}
const largo = g => g.eje === 'x' ? g.w : g.h, ancho = g => g.eje === 'x' ? g.h : g.w;
const aLo = (g, x, y) => g.eje === 'x' ? x : y, aLoAncho = (g, x, y) => g.eje === 'x' ? y : x;
// ¿(x, y) con radio r está del todo en el territorio de `team` (su mitad de la mesa)?
export function enTerritorio(g, team, x, y, r = 0) {
  if (g.territorio) {
    const q = g.territorio, k = team === 0 ? r : -r, dentro = x - k >= q.x - 1e-9 && x + k <= q.x + q.w + 1e-9 && y - k >= q.y - 1e-9 && y + k <= q.y + q.h + 1e-9;
    return team === 0 ? dentro : !dentro;
  }
  const v = aLo(g, x, y), mid = largo(g) / 2, bajo = (team === 0) === g.bajo0;
  return bajo ? v + r <= mid + 1e-9 : v - r >= mid - 1e-9;
}
// el flanco (0 o 1) en que está del todo, o null si cruza la línea que va del centro de un borde de jugador al otro
export function flancoDe(g, x, y, r = 0) {
  const v = aLoAncho(g, x, y), mid = ancho(g) / 2;
  return v + r <= mid + 1e-9 ? 0 : v - r >= mid - 1e-9 ? 1 : null;
}
// un punto del territorio de `team`, a `fondo` pulgadas de la línea central y a la fracción `f` (0–1) del ancho (la IA)
export function puntoTerritorio(g, team, fondo, f = 0.5) {
  const mid = largo(g) / 2, bajo = (team === 0) === g.bajo0, v = bajo ? mid - fondo : mid + fondo, u = ancho(g) * f;
  return g.eje === 'x' ? { x: v, y: u } : { x: u, y: v };
}
// distancia a los bordes neutrales (los que no son de ningún jugador)
export const aBordeNeutral = (g, x, y) => { const v = aLoAncho(g, x, y); return Math.min(v, ancho(g) - v); };
// distancia de un círculo (x, y, r) a la zona de despliegue de `team`
export function aZona(g, team, x, y, r = 0) {
  const z = g.zonas[team], dx = Math.max(z.x - x, 0, x - (z.x + z.w)), dy = Math.max(z.y - y, 0, y - (z.y + z.h));
  return Math.max(0, Math.hypot(dx, dy) - r);
}
// El papel de cada objetivo: el más cercano a la línea central es el central; los demás, del jugador en cuyo lado están
export function papelesObjetivos(g, objs) {
  const mid = largo(g) / 2, out = {};
  if (!objs.length) return out;
  const centro = objs.slice().sort((a, b) => Math.abs(aLo(g, a.x, a.y) - mid) - Math.abs(aLo(g, b.x, b.y) - mid))[0];
  for (const o of objs) out[o.id] = o === centro ? 'centro' : enTerritorio(g, 0, o.x, o.y) ? 0 : 1;
  return out;
}

/* ---------- PV y topes ---------- */
const piIdx = tp => Math.max(0, Math.min(PI_TOTAL - 1, (tp | 0) - 1));
const sumaL = l => (l || []).reduce((a, v) => a + (v | 0), 0);
const colDe = cual => cual === 'tac' ? COL_TAC : COL_CRIT;
const pvDe = (m, cual) => cual === 'tac' ? (m.pvTac || cero4()) : m.pv;
export const pvOp = (m, score, team, cual) => (m ? sumaL(pvDe(m, cual)[team]) : 0)
  + (score ? score[team].reduce((a, r) => a + (r[colDe(cual)] | 0), 0) : 0);
export const pvOpPI = (m, score, team, tp, cual) => (m ? pvDe(m, cual)[team][piIdx(tp)] | 0 : 0)
  + (score ? (score[team][piIdx(tp)] || [])[colDe(cual)] | 0 : 0);
export const pvCrit = (m, score, team) => pvOp(m, score, team, 'crit');
export const pvCritPI = (m, score, team, tp) => pvOpPI(m, score, team, tp, 'crit');
export const pvTac = (m, score, team) => pvOp(m, score, team, 'tac');
export const pvTacPI = (m, score, team, tp) => pvOpPI(m, score, team, tp, 'tac');
export const topePIDe = (m, team, cual) => cual === 'tac' ? ((OPS_TACTICAS[tacticaDe(m, team)] || {}).topePI ?? null) : ((OPS_CRITICAS[m.op] || {}).topePI ?? null);
// Suma `n` PV automáticos de la crítica (o de la táctica, `cual` = 'tac') a `team` en el PI `tp`, respetando el tope de 6
// por operación y el de la operación por PI (cuentan también los PV a mano de `score`). Devuelve lo sumado. Sumar PV de la
// táctica la revela.
export function sumarOp(m, score, team, tp, n, cual = 'crit') {
  const topePI = topePIDe(m, team, cual);
  let libre = Math.max(0, TOPE_OP - pvOp(m, score, team, cual));
  if (topePI != null) libre = Math.min(libre, Math.max(0, topePI - pvOpPI(m, score, team, tp, cual)));
  const v = Math.max(0, Math.min(n | 0, libre));
  if (cual === 'tac' && !m.pvTac) m.pvTac = cero4();
  pvDe(m, cual)[team][piIdx(tp)] += v;
  if (cual === 'tac' && v > 0) m.tacRev[team] = true;
  return v;
}
export const sumarCrit = (m, score, team, tp, n) => sumarOp(m, score, team, tp, n, 'crit');
export const sumarTac = (m, score, team, tp, n) => sumarOp(m, score, team, tp, n, 'tac');

/* ---------- acciones de misión ---------- */
// ctx: { tp, team, opId, x, y, orden, enRango: objetivos que el agente controla, lleva: ids de las cargas que lleva,
//        recogibles: marcadores que controla y puede recoger (ids de cargas u 'obj:ID'), terrRival: está del todo en el
//        territorio rival, bordeOk: a más de 5″ de un borde neutral, blancos: enemigos que puede vigilar, recogio: ya hizo
//        Recoger en esta activación, score }
// lo que lleva sin contar la primera Inteligencia (cada agente puede llevar 2 de Inteligencia, o 1 y otro marcador)
export function llevaEfectivo(m, lleva) {
  const cs = (lleva || []).map(id => (m.cargas || []).find(c => c.id === id)).filter(Boolean);
  const i = cs.findIndex(c => c.tipo === 'intel');
  return i < 0 ? cs : cs.filter((_, k) => k !== i);
}
// Los posibles blancos de la acción: ids de objetivos, de cargas o de agentes enemigos; [] si no hay ninguno
export function candidatos(m, accion, ctx) {
  const op = opDeAccion(accion), t = ctx.team, en = ctx.enRango || [];
  switch (accion) {
    case 'misionAsegurar': return en.filter(id => m.asegurado[id] !== t);
    case 'misionSaquear': return en.filter(id => !m.saqueado.includes(id));
    case 'misionTransmitir': return en.filter(id => !m.transmite.includes(id));
    case 'misionOrbe': return en.filter(id => id === m.orbe);
    case 'misionCompilar': return en.filter(id => !(m.compilado || []).includes(id));
    case 'misionEnviar': return en.filter(id => ((m.datos || {})[id] | 0) > 0);
    case 'misionDescargar': return en.filter(id => (m.papel[id] === 'centro' || m.papel[id] === 1 - t) && !(m.descargado || []).includes(id));
    case 'misionReiniciar': return en.filter(id => (m.inerte || []).includes(id));
    case 'misionDespejar': return en.filter(id => !(m.despejado[t] || []).includes(id));
    case 'misionDispositivo': return en.filter(id => !(m.dispositivo[t] || []).includes(id));
    case 'misionRecuperar': return en.filter(id => !(m.buscado[t] || []).includes(id));
    case 'misionEstandarte': return ['aqui'];
    case 'misionExplorar': return (ctx.blancos || []).slice();
    case 'misionRecoger': return llevaEfectivo(m, ctx.lleva).length ? [] : (ctx.recogibles || []).slice();
    case 'misionDejar': return (ctx.lleva || []).slice().reverse();
    default: return op ? [] : [];
  }
}
// ¿Por qué no puede hacer la acción de misión? -> código de motivo (T.unicas.motivo) o null si puede
export function motivoAccion(m, accion, ctx) {
  const op = opDeAccion(accion), t = ctx.team, tp = ctx.tp;
  if (esMarcador(accion)) {
    if (accion === 'misionDejar') return !(ctx.lleva || []).length ? 'misionNadaDejar' : ctx.recogio ? 'misionRecienRecogido' : null;
    if (llevaEfectivo(m, ctx.lleva).length) return 'misionYaLleva';
    return (ctx.recogibles || []).length ? null : 'misionNadaRecoger';
  }
  if (!m || !op || (m.op !== op && tacticaDe(m, t) !== op)) return 'misionOtra';
  if (tp <= 1) return 'misionPI1';
  if (accion === 'misionEnviar' && tp < 4) return 'misionPI4';
  if (accion === 'misionDescargar' && tp < 3) return 'misionPI3';
  if (accion === 'misionEstandarte') {
    if (m.estandartePuesto[t]) return 'misionYaHecha';
    if (!ctx.terrRival) return 'misionFueraTerritorio';
    return ctx.bordeOk ? null : 'misionBordeNeutral';
  }
  if (accion === 'misionExplorar') {
    if (ctx.orden === 'engage') return 'misionTrabarse';
    return (ctx.blancos || []).length ? null : 'misionSinBlanco';
  }
  if (accion === 'misionRecuperar' && llevaEfectivo(m, ctx.lleva).length) return 'misionYaLleva';
  if (!(ctx.enRango || []).length) return 'misionSinObjetivo';
  if (!candidatos(m, accion, ctx).length)
    return { misionSaquear: 'misionSaqueado', misionAsegurar: 'misionYaAsegurado', misionTransmitir: 'misionYaTransmite', misionOrbe: 'misionSinOrbe',
      misionCompilar: 'misionYaCompilado', misionEnviar: 'misionSinDatos', misionDescargar: 'misionNoDescargable', misionReiniciar: 'misionNoInerte',
      misionDespejar: 'misionYaHecha', misionDispositivo: 'misionYaHecha', misionRecuperar: 'misionYaBuscado' }[accion] || 'misionSinObjetivo';
  if (accion === 'misionSaquear' && (pvCritPI(m, ctx.score, t, tp) >= OPS_CRITICAS.saquear.topePI || pvCrit(m, ctx.score, t) >= TOPE_OP)) return 'misionTope';
  return null;
}
// compatibilidad: los objetivos donde `team` puede hacer la acción (`enRango`: los que su agente controla)
export const objetivosParaAccion = (m, accion, team, enRango) => {
  const op = opDeAccion(accion);
  if (!m || (m.op !== op && tacticaDe(m, team) !== op)) return [];
  return candidatos(m, accion, { team, enRango, tp: 4 });
};
const nuevaCarga = (m, c) => { m.sig = (m.sig | 0) + 1; const k = { id: 'c' + m.sig, dueno: null, obj: null, x: 0, y: 0, lleva: null, ...c }; m.cargas = [...(m.cargas || []), k]; return k; };
// Hace la acción en `blanco` (uno de candidatos()): deja su marca y devuelve lo que da al momento (antes de los topes):
// { crit: PV de la crítica, tac: PV de la táctica, revela: true si revela la táctica }. `destino`: a qué objetivo de
// jugador va el orbe desde el central.
export function aplicarAccion(m, accion, ctx, blanco, destino = null) {
  const t = ctx.team, r = { crit: 0, tac: 0, revela: false };
  switch (accion) {
    case 'misionAsegurar': m.asegurado = { ...m.asegurado, [blanco]: t }; break;
    case 'misionSaquear': m.saqueado = [...m.saqueado, blanco]; r.crit = 1; break;
    case 'misionTransmitir': m.transmite = [...m.transmite, blanco]; break;
    case 'misionOrbe': {
      const jug = id => m.papel[id] === 0 || m.papel[id] === 1;
      m.orbe = m.papel[blanco] === 'centro'
        ? (destino && jug(destino) ? destino : Object.keys(m.papel).find(id => m.papel[id] === 1 - t) || blanco)
        : Object.keys(m.papel).find(id => m.papel[id] === 'centro') || blanco;
      break;
    }
    case 'misionCompilar':
      m.datos = { ...m.datos, [blanco]: ((m.datos || {})[blanco] | 0) + 1 };
      m.compilado = [...(m.compilado || []), blanco];
      m.compilados = [0, 1].map(s => ((m.compilados || [0, 0])[s] | 0) + (s === t ? 1 : 0));
      break;
    case 'misionEnviar': r.crit = (m.datos || {})[blanco] | 0; m.datos = { ...m.datos, [blanco]: 0 }; break;
    case 'misionDescargar': m.descargado = [...(m.descargado || []), blanco]; r.crit = ctx.tp === 3 ? 1 : ctx.tp >= 4 ? 2 : 0; break;
    case 'misionReiniciar': m.inerte = (m.inerte || []).filter(id => id !== blanco); break;
    case 'misionDespejar': m.despejado[t] = [...m.despejado[t], blanco]; r.revela = true; break;
    case 'misionDispositivo': m.dispositivo[t] = [...m.dispositivo[t], blanco]; r.revela = true; break;
    case 'misionRecuperar':
      m.buscado[t] = [...m.buscado[t], blanco];
      nuevaCarga(m, { tipo: 'recup', dueno: t, lleva: ctx.opId, x: ctx.x, y: ctx.y });
      r.tac = 1;   // la primera vez que tu bando registra cada objetivo
      break;
    case 'misionEstandarte':
      m.estandartePuesto[t] = true;
      nuevaCarga(m, { tipo: 'estandarte', dueno: t, x: ctx.x, y: ctx.y });
      r.revela = true;
      break;
    case 'misionExplorar': m.vigilado[t] = [...new Set([...m.vigilado[t], blanco])]; r.revela = true; break;
    case 'misionRecoger': {
      if (String(blanco).startsWith('obj:')) {   // Células de energía: el propio marcador de objetivo
        const obj = String(blanco).slice(4), c = (m.cargas || []).find(k => k.tipo === 'obj' && k.obj === obj);
        if (c) c.lleva = ctx.opId; else nuevaCarga(m, { tipo: 'obj', obj, lleva: ctx.opId, x: ctx.x, y: ctx.y });
      } else { const c = (m.cargas || []).find(k => k.id === blanco);
        if (c && c.tipo === 'baliza' && c.dueno !== t) { m.cargas = m.cargas.filter(k => k !== c); r.destruye = true; } else if (c) c.lleva = ctx.opId; }   // la baliza enemiga se destruye al recogerla
      break;
    }
    case 'misionDejar': { const c = (m.cargas || []).find(k => k.id === blanco); if (c) Object.assign(c, { lleva: null, x: ctx.x, y: ctx.y, z: ctx.z || 0 }); break; }
  }
  if (r.revela && tacticaDe(m, t) === opDeAccion(accion)) m.tacRev[t] = true;
  return r;
}
// cuántos PA extra cuesta recoger un objetivo con Células de energía (PI 2: +2, PI 3: +1, PI 4: nada)
export const extraRecogerObjetivo = tp => tp <= 2 ? 2 : tp === 3 ? 1 : 0;
// las cargas que lleva el agente `opId`
export const cargasDe = (m, opId) => (m && m.cargas || []).filter(c => c.lleva === opId);
// quien lo lleva lo suelta donde está (al caer)
export function soltarCargas(m, opId, x, y, z = 0) {
  let n = 0;
  for (const c of m.cargas || []) if (c.lleva === opId) { Object.assign(c, { lleva: null, x, y, z }); n++; }
  return n;
}

/* ---------- gambitos de la fase de estrategia ---------- */
export function elegirTactica(m, team, id) {
  if (!aprobadas(m) || !OPS_TACTICAS[id] || m.tac[team]) return false;
  m.tac[team] = id; return true;
}
export function elegirPrimaria(m, team, col) {
  if (!aprobadas(m) || ![0, 1, 2].includes(col) || m.prim[team] !== null) return false;
  m.prim[team] = col; return true;
}
// Flanco (y cualquier táctica que se revela con un gambito)
export function revelarTactica(m, team) { if (m.tac[team]) m.tacRev[team] = true; }
// Enviado: un agente amigo distinto cada PI desde el 2.º (no uno que no cuente para la operación de asesinato)
export function elegirEnviado(m, team, opId, heridas) {
  if (tacticaDe(m, team) !== 'enviado' || m.enviados[team].includes(opId)) return false;
  m.enviado[team] = opId; m.enviadoHeridas[team] = heridas; m.enviados[team] = [...m.enviados[team], opId];
  m.tacRev[team] = true;
  return true;
}
// Reclamar propiedad: un objetivo (cada uno una sola vez en la batalla) y qué se reclama: 'controlar' o 'sinRival'
export function reclamar(m, team, obj, tipo) {
  if (m.op !== 'reclamar' || m.reclamados[team].includes(obj) || !['controlar', 'sinRival'].includes(tipo)) return false;
  m.reclamo[team] = { obj, tipo }; m.reclamados[team] = [...m.reclamados[team], obj];
  return true;
}
// Reiniciar: cada bando elige en secreto un objetivo (por su número); con los dos elegidos se ve cuál queda inerte
export function elegirReinicio(m, team, obj, ids) {
  if (m.op !== 'reiniciar' || !ids.includes(obj)) return false;
  m.reinicio[team] = obj;
  resolverReinicio(m, ids);
  return true;
}
// Con las dos elecciones conocidas (en línea, la del rival llega OCULTO hasta que los dos eligieron), queda el inerte.
// Devuelve true si se resolvió ahora.
export function resolverReinicio(m, ids) {
  const [a, b] = m.reinicio || [];
  if (m.op !== 'reiniciar' || !a || !b || a === OCULTO || b === OCULTO || (m.inerte || []).length) return false;
  m.inerte = a === b ? [a] : ids.filter(id => !m.reinicio.includes(id)).slice(0, 1);
  return m.inerte.length > 0;
}
// los gambitos que le faltan a `team` en este PI (ids: 'primaria', 'enviado', 'reclamar', 'reiniciar')
export function gambitosPendientes(m, team, tp) {
  if (!aprobadas(m)) return [];
  const out = [];
  if (tp === 1 && m.prim[team] === null) out.push('primaria');
  if (tp >= 2 && tacticaDe(m, team) === 'enviado' && !m.enviado[team]) out.push('enviado');
  if (tp >= 2 && m.op === 'reclamar' && !m.reclamo[team] && m.reclamados[team].length < Object.keys(m.papel).length) out.push('reclamar');
  if (m.op === 'reiniciar' && !m.reinicio[team]) out.push('reiniciar');
  return out;
}

/* ---------- bajas: lo que pasa cuando un agente queda incapacitado ---------- */
// ev: { id, team (de la víctima), maxW, prescindible, x, y, disputados: ids de objetivos que disputaba,
//       asesino: { id, team } | null, asesinoCercaZona: el asesino está a 6″ o menos de la zona de despliegue rival }
// Solo una vez por agente. Suelta lo que llevaba. Devuelve { tac: [PV ×2] (Desbandada), revela: [bool ×2] }.
// En línea, la táctica de un bando que aún no se reveló no la conoce el otro navegador (OCULTO): lo de esa táctica lo cuenta
// el navegador de su dueño al recibir la jugada (bajasTac[s]: las bajas ya contadas para la táctica de s).
export function alBaja(m, ev) {
  const r = { tac: [0, 0], revela: [false, false] };
  if (!m) return r;
  if (!m.bajasTac) m.bajasTac = [m.bajas.slice(), m.bajas.slice()];   // misión de antes: lo ya contado, contado
  if (!m.bajas.includes(ev.id)) {
    m.bajas = [...m.bajas, ev.id];
    soltarCargas(m, ev.id, ev.x, ev.y, ev.z);
  }
  if (!aprobadas(m)) return r;
  const v = ev.team, k = 1 - v, dis = ev.disputados || [], mata = ev.asesino && ev.asesino.team === k ? ev.asesino : null;
  for (const s of [v, k]) {
    if (tacOculta(m, s) || m.bajasTac[s].includes(ev.id)) continue;
    m.bajasTac[s] = [...m.bajasTac[s], ev.id];
    if (ev.prescindible) continue;   // Prescindible: no cuenta para las operaciones
    if (s === v) {
      if (tacticaDe(m, v) === 'martires' && dis.length && !m.martirOps.includes(ev.id)) {   // una ficha de Mártir por agente
        m.martirOps = [...m.martirOps, ev.id];
        for (const o of dis) { const f = m.martir[o] || [0, 0]; f[v]++; m.martir = { ...m.martir, [o]: f }; }
        r.revela[v] = true;
      }
      continue;
    }
    if (tacticaDe(m, k) === 'robar') { nuevaCarga(m, { tipo: 'intel', dueno: k, x: ev.x, y: ev.y }); r.revela[k] = true; }
    if (tacticaDe(m, k) === 'barrer' && dis.length) { m.barrido[k] = [...new Set([...m.barrido[k], ...dis])]; r.revela[k] = true; }
    if (mata && tacticaDe(m, k) === 'dominar') { m.domina = { ...m.domina, [mata.id]: (m.domina[mata.id] | 0) + (ev.maxW >= 13 ? 2 : 1) }; r.revela[k] = true; }
    if (mata && tacticaDe(m, k) === 'desbandada' && ev.asesinoCercaZona) r.tac[k] = ev.maxW >= 12 ? 2 : 1;
  }
  for (const s of [0, 1]) if (r.revela[s]) m.tacRev[s] = true;
  return r;
}
// ¿Falta contar la baja `id` (para la crítica o para alguna táctica que este navegador conoce)?
export const bajaPendiente = (m, id) => !!m && (!m.bajas.includes(id)
  || (aprobadas(m) && !!m.bajasTac && [0, 1].some(s => !tacOculta(m, s) && !m.bajasTac[s].includes(id))));
// un agente vuelve a la mesa: se puede volver a contar si cae otra vez (Mártires no: solo la primera vez)
export function alVolver(m, id) {
  if (!m) return;
  if (m.bajas.includes(id)) m.bajas = m.bajas.filter(x => x !== id);
  if (m.bajasTac) m.bajasTac = m.bajasTac.map(l => l.includes(id) ? l.filter(x => x !== id) : l);
}

/* ---------- final de cada PI ---------- */
// La crítica: los PV de cada bando (antes de los topes) y cuántos objetivos cuentan.
// `control`: [{ id, controla: 0 | 1 | null, apl: [LPA ×2] }] de todos los objetivos de la mesa.
export function puntuarFinPI(m, tp, control) {
  const pv = [0, 0], cuenta = [0, 0];
  if (!m || !esAuto(m.op) || tp < 2) return { pv, cuenta };
  const mas = lista => { for (const c of lista) if (c.controla === 0 || c.controla === 1) cuenta[c.controla]++;
    for (const s of [0, 1]) pv[s] += cuenta[s] > cuenta[1 - s] ? 1 : 0; };
  switch (m.op) {
    case 'asegurar':
      for (const [id, s] of Object.entries(m.asegurado)) if (control.some(c => c.id === id)) cuenta[s]++;
      for (const s of [0, 1]) pv[s] = (cuenta[s] > 0 ? 1 : 0) + (cuenta[s] > cuenta[1 - s] ? 1 : 0);
      break;
    case 'transmision':
      for (const c of control) if (m.transmite.includes(c.id) && (c.controla === 0 || c.controla === 1)) cuenta[c.controla]++;
      for (const s of [0, 1]) pv[s] = (cuenta[s] > 0 ? 1 : 0) + (cuenta[s] > cuenta[1 - s] ? 1 : 0);
      break;
    case 'orbe':
      for (const c of control) if (c.id !== m.orbe && (c.controla === 0 || c.controla === 1)) cuenta[c.controla]++;
      pv[0] = cuenta[0]; pv[1] = cuenta[1];
      break;
    case 'reiniciar':
      for (const c of control) if (!(m.inerte || []).includes(c.id) && (c.controla === 0 || c.controla === 1)) cuenta[c.controla]++;
      pv[0] = cuenta[0]; pv[1] = cuenta[1];
      break;
    case 'celulas': mas(control); break;
    case 'descargar': mas(control.filter(c => !(m.descargado || []).includes(c.id))); break;
    case 'reclamar':
      mas(control);
      for (const s of [0, 1]) {
        const rc = m.reclamo[s], c = rc && control.find(x => x.id === rc.obj);
        if (c && (rc.tipo === 'controlar' ? c.controla === s : !((c.apl || [0, 0])[1 - s] > 0))) pv[s]++;
      }
      break;
    case 'datos':
      if (tp === 2 || tp === 3) for (const s of [0, 1]) { cuenta[s] = (m.compilados || [0, 0])[s] | 0; pv[s] = cuenta[s] > ((m.compilados || [0, 0])[1 - s] | 0) ? 1 : 0; }
      break;
    default: break;   // Saquear puntúa al momento
  }
  return { pv, cuenta };
}
// La táctica de cada bando al final del PI `tp` (antes de los topes). ctx (lo calcula la interfaz):
//   control: como arriba; vivo(opId); heridas(opId); enTerritorioRival(opId, team) (del todo); enemigoCerca(opId)
//   (un enemigo en su zona de control); aplFlanco(team, f): LPA de los agentes de `team` del todo en el flanco f y en el
//   territorio rival; rastreados(team): cuántos enemigos sigue; visibleParaBando(team, opId); estandarte(team):
//   { enTerritorio, controla, disputaRival } del estandarte en la mesa o null; llevaIntel(team): algún amigo lleva
//   Inteligencia.  -> { pv: [n, n], detalle: [texto-clave ×2] }
// `solo`: solo ese bando (el navegador del dueño de una táctica que el otro no conocía al terminar el PI).
export function puntuarTacFinPI(m, tp, ctx, solo = null) {
  const pv = [0, 0];
  if (!aprobadas(m) || tp < 2) return { pv };
  const ctl = ctx.control || [];
  for (const s of solo === 0 || solo === 1 ? [solo] : [0, 1]) {
    const k = 1 - s;
    switch (tacticaDe(m, s)) {
      case 'dominar':
        if (tp >= 3) pv[s] = Object.entries(m.domina).filter(([id]) => ctx.vivo(id) && ctx.bando(id) === s).reduce((a, [, n]) => a + n, 0);
        break;
      case 'martires':
        for (const c of ctl) { const f = (m.martir[c.id] || [0, 0])[s]; if (f && (c.apl || [0, 0])[s] > 0) pv[s] += f * (c.controla === s ? 2 : 1); }
        break;
      case 'enviado': {
        const e = m.enviado[s];
        if (e && ctx.vivo(e) && ctx.enTerritorioRival(e, s) && !ctx.enemigoCerca(e)) pv[s] = ctx.heridas(e) >= (m.enviadoHeridas[s] ?? 99) ? 2 : 1;
        break;
      }
      case 'dispositivos':
        for (const c of ctl) if (m.dispositivo[s].includes(c.id)) {
          if (m.papel[c.id] === k) pv[s]++;
          else if ((c.apl || [0, 0])[k] > 0) pv[s]++;
        }
        break;
      case 'robar': if (ctx.llevaIntel(s)) pv[s] = 1; break;
      case 'rastrear': { const n = ctx.rastreados(s); pv[s] = n >= 2 ? 2 : n === 1 ? (tp >= 4 ? 2 : 1) : 0; break; }
      case 'flanco':
        for (const f of [0, 1]) {
          const mio = ctx.aplFlanco(s, f) > ctx.aplFlanco(k, f);
          if (m.tacRev[s] && mio) pv[s] += tp >= 4 && m.flancoAnt[s][f] ? 2 : 1;
          m.flancoAnt[s][f] = mio;
        }
        break;
      case 'explorar': pv[s] = m.vigilado[s].filter(id => ctx.vivo(id) && ctx.visibleParaBando(s, id)).length; break;
      case 'barrer':
        for (const c of ctl) {
          const bar = m.barrido[s].includes(c.id);
          if ((m.papel[c.id] === 'centro' || m.papel[c.id] === k) && m.despejado[s].includes(c.id) && !((c.apl || [0, 0])[k] > 0)) pv[s] += bar ? 2 : 1;
          if (bar && c.controla === s) pv[s] += 1;
        }
        break;
      case 'estandarte': {
        const e = ctx.estandarte(s);
        if (e && e.enTerritorio && e.controla) pv[s] = e.disputaRival ? 1 : 2;
        break;
      }
      default: break;   // Desbandada y Recuperación puntúan al momento
    }
  }
  return { pv };
}
// Tras sumar `v` PV de la táctica al final del PI: se gastan las fichas que los dieron (Dominación, Mártires)
export function consumirTac(m, team, v, ctx) {
  if (v <= 0) return;
  if (tacticaDe(m, team) === 'dominar') {
    let n = v;
    for (const [id, k] of Object.entries(m.domina)) {
      if (n <= 0 || !ctx.vivo(id) || ctx.bando(id) !== team) continue;
      const q = Math.min(k, n); n -= q; m.domina = { ...m.domina, [id]: k - q };
    }
  }
  if (tacticaDe(m, team) === 'martires') {
    let n = v;
    const ctl = (ctx.control || []).slice().sort((a, b) => (b.controla === team) - (a.controla === team));
    for (const c of ctl) {
      const f = m.martir[c.id]; if (!f || !f[team] || !((c.apl || [0, 0])[team] > 0)) continue;
      const cada = c.controla === team ? 2 : 1;
      while (f[team] > 0 && n > 0) { f[team]--; n -= cada; }
    }
  }
}
// Fin de la batalla: marcadores cargados. equipoDe(opId) -> bando del agente si sigue en la mesa, o null.
// -> { crit: [n, n] (Células de energía), tac: [n, n] (Robar inteligencia, Recuperación) }
export function puntuarFinBatalla(m, equipoDe) {
  const crit = [0, 0], tac = [0, 0];
  for (const c of m.cargas || []) {
    const s = c.lleva ? equipoDe(c.lleva) : null;
    if (s !== 0 && s !== 1) continue;
    if (c.tipo === 'obj' && m.op === 'celulas') crit[s]++;
    if (c.tipo === 'intel' && c.dueno === s && tacticaDe(m, s) === 'robar') tac[s]++;
    if (c.tipo === 'recup' && c.dueno === s && tacticaDe(m, s) === 'recuperacion') tac[s]++;
  }
  return { crit, tac };
}
// La operación primaria: la mitad, hacia arriba, de los PV de esa operación. porCol: [crítica, táctica, asesinato]
export const pvPrimaria = (col, porCol) => col === null || col === undefined ? 0 : Math.ceil((porCol[col] | 0) / 2);

// Inicio de un PI nuevo: dejan de transmitir, se pueden volver a saquear y compilar; se acaban lo barrido, lo despejado,
// lo vigilado, el enviado y lo reclamado (duran hasta el paso de preparación de la siguiente fase de estrategia)
export function alNuevoPI(m) {
  if (!m) return;
  Object.assign(m, { transmite: [], saqueado: [], compilado: [], compilados: [0, 0], despejado: listas(), barrido: listas(), vigilado: listas(),
    enviado: [null, null], enviadoHeridas: [null, null], reclamo: [null, null], reinicio: [null, null], inerte: [] });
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
  const okId = id => typeof id === 'string' && /^[\w:-]{1,16}$/.test(id);
  const bando = v => v === 0 || v === 1 ? v : null;
  const ent = (v, max) => Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
  const lista = (l, n = 12) => Array.isArray(l) ? [...new Set(l.filter(okId))].slice(0, n) : [];
  const dos = (l, f) => [0, 1].map(s => f(Array.isArray(l) ? l[s] : undefined));
  const mapa = (o, f) => o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([k]) => okId(k)).slice(0, 40).map(([k, v]) => [k, f(v)])) : {};
  if (typeof x.op === 'string' && Object.hasOwn(OPS_CRITICAS, x.op)) m.op = x.op;
  if (Number.isInteger(x.tirada) && x.tirada >= 1 && x.tirada <= MAZO_CRITICAS_2025.length) m.tirada = x.tirada;
  m.quien = bando(x.quien);
  if (x.asegurado && typeof x.asegurado === 'object' && !Array.isArray(x.asegurado))
    m.asegurado = Object.fromEntries(Object.entries(x.asegurado).filter(([k, v]) => okId(k) && (v === 0 || v === 1)).slice(0, 12));
  m.transmite = lista(x.transmite); m.saqueado = lista(x.saqueado);
  const pv = v => ent(v, TOPE_OP);
  m.pv = [0, 1].map(s => [0, 1, 2, 3].map(i => pv(x.pv && x.pv[s] && x.pv[s][i])));
  m.pvTac = [0, 1].map(s => [0, 1, 2, 3].map(i => pv(x.pvTac && x.pvTac[s] && x.pvTac[s][i])));
  if (Array.isArray(x.ases)) m.ases = [0, 1].map(s => [0, 1].map(i => pv(x.ases[s] && x.ases[s][i])));
  const nota = v => Number.isInteger(v) && v >= 0 && v <= 5 ? v : null;
  m.notaFin = [0, 1].map(s => [0, 1, 2, 3].map(i => nota(x.notaFin && x.notaFin[s] && x.notaFin[s][i])));
  m.notaVista = [0, 1].map(s => nota(x.notaVista && x.notaVista[s]) || 0);
  m.tac = dos(x.tac, v => v === OCULTO || (typeof v === 'string' && Object.hasOwn(OPS_TACTICAS, v)) ? v : null);
  m.tacRev = dos(x.tacRev, v => !!v);
  m.prim = dos(x.prim, v => [0, 1, 2, OCULTO].includes(v) ? v : null);
  m.primRev = !!x.primRev;
  m.papel = mapa(x.papel, v => v === 'centro' || v === 0 || v === 1 ? v : 'centro');
  m.bajas = lista(x.bajas, 60);
  m.sig = ent(x.sig, 999);
  const num = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(-5, Math.min(100, v)) : 0;
  m.cargas = Array.isArray(x.cargas) ? x.cargas.filter(c => c && okId(c.id) && ['obj', 'intel', 'recup', 'estandarte', 'baliza'].includes(c.tipo)).slice(0, 40)
    .map(c => ({ id: c.id, tipo: c.tipo, dueno: bando(c.dueno), obj: okId(c.obj) ? c.obj : null, x: num(c.x), y: num(c.y), ...(c.z ? { z: num(c.z) } : {}), lleva: okId(c.lleva) ? c.lleva : null })) : [];
  m.orbe = okId(x.orbe) ? x.orbe : null;
  m.datos = mapa(x.datos, v => ent(v, 9));
  m.compilado = lista(x.compilado); m.compilados = dos(x.compilados, v => ent(v, 30));
  m.descargado = lista(x.descargado); m.inerte = lista(x.inerte, 3);
  m.reinicio = dos(x.reinicio, v => v === OCULTO || okId(v) ? v : null);
  m.bajasTac = Array.isArray(x.bajasTac) ? dos(x.bajasTac, l => lista(l, 60)) : [m.bajas.slice(), m.bajas.slice()];   // partidas de antes: ya contadas
  m.finPI = ent(x.finPI, 4); m.finTac = dos(x.finTac, v => ent(v, 4));
  m.reclamo = dos(x.reclamo, v => v && okId(v.obj) && ['controlar', 'sinRival'].includes(v.tipo) ? { obj: v.obj, tipo: v.tipo } : null);
  m.reclamados = dos(x.reclamados, l => lista(l));
  m.dispositivo = dos(x.dispositivo, l => lista(l)); m.buscado = dos(x.buscado, l => lista(l)); m.vigilado = dos(x.vigilado, l => lista(l, 30));
  m.flancoAnt = dos(x.flancoAnt, l => [0, 1].map(i => !!(Array.isArray(l) && l[i])));
  m.estandartePuesto = dos(x.estandartePuesto, v => !!v);
  m.martir = mapa(x.martir, v => [0, 1].map(i => ent(Array.isArray(v) ? v[i] : 0, 30)));
  m.martirOps = lista(x.martirOps, 60);
  m.enviado = dos(x.enviado, v => okId(v) ? v : null); m.enviadoHeridas = dos(x.enviadoHeridas, v => Number.isInteger(v) ? ent(v, 99) : null);
  m.enviados = dos(x.enviados, l => lista(l, 4));
  m.barrido = dos(x.barrido, l => lista(l)); m.despejado = dos(x.despejado, l => lista(l));
  m.domina = mapa(x.domina, v => ent(v, 30));
  return m;
}

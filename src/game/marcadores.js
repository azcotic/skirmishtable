/**
 * Marcadores de la mesa (sin DOM): modelo puro de todo lo que se coloca sobre el tablero (objetivos, humo,
 * nubes, depósitos, minas, barricadas, escaleras, alambre y fichas libres). Es la base de `tray.marcadores`.
 *
 * Marcador: { id, tipo, x, y, r, equipo (0|1|null), dueno (id de agente|null), z?, rot?, largo?,
 *             dur?: null|n, hechas?: n, datos?: {} }
 *  - Los de forma 'circulo' usan `r` (radio en pulgadas); los de forma 'segmento' (barricadas, escalera,
 *    alambre) usan `largo` y `rot` (radianes) con centro en x, y; su `r` es el grosor/2 para tocar.
 *  - `dur` solo importa en los temporales: null = aún no se tira el 1D3; n = activaciones que dura;
 *    `hechas` cuenta las activaciones completadas desde entonces (mismo ciclo que los humos de granadas.js).
 *
 * Importa solo geometría y config del motor: granadas.js podrá importar este módulo sin ciclos.
 * Las geometrías de zona replican a propósito `dentroDeHumo` (granadas.js) para no importarlo.
 */
import { dist, opR } from '../engine/geometry.js';
import { puntoEnControl } from '../engine/control.js';
import { CTRL } from '../config.js';

// Tamaños de los marcadores de equipo: PROVISIONALES (confirmar con el libro).
export const TIPOS = {
  objetivo:          { forma: 'circulo',  r: 0.787, temporal: false, max: null, color: '#e0b030', i18n: 'marcadores.objetivo' },
  humo:              { forma: 'circulo',  r: 1,     temporal: true,  max: null, color: '#9aa0a6', i18n: 'marcadores.humo' },
  nube:              { forma: 'circulo',  r: 1,     temporal: false, hastaPI: true, max: null, color: '#7fb069', i18n: 'marcadores.nube' },          // confirmar con el libro
  deposito:          { forma: 'circulo',  r: 0.394,  temporal: false, max: null, color: '#c98a3c', i18n: 'marcadores.deposito' }, // 20 mm
  comunicaciones:    { forma: 'circulo',  r: 0.394,  temporal: false, max: null, color: '#4aa3d8', i18n: 'marcadores.comunicaciones' }, // 20 mm
  mina:              { forma: 'circulo',  r: 0.394,  temporal: false, max: null, color: '#d8504a', i18n: 'marcadores.mina' }, // 20 mm
  barricadaLigera:   { forma: 'segmento', r: 0.1, largo: 2, temporal: false, max: 2, color: '#8d6e63', i18n: 'marcadores.barricadaLigera' },   // confirmar con el libro
  barricadaPesada:   { forma: 'segmento', r: 0.1, largo: 4, temporal: false, max: null, color: '#5d4037', i18n: 'marcadores.barricadaPesada' }, // confirmar con el libro
  barricadaPortatil: { forma: 'segmento', r: 0.1, largo: 2, temporal: false, max: null, color: '#a1887f', i18n: 'marcadores.barricadaPortatil' }, // confirmar con el libro
  escalera:          { forma: 'segmento', r: 0.1, largo: 1.2, temporal: false, max: 2, color: '#b0bec5', i18n: 'marcadores.escalera' },       // confirmar con el libro
  alambre:           { forma: 'segmento', r: 0.1, largo: 3, temporal: false, max: null, color: '#78909c', i18n: 'marcadores.alambre' },     // confirmar con el libro
  ficha:             { forma: 'circulo',  r: 0.4,   temporal: false, max: null, color: '#ffffff', i18n: 'marcadores.ficha' },
  tormenta:          { forma: 'circulo',  r: 6,     temporal: false, max: 1, color: '#5f8fb5', i18n: 'marcadores.tormenta' },        // Tormenta elemental (Exploradores Lobo): 6″
  minaDisrupcion:    { forma: 'circulo',  r: 0.787, temporal: false, max: 1, color: '#d8b04a', i18n: 'marcadores.minaDisrupcion' }, // Mina de disrupción (Maestro Trampero)
  nodo:              { forma: 'circulo',  r: 0.5,   temporal: false, max: 3,    color: '#3ed860', i18n: 'marcadores.nodo' },       // Nodo de obeliscos (Círculo Canóptico, src/game/canoptico.js); tamaño: confirmar con el libro
  envenenado:        { forma: 'circulo',  r: 0.95,  temporal: false, max: null, color: '#8fbf3a', i18n: 'marcadores.envenenado' },   // Envenenar objetivo (Garra Némesis): datos.objetivo = id del objetivo
  brecha:            { forma: 'circulo',  r: 0.5,   temporal: false, max: null, color: '#e07b39', i18n: 'marcadores.brecha' },       // Abrir brecha (Orkomandos); tamaño: confirmar con el libro
  lluvia:            { forma: 'circulo',  r: 0.394, temporal: false, max: null, color: '#f0a02e', i18n: 'marcadores.lluvia' },       // Lluvia de neutrones (Bombaceleste, src/game/vespid.js): 20 mm
  portalSombrio:     { forma: 'circulo',  r: 0.394, temporal: false, max: 2, color: '#6d5bd0', i18n: 'marcadores.portalSombrio' }, // Portal sombrío (Mandrágoras: Tejesombras); 20 mm
  tinieblas:         { forma: 'circulo',  r: 1,     temporal: false, max: 1, color: '#4b3a8c', i18n: 'marcadores.tinieblas' },    // Tejer las tinieblas (Mandrágoras): humo que no se retira al cambiar el punto de inflexión
  flujo:             { forma: 'circulo',  r: 0.5,   temporal: false, max: null, color: '#4ab0d8', i18n: 'marcadores.flujo' },        // Flujo temporal (Aquelarre Disforme, src/game/aquelarre.js): dueno = el agente que volverá
  quemar:            { forma: 'circulo',  r: 0.787, temporal: false, max: null, color: '#ff6a2a', i18n: 'marcadores.quemar' },      // Quemar del Jefe Kema (Peña de Noblez): 40 mm; solo mientras se elige dónde
  tunel:             { forma: 'circulo',  r: 0.394, temporal: false, max: 5,    color: '#c24a8a', i18n: 'marcadores.tunel' },        // Túnel de los Mántifex (src/game/mantifex.js): 20 mm, datos.n = su número (0…4)
  emboscadaXV:       { forma: 'circulo',  r: 0.394, temporal: false, hastaPI: true, max: 1, color: '#ffb04a', i18n: 'marcadores.emboscadaXV' },   // Preparar emboscada (Exoarmaduras XV26 Sigilo, src/game/xv26.js): 20 mm
  pechra:            { forma: 'circulo',  r: 0.394, temporal: false, max: 1, color: '#e0a020', i18n: 'marcadores.pechra' },      // Marcador de Pech'ra (Bandaestirpe Acechante, src/game/bandaestirpe.js): 20 mm; datos.act = la activación en que se puso
  vayrRE:            { forma: 'circulo',  r: 0.394, temporal: true,  max: null, color: '#4ab0b8', i18n: 'marcadores.vayrRE' },     // Granada especial VÂYR-3 (Sucesores Recuperadores, src/game/sucesores.js): 20 mm; dura como el humo
  ataqueRE:          { forma: 'circulo',  r: 0.394, temporal: false, hastaPI: true, max: 1, color: '#e0603a', i18n: 'marcadores.ataqueRE' },     // Táctico del Anâlista: Ataque…
  defensaRE:         { forma: 'circulo',  r: 0.394, temporal: false, hastaPI: true, max: 1, color: '#4a90d8', i18n: 'marcadores.defensaRE' },    // … o Defensa
  escaneoRE:         { forma: 'circulo',  r: 0.394, temporal: false, max: 1, color: '#58d0c0', i18n: 'marcadores.escaneoRE' },   // Escaneo panespectral (Locâlizador); datos.act = la activación en que se puso
  tronoDE:           { forma: 'circulo',  r: 0.55,  temporal: false, hastaPI: true, max: 1, color: '#e8b83a', i18n: 'marcadores.tronoDE' },      // El Trono: El Decreto del Rey sobre un objetivo (Caballeros del Delirio, src/game/delirio.js)
  guerreroSK:        { forma: 'circulo',  r: 0.492, temporal: false, max: null, color: '#58c040', i18n: 'marcadores.guerreroSK' },   // dónde entra un Guerrero de la Marea Skaven (25 mm); solo mientras se elige
  manifestacion:     { forma: 'circulo',  r: 0.394, temporal: false, max: null, color: '#ff7a2a', i18n: 'marcadores.manifestacion' },   // Manifestación (Legión de los Condenados, src/game/legion.js): 20 mm
};
export const NOMBRES_TIPO = Object.keys(TIPOS);   // whitelist (red, guardado)
export const MAX_MARCADORES = 60;
export const DUR_MAX = 9, R_MIN = 0.05, R_MAX = 12, LARGO_MAX = 24;

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => Math.round(v * 100) / 100;
const acota = (v, a, b) => Math.min(b, Math.max(a, v));
const eq = (v) => (v === 0 || v === 1 ? v : null);
const esTemporal = (m) => !!(TIPOS[m.tipo] && TIPOS[m.tipo].temporal);

const siguienteId = (lista) => (lista || []).reduce((a, m) => Math.max(a, +m.id || 0), 0) + 1;

// Crea un marcador (sin mutar la lista). null si el tipo no existe, las coordenadas no son números, el id
// se repite, se pasó el máximo por comando (por equipo y dueño) o la mesa ya tiene MAX_MARCADORES.
// opts: { id, equipo, dueno, r, z, rot, largo, dur, datos }
export function nuevoMarcador(tipo, x, y, opts = {}, lista = []) {
  const t = TIPOS[tipo];
  if (!t || !num(x) || !num(y)) return null;
  if (lista.length >= MAX_MARCADORES) return null;
  const equipo = eq(opts.equipo ?? null);
  if (t.max != null && lista.filter(m => m.tipo === tipo && m.equipo === equipo).length >= t.max) return null;
  const id = opts.id != null ? opts.id : siguienteId(lista);
  if (lista.some(m => m.id === id)) return null;
  const m = { id, tipo, x: r2(x), y: r2(y), r: r2(num(opts.r) ? opts.r : t.r), equipo, dueno: opts.dueno ?? null };
  if (num(opts.z)) m.z = r2(opts.z);
  if (t.forma === 'segmento') { m.rot = r2(num(opts.rot) ? opts.rot : 0); m.largo = r2(num(opts.largo) ? opts.largo : t.largo); }
  if (t.temporal) { m.dur = num(opts.dur) ? opts.dur : null; m.hechas = 0; }
  if (opts.datos && typeof opts.datos === 'object') m.datos = { ...opts.datos };
  return m;
}

export const quitar = (lista, id) => (lista || []).filter(m => m.id !== id);
export const marcadoresDe = (tipo, lista) => (lista || []).filter(m => m.tipo === tipo);

// Nuevo punto de inflexión: los temporales que ya tenían duración se retiran (acabó su punto); a los que no,
// se les asigna `d3()` (1D3 inyectado) y empiezan a contar desde cero. Los no temporales no cambian.
// Los de `hastaPI` (Nube de moscas) no usan el 1D3: se retiran siempre al empezar el siguiente punto de inflexión.
export function alNuevoPI(lista, d3) {
  return (lista || []).filter(m => !(TIPOS[m.tipo] && TIPOS[m.tipo].hastaPI)).filter(m => !esTemporal(m) || m.dur == null).map(m => esTemporal(m) ? { ...m, dur: d3(), hechas: 0 } : m);
}
// Se completó una activación: los temporales con duración cuentan una más y se retiran al llegar a ella.
export function trasActivacion(lista) {
  return (lista || []).map(m => esTemporal(m) && m.dur != null ? { ...m, hechas: (m.hechas || 0) + 1 } : m)
    .filter(m => !esTemporal(m) || m.dur == null || m.hechas < m.dur);
}

// Distancia del centro (x, y) al marcador: al centro si es círculo; al segmento si es barricada/escalera/alambre.
function distA(m, x, y) {
  if (TIPOS[m.tipo]?.forma !== 'segmento') return dist(x, y, m.x, m.y);
  const h = (m.largo || 0) / 2, c = Math.cos(m.rot || 0), s = Math.sin(m.rot || 0);
  const t = acota((x - m.x) * c + (y - m.y) * s, -h, h);
  return dist(x, y, m.x + c * t, m.y + s * t);
}
// ¿Está la base de `op` en la zona de `m`? modo 'dentro' (por defecto): base completa dentro del radio
// (igual que dentroDeHumo); modo 'toca': la base toca el área.
export function enZona(op, m, modo = 'dentro') {
  if (!op || !m) return false;
  const d = distA(m, op.x, op.y);
  return modo === 'toca' ? d - opR(op) <= m.r + 1e-9 : d + opR(op) <= m.r + 1e-9;
}

// Quién controla el marcador: cada bando suma la LPA de sus agentes vivos y desplegados a `rango` o menos del
// borde del marcador (por defecto la distancia de control del ruleset). bonoLPA(op, m) suma LPA extra (p. ej.
// Portador del icono). No reutiliza controlDe porque este usa el radio fijo de objetivo; la fórmula es la misma.
// -> { apl: [b0, b1], controla: 0 | 1 | null }
export function controlMarcador(m, ops, rango = CTRL, bonoLPA = null) {
  const apl = [0, 0];
  for (const o of ops || []) {
    if (!o.alive || o.deployed === false || (o.team !== 0 && o.team !== 1)) continue;
    if (rango === CTRL ? puntoEnControl(o, { x: m.x, y: m.y, z: o.z }, m.r) : distA(m, o.x, o.y) - opR(o) - m.r <= rango + 1e-9) apl[o.team] += (o.apl || 0) + (bonoLPA ? (+bonoLPA(o, m) || 0) : 0);
  }
  return { apl, controla: apl[0] > apl[1] ? 0 : apl[1] > apl[0] ? 1 : null };
}

// Partidas antiguas: tray.humos [{id,x,y,team,tp,dur,hechas}] y tray.nubes [{id,x,y,team}] -> marcadores tipo 'humo'
// y 'nube' en tray.marcadores (el `tp` va en datos.tp). Idempotente (no repite lo ya migrado), no borra tray.humos
// ni tray.nubes (quien guarda debe borrarlos tras migrar). `fichas` (opcional) es la lista antigua de fichas del
// panel de operaciones (mission.markers [{id,k,x,y}], k = índice de la ficha del catálogo) -> tipo 'ficha' con
// datos.k; tampoco se borra aquí. Devuelve el mismo tray (mutado).
export function migrar(tray, fichas = null) {
  if (!tray) return tray;
  if (!Array.isArray(tray.marcadores)) tray.marcadores = [];
  const viejos = Array.isArray(tray.humos) ? tray.humos : [];
  for (const h of viejos) {
    if (!h || !num(h.x) || !num(h.y)) continue;
    if (tray.marcadores.some(m => m.tipo === 'humo' && m.datos && m.datos.humoId === h.id)) continue;
    const id = siguienteId(tray.marcadores);
    const datos = { humoId: h.id }; if (num(h.tp)) datos.tp = h.tp;
    const m = nuevoMarcador('humo', h.x, h.y, { id, equipo: eq(h.team ?? null), dur: num(h.dur) ? h.dur : null, datos }, tray.marcadores);
    if (m) { m.hechas = num(h.hechas) ? h.hechas : 0; tray.marcadores.push(m); }
  }
  for (const n of Array.isArray(tray.nubes) ? tray.nubes : []) {
    if (!n || !num(n.x) || !num(n.y)) continue;
    if (tray.marcadores.some(m => m.tipo === 'nube' && m.datos && m.datos.nubeId === n.id)) continue;
    const m = nuevoMarcador('nube', n.x, n.y, { id: siguienteId(tray.marcadores), equipo: eq(n.team ?? null), datos: { nubeId: n.id } }, tray.marcadores);
    if (m) tray.marcadores.push(m);
  }
  for (const f of Array.isArray(fichas) ? fichas : []) {
    if (!f || !num(f.x) || !num(f.y) || !Number.isInteger(f.k) || f.k < 0) continue;
    if (tray.marcadores.some(m => m.tipo === 'ficha' && m.datos && m.datos.fichaId === f.id)) continue;
    const m = nuevoMarcador('ficha', f.x, f.y, { id: siguienteId(tray.marcadores), datos: { k: f.k, fichaId: num(f.id) ? f.id : 0 } }, tray.marcadores);
    if (m) tray.marcadores.push(m);
  }
  return tray;
}

// Objetivos de la mesa cuando se pueden colocar: los del mapa más los marcadores de tipo 'objetivo' (id "M<id>").
export const objetivosDeMapa = (base, lista) => [...(base || []).map(o => ({ ...o })),
  ...marcadoresDe('objetivo', lista).map(m => ({ id: 'M' + m.id, x: m.x, y: m.y }))];

// Para la red: descarta lo desconocido (tipo, NaN, ids repetidos), limita a MAX_MARCADORES, redondea y acota.
export function limpiar(lista) {
  const out = [], ids = new Set();
  for (const s of Array.isArray(lista) ? lista : []) {
    if (out.length >= MAX_MARCADORES) break;
    if (!s || typeof s !== 'object' || !Object.hasOwn(TIPOS, s.tipo) || !num(s.x) || !num(s.y) || !num(s.id) || ids.has(s.id)) continue;
    const t = TIPOS[s.tipo];
    const m = { id: s.id, tipo: s.tipo, x: r2(s.x), y: r2(s.y), r: r2(acota(num(s.r) ? s.r : t.r, R_MIN, R_MAX)), equipo: eq(s.equipo), dueno: typeof s.dueno === 'string' || num(s.dueno) ? s.dueno : null };
    if (num(s.z)) m.z = r2(acota(s.z, -50, 50));
    if (t.forma === 'segmento') { m.rot = r2(num(s.rot) ? s.rot : 0); m.largo = r2(acota(num(s.largo) ? s.largo : t.largo, R_MIN, LARGO_MAX)); }
    if (t.temporal) { m.dur = num(s.dur) ? Math.round(acota(s.dur, 1, DUR_MAX)) : null; m.hechas = num(s.hechas) ? Math.round(acota(s.hechas, 0, DUR_MAX)) : 0; }
    if (s.datos && typeof s.datos === 'object' && !Array.isArray(s.datos)) {
      const d = {};
      for (const k of Object.keys(s.datos).slice(0, 8)) { const v = s.datos[k]; if (num(v) || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 40)) d[k] = v; }
      m.datos = d;
    }
    ids.add(m.id); out.push(m);
  }
  return out;
}

// Copia plana y segura para guardar / enviar.
export const serializar = (lista) => limpiar(lista);

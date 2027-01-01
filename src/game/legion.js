/**
 * Reglas de la Legión de los Condenados (sin DOM). Textos en src/i18n/es.js (T.legion); perfiles en src/data/teams/legion-condenados.js;
 * tiradas, ventanas, ardides y equipo en src/ui/legion.js; lo que se toca y se dibuja en el mapa en src/ui/legion-mapa.js; la
 * computadora en src/ui/legion-ia.js.
 *
 * Con nuestras palabras:
 *  - Reserva: op.reserva. El agente está vivo y cuenta para el turno, pero todavía no llegó a la mesa. Lleva también op.bajoTierra (la
 *    marca de «fuera de la mesa» de los Mántifex): así la visión, las amenazas, los dibujos, los objetivos y las asistencias ya lo
 *    saltan, y se guarda lejos (aparcar) para que ninguna distancia lo alcance.
 *  - Manifestación: marcadores 'manifestacion' de tray.marcadores (20 mm). Dos por punto de inflexión en los tres primeros,
 *    completamente dentro del alcance: 2″ por punto de inflexión desde la zona de descenso, en horizontal.
 *  - Piromortis: el nivel es el punto de inflexión (4 como mucho) y las reglas que lo suben. Desde el 2, LPA 3 (op.piroLPA: ya puesta).
 *  - Marcas del agente: llegoTP y llegoAct (cuándo se materializó: punto de inflexión y activación), espectroAct (Venganza llameante, +1
 *    nivel en esa activación), vexilaTP (Vexila Mortis), aparicionTP (Proyectiles Aparición) y bajasLC (enemigos que incapacitó en la
 *    activación en curso, para el chequeo de desmaterializarse).
 *
 * SUPUESTOS y desempates (el PDF en español y el inglés no dicen lo mismo; manda el inglés, que es el original):
 *  - el nivel de Piromortis no pasa de 1 por encima del punto de inflexión (solo lo dice el inglés): Sargento y Vexila no se acumulan;
 *  - Proyectiles Aparición y Formas espectrales duran solo esa acción (el español dice «punto de inflexión» y «activación»);
 *  - Marcadores y materializaciones, siempre a la altura de la mesa (no en pisos superiores).
 */
import { dist, opR } from '../engine/geometry.js';
import { KINDS, BH, BW, DROPZONES, MAP, OPS } from '../engine/world.js';
import { clearAt, onLayer } from '../engine/grid.js';
import { enControl, puntoEnControl } from '../engine/control.js';
import { dentroDeZona, distanciaAZona } from '../engine/deploy.js';
import { danarAgente } from '../engine/efectos.js';
import { LEGION_CONDENADOS } from '../data/teams/legion-condenados.js';
import { aparcar } from './mantifex.js';

export const COMANDO = LEGION_CONDENADOS;
export const R_MANIF = 0.394;            // 20 mm (la hoja de marcadores no da la medida: como los demás marcadores de comando)
export const POR_PUNTO = 2;              // marcadores y materializaciones por punto de inflexión
export const ULTIMO_GAMBITO = 3;
export const NIVEL_MAX = 4;
export const ALCANCE_VEXILA = 6, ALCANCE_FUEGO = 2, ALCANCE_MIEDO = 3;

export const esLC = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveLC = op => esLC(op) ? KINDS[op.kind].clave : null;
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra;
export const juegaLC = s => OPS.some(o => o.team === s && esLC(o));

let tray = null;
export const conectarReglasLC = t => { tray = t; };
export const activoLC = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoLC = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
const par = (v, s, x) => [0, 1].map(i => i === s ? x : (v || [])[i] ?? null);
// Lo que se cuenta por punto de inflexión y bando: tray[k] = [{ tp, n } | null, …]; con otro punto de inflexión vale 0
export const cuenta = (k, s) => { const v = tray && (tray[k] || [])[s]; return v && v.tp === tray.tp ? v.n : 0; };
export const anotar = (k, s, n) => { tray[k] = par(tray[k], s, { tp: tray.tp, n }); };
export const usadoPI = (k, s) => !!tray && (tray[k] || [])[s] === tray.tp;
export const marcarPI = (k, s) => { tray[k] = par(tray[k], s, tray.tp); };

/* ---------- Piromortis ---------- */
export const enSuLlegada = op => op.llegoTP === (tray && tray.tp) && op.llegoAct === (op.activaciones || 0) && !op.reaccion;
const sube = op => claveLC(op) === 'sargento' || op.vexilaTP === tray.tp || (op.espectroAct === (op.activaciones || 0) && !op.reaccion);
export const nivel = op => !esLC(op) || !tray ? 0 : Math.min(NIVEL_MAX, tray.tp + (sube(op) ? 1 : 0));
// ¿Le serviría un nivel más? (Vexila Mortis, Venganza llameante)
export const puedeSubir = op => esLC(op) && !!tray && !sube(op) && tray.tp < NIVEL_MAX;
// Pone o quita la LPA 3 del nivel 2. Al que está en su activación le cambian también los PA que le quedan
export function sincronizarNivel(op) {
  const quiere = nivel(op) >= 2;
  if (quiere === !!op.piroLPA) return false;
  const d = quiere ? 1 : -1;
  op.apl += d; op.ap = op.ready && !op.reaccion ? Math.max(0, op.ap + d) : op.reaccion ? op.ap : op.apl;
  if (quiere) op.piroLPA = true; else delete op.piroLPA;
  return true;
}

/* ---------- reserva ---------- */
export const reservas = s => OPS.filter(o => o.team === s && o.alive && o.reserva);
const deSuBando = s => OPS.filter(o => o.team === s && esLC(o));
// Los que se despliegan de forma normal: el Sargento y otro. Motivo por el que `op` no puede ir ahora a la mesa ('sargento'), o null
export function motivoDespliegue(op) {
  if (!esLC(op)) return null;
  const mios = deSuBando(op.team), puestos = mios.filter(o => o.deployed !== false && !o.reserva), sargento = mios.find(o => claveLC(o) === 'sargento');
  return sargento && sargento !== op && sargento.deployed === false && puestos.length >= 1 ? 'sargento' : null;
}
// ¿Le toca ya a `op` la reserva? (los dos primeros están en la mesa)
export const puedeReserva = op => esLC(op) && op.deployed === false && deSuBando(op.team).filter(o => o.deployed !== false && !o.reserva).length >= 2;
export function aReserva(op) {
  delete op.deployed;
  Object.assign(op, { alive: true, order: 'conceal', ready: true, ap: op.apl, used: [] }, aparcar(op), { z: 0, bajoTierra: true, reserva: true });
}
// Con la mesa ya repartida (despliegue al azar): se quedan el Sargento y otro
export function reservarSobrantes() {
  for (const s of [0, 1]) {
    const mios = deSuBando(s).filter(o => o.alive && !o.reserva).sort((a, b) => (claveLC(b) === 'sargento') - (claveLC(a) === 'sargento') || Math.random() - 0.5);
    for (const o of mios.slice(2)) aReserva(o);
  }
}
export const llegadas = s => tray ? OPS.filter(o => o.team === s && o.llegoTP === tray.tp).length : 0;
// Los de reserva solo se activan cuando no queda otro amigo apostado en la mesa
export const esperaReserva = op => esLC(op) && !!op.reserva && OPS.some(o => o !== op && o.team === op.team && enMesa(o) && o.ready);

/* ---------- marcadores de Manifestación ---------- */
export const marcasManif = s => ((tray && tray.marcadores) || []).filter(m => m.tipo === 'manifestacion' && m.equipo === s);
export const alcanceManif = () => 2 * (tray ? tray.tp : 1);
export const faltanMarcas = s => !tray || !juegaLC(s) || tray.tp > ULTIMO_GAMBITO ? 0 : POR_PUNTO - cuenta('manifLC', s);
const zonaDe = s => DROPZONES.find(d => d.team === s);
const aZonaPropia = (s, x, y) => { const z = zonaDe(s); return Math.min(...[z, ...((z && z.mas) || [])].map(q => distanciaAZona(x, y, q))); };
const enTablero = (x, y, R) => x >= R - 1e-6 && y >= R - 1e-6 && x <= BW - R + 1e-6 && y <= BH - R + 1e-6;
// Por qué no se puede poner ahí un marcador ('terreno' | 'lejos' | 'encima'), o null
export function motivoManif(s, x, y) {
  if (aZonaPropia(s, x, y) + R_MANIF > alcanceManif() + 1e-6) return 'lejos';
  if (!enTablero(x, y, R_MANIF) || onLayer(0, () => clearAt(x, y)) < R_MANIF - 0.05) return 'terreno';
  return marcasManif(s).some(m => dist(x, y, m.x, m.y) < 2 * R_MANIF - 1e-6) ? 'encima' : null;
}
let memoM = { clave: '', l: [] };
export function sitiosManif(s) {
  const clave = [MAP && MAP.name, BW, BH, s, alcanceManif(), marcasManif(s).map(m => `${m.x},${m.y}`).join(';')].join('|');
  if (memoM.clave === clave) return memoM.l;
  const l = [];
  for (let y = 0.375; y < BH; y += 0.25) for (let x = 0.375; x < BW; x += 0.25) if (!motivoManif(s, x, y)) l.push([x, y]);
  memoM = { clave, l };
  return l;
}

/* ---------- materializarse ---------- */
const cabe = (op, x, y) => { const R = opR(op); return enTablero(x, y, R) && onLayer(0, () => clearAt(x, y)) >= R - 0.02
  && !OPS.some(o => o !== op && enMesa(o) && (o.z || 0) < 1 && dist(x, y, o.x, o.y) < R + opR(o)); };
export const enSuZona = (op, x, y) => dentroDeZona(op, x, y, zonaDe(op.team));
const aqui = (op, x, y) => { const f = { ...op, x, y, z: 0 }; delete f.bajoTierra; return f; };
// Los marcadores suyos que disputaría en (x, y)
export const marcasEn = (op, x, y) => marcasManif(op.team).filter(m => dist(x, y, m.x, m.y) <= opR(op) + m.r + 1.01 && puntoEnControl(aqui(op, x, y), { x: m.x, y: m.y, z: 0 }, m.r));
// Por qué no puede aparecer ahí ('cabe' | 'lejos' | 'marcador'), o null
export function motivoLlegada(op, x, y) {
  if (!cabe(op, x, y)) return 'cabe';
  if (enSuZona(op, x, y)) return null;
  if (aZonaPropia(op.team, x, y) + opR(op) > alcanceManif() + 1e-6) return 'lejos';
  return marcasEn(op, x, y).length ? null : 'marcador';
}
let memoL = { clave: '', l: [] };
export function sitiosLlegada(op) {
  const R = opR(op), m = marcasManif(op.team);
  const clave = [op.team, R, MAP && MAP.name, alcanceManif(), m.map(k => `${k.x},${k.y}`).join(';'), OPS.filter(enMesa).map(o => `${o.x.toFixed(2)},${o.y.toFixed(2)},${o.z || 0}`).join(';')].join('|');
  if (memoL.clave === clave) return memoL.l;
  const l = [];
  for (let y = R; y <= BH - R + 1e-9; y += 0.25) for (let x = R; x <= BW - R + 1e-9; x += 0.25) {
    if (!enSuZona(op, x, y) && !m.some(k => dist(x, y, k.x, k.y) <= R + k.r + 1.01)) continue;
    if (!motivoLlegada(op, x, y)) l.push([+x.toFixed(2), +y.toFixed(2)]);
  }
  memoL = { clave, l };
  return l;
}
export function llegadaCercana(op, x, y, max = Infinity) {
  let mejor = null, dm = max;
  for (const p of sitiosLlegada(op)) { const d = dist(p[0], p[1], x, y); if (d < dm) { dm = d; mejor = p; } }
  return mejor;
}
// ¿Elige la orden? Solo del todo en su zona y sin enemigos en su zona de control; si no, trabarse
export const eligeOrden = (op, x, y) => enSuZona(op, x, y) && !OPS.some(e => enMesa(e) && e.team !== op.team && enControl(aqui(op, x, y), e));
// Por qué no se puede materializar ahora ('usado' | 'espera' | 'tope' | 'sinPA' | 'sinSitio'), o null
export function motivoMaterializar(op) {
  if (!op || !op.reserva || !op.alive) return 'usado';
  if (!op.ready) return 'usado';
  if (llegadas(op.team) >= POR_PUNTO) return 'tope';
  if (esperaReserva(op)) return 'espera';
  if (op.ap < 1) return 'sinPA';
  return sitiosLlegada(op).length ? null : 'sinSitio';
}
/**
 * El agente aparece en (x, y): cuenta como Reposicionarse (o como Correr: Venganza llameante), retira un marcador y, si es el segundo del
 * punto de inflexión, los demás de la reserva quedan usados. opciones: { orden, marca: id del marcador, espectro: 'correr' | 'nivel' | null }
 * Devuelve { marca: el retirado o null, usados: los que ya no se activan }.
 */
export function materializar(op, x, y, { orden = 'engage', marca = null, espectro = null } = {}) {
  const enZona = enSuZona(op, x, y), cerca = marcasEn(op, x, y), todas = marcasManif(op.team);
  const lista = enZona && !cerca.length ? todas : enZona ? [...cerca, ...todas] : cerca;
  const quita = lista.find(m => m.id === marca) || lista[0] || null;
  const elige = eligeOrden(op, x, y);
  op.x = +x.toFixed(2); op.y = +y.toFixed(2); op.z = 0;
  delete op.bajoTierra; delete op.reserva;
  op.order = elige ? orden : 'engage';
  op.llegoTP = tray.tp; op.llegoAct = op.activaciones || 0;
  if (claveLC(op) === 'espectro' && espectro === 'nivel') { op.espectroAct = op.activaciones || 0; sincronizarNivel(op); }
  op.ap -= 1;
  op.used = [...(op.used || []), claveLC(op) === 'espectro' && espectro === 'correr' ? 'dash' : 'reposition'];
  if (quita) tray.marcadores = tray.marcadores.filter(m => m.id !== quita.id);
  const usados = llegadas(op.team) >= POR_PUNTO ? reservas(op.team).filter(o => o.ready) : [];
  for (const o of usados) Object.assign(o, { ready: false, ap: o.apl, used: [] });
  return { marca: quita, usados };
}

/* ---------- armas y ardides ---------- */
export const esBolter = w => !!w && w.type === 'R' && /^(Pistola bólter|Bólter)$/.test(w.name);
// Rencor ardiente: tantos puntos como el punto de inflexión (4 como mucho), menos los gastados
export const puntosRencor = s => activoLC(s, 'Rencor ardiente') ? Math.max(0, Math.min(4, tray.tp) - cuenta('rencorLC', s)) : 0;
// ¿Vio a un compañero caer? Los enemigos que puede asustar Sembrar el miedo: a 3″ o menos de la víctima (la vista la mira la interfaz)
export const cercaDe = (v, max) => OPS.filter(o => o !== v && enMesa(o) && dist(o.x, o.y, v.x, v.y) - opR(o) - opR(v) <= max + 1e-9 && Math.abs((o.z || 0) - (v.z || 0)) <= max);

/* ---------- chequeo de desmaterializarse (nivel 4) ---------- */
// Tira `n` 1D3 (con el D6 de `die`). Con algún 1: cada enemigo de la lista sufre 1D3 y el agente queda incapacitado. Lo usan la mesa y, en
// línea, la comprobación del otro navegador (src/net/fairdice.js). -> { dados, falla, danos: [{ op, d }] }
export function desmaterializar(op, n, enemigos, die) {
  const d3 = () => Math.ceil(die() / 2), dados = Array.from({ length: n }, d3), falla = dados.includes(1), danos = [];
  if (falla) {
    for (const e of enemigos) { const d = d3(); danarAgente(e, d, die); danos.push({ op: e, d }); }
    op.wounds = 0; op.alive = false;
  }
  return { dados, falla, danos };
}

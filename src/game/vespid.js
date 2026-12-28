/**
 * Reglas de los Aguijones Alados Véspid (sin DOM). Textos en src/i18n/es.js (T.vespid); perfiles en
 * src/data/teams/aguijones-vespid.js; efectos sobre tiradas, movimiento, ardides y equipo en src/ui/vespid.js.
 *
 * Con nuestras palabras:
 *  - Comunión: cada fase de estrategia se pierden los puntos que quedaran y se ganan 1D3, y 1 más con un Dron de vigilancia en la mesa
 *    (tray.comunion = [bando 0, bando 1]). Sin gastar 1 punto, un Véspid solo dispara al enemigo más cercano a 8″ o menos y solo
 *    carga al más cercano que alcance; recoger marcadores y las acciones de misión cuestan 1 punto; y 1 punto repite un dado al
 *    disparar. El Dron no se ve afectado.
 *  - Marcas en el agente: movPI (punto de inflexión en que se movió o voló: Carga de neutrones), movAct (la activación en que se
 *    movió o voló) y voloAct (la activación en que voló: Ocelos). Las activaciones se cuentan con op.activaciones.
 *  - Fichas de Fragmento de neutrones: op.fragmentos (cuántas) y fragPI (el punto de inflexión en que ya hicieron daño).
 *  - Lluvia de neutrones: marcadores 'lluvia' de tray.marcadores; lluviaPI, el punto de inflexión en que el agente ya sufrió su daño.
 */
import { enControl } from '../engine/control.js';
import { dist, opGap, opR, perimeterPts } from '../engine/geometry.js';
import { KINDS } from '../engine/world.js';
import { LEVELS, floorAt } from '../engine/grid.js';

export const COMANDO = '3356062570';
export const ALCANCE_COMUNION = 8;     // sin gastar puntos, solo el más cercano a esta distancia
export const ALCANCE_LLUVIA = 2;
export const EXTRA_ANTORCHA = 2;       // ″ de más del Reposicionarse de Asalto con antorcha celeste
export const ALTURA_OCELOS = 3;

export const esVespid = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
export const esDron = op => esVespid(op) && claveDe(op) === 'dron';
export const vespidNoDron = op => esVespid(op) && claveDe(op) !== 'dron';
export const esDeNeutrones = w => !!w && w.type === 'R' && /neutrones/i.test(w.name);
const vivo = o => !!o && o.alive && o.deployed !== false;
const cerca = (a, b) => enControl(a, b);

/* ---------- movimiento ---------- */
export function marcarMovido(op, tp, vuelo = false) {
  op.movPI = tp;
  if (op.reaccion) return;             // reaccionar no es activarse
  op.movAct = op.activaciones || 0;
  if (vuelo) op.voloAct = op.activaciones || 0;
}
const enSuActivacion = (op, marca) => marca !== undefined && op.ready && !op.reaccion && marca === (op.activaciones || 0);
export const seMovioPI = (op, tp) => op.movPI === tp;
export const seMovioAct = op => enSuActivacion(op, op.movAct);
export const voloAct = op => enSuActivacion(op, op.voloAct);

/* ---------- Comunión ---------- */
// Los puntos que gana un bando al preparar la fase de estrategia: { dados, elegido, dron, total } o null si no juega Véspid.
// Con Neuroestimulante se tiran 2D3 y se usa el mayor (siempre conviene).
export function ganarComunion(team, ops, d3, neuro) {
  if (!ops.some(o => o.team === team && esVespid(o))) return null;
  const dados = neuro ? [d3(), d3()] : [d3()], elegido = Math.max(...dados), dron = ops.some(o => o.team === team && vivo(o) && esDron(o));
  return { dados, elegido, dron, total: elegido + (dron ? 1 : 0) };
}
// Los enemigos a los que `op` puede disparar sin gastar: el más cercano a 8″ o menos (varios solo si empatan), sin contar a los que
// están en la zona de control de otro Véspid amigo. SUPUESTO: el más cercano cuenta aunque ahora no sea un blanco válido.
export function masCercanos(op, ops) {
  const amigos = ops.filter(o => vivo(o) && o.team === op.team && o.id !== op.id && esVespid(o));
  const lista = ops.filter(e => vivo(e) && e.team !== op.team && !amigos.some(a => cerca(a, e)))
    .map(e => ({ e, d: Math.max(0, opGap(op, e)) })).filter(x => x.d <= ALCANCE_COMUNION + 1e-9);
  const min = Math.min(...lista.map(x => x.d));
  return lista.filter(x => x.d <= min + 1e-6).map(x => x.e);
}
export const disparoLibre = (op, blanco, ops) => !vespidNoDron(op) || blanco.team === op.team || masCercanos(op, ops).some(e => e.id === blanco.id);
// Los enemigos junto a los que puede acabar un Cargar sin gastar: el más cercano de los que alcanza (alcanza(e) -> bool lo mide la
// interfaz) y los que empaten con él. [] si no alcanza a ninguno.
export function masCercanosCarga(op, ops, alcanza) {
  const lista = ops.filter(e => vivo(e) && e.team !== op.team).map(e => ({ e, d: opGap(op, e) })).sort((a, b) => a.d - b.d);
  const primero = lista.find(x => alcanza(x.e));
  return primero ? lista.filter(x => x === primero || (Math.abs(x.d - primero.d) <= 1e-6 && alcanza(x.e))).map(x => x.e) : [];
}

/* ---------- Entrar en comunión ---------- */
// ¿Le cuesta 0 PM este ardid al bando? ardidDe(op): el que eligió su Himenóptero
export const ardidGratis = (team, ardid, ops, ardidDe) => ops.some(o => vivo(o) && o.team === team && esVespid(o) && claveDe(o) === 'himenoptero'
  && ardidDe(o) === ardid && !ops.some(e => vivo(e) && e.team !== team && cerca(o, e)));

/* ---------- Asalto con antorcha celeste ---------- */
const distSeg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return dist(px, py, ax + t * dx, ay + t * dy);
};
// ¿Está entero bajo terreno aventajado? (el centro y todo el borde de su peana tienen un piso encima)
export const bajoAventajado = o => !(o.z || 0) && LEVELS.length > 0
  && [[o.x, o.y], ...perimeterPts(o, 8)].every(([x, y]) => LEVELS.some(L => L.vantage && floorAt(L, x, y)));
// Los agentes en la zona de achicharramiento (la franja, del ancho de la peana, entre de donde salió y donde cayó), del más lejano al
// más cercano. Quema a cualquiera, también a los tuyos. SUPUESTO: basta con que la franja toque la peana.
export function achicharrados(op, x0, y0, x1, y1, ops) {
  const R = opR(op), lejos = o => dist(o.x, o.y, x1, y1) - opR(o);
  return ops.filter(o => vivo(o) && o.id !== op.id && distSeg(o.x, o.y, x0, y0, x1, y1) <= R + opR(o) + 1e-9 && !bajoAventajado(o))
    .sort((a, b) => lejos(b) - lejos(a));
}

/* ---------- Lluvia de neutrones ---------- */
// ¿Está (o pasa) `op` a 2″ o menos de un marcador de Lluvia enemigo? ruta: los puntos por los que se movió, o null (donde está)
export function bajoLluvia(op, marcadores, ruta = null) {
  const pts = ruta && ruta.length ? ruta : [[op.x, op.y]], max = opR(op) + ALCANCE_LLUVIA + 1e-9;
  return (marcadores || []).some(m => m.tipo === 'lluvia' && m.equipo !== op.team && pts.some((p, i) => {
    const q = pts[Math.max(0, i - 1)];
    return distSeg(m.x, m.y, q[0], q[1], p[0], p[1]) - m.r <= max;
  }));
}

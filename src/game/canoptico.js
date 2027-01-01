/**
 * Reglas del Círculo Canóptico (sin DOM). Textos en src/i18n/es.js (T.canoptico); perfiles en
 * src/data/teams/circulo-canoptico.js; efectos sobre tiradas, ardides, equipo y acciones en src/ui/canoptico.js.
 *
 * Con nuestras palabras:
 *  - Nodos de obeliscos: cada bando del Círculo tiene 3 marcadores (tipo 'nodo' de tray.marcadores). Se colocan en su
 *    territorio en el primer punto de inflexión y se mueven hasta 3″ cada uno en los siguientes (gambito estratégico).
 *  - Matriz: dos nodos a 6″ o menos (en horizontal) se unen con una franja de 20 mm de ancho; los nodos y esas franjas son la
 *    matriz. Con el Manipulador de matriz, la franja hacia el Geomante se ensancha hasta cubrir su peana (preguntas y respuestas
 *    del equipo). SUPUESTOS: la distancia entre nodos se mide de borde a borde; un agente está "en la matriz" si su peana la
 *    toca; la matriz está "interpuesta" si la línea de centro a centro entre dos agentes cruza la franja o un nodo.
 *  - Muros (combate cerrado, preguntas y respuestas del equipo): no se mide la matriz a través de un muro, así que dos nodos
 *    con un muro entre ellos no se unen (la matriz no se dobla); y un nodo no puede moverse atravesando un muro. En la app,
 *    "muro" es el terreno 'wall' de Gallowdark (noclimb), sin contar las escotillas; las ruinas de Volkus no lo son.
 *  - Un agente del Círculo en la matriz: Certera 1 en las armas de su ficha y +1 LPA (hasta 3).
 *  - Los nodos controlan los marcadores de objetivo a 1″ o menos sin enemigos que los disputen; si nodos de los dos bandos
 *    llegan al mismo marcador, ningún nodo lo controla.
 *  - Firmeza (Trepatumbas): cuenta LPA 3 al controlar marcadores. Constructo prescindible (Combatiente): no cuenta en la
 *    operación de bajas.
 */
import { dist, opR } from '../engine/geometry.js';
import { KINDS, TERRAIN } from '../engine/world.js';
import { OBJ_R } from '../config.js';
import { marcadoresDe } from './marcadores.js';

export const COMANDO = '3592724257';
export const ALCANCE_NODOS = 6;            // distancia máxima entre dos nodos para unirse
export const ANCHO_MATRIZ = 20 / 25.4;     // 20 mm
export const MOVER_GAMBITO = 3;            // cada nodo, en cada punto de inflexión tras el primero
export const ANIMAR_TOTAL = 6;             // Animar nodos de obeliscos: 6″ entre todos
export const MAX_LPA_MATRIZ = 3;
export const NODOS = 3;

export const esCC = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
const palabra = (op, p) => ((KINDS[op && op.kind] || {}).palabras || []).includes(p);
export const esCanoptico = op => esCC(op) && palabra(op, 'canoptico');
export const esGeomante = op => esCC(op) && claveDe(op) === 'geomante';
export const prescindibleCC = op => esCC(op) && claveDe(op) === 'combatiente';
export const comandoCC = equipo => !!equipo && equipo.id === COMANDO;

/* ---------- geometría ---------- */
// distancia de un punto al segmento ab
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
  return dist(px, py, ax + t * dx, ay + t * dy);
}
const cruza = (a, b, c, d) => {   // ¿se cortan los segmentos ab y cd?
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};
// distancia entre los segmentos ab y cd
const distSegs = (a, b, c, d) => cruza(a, b, c, d) ? 0 : Math.min(distSeg(a.x, a.y, c.x, c.y, d.x, d.y), distSeg(b.x, b.y, c.x, c.y, d.x, d.y),
  distSeg(c.x, c.y, a.x, a.y, b.x, b.y), distSeg(d.x, d.y, a.x, a.y, b.x, b.y));

// media anchura de la franja junto a cada extremo: 10 mm, o el radio de la peana si es el Geomante (Manipulador de matriz)
const media = n => n.geomante ? n.r : ANCHO_MATRIZ / 2;
// ¿toca la franja entre los nodos a y b un círculo (x, y, radio r)? La anchura cambia de un extremo al otro
function tocaFranja(a, b, x, y, r) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L)) : 0;
  return dist(x, y, a.x + t * dx, a.y + t * dy) <= media(a) + (media(b) - media(a)) * t + r + 1e-9;
}

/* ---------- muros (combate cerrado) ---------- */
const esMuro = t => t.kind === 'wall' && t.noclimb && !t.hatch;
// ¿corta el segmento ab el rectángulo r? (Liang-Barsky)
function cortaRect(ax, ay, bx, by, r) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - r.x], [dx, r.x + r.w - ax], [-dy, ay - r.y], [dy, r.y + r.h - ay]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 <= t1;
}
// ¿Hay un muro entre los puntos a y b?
export const muroEntre = (a, b, terreno = TERRAIN) => (terreno || []).some(t => esMuro(t) && cortaRect(a.x, a.y, b.x, b.y, t));

/* ---------- nodos y matriz ---------- */
// Los nodos de un bando: sus marcadores 'nodo' y, con el Manipulador de matriz activo, su Geomante como cuarto nodo
export function nodosDe(lista, equipo, ops = [], manipulador = null) {
  const out = marcadoresDe('nodo', lista).filter(m => m.equipo === equipo).map(m => ({ x: m.x, y: m.y, r: m.r, id: m.id }));
  if (manipulador && manipulador.equipo === equipo) {
    const g = ops.find(o => o.id === manipulador.op && o.alive && o.deployed !== false);
    if (g) out.push({ x: g.x, y: g.y, r: opR(g), geomante: true });
  }
  return out;
}
// Las uniones de la matriz: pares de nodos a 6″ o menos (de borde a borde)
export function enlaces(nodos) {
  const out = [];
  for (let i = 0; i < nodos.length; i++) for (let j = i + 1; j < nodos.length; j++) {
    const a = nodos[i], b = nodos[j];
    if (dist(a.x, a.y, b.x, b.y) - a.r - b.r <= ALCANCE_NODOS + 1e-9 && !muroEntre(a, b)) out.push([a, b]);
  }
  return out;
}
// La matriz de un bando: { nodos, enlaces } (enlaces vacío: no hay matriz)
export const matrizDe = (lista, equipo, ops, manipulador) => { const nodos = nodosDe(lista, equipo, ops, manipulador); return { nodos, enlaces: enlaces(nodos) }; };
// ¿Toca la matriz un círculo (x, y, radio r)? Los nodos sueltos (sin unión) no forman matriz.
export function tocaMatriz(mat, x, y, r = 0) {
  if (!mat.enlaces.length) return false;
  const unidos = new Set(mat.enlaces.flat());
  if ([...unidos].some(n => dist(x, y, n.x, n.y) <= n.r + r + 1e-9)) return true;
  return mat.enlaces.some(([a, b]) => tocaFranja(a, b, x, y, r));
}
export const enMatriz = (op, mat) => !!op && tocaMatriz(mat, op.x, op.y, opR(op));
// ¿Está la matriz interpuesta entre a y b? (la línea de centro a centro la cruza)
export function interpuesta(mat, a, b) {
  if (!a || !b || !mat.enlaces.length) return false;
  const p = { x: a.x, y: a.y }, q = { x: b.x, y: b.y };
  const unidos = new Set(mat.enlaces.flat());
  if ([...unidos].some(n => distSeg(n.x, n.y, p.x, p.y, q.x, q.y) <= n.r + 1e-9)) return true;
  const n = Math.ceil(dist(p.x, p.y, q.x, q.y) / 0.1);
  return mat.enlaces.some(([n1, n2]) => distSegs(p, q, n1, n2) <= ANCHO_MATRIZ / 2 + 1e-9
    || ((n1.geomante || n2.geomante) && Array.from({ length: n + 1 }, (_, i) => i / (n || 1)).some(k => tocaFranja(n1, n2, p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, 0))));
}

/* ---------- +1 LPA en la matriz ---------- */
// Pone o quita el +1 LPA según estén o no en la matriz (op.lpaMatriz marca que lo tiene). Un agente que ya terminó su
// activación solo cambia su LPA; uno que puede actuar gana o pierde también 1 PA. true si cambió algo.
export function sincronizarLPA(ops, matrices) {
  let cambio = false;
  for (const o of ops) {
    if (!esCC(o)) continue;
    const dentro = o.alive && o.deployed !== false && enMatriz(o, matrices[o.team]);
    if (dentro && !o.lpaMatriz && o.apl < MAX_LPA_MATRIZ) {
      o.lpaMatriz = true; o.apl += 1; if (o.ready) o.ap += 1; cambio = true;
    } else if (!dentro && o.lpaMatriz) {
      delete o.lpaMatriz; o.apl = Math.max(1, o.apl - 1); if (o.ready) o.ap = Math.max(0, o.ap - 1); cambio = true;
    }
  }
  return cambio;
}

/* ---------- control de marcadores ---------- */
// Quién controla `obj` con los nodos: el bando cuyos nodos están a 1″ o menos y sin enemigos disputándolo; si nodos de
// los dos bandos llegan, ninguno. undefined: los nodos no cambian nada.
export function controlNodos(obj, apl, lista) {
  const cerca = [0, 1].filter(s => nodosDe(lista, s).some(n => dist(n.x, n.y, obj.x, obj.y) - n.r - OBJ_R <= 1 + 1e-9));
  if (cerca.length !== 1) return undefined;
  const s = cerca[0];
  return apl[1 - s] > 0 ? undefined : s;
}

/* ---------- territorio y colocación ---------- */
// ¿Es (x, y) del territorio del bando? SUPUESTO: la mitad de la mesa más cercana a su zona de descenso.
export function enTerritorio(x, y, equipo, dropzones, distanciaAZona) {
  const propia = dropzones[equipo], rival = dropzones[1 - equipo];
  if (!propia || !rival) return true;
  const q = dropzones[0].territorio;      // la última misión de la campaña: tu territorio es un rectángulo en el centro
  if (q) return (x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) === (equipo === 0);
  return distanciaAZona(x, y, propia) <= distanciaAZona(x, y, rival) + 1e-9;
}
// Tres puntos para colocar los nodos de la computadora (o si nadie los colocó): en línea, de lado a lado, a mitad de
// camino entre su zona de descenso y el centro de la mesa, separados 5″
export function puntosAutomaticos(equipo, dropzones, bw, bh) {
  const dz = dropzones[equipo];
  if (!dz) return [];
  const cx = dz.x + dz.w / 2, cy = dz.y + dz.h / 2, mx = bw / 2, my = bh / 2;
  const px = cx + (mx - cx) * 0.55, py = cy + (my - cy) * 0.55;
  const horizontal = Math.abs(my - cy) >= Math.abs(mx - cx);   // zonas arriba/abajo: la línea va de lado a lado
  const acota = (v, a, b) => Math.max(a, Math.min(b, v));
  return [-1, 0, 1].map(k => horizontal ? { x: acota(px + k * 5.5, 1, bw - 1), y: py } : { x: px, y: acota(py + k * 5.5, 1, bh - 1) });
}

/* ---------- Control canóptico ----------
 * El constructo elegido (op.controlCanoptico = { de, prev: { ready, ap, apl, used } }) hace una acción libre de 1 PA en plena
 * activación del Geomante: los dos comparten `grupo` (como el Rebaño mutante) para poder actuar. Al hacer esa acción (o si
 * cae, o si el Geomante termina) vuelve a como estaba: apostado con sus PA, o usado. Devuelve el Geomante del último que cerró. */
export function cerrarControles(ops, forzar = null) {
  let cambio = null;
  for (const o of ops) {
    const c = o.controlCanoptico;
    if (!c) continue;
    const g = ops.find(x => x.id === c.de);
    const hecho = forzar === c.de || !o.alive || !g || !g.alive || !g.ready || (o.used || []).length > c.prev.used.length;
    if (!hecho) continue;
    o.ready = c.prev.ready;
    o.ap = c.prev.ready ? Math.max(0, c.prev.ap + (o.apl - c.prev.apl)) : 0;
    o.used = c.prev.ready ? [...c.prev.used] : [];
    delete o.grupo; delete o.controlCanoptico;
    if (g) delete g.grupo;
    cambio = g || null;
  }
  return cambio;
}
export function empezarControl(geomante, t) {
  const grupo = 'cc' + geomante.id;
  t.controlCanoptico = { de: geomante.id, prev: { ready: !!t.ready, ap: t.ap, apl: t.apl, used: [...(t.used || [])] } };
  t.ready = true; t.ap = 1; t.used = [];
  t.grupo = grupo; geomante.grupo = grupo;
}

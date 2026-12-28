/**
 * Equipo universal que se coloca en la mesa (sin DOM): dónde se puede poner cada objeto y qué le hace al terreno.
 * Las reglas, con nuestras palabras:
 *  - Barricadas ligeras (terreno ligero), pesada (terreno pesado) y portátil: estorban el paso (se trepan) y dan cobertura
 *    (segmentosCobertura, src/ui/unicas.js). A más de 2″ de otros objetos con volumen y del terreno accesible, en el suelo.
 *  - Alambre: terreno expuesto (ni cubre ni tapa) que se cruza pagando 1″ más.
 *  - Escaleras: contra un terreno de 2″ o más; trepar junto a una cuesta 1″.
 *  - Mina: explota la primera vez que queda en la zona de control de un agente (1D3+3).
 *  - Depósito de munición y aparato de comunicaciones: marcadores que se controlan (src/ui/objetos.js).
 * En la rejilla, las barricadas y el alambre usan la clase C_MUEBLE: solo cuenta para moverse; la visión no la mira.
 * SUPUESTOS: medidas de las piezas (src/game/marcadores.js); la escalera deja la escalada en 1″ también cuando el motor
 * redondearía a 2″; si la ruta escala dos veces junto a escaleras, las dos cuestan 1″.
 */
import { puntoEnControl } from '../engine/control.js';
import { CTRL, OBJ_R } from '../config.js';
import { dist, opR } from '../engine/geometry.js';
import { C_FREE, C_LIGHT, C_MUEBLE, C_OVER, C_STEP, C_WALL, G, GRES, rehacerSuelo } from '../engine/grid.js';
import { buildNav, setEscaleras } from '../engine/movement.js';
import { BH, BW, DROPZONES, OBJECTIVES } from '../engine/world.js';
import { aZona, enTerritorio, geometria } from './misiones.js';
import { TIPOS } from './marcadores.js';

export const BARRICADAS = ['barricadaLigera', 'barricadaPesada', 'barricadaPortatil'];
const CON_VOLUMEN = [...BARRICADAS, 'alambre', 'escalera'];
const ALTO_ZQ = { barricadaLigera: 2, barricadaPortatil: 2, barricadaPesada: 3, alambre: 1 };   // medias pulgadas
const esSeg = tipo => (TIPOS[tipo] || {}).forma === 'segmento';

export function extremos(m) {
  const h = (m.largo || 0) / 2, c = Math.cos(m.rot || 0), s = Math.sin(m.rot || 0);
  return [[m.x - c * h, m.y - s * h], [m.x + c * h, m.y + s * h]];
}
export function distASegmento(x, y, [[ax, ay], [bx, by]]) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
  return dist(x, y, ax + dx * t, ay + dy * t);
}
const cruzan = ([a, b], [c, d]) => {
  const v = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return v(a, b, c) * v(a, b, d) < 0 && v(c, d, a) * v(c, d, b) < 0;
};
const entreSegmentos = (p, q) => cruzan(p, q) ? 0 : Math.min(...p.map(e => distASegmento(e[0], e[1], q)), ...q.map(e => distASegmento(e[0], e[1], p)));

// recorre las celdas a `lim`″ o menos del centro (x, y): f(clase, k, cx, cy); si devuelve true, para
function celdasCerca(x, y, lim, f) {
  const ri = Math.ceil(lim / GRES) + 1, ci = Math.floor(x / GRES), cj = Math.floor(y / GRES);
  for (let j = Math.max(0, cj - ri); j <= Math.min(G.ny - 1, cj + ri); j++) for (let i = Math.max(0, ci - ri); i <= Math.min(G.nx - 1, ci + ri); i++) {
    const cx = (i + 0.5) * GRES, cy = (j + 0.5) * GRES;
    if (dist(x, y, cx, cy) <= lim && f(G.cls[j * G.nx + i], j * G.nx + i, cx, cy)) return true;
  }
  return false;
}
const muro = c => c >= C_WALL && c <= C_LIGHT;

// La escalera se apoya sola en el muro más cercano al toque (a 1,2″ o menos): { x, y, rot } o null
export function apoyarEscalera(x, y) {
  const alto = (c, k) => muro(c) && G.zq[k] >= 4 && !G.acc[k];
  let p = null, md = Infinity;
  celdasCerca(x, y, 1.2, (c, k, cx, cy) => { const d = dist(x, y, cx, cy); if (alto(c, k) && d < md) { md = d; p = [cx, cy]; } });
  if (!p) return null;
  // hacia dónde queda lo libre: de la masa de muro cercana al punto de apoyo hacia fuera
  let nx = 0, ny = 0;
  celdasCerca(p[0], p[1], 0.6, (c, k, cx, cy) => { const s = alto(c, k) ? -1 : 1; nx += s * (cx - p[0]); ny += s * (cy - p[1]); });
  let L = Math.hypot(nx, ny);
  if (L < 1e-6 || nx * (x - p[0]) + ny * (y - p[1]) < 0) { nx = x - p[0]; ny = y - p[1]; L = Math.hypot(nx, ny) || 1; }
  const r = v => Math.round(v * 100) / 100;
  return { x: r(p[0] + nx / L * 0.15), y: r(p[1] + ny / L * 0.15), rot: r(Math.atan2(nx, -ny)) };
}

// ¿Puede el bando `equipo` poner `tipo` en (x, y)? null si vale, o la clave del motivo (T.objetos.motivo).
// libre: al recolocar la barricada portátil en plena batalla no cuenta el territorio
export function motivoObjeto(tipo, x, y, rot, equipo, marcadores, { libre = false, largo = TIPOS[tipo].largo } = {}) {
  const m = { tipo, x, y, rot, largo }, puntas = esSeg(tipo) ? extremos(m) : [[x, y]], r = esSeg(tipo) ? 0.1 : TIPOS[tipo].r;
  if (puntas.some(([a, b]) => a < r || b < r || a > BW - r || b > BH - r)) return 'fuera';
  if (!libre) {
    const g = geometria(BW, BH, DROPZONES);
    if (tipo === 'barricadaPesada') { if (puntas.some(([a, b]) => aZona(g, equipo, a, b) > 4 + 1e-9)) return 'zona'; }
    else if (puntas.some(([a, b]) => !enTerritorio(g, equipo, a, b, r))) return 'territorio';
  }
  const seg = puntas.length > 1 ? puntas : [puntas[0], puntas[0]], otros = marcadores || [];
  if (tipo === 'escalera') { if (!apoyarEscalera(x, y)) return 'muro'; }
  else {   // en el suelo de la mesa: ninguna celda ocupada por terreno ni por un piso
    const n = Math.max(1, Math.ceil((esSeg(tipo) ? largo : 0) / 0.1));
    for (let i = 0; i <= n; i++) {
      const px = seg[0][0] + (seg[1][0] - seg[0][0]) * i / n, py = seg[0][1] + (seg[1][1] - seg[0][1]) * i / n;
      if (celdasCerca(px, py, 0.12, c => esSeg(tipo) ? !(c === C_FREE || c === C_STEP || c === C_MUEBLE) : muro(c))) return 'terreno';
    }
  }
  if (CON_VOLUMEN.includes(tipo) && otros.some(o => CON_VOLUMEN.includes(o.tipo) && entreSegmentos(seg, extremos(o)) <= 2)) return 'cerca';
  // la mina, a más de 2″ de todo otro marcador (también los de objetivo); las barricadas y las escaleras son terreno, no marcadores
  if (tipo === 'mina' && (otros.some(o => !CON_VOLUMEN.includes(o.tipo) && dist(o.x, o.y, x, y) - (o.r || 0) - r <= 2)
    || (OBJECTIVES || []).some(o => dist(o.x, o.y, x, y) - OBJ_R - r <= 2))) return 'cerca';
  if (tipo === 'deposito' || tipo === 'comunicaciones') return null;
  const lim = tipo === 'escalera' ? 1 : 2;   // puertas y otro terreno accesible
  for (let i = 0; i <= 4; i++) if (celdasCerca(seg[0][0] + (seg[1][0] - seg[0][0]) * i / 4, seg[0][1] + (seg[1][1] - seg[0][1]) * i / 4, lim, (c, k) => G.acc[k] && c !== C_MUEBLE)) return 'accesible';
  return null;
}

/* ---------- la rejilla ---------- */
let de = null, clave = '', tocadas = [], enManos = null;
// la barricada portátil que un agente está moviendo (su id): mientras tanto no estorba
export const llevarBarricada = id => { enManos = id; };
// Pone en la rejilla las barricadas y el alambre de la mesa, y las escaleras en el motor de rutas, solo si cambiaron. true si cambió algo.
export function sincronizarObjetos(marcadores) {
  if (!G || !G.cls) return false;
  const lista = (marcadores || []).filter(m => (ALTO_ZQ[m.tipo] || m.tipo === 'escalera') && m.id !== (enManos ?? undefined));
  const ahora = lista.map(m => `${m.tipo}@${m.x},${m.y},${m.rot},${m.largo}`).join(';');
  if (de !== G) { de = G; clave = ''; tocadas = []; }
  if (ahora === clave) return false;
  for (const [k, c, z, a] of tocadas) { G.cls[k] = c; G.zq[k] = z; G.acc[k] = a; }
  tocadas = [];
  for (const m of lista) {
    if (!ALTO_ZQ[m.tipo]) continue;
    const seg = extremos(m), g = m.tipo === 'alambre' ? 0.1 : 0.16;
    celdasCerca(m.x, m.y, m.largo / 2 + 0.3, (c, k, cx, cy) => {
      if ((c === C_FREE || c === C_STEP) && distASegmento(cx, cy, seg) <= g) {
        tocadas.push([k, c, G.zq[k], G.acc[k]]);
        G.cls[k] = C_MUEBLE; G.zq[k] = ALTO_ZQ[m.tipo]; G.acc[k] = m.tipo === 'alambre' ? 1 : 0;
      }
    });
  }
  clave = ahora;
  setEscaleras(lista.filter(m => m.tipo === 'escalera').map(m => ({ x: m.x, y: m.y, seg: extremos(m) })));
  rehacerSuelo(); buildNav();
  return true;
}

/* ---------- minas, control y barricada portátil ---------- */
// La mina que activa `op` al recorrer `ruta` ([[x, y], ...]) o donde está
export function minaPisada(op, ruta, marcadores) {
  const pts = ruta && ruta.length > 1 ? ruta : [[op.x, op.y], [op.x, op.y]];
  const enZonaDe = (m, [ax, ay], [bx, by]) => {      // un muro entre la mina y el agente evita que la active
    const n = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / 0.1));
    for (let k = 0; k <= n; k++) if (puntoEnControl({ ...op, x: ax + (bx - ax) * k / n, y: ay + (by - ay) * k / n }, { x: m.x, y: m.y, z: op.z }, m.r)) return true;
    return false;
  };
  return (marcadores || []).find(m => m.tipo === 'mina' && pts.some((p, i) => i && distASegmento(m.x, m.y, [pts[i - 1], p]) - opR(op) - m.r <= CTRL + 1e-9 && enZonaDe(m, pts[i - 1], p))) || null;
}
// ¿Está `op` pegado a una barricada portátil? La que sea, o null
export const portatilDe = (op, marcadores) => !op || op.z ? null
  : (marcadores || []).find(m => m.tipo === 'barricadaPortatil' && distASegmento(op.x, op.y, extremos(m)) - opR(op) <= 0.5) || null;
// Dónde queda la barricada cuando el agente termina en (x, y): a la misma distancia, por el lado más parecido al de antes
export function sitioPortatil(m, desde, x, y, equipo, marcadores) {
  const a0 = Math.atan2(m.y - desde.y, m.x - desde.x), d = dist(m.x, m.y, desde.x, desde.y), otros = (marcadores || []).filter(o => o.id !== m.id);
  for (const giro of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]) {
    const g = giro * Math.PI / 8, nx = x + Math.cos(a0 + g) * d, ny = y + Math.sin(a0 + g) * d, rot = (m.rot || 0) + g;
    if (!motivoObjeto(m.tipo, nx, ny, rot, equipo, otros, { libre: true, largo: m.largo })) return { ...m, x: Math.round(nx * 100) / 100, y: Math.round(ny * 100) / 100, rot: Math.round(rot * 100) / 100 };
  }
  return null;
}

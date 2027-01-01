/**
 * Reglas de los Señores Dragoneros Exoditas (sin DOM). Textos en src/i18n/es.js (T.exoditas); perfiles en src/data/teams/exoditas.js; tiradas,
 * ventanas, ardides, mejoras y equipo en src/ui/exoditas.js; lo que se toca y se dibuja en el mapa en src/ui/exoditas-mapa.js; la computadora
 * en src/ui/exoditas-ia.js.
 *
 * Con nuestras palabras:
 *  - Los jinetes no cargan, corren, retroceden ni se reposicionan: esprintan (0 PA, en línea recta hacia su frente o hacia atrás, con un giro
 *    de hasta 45°) y giran (1 PA). El frente de cada uno es op.rumboEX (radianes, 0 = hacia x creciente). Lo que lleva movido en el punto de
 *    inflexión, en op.movPIEX (12″ como mucho); la carrera de la activación, en op.carreraEX:
 *      { act, dir (1 | -1), hecho (″ gastadas), dist (″ recorridas), piv (ya giró), pausa ('disparo' | 'mision' | null), n0, fin, canto }
 *  - Velocidad: op.velEX = 3 | 4 | 7. Viento protector la sube un nivel: op.vientoEX = { de, tp }. nivelVel da la que cuenta ahora.
 *  - Dos activaciones por punto de inflexión: op.actPIEX (terminadas), op.gastoEX (PA gastados en ellas) y op.topeEX (los PA con los que
 *    empieza la que toca: 3 como mucho). Solo queda usado tras la segunda.
 *  - Reserva: op.reserva y op.bajoTierra, como la Legión de los Condenados (src/game/legion.js). Entran por su borde de la mesa.
 *  - Marcas: vale mirar cada una en su función. Lo que es una vez por punto de inflexión del comando va en tray[k][bando] = punto de inflexión.
 *
 * SUPUESTOS:
 *  - la peana es redonda (ver src/data/teams/exoditas.js). Al correr pasa por donde quepan los 42 mm de ancho de la de verdad; al acabar
 *    tiene que caber la redonda. El giro se hace sobre el centro (las reglas dejan elegir también el frente o la parte de atrás);
 *  - bajo un piso de Volkus (2,5″ o 3″) no cabe un jinete: puede pasar por debajo, pero no terminar ahí;
 *  - un terreno de menos de 2″ se cruza como accesible: 1″ más por cada uno. Las barricadas y el alambre que atraviesa se retiran;
 *  - nunca están a cubierto ni ofuscados salvo que TODAS las líneas crucen terreno pesado de 2″ o más;
 *  - la Velocidad sale de las pulgadas recorridas de verdad, no de las gastadas (así no hay carreras de pasitos);
 *  - Chocar y derribar: el Filo del Clan hace 1D3 desde las 4″.
 */
import { BH, BW, DROPZONES, KINDS, MAP, OBJECTIVES, OPS } from '../engine/world.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { C_LIGHT, C_MUEBLE, C_WALL, G, GRES, LEVELS, clearAt, floorAt, onLayer } from '../engine/grid.js';
import { enControl } from '../engine/control.js';
import { coberturaEntera, firmaBlancos, ignoraAmigos, noOfuscable } from '../engine/shots.js';
import { controlForzado, enRangoDe, enRangoMision } from '../engine/objetivos.js';
import { mermaPenetracion, sinRepetirTodo } from '../engine/dice.js';
import { amenazaPropia } from '../engine/threat.js';
import { WPN } from '../config.js';
import { EXODITAS } from '../data/teams/exoditas.js';
import { extremos } from './objetos.js';
import { combateExtra, paDeInicio } from './acciones.js';
import { efectoEn } from './unicas.js';

export const COMANDO = EXODITAS;
export const ARDID_EX = {
  precision: 'Precisión veloz', furia: 'Furia de draco', evasion: 'Evasión sinuosa', chocar: 'Chocar y derribar',
  espiritu: 'Espíritu de supervivencia', salto: 'Salto', feral: 'Hambre feral', jinetes: 'Jinetes expertos',
};
export const ADELANTE = 9, ATRAS = 3, POR_PUNTO = 12, PA_MAX = 3, CUARTO = Math.PI / 4;
const MEDIO_ANCHO = 21 / 25.4 - 0.06;       // la mitad de los 42 mm, con una pizca de holgura

export const esEX = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveEX = op => esEX(op) ? KINDS[op.kind].clave : null;
export const esDracolita = op => claveEX(op) === 'dracolita';
export const esMontado = op => esEX(op) && !esDracolita(op);
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra && !o.reserva;
export const juegaEX = s => OPS.some(o => o.team === s && esEX(o));
export const suyos = s => OPS.filter(o => enMesa(o) && o.team === s && esEX(o));
export const rivales = s => OPS.filter(o => enMesa(o) && o.team !== s);
export const deClave = (s, k) => OPS.find(o => o.team === s && claveEX(o) === k && o.alive) || null;
export const enemigosEn = op => OPS.filter(e => enMesa(e) && e.team !== op.team && enControl(op, e));
export const mejora = (op, id) => esMontado(op) && Object.values(op.opciones || {}).includes(id);

let tray = null;
export const conectarReglasEX = t => { tray = t; };
export const activoEX = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoEX = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const usadoPI = (k, s) => !!tray && (tray[k] || [])[s] === tray.tp;
export const marcarPI = (k, s) => { tray[k] = [0, 1].map(i => i === s ? tray.tp : (tray[k] || [])[i] ?? null); };
export const act = op => op.activaciones || 0;
// ¿Está en su propia activación? (no reaccionando)
export const enSuActivacion = op => !!op && op.ready && !op.reaccion;
const empezada = op => !!(op.used && op.used.length) || op.ap < (op.topeEX ?? op.apl);

/* ---------- dos activaciones por punto de inflexión ---------- */
paDeInicio.push(op => esMontado(op) && op.topeEX !== undefined ? op.topeEX : undefined);
// Los PA con los que empieza la activación que le toca: 3 como mucho, y entre las dos, su LPA
const tope = op => Math.max(0, Math.min(PA_MAX, op.apl - (op.gastoEX || 0)));
// Antes de cada pintado: si aún no actuó, sus PA son los de la activación que le toca (también si le cambió la LPA)
export function sincronizarPA(op) {
  if (!esMontado(op) || !op.alive || !op.ready || op.reaccion || empezada(op)) return;
  const n = tope(op);
  if (op.topeEX !== n || op.ap !== n) { op.topeEX = n; op.ap = n; }
}
export function nuevoPuntoEX() {
  for (const op of OPS) if (esMontado(op)) {
    op.actPIEX = 0; op.gastoEX = 0; op.movPIEX = 0; delete op.carreraEX; delete op.topeEX;
    op.used = []; op.ap = op.apl; sincronizarPA(op);
  }
}
// Termina una activación: ¿le queda la otra? Lo que gastó se apunta antes de que panels.js le devuelva los PA
export function apuntarActivacion(op) {
  if (!esMontado(op) || op.reaccion) return;
  op.gastoEX = (op.gastoEX || 0) + Math.max(0, (op.topeEX ?? op.apl) - op.ap);
  op.actPIEX = (op.actPIEX || 0) + 1;
}
export const leQuedaOtra = op => esMontado(op) && op.alive && !op.reserva && (op.actPIEX || 0) < 2;

/* ---------- Velocidad ---------- */
export const vientoVigente = op => {
  const f = op && op.vientoEX, s = f && tray && OPS.find(o => o.id === f.de);
  return !!s && s.alive && (f.tp === tray.tp || (f.tp === tray.tp - 1 && !(s.actPIEX || 0) && !empezada(s)));
};
const SUBE = { 3: 4, 4: 7, 7: 7 };
export const nivelVel = op => !esEX(op) ? 3 : vientoVigente(op) ? SUBE[op.velEX || 3] : op.velEX || 3;
export const velDe = (dist, adelante = true) => adelante && dist >= 7 - 1e-6 ? 7 : adelante && dist >= 4 - 1e-6 ? 4 : 3;
// Dracolitas: por lo que queda lejos de donde estaba (más de 2″, más de 5″)
export const velDracolita = d => d > 5 + 1e-6 ? 7 : d > 2 + 1e-6 ? 4 : 3;

/* ---------- la carrera ---------- */
export const carreraDe = op => op && op.carreraEX && op.carreraEX.act === act(op) ? op.carreraEX : null;
export const enPausa = op => { const c = carreraDe(op); return !!c && !c.fin && !!c.pausa; };
// Apuntada: con el rifle inmóvil ya usado en esta activación no se mueve más de 3″; y si ya se movió más de 3″, no lo usa
const apuntado = op => (op.disparadas || []).includes('ex.rifleInmovil');
export const movidoEX = op => { const c = carreraDe(op); return c ? c.dist : 0; };
export const rifleVetado = (op, k) => k === 'ex.rifleInmovil' && enSuActivacion(op) && movidoEX(op) > 3 + 1e-6;
// Pulgadas que le quedan por gastar en esa dirección
export function restante(op, dir = 1, libre = null) {
  const c = carreraDe(op), punto = POR_PUNTO - (op.movPIEX || 0);
  if (libre !== null) return Math.max(0, Math.min(libre, punto));
  const max = (dir > 0 ? ADELANTE : ATRAS) - (c ? c.hecho : 0);
  return Math.max(0, Math.min(max, punto, apuntado(op) ? 3 - movidoEX(op) : 99));
}
// Por qué no puede esprintar ahora ('montado' | 'usado' | 'reaccion' | 'hecha' | 'sinMov'), o null
export function motivoEsprintar(op) {
  if (!esMontado(op) || !enMesa(op)) return 'montado';
  if (!op.ready) return 'usado';
  if (op.reaccion) return 'reaccion';
  const c = carreraDe(op);
  if (c && (c.fin || !c.pausa)) return 'hecha';
  return restante(op, 1) >= 1 || (!c && restante(op, -1) >= 1) ? null : 'sinMov';
}
export function motivoGirar(op) {
  if (!esMontado(op) || !enMesa(op)) return 'montado';
  if (!op.ready) return 'usado';
  if (op.reaccion) return 'reaccion';
  if (enPausa(op)) return 'pausa';
  if (op.giroEX === act(op)) return 'giroHecho';
  if (op.ap < 1) return 'sinPA';
  return op.order === 'conceal' && enemigosEn(op).length ? 'oculto' : null;
}
export const normal = a => { let r = a % (2 * Math.PI); if (r < 0) r += 2 * Math.PI; return Math.round(r * 1000) / 1000; };
export const entre = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
export const rumboDe = op => typeof op.rumboEX === 'number' ? op.rumboEX : normal(Math.atan2(BH / 2 - op.y, BW / 2 - op.x));

// Qué hay en una celda para quien corre: 0 nada, 1 se cruza pagando (terreno bajo, una puerta, un objeto del equipo), 2 corta el paso
function paso(k) {
  const c = G.cls[k];
  if (c === C_MUEBLE) return 1;
  return c < C_WALL || c > C_LIGHT ? 0 : G.acc[k] || G.zq[k] < 4 ? 1 : 2;
}
// Corre en línea recta desde (x, y): hasta dónde llega y cuánto lleva pagado de más a cada décima de pulgada
function recta(x, y, a, max) {
  const ux = Math.cos(a), uy = Math.sin(a), n = Math.floor(max / GRES + 1e-9), extra = [0];
  let dentro = false, e = 0;
  for (let s = 1; s <= n; s++) {
    const cx = x + ux * s * GRES, cy = y + uy * s * GRES;
    let hay = 0;
    for (let w = -MEDIO_ANCHO; w <= MEDIO_ANCHO + 1e-9 && hay < 2; w += MEDIO_ANCHO / 8) {
      const i = Math.floor((cx - uy * w) / GRES), j = Math.floor((cy + ux * w) / GRES);
      if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) return extra;
      hay = Math.max(hay, paso(j * G.nx + i));
    }
    if (hay === 2) return extra;
    if (hay && !dentro) e++;
    dentro = hay === 1;
    extra.push(e);
  }
  return extra;
}
const RETIRA = ['barricadaLigera', 'barricadaPesada', 'barricadaPortatil', 'alambre', 'escalera'];
// Los objetos del equipo que atraviesa un recorrido (puntos [x, y]): se retiran
export function objetosCruzados(pts) {
  const out = [];
  for (const m of (tray && tray.marcadores) || []) {
    if (!RETIRA.includes(m.tipo)) continue;
    const [p, q] = extremos(m);
    let toca = false;
    for (let i = 1; i < pts.length && !toca; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / 0.25));
      for (let k = 0; k <= n && !toca; k++) for (let j = 0; j <= 6; j++) {
        if (dist(ax + (bx - ax) * k / n, ay + (by - ay) * k / n, p[0] + (q[0] - p[0]) * j / 6, p[1] + (q[1] - p[1]) * j / 6) <= MEDIO_ANCHO + 0.1) { toca = true; break; }
      }
    }
    if (toca) out.push(m);
  }
  return out;
}
const RIMA = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
export const bajoPiso = (x, y, R) => LEVELS.some(L => floorAt(L, x, y) || RIMA.some(([c, s]) => floorAt(L, x + c * R * 0.7, y + s * R * 0.7)));
// ¿Cabe la peana de `op` en (x, y), en el suelo? quita: los objetos que va a retirar no estorban
export function cabeEX(op, x, y, quita = null) {
  const R = opR(op);
  if (x < R - 1e-6 || y < R - 1e-6 || x > BW - R + 1e-6 || y > BH - R + 1e-6) return false;
  if (OPS.some(o => o !== op && o.id !== op.id && enMesa(o) && dist(x, y, o.x, o.y) < R + opR(o) - 1e-6)) return false;
  if (onLayer(0, () => clearAt(x, y)) < R - 0.03 && !(quita && quita.length && soloObjetos(x, y, R, quita))) return false;
  return !bajoPiso(x, y, R);
}
// Lo único que estorba en (x, y) son los objetos que se van a retirar
function soloObjetos(x, y, R, quita) {
  const n = Math.ceil(R / GRES), ci = Math.floor(x / GRES), cj = Math.floor(y / GRES), segs = quita.map(extremos);
  const de = (px, py) => segs.some(([p, q]) => { for (let j = 0; j <= 12; j++) if (dist(px, py, p[0] + (q[0] - p[0]) * j / 12, p[1] + (q[1] - p[1]) * j / 12) <= 0.35) return true; return false; });
  for (let j = Math.max(0, cj - n); j <= Math.min(G.ny - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(G.nx - 1, ci + n); i++) {
    const c = G.cls[j * G.nx + i];
    if ((c < C_WALL || c > C_LIGHT) && c !== C_MUEBLE) continue;
    const px = (i + 0.5) * GRES, py = (j + 0.5) * GRES;
    if (dist(px, py, x, y) > R - 0.03) continue;
    if (c !== C_MUEBLE || !de(px, py)) return false;
  }
  return true;
}
const firmaMesa = () => (MAP && MAP.name) + '|' + OPS.map(o => `${o.id}${enMesa(o) ? '' : 'x'}${o.x.toFixed(2)},${o.y.toFixed(2)}`).join(';') + '|' + ((tray && tray.marcadores) || []).filter(m => RETIRA.includes(m.tipo)).map(m => m.x + ',' + m.y).join(';');
const GIROS = Array.from({ length: 11 }, (_, i) => (i - 5) * CUARTO / 5);
let memo = { clave: '', l: [] };
/**
 * Todas las carreras que puede hacer `op` ahora: [{ x, y, rumbo, pts, coste, dist, dir, giro, control }]. Dos tramos rectos como mucho, con
 * el giro entre ellos (o antes, o después del único). fino: cada media pulgada (el jugador); si no, cada pulgada (la computadora).
 * canto: el segundo Esprintar de Canto letal, sin girar y solo hacia delante, con esas pulgadas.
 */
export function carreras(op, { fino = true, canto = null } = {}) {
  const c = carreraDe(op), r0 = rumboDe(op), pasoS = fino ? 0.5 : 1;
  const clave = [op.id, op.x, op.y, r0, op.movPIEX || 0, op.order, c ? JSON.stringify(c) : '', fino, canto, (op.disparadas || []).length, firmaMesa()].join('|');
  if (memo.clave === clave) return memo.l;
  const l = [], sitios = new Map(), R = opR(op);
  const cabe = (x, y, pts) => {
    const k = x.toFixed(2) + ',' + y.toFixed(2);
    if (!sitios.has(k)) { const q = objetosCruzados(pts); sitios.set(k, cabeEX(op, x, y, q) ? { control: enemigosEn({ ...op, x, y, z: 0 }).length > 0 } : null); }
    return sitios.get(k);
  };
  const giros = canto !== null || (c && c.piv) ? [0] : GIROS, gasta = (d, e) => Math.ceil(d - 1e-9) + e;
  for (const dir of canto !== null || (c && c.dir > 0) ? [1] : c ? [-1] : [1, -1]) {
    const max = restante(op, dir, canto);
    if (max < 1) continue;
    const a1 = dir > 0 ? r0 : r0 + Math.PI, primero = recta(op.x, op.y, a1, max), llega1 = (primero.length - 1) * GRES;
    const pon = (x, y, rumbo, pts, coste, d, giro) => {
      if (coste > max + 1e-9 || x < R || y < R || x > BW - R || y > BH - R) return;
      const s = cabe(x, y, pts);
      if (s) l.push({ x: +x.toFixed(3), y: +y.toFixed(3), rumbo: normal(rumbo), pts, coste, dist: d, dir, giro, control: s.control });
    };
    for (let a = 0; a <= max + 1e-9; a += pasoS) {
      if (a > llega1 + 1e-9) break;
      const e1 = primero[Math.round(a / GRES)], c1 = a ? gasta(a, e1) : 0, x1 = op.x + Math.cos(a1) * a, y1 = op.y + Math.sin(a1) * a;
      if (c1 > max) break;
      if (a) for (const g of giros) pon(x1, y1, r0 + g, [[op.x, op.y], [x1, y1]], c1, a, g);      // un tramo, y el giro al acabar
      for (const g of giros) {                                                             // gira y sigue
        if (!g || c1 >= max) continue;
        const a2 = a1 + g, segundo = recta(x1, y1, a2, max - c1);
        for (let b = pasoS; b <= (segundo.length - 1) * GRES + 1e-9; b += pasoS) {
          const c2 = c1 + gasta(b, segundo[Math.round(b / GRES)]);
          if (c2 > max) break;
          const x2 = x1 + Math.cos(a2) * b, y2 = y1 + Math.sin(a2) * b;
          pon(x2, y2, r0 + g, a ? [[op.x, op.y], [x1, y1], [x2, y2]] : [[op.x, op.y], [x2, y2]], c2, a + b, g);
        }
      }
    }
  }
  memo = { clave, l };
  return l;
}
// ¿Vale terminar ahí con esa orden? (oculto no termina en la zona de control de un enemigo)
export const carreraVale = (op, s) => !(s.control && op.order === 'conceal');
/**
 * Las carreras que acaban cerca de (x, y), de la mejor a la peor: la que menos se aparta del punto y, a igualdad, la que menos gasta y menos gira.
 * Las que acaban en el mismo sitio mirando a otro lado van detrás: son las que recorre el botón Orientar.
 */
export function carrerasHacia(op, x, y, lista = carreras(op), max = 1.6) {
  let d0 = max;
  for (const s of lista) d0 = Math.min(d0, dist(s.x, s.y, x, y));
  if (d0 >= max) return [];
  const cerca = lista.filter(s => dist(s.x, s.y, x, y) <= d0 + 0.3).sort((a, b) => (dist(a.x, a.y, x, y) + (a.coste - a.dist) * 0.25 + a.coste * 0.02 + Math.abs(a.giro) * 0.08) - (dist(b.x, b.y, x, y) + (b.coste - b.dist) * 0.25 + b.coste * 0.02 + Math.abs(b.giro) * 0.08));
  const out = [];
  for (const s of cerca) if (!out.some(o => Math.abs(entre(o.rumbo, s.rumbo)) < 0.1)) out.push(s);
  // desde el primero, los demás en orden de giro: cada toque de Orientar lo mueve un paso
  return out.slice(0, 1).concat(out.slice(1).sort((a, b) => ((entre(out[0].rumbo, a.rumbo) + 2 * Math.PI) % (2 * Math.PI)) - ((entre(out[0].rumbo, b.rumbo) + 2 * Math.PI) % (2 * Math.PI))));
}
/** Aplica un tramo de carrera: lo mueve, gira y suma lo gastado. cerrar: la carrera termina aquí. Devuelve los objetos que retiró. */
export function correr(op, s, { cerrar = true } = {}) {
  const c = carreraDe(op) || { act: act(op), dir: s.dir, hecho: 0, dist: 0, piv: false, pausa: null, fin: false };
  const quita = objetosCruzados(s.pts);
  op.x = s.x; op.y = s.y; op.z = 0; op.rumboEX = s.rumbo;
  op.movPIEX = (op.movPIEX || 0) + s.coste;
  op.carreraEX = { ...c, dir: s.dir, hecho: c.hecho + s.coste, dist: c.dist + s.dist, piv: c.piv || Math.abs(s.giro) > 1e-6, pausa: null, fin: false };
  if (quita.length) tray.marcadores = tray.marcadores.filter(m => !quita.includes(m));
  if (cerrar) cerrarCarrera(op);
  return quita;
}
// La carrera termina: fija la Velocidad. true si cambió algo
export function cerrarCarrera(op) {
  const c = carreraDe(op);
  if (!c || c.fin) return false;
  op.carreraEX = { ...c, pausa: null, fin: true };
  op.velEX = velDe(c.dist, c.dir > 0);
  return true;
}

/* ---------- Salto (ardid) ---------- */
export const GASTO_SALTO = 4;
export const motivoSalto = op => motivoEsprintar(op) || (carreraDe(op) ? 'hecha' : restante(op, 1) < GASTO_SALTO && POR_PUNTO - (op.movPIEX || 0) < GASTO_SALTO ? 'sinMov' : sitiosSalto(op).length ? null : 'sinSitio');
const rectaLibre = (ax, ay, bx, by) => {
  const n = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / (GRES / 2)));
  for (let k = 0; k <= n; k++) { const i = Math.floor((ax + (bx - ax) * k / n) / GRES), j = Math.floor((ay + (by - ay) * k / n) / GRES); if (i < 0 || j < 0 || i >= G.nx || j >= G.ny || paso(j * G.nx + i) === 2 && !G.acc[j * G.nx + i]) return false; }
  return true;
};
let memoS = { clave: '', l: [] };
export function sitiosSalto(op) {
  const clave = op.id + op.x + ',' + op.y + firmaMesa();
  if (memoS.clave === clave) return memoS.l;
  const R = opR(op), max = 2 * R + 1, l = [];
  for (let dy = -Math.floor(max * 4) / 4; dy <= max; dy += 0.25) for (let dx = -Math.floor(max * 4) / 4; dx <= max; dx += 0.25) {
    const x = op.x + dx, y = op.y + dy;
    if (Math.hypot(dx, dy) <= max + 1e-9 && cabeEX(op, x, y) && rectaLibre(op.x, op.y, x, y)) l.push([+x.toFixed(3), +y.toFixed(3)]);
  }
  memoS = { clave, l };
  return l;
}
export function saltar(op, x, y, rumbo) {
  op.x = x; op.y = y; op.z = 0; op.rumboEX = normal(rumbo);
  op.movPIEX = (op.movPIEX || 0) + GASTO_SALTO;
  op.carreraEX = { act: act(op), dir: 1, hecho: GASTO_SALTO, dist: GASTO_SALTO, piv: true, pausa: null, fin: true, salto: true };
  op.velEX = 3;
}

/* ---------- reserva: entran por su borde de la mesa ---------- */
const zonaDe = s => DROPZONES.find(d => d.team === s);
// El borde por el que despliega su bando: el que más toca su zona. { eje: 'x' | 'y', v, dentro: rumbo hacia la mesa }
export function bordeDe(s) {
  const z = zonaDe(s) || { x: s ? BW - 6 : 0, y: 0, w: 6, h: BH };
  const l = [
    { eje: 'x', v: 0, dentro: 0, n: z.x <= 0.01 ? z.h : 0 }, { eje: 'x', v: BW, dentro: Math.PI, n: z.x + z.w >= BW - 0.01 ? z.h : 0 },
    { eje: 'y', v: 0, dentro: Math.PI / 2, n: z.y <= 0.01 ? z.w : 0 }, { eje: 'y', v: BH, dentro: 3 * Math.PI / 2, n: z.y + z.h >= BH - 0.01 ? z.w : 0 },
  ];
  return l.sort((a, b) => b.n - a.n)[0];
}
let memoE = { clave: '', l: [] };
export function sitiosEntrada(op) {
  const clave = [op.team, opR(op), DROPZONES.map(d => [d.team, d.x, d.y, d.w, d.h].join()).join(';'), firmaMesa()].join('|');
  if (memoE.clave === clave) return memoE.l;
  const b = bordeDe(op.team), R = opR(op), fijo = b.v ? b.v - R : R, largo = b.eje === 'x' ? BH : BW, l = [];
  for (let t = R; t <= largo - R + 1e-9; t += 0.25) { const [x, y] = b.eje === 'x' ? [fijo, t] : [t, fijo]; if (cabeEX(op, x, y)) l.push([+x.toFixed(3), +y.toFixed(3)]); }
  memoE = { clave, l };
  return l;
}
export const motivoEntrar = op => !op || !op.reserva || !op.alive || !op.ready ? 'usado' : op.ap < 1 ? 'sinPA' : sitiosEntrada(op).length ? null : 'sinSitio';
// Entra en la mesa: cuenta como Girar (1 PA)
export function entrar(op, x, y, rumbo, orden) {
  delete op.reserva; delete op.bajoTierra;
  op.x = x; op.y = y; op.z = 0; op.rumboEX = normal(rumbo); op.order = orden; op.velEX = op.velEX || 3;
  op.ap -= 1; op.giroEX = act(op);
  op.used = [...(op.used || []), enemigosEn(op).length ? 'charge' : 'dash'];
}
export const puedeReservaEX = op => esMontado(op) && op.deployed === false && !OPS.some(o => o.team === op.team && esDracolita(o) && o.deployed === false);

/* ---------- visión y disparos ---------- */
coberturaEntera.push(esMontado);
// Disparo predestinado: op.predEX = { act, que: 'ofuscado' | 'amigos' }, hasta que dispare con el rifle
const esRifle = w => !!w && /^Rifle largo/.test(w.name);
export const predestinado = (op, que) => !!op && esEX(op) && !!op.predEX && op.predEX.act === act(op) && op.predEX.que === que && esRifle(WPN[op.weapon]);
noOfuscable.push((a, b) => predestinado(a, 'ofuscado') && a.team !== b.team);
ignoraAmigos.push((a, b) => predestinado(a, 'amigos') && a.team !== b.team && OPS.every(o => o.id === a.id || o.team !== a.team || !enMesa(o) || esEX(o) || !enControl(o, b)));
firmaBlancos.push(() => OPS.some(esEX) ? 'ex' + OPS.filter(esEX).map(o => o.weapon + (o.predEX ? o.predEX.que + o.predEX.act : '') + act(o)).join() : '');
// Escudo de escamas (Filo del Clan): sin críticos guardados, la Penetración vale 1 menos
mermaPenetracion.push((b, crit) => claveEX(b) === 'filoClan' && !crit ? 1 : 0);
// Evasión sinuosa: a más de 6″ de uno de los tuyos con Velocidad 4+ o 7+, el rival no repite dados de ataque
export const evade = (a, b) => esEX(b) && !!a && a.team !== b.team && activoEX(b.team, ARDID_EX.evasion) && nivelVel(b) >= 4 && opGap(a, b) > 6 + 1e-9;
sinRepetirTodo.push((a, b) => !!b && evade(a, b));

/* ---------- combatir hacia arriba o hacia abajo ---------- */
// Al combatir, un jinete llega a 1″ en horizontal y 4″ en vertical
const sinMuro = (a, b) => { const n = Math.max(1, Math.ceil(dist(a.x, a.y, b.x, b.y) / GRES)); for (let k = 0; k <= n; k++) { const i = Math.floor((a.x + (b.x - a.x) * k / n) / GRES), j = Math.floor((a.y + (b.y - a.y) * k / n) / GRES), q = j * G.nx + i; if (G.cls[q] === C_WALL && G.zq[q] / 2 > Math.max(a.z || 0, b.z || 0) + 1) return false; } return true; };
combateExtra.push((op, ops) => !esMontado(op) || op.bajoTierra ? [] : ops.filter(e => enMesa(e) && e.team !== op.team && (e.z || 0) !== (op.z || 0) && Math.abs((e.z || 0) - (op.z || 0)) <= 4
  && dist(op.x, op.y, e.x, e.y) - opR(op) - opR(e) <= 1 + 1e-9 && !enControl(op, e) && sinMuro(op, e)));

/* ---------- lo que amenaza (para la computadora rival) ---------- */
amenazaPropia.push(op => esMontado(op) ? { charge: Math.min(ADELANTE, POR_PUNTO - (op.movPIEX || 0)), close: Math.min(ADELANTE, POR_PUNTO - (op.movPIEX || 0)) } : null);

/* ---------- Sembrar las semillas ---------- */
// tray.semillaEX[s] = { op: id del Cantarroca, obj: id del objetivo }
export const semillaDe = s => { const v = tray && (tray.semillaEX || [])[s], o = v && OPS.find(x => x.id === v.op); return o && o.alive ? v : null; };
export const ponerSemilla = (s, v) => { tray.semillaEX = [0, 1].map(i => i === s ? v : (tray.semillaEX || [])[i] ?? null); };
let calculando = false;
controlForzado.push((obj, apl) => {
  if (calculando || !tray || !tray.semillaEX) return undefined;
  for (const s of [0, 1]) {
    const v = semillaDe(s);
    if (!v || v.obj !== obj.id) continue;
    const o = OPS.find(x => x.id === v.op);
    return apl[1 - s] > apl[s] + (enRangoDe(o, obj) ? 0 : 1) ? undefined : s;
  }
  return undefined;
});
enRangoMision.push((op, obj) => { const v = esEX(op) && semillaDe(op.team); return !!v && v.op === op.id && v.obj === obj.id; });
// La semilla se pierde cuando un enemigo controla el marcador
export function semillaPerdida(s, controlDe) {
  const v = (tray.semillaEX || [])[s];
  if (!v) return false;
  const o = OPS.find(x => x.id === v.op), obj = OBJECTIVES.find(x => x.id === v.obj);
  return !o || !o.alive || !obj || controlDe(obj).controla === 1 - s;
}

/* ---------- Centinela del Nexo ---------- */
// En guardia hasta que haga algo, se mueva o empiece el siguiente punto de inflexión. op.guardiaEX = { tp, act }
export const enGuardia = op => !!op && enMesa(op) && !!op.guardiaEX && !!tray && op.guardiaEX.tp === tray.tp && op.order === 'engage'
  && (act(op) === op.guardiaEX.act || (act(op) === op.guardiaEX.act + 1 && !op.reaccion && !empezada(op)));

/* ---------- Espíritu de supervivencia ---------- */
export const conEspiritu = op => esEX(op) && !!efectoEn(op, 'espirituEX', OPS);

/* ---------- críticos gastados en bloquear (Ataque reflejado) ---------- */
// De las formas de bloquear que dejan pasar el menor daño, los críticos que usa la que más gasta
export function criticosQueBloquean(aN, aC, dN, dC, n, c) {
  let mejor = Infinity, usa = 0;
  for (let cc = 0; cc <= Math.min(dC, aC); cc++) for (let cn = 0; cn <= Math.min(dC - cc, aN); cn++) for (let par = 0; par <= Math.min(aC - cc, Math.floor(dN / 2)); par++) {
    const nn = Math.min(dN - 2 * par, aN - cn), pasa = (aN - cn - nn) * n + (aC - cc - par) * c;
    if (pasa < mejor || (pasa === mejor && cc + cn > usa)) { mejor = pasa; usa = cc + cn; }
  }
  return usa;
}

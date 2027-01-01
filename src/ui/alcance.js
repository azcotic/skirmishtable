/**
 * Alcance de movimiento del agente seleccionado: la zona de la mesa a la que puede llegar el centro de su peana con
 * el movimiento elegido (Reposicionarse, Correr o Retroceder), rodeando muros, terreno y zonas de control enemigas con
 * el mismo campo de rutas del motor (movement.js, campoAlcance). board.js la sombrea en azul translúcido.
 *
 * Se calcula una sola vez por estado (agente, posición, movimiento, PA, acciones usadas, enemigos) y se guarda: el
 * cálculo cuesta decenas de milisegundos y la mesa se redibuja muchas veces por segundo.
 * Cargar no se sombrea con exactitud (la ruta entra en la zona de control de su blanco): se usa el mismo campo,
 * con el alcance de Cargar, como orientación.
 */
import { state } from '../state.js';
import { OPS } from '../engine/world.js';
import { opR, px } from '../engine/geometry.js';
import { vistaDeZona } from '../engine/control.js';
import { CTRL } from '../config.js';
import { G, GRES, LEVELS, layerBox, layerZ } from '../engine/grid.js';
import { LOFF, NAVVER, campoAlcance, useBase } from '../engine/movement.js';
import { accionesLegales } from '../game/acciones.js';
import { mayControl } from '../net/sync.js';
import { esDeLaIA } from './control.js';
import { porQueNoActua } from './turno.js';

// input.js pone aquí sus planes de movimiento (la misma cuenta de pulgadas y escalada que usa al arrastrar)
// vuelo(op, tipo): { max, muro(x1, y1, x2, y2) } si vuela (Aguijones Alados Véspid): el alcance es un círculo, sin rutas; o null
// propio(op): su zona, si no se mueve por rutas (los jinetes exoditas): los mismos trazos, null si ahora no, o undefined si no es de esos
export const alcanceHooks = { planes: null, vuelo: () => null, propio: () => undefined };
// lo que tardó el último cálculo (para el banco de rendimiento: window.skirmishtable.rendimiento.alcance)
export const alcanceStats = { ms: 0, celdas: 0, calculos: 0 };

let cache = { clave: null, d: null };

function clave(op, tipo) {
  const foes = OPS.filter(o => o.alive && o.team !== op.team && o.deployed !== false).map(o => `${o.x.toFixed(2)},${o.y.toFixed(2)}`).join(";");
  return [op.id, op.x.toFixed(3), op.y.toFixed(3), op.z || 0, tipo, op.ap, op.used.join(","), NAVVER, foes].join("|");
}

// qué movimiento se sombrea: el que está elegido, si se puede; si no, Reposicionarse o Correr
function tipoMovimiento(op) {
  const legal = Object.fromEntries(accionesLegales(op, OPS).map(a => [a.accion, a]));
  const quiere = state.moveType || "reposition";
  if (legal[quiere] && legal[quiere].ok) return quiere;
  for (const t of ["reposition", "dash"]) if (legal[t] && legal[t].ok) return t;
  return null;
}

// los trazos (en px del mapa) de la zona alcanzable, { uno, dos }: hasta dónde llega con un solo movimiento (1 PA) y lo
// que exige encadenar Reposicionarse y Correr (2 PA). null si no hay nada que mostrar
export function alcanceActual() {
  const op = state.sel;
  if (!op || !op.alive || !op.ready || op.deployed === false || !alcanceHooks.planes) return null;
  if (state.drag && state.drag.active) return null;
  if ((state.mode && state.mode !== "move") || state.atraviesa === op.id) return null;   // atraviesa (Mandrágoras): su alcance es un círculo
  if (!mayControl(op) || esDeLaIA(op.team) || porQueNoActua(op)) return null;
  const suya = alcanceHooks.propio(op);
  if (suya !== undefined) return suya;
  const tipo = tipoMovimiento(op);
  if (!tipo) return null;
  const vuelo = alcanceHooks.vuelo(op, tipo), k = clave(op, tipo) + (vuelo ? "|v" + vuelo.max : "");
  if (cache.clave === k) return cache.d;
  const t0 = performance.now();
  let d = null;
  try { d = vuelo ? volando(op, vuelo) : calcular(op, tipo); } catch (e) { d = null; }
  alcanceStats.ms = Math.round((performance.now() - t0) * 10) / 10; alcanceStats.calculos++;
  cache = { clave: k, d };
  return d;
}

// Volando: todo sitio donde quepa la peana a max″ o menos en línea recta; en los pisos, a rayas
function volando(op, { max, muro }) {
  const seVe = (e, x, y, z) => { const v = vistaDeZona(e, opR(e), opR(op), z); return !v || v.ve(x, y); };
  useBase(opR(op));
  const partes = { uno: [], dos: [], arriba: [] }, g = px(GRES), foes = OPS.filter(o => o.alive && o.team !== op.team && o.deployed !== false);
  let celdas = 0;
  for (const l of [0, ...LEVELS.map(L => L.l)]) {
    const C = layerBox(l), z = layerZ(l);
    for (let j = 0; j < C.h; j++) {
      const y = (C.j0 + j + 0.5) * GRES;
      if (Math.abs(y - op.y) > max) continue;
      let a = -1;
      for (let i = 0; i <= C.w; i++) {
        const x = (C.i0 + i + 0.5) * GRES;
        const si = i < C.w && C.free[j * C.w + i] && (x - op.x) ** 2 + (y - op.y) ** 2 <= max * max && !(l && !LEVELS[l - 1].floor[j * C.w + i])
          && !foes.some(e => Math.abs((e.z || 0) - z) < 0.5 && (x - e.x) ** 2 + (y - e.y) ** 2 < (opR(e) + opR(op) + CTRL) ** 2 && seVe(e, x, y, z)) && !muro(op.x, op.y, x, y);
        if (si && a < 0) a = i;
        if (!si && a >= 0) {
          celdas += i - a;
          partes[l ? "arriba" : "uno"].push(`M${((C.i0 + a) * g).toFixed(1)} ${((C.j0 + j) * g).toFixed(1)}h${((i - a) * g).toFixed(1)}v${g.toFixed(1)}h${(-(i - a) * g).toFixed(1)}z`);
          a = -1;
        }
      }
    }
  }
  alcanceStats.celdas = celdas;
  return celdas ? { uno: partes.uno.join(""), dos: "", arriba: partes.arriba.join("") } : null;
}

function calcular(op, tipo) {
  const planes = alcanceHooks.planes(op, tipo);
  if (!planes || !planes.length) return null;
  // con 1 PA no se encadena el segundo movimiento
  const pl = planes.reduce((a, b) => (b.cap > a.cap ? b : a));
  let { lo, hi, cap } = pl;
  if (pl.p2 && op.ap < 2) { cap = pl.p1.allow; lo = 0; hi = pl.p1.climb ? cap : -1; }
  if (!(cap > 0)) return null;
  useBase(opR(op));
  const F = campoAlcance(op, lo, hi, cap, tipo === "charge");
  const partes = { uno: [], dos: [], arriba: [] }, solo = pl.p1.allow;   // hasta `solo` pulgadas basta el primer movimiento
  let celdas = 0;
  const capas = [{ i0: 0, j0: 0, w: G.nx, h: G.ny, off: 0 }, ...LEVELS.map((B, i) => ({ i0: B.i0, j0: B.j0, w: B.w, h: B.h, off: LOFF[i + 1] }))];
  const g = px(GRES);
  for (const C of capas) {
    for (let j = 0; j < C.h; j++) {
      let i = 0;
      while (i < C.w) {
        const k = C.off + j * C.w + i;
        if (!(F.closed[k] && F.g[k] <= cap + 1e-9)) { i++; continue; }
        const a = i, cerca = F.g[k] <= solo + 1e-9;
        while (i < C.w) { const m = C.off + j * C.w + i; if (!(F.closed[m] && F.g[m] <= cap + 1e-9) || (F.g[m] <= solo + 1e-9) !== cerca) break; i++; }
        celdas += i - a;
        partes[C.off ? "arriba" : cerca ? "uno" : "dos"].push(`M${((C.i0 + a) * g).toFixed(1)} ${((C.j0 + j) * g).toFixed(1)}h${((i - a) * g).toFixed(1)}v${g.toFixed(1)}h${(-(i - a) * g).toFixed(1)}z`);
      }
    }
  }
  alcanceStats.celdas = celdas;
  return celdas ? { uno: partes.uno.join(""), dos: partes.dos.join(""), arriba: partes.arriba.join("") } : null;
}

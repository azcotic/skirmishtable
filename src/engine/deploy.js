/**
 * Despliegue por turnos, antes del primer punto de inflexión (sin DOM).
 *
 * Reglas (Reglas breves de Kill Team): los jugadores se alternan para desplegar, empezando
 * por el que tiene la iniciativa; cada agente se despliega completamente dentro de su zona
 * de descenso y con orden de ocultarse. Aquí se alterna de uno en uno (las reglas lo hacen
 * por tercios del comando: queda para el motor de partida).
 *
 * Un agente por desplegar tiene `deployed: false` y `alive: false`: está fuera de la mesa, así
 * que el motor (visión, amenazas, combate) lo ignora. El turno se deduce de los agentes, sin
 * estado aparte, para que los dos navegadores de una partida en línea siempre coincidan.
 */
import { dist, opR } from './geometry.js';

export const porDesplegar = (ops, team = null) =>
  ops.filter(o => o.deployed === false && (team === null || o.team === team));

export const enDespliegue = ops => ops.some(o => o.deployed === false);

// De quién es el turno de desplegar (0 o 1), o null si ya no queda nadie por desplegar.
// Se alterna: le toca a quien lleva menos agentes desplegados; si empatan, a `inicia` (el
// jugador con la iniciativa). Si un bando ya terminó, el otro despliega lo que le quede.
export function turnoDespliegue(ops, inicia = 0) {
  const falta = s => ops.some(o => o.team === s && o.deployed === false);
  if (!falta(0) && !falta(1)) return null;
  if (!falta(0)) return 1;
  if (!falta(1)) return 0;
  const hechos = s => ops.filter(o => o.team === s && o.deployed !== false).length;
  const otro = 1 - inicia;
  return hechos(inicia) <= hechos(otro) ? inicia : otro;
}

// La peana completa dentro de la zona de descenso.
// (una zona puede sumar más rectángulos en `mas`: las de la campaña, en L)
// `partes` (una misión de la campaña): la zona son varios cuartos y a cada agente le tocó uno (op.parte); queda a más de 2″ de los demás
export function parteDe(op, dz) {
  const z = dz && dz.partes && dz.partes[op.parte];
  if (!z) return null;
  const x = z.x > dz.x ? 2 : 0, y = z.y > dz.y ? 2 : 0;      // el margen, solo del lado de los otros cuartos
  return { x: z.x + x, y: z.y + y, w: z.w - 2, h: z.h - 2 };
}
export function dentroDeZona(op, x, y, dz) {
  const R = opR(op), suya = parteDe(op, dz);
  if (suya) return dentroDeZona(op, x, y, suya);
  if (dz && dz.mas && dz.mas.some(z => dentroDeZona(op, x, y, z))) return true;
  return !!dz && x - R >= dz.x - 1e-9 && x + R <= dz.x + dz.w + 1e-9 && y - R >= dz.y - 1e-9 && y + R <= dz.y + dz.h + 1e-9;
}

// El rectángulo que encierra la zona entera
export function cajaDeZona(dz) {
  const l = [dz, ...(dz.mas || [])], x = Math.min(...l.map(z => z.x)), y = Math.min(...l.map(z => z.y));
  return { x, y, w: Math.max(...l.map(z => z.x + z.w)) - x, h: Math.max(...l.map(z => z.y + z.h)) - y };
}

// Distancia del punto (x, y) al rectángulo `dz` (0 si está dentro).
export function distanciaAZona(x, y, dz) {
  const dx = Math.max(dz.x - x, 0, x - (dz.x + dz.w)), dy = Math.max(dz.y - y, 0, y - (dz.y + dz.h));
  return Math.hypot(dx, dy);
}

// Emboscador (Eslizón Camaleón): puede ir a cualquier punto de la zona de aniquilación (la mesa) a más de 6″ de la
// zona de descenso enemiga: la peana completa debe quedar a esa distancia y dentro de la mesa (bw × bh).
export function dentroDeEmboscada(op, x, y, dzEnemiga, bw, bh) {
  const R = opR(op);
  if (x - R < 0 || y - R < 0 || x + R > bw || y + R > bh) return false;
  return !dzEnemiga || distanciaAZona(x, y, dzEnemiga) - R > 6 + 1e-9;
}

// Sin pisar a otro agente que ya esté en la mesa.
export function chocaConAgente(op, x, y, ops) {
  return ops.some(o => o !== op && o.alive && dist(o.x, o.y, x, y) < opR(o) + opR(op) - 1e-6);
}

// Saca de la mesa a todos los agentes: empieza el despliegue.
export function retirarParaDesplegar(ops) {
  for (const o of ops) { o.alive = false; o.deployed = false; }
}

// Pone un agente en la mesa en (x, y), listo para el primer punto de inflexión.
export function desplegar(op, x, y) {
  Object.assign(op, { x: +x.toFixed(2), y: +y.toFixed(2), z: 0, alive: true, deployed: true,
    order: "conceal", ready: true, ap: op.apl, used: [] });
  delete op.deployed;   // desplegado = sin la marca, como cualquier agente en la mesa
  return op;
}

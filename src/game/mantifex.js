/**
 * Reglas de los Mántifex (sin DOM). Textos en src/i18n/es.js (T.mantifex); perfiles en src/data/teams/mantifex.js; ventanas, tiradas,
 * ardides y equipo en src/ui/mantifex.js; lo que se toca y se dibuja en el mapa en src/ui/mantifex-mapa.js; la computadora en
 * src/ui/mantifex-ia.js.
 *
 * Con nuestras palabras:
 *  - TÚNEL: marcadores 'tunel' de tray.marcadores (20 mm, datos.n = 0…4) y la franja, del ancho del marcador, entre cada dos
 *    seguidos. Un agente está en el TÚNEL si su peana toca un marcador o la franja y está en el suelo.
 *  - Bajo tierra: op.bajoTierra. El agente sigue vivo y desplegado (se activa, reacciona y cuenta para el turno), pero no está en la
 *    mesa: se guarda lejos de ella (aparcar), así ninguna distancia lo alcanza, y las vistas, las amenazas y los dibujos lo saltan.
 *  - Marcas en el agente: excavo (1 salió, 2 bajó: hasta acabar su activación o reacción), excavoTP (punto de inflexión en que
 *    excavó), saco (Saco dorsal distendido), venenoMX (bando que le puso la ficha de Veneno) y venenoMXTP (ya sufrió su daño),
 *    evasion y golpeCav (hasta acabar la activación), retroTP (punto de inflexión en que Retrocedió), carneTP.
 */
import { dist, gap3, opR } from '../engine/geometry.js';
import { KINDS, BH, BW, DROPZONES, MAP, OPS } from '../engine/world.js';
import { clearAt, onLayer } from '../engine/grid.js';

export const COMANDO = '3499872484';
export const R_TUNEL = 0.394;            // 20 mm: en el ejemplo oficial, la mitad de una peana de 40 mm
export const PASO_TUNEL = 5;             // del marcador anterior al siguiente, completamente a 5″ o menos
export const MAX_TUNEL = 5;
export const ALCANCE_CRESTA = 3;
export const ALCANCE_EMBESTIDA = 2;

export const esMX = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveMX = op => esMX(op) ? KINDS[op.kind].clave : null;
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra;
export const juegaMX = s => OPS.some(o => o.team === s && esMX(o));

let tray = null;
export const conectarReglasMX = t => { tray = t; };
export const activoMX = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoMX = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));

/* ---------- bajo tierra ---------- */
// Dónde se guarda a un agente bajo tierra: muy lejos de la mesa y cada uno en su sitio
export const aparcar = op => ({ x: -60 - 4 * (parseInt(String(op.id).slice(1), 10) || 0), y: op.team ? -120 : -60 });
export function bajar(op) {
  Object.assign(op, aparcar(op), { z: 0, bajoTierra: true });
  delete op.saco; ponerArmasMX(op);
}
export function subir(op, x, y) { op.x = +x.toFixed(2); op.y = +y.toFixed(2); op.z = 0; delete op.bajoTierra; }
export const enterrados = s => OPS.filter(o => o.team === s && o.alive && o.bajoTierra);

/* ---------- el TÚNEL ---------- */
export const marcasTunel = (s, lista = (tray && tray.marcadores) || []) => lista.filter(m => m.tipo === 'tunel' && m.equipo === s)
  .sort((a, b) => ((a.datos || {}).n | 0) - ((b.datos || {}).n | 0));
export function distSeg(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / L)) : 0;
  return dist(px, py, a.x + t * dx, a.y + t * dy);
}
// Del punto (x, y) al borde del TÚNEL de ese bando (negativo: dentro); Infinity si no tiene
export function aTunel(x, y, s, marcas = marcasTunel(s)) {
  if (!marcas.length) return Infinity;
  let d = dist(x, y, marcas[0].x, marcas[0].y);
  for (let i = 1; i < marcas.length; i++) d = Math.min(d, distSeg(x, y, marcas[i - 1], marcas[i]));
  return d - R_TUNEL;
}
// Distancia de la peana de `op` al TÚNEL de `s` (0 o menos: está en él). Desde un piso cuenta también la altura
export const gapTunel = (op, s) => { const g = aTunel(op.x, op.y, s) - opR(op); return op.z ? gap3(g, op.z) : g; };
export const enTunel = (op, s = op.team) => !op.bajoTierra && !(op.z || 0) && gapTunel(op, s) <= 1e-6;

/* ---------- colocar los marcadores ---------- */
// (en la campaña tu zona puede ir a lo largo del borde de abajo)
// Si tu zona está en mitad de la mesa (la última defensa), el marcador 0 va por el centro de ella
const enMedio = () => { const z = MAP && MAP.zonas && MAP.zonas.tuya; return !!z && z.x > 0 && z.y > 0 && z.x + z.w < BW && z.y + z.h < BH; };
export const bordeTunel = s => s === 0 && enMedio() ? { eje: 'y', v: MAP.zonas.tuya.y + MAP.zonas.tuya.h / 2, dentro: true } : s === 0 && MAP && MAP.zonas && MAP.zonas.tuya.w > MAP.zonas.tuya.h ? { eje: 'y', v: BH - R_TUNEL } : MAP && MAP.dropEdge === 'long' ? { eje: 'y', v: s === 0 ? R_TUNEL : BH - R_TUNEL } : { eje: 'x', v: s === 0 ? R_TUNEL : BW - R_TUNEL };
const cabeMarca = (x, y) => x >= R_TUNEL - 1e-6 && y >= R_TUNEL - 1e-6 && x <= BW - R_TUNEL + 1e-6 && y <= BH - R_TUNEL + 1e-6
  && onLayer(0, () => clearAt(x, y)) >= R_TUNEL - 0.05;
// El siguiente número que le toca a ese bando, o null si ya tiene los cinco
export const siguienteTunel = s => { const n = marcasTunel(s).length; return n < MAX_TUNEL ? n : null; };
// El 0 siempre va pegado al borde de su zona: el punto tocado se lleva a él
export function ajustaTunel(s, x, y) {
  if (siguienteTunel(s) !== 0) return [x, y];
  const b = bordeTunel(s), dz = DROPZONES.find(d => d.team === s);
  if (b.eje === 'y') return [Math.max(dz.x + R_TUNEL, Math.min(dz.x + dz.w - R_TUNEL, x)), b.v];
  return [b.v, Math.max(dz.y + R_TUNEL, Math.min(dz.y + dz.h - R_TUNEL, y))];
}
// Por qué no se puede poner ahí el siguiente marcador ('terreno' | 'lejos'), o null
export function motivoTunel(s, x, y) {
  if (!cabeMarca(x, y)) return 'terreno';
  const m = marcasTunel(s), ult = m[m.length - 1];
  return ult && dist(x, y, ult.x, ult.y) > PASO_TUNEL + 1e-6 ? 'lejos' : null;
}
// Los sitios del marcador 0 a lo largo del borde
export function sitiosTunel0(s) {
  const b = bordeTunel(s), dz = DROPZONES.find(d => d.team === s), out = [], [a0, a1] = b.eje === 'y' ? [dz.x, dz.x + dz.w] : [dz.y, dz.y + dz.h];
  for (let v = a0 + R_TUNEL; v <= a1 - R_TUNEL + 1e-6; v += 0.25) { const p = b.eje === 'y' ? [v, b.v] : [b.v, v]; if (cabeMarca(...p)) out.push(p); }
  return out;
}

/* ---------- salir del TÚNEL ---------- */
// Los sitios donde cabe la peana de `op` tocando el TÚNEL de su bando (también junto a enemigos), cada cuarto de pulgada
let memo = { clave: '', l: [] };
export function sitiosSalida(op) {
  const m = marcasTunel(op.team), R = opR(op);
  const clave = [op.id, R, MAP && MAP.name, m.map(k => `${k.x},${k.y}`).join(';'), OPS.map(o => `${o.id}${enMesa(o) ? `${o.x.toFixed(2)},${o.y.toFixed(2)},${o.z || 0}` : 'x'}`).join(';')].join('|');
  if (memo.clave === clave) return memo.l;
  const l = [], paso = 0.25, max = R + R_TUNEL;
  if (m.length) {
    const xs = m.map(k => k.x), ys = m.map(k => k.y);
    for (let y = Math.max(R, Math.min(...ys) - max); y <= Math.min(BH - R, Math.max(...ys) + max) + 1e-9; y += paso)
      for (let x = Math.max(R, Math.min(...xs) - max); x <= Math.min(BW - R, Math.max(...xs) + max) + 1e-9; x += paso)
        if (aTunel(x, y, op.team, m) <= R - 0.02 && cabeEn(op, x, y)) l.push([x, y]);
  }
  memo = { clave, l };
  return l;
}
export const cabeEn = (op, x, y) => { const R = opR(op); return x >= R - 1e-6 && y >= R - 1e-6 && x <= BW - R + 1e-6 && y <= BH - R + 1e-6 && onLayer(0, () => clearAt(x, y)) >= R - 0.02
  && !OPS.some(o => o !== op && enMesa(o) && (o.z || 0) < 1 && dist(x, y, o.x, o.y) < R + opR(o)); };
export const salidaCercana = (op, x, y, max = Infinity) => {
  let mejor = null, dm = max;
  for (const p of sitiosSalida(op)) { const d = dist(p[0], p[1], x, y); if (d < dm) { dm = d; mejor = p; } }
  return mejor;
};

/* ---------- desplegar bajo tierra ---------- */
// Los dos primeros agentes del comando van a la mesa; los demás pueden ir bajo tierra
export const puedeDesplegarBajo = op => esMX(op) && op.deployed === false && OPS.filter(o => o.team === op.team && o.deployed !== false).length >= 2;
// Quiénes se quedan abajo en el despliegue automático: REGLAS_DESPLIEGUE, src/game/despliegue-auto.js
export function desplegarBajo(op) {
  delete op.deployed;
  Object.assign(op, { alive: true, order: 'conceal', ready: true, ap: op.apl, used: [] });
  bajar(op);
}

/* ---------- armas con el Saco dorsal distendido ---------- */
const CON_SACO = { 'mx.proyectilArea': 'mx.proyectilAreaS', 'mx.proyectilConc': 'mx.proyectilConcS' };
const SIN_SACO = Object.fromEntries(Object.entries(CON_SACO).map(([a, b]) => [b, a]));
export const esProyectil = k => k in CON_SACO || k in SIN_SACO;
export const armasMX = op => ((KINDS[op.kind] || {}).weapons || op.weapons).map(k => (op.saco && CON_SACO[k]) || k);
export function ponerArmasMX(op) {
  if (claveMX(op) !== 'escupeveneno') return;
  const quiere = armasMX(op);
  if (quiere.join() !== (op.weapons || []).join()) op.weapons = quiere;
  op.weapon = (op.saco ? CON_SACO : SIN_SACO)[op.weapon] || op.weapon;
}

/* ---------- Cresta neurodepredadora (Primus) ---------- */
// ¿Hay un Primus enemigo de `op` en la mesa a 3″ o menos de él?
export const crestaCerca = op => enMesa(op) && OPS.some(p => p.team !== op.team && claveMX(p) === 'primus' && enMesa(p)
  && gap3(dist(p.x, p.y, op.x, op.y) - opR(p) - opR(op), Math.abs((p.z || 0) - (op.z || 0))) <= ALCANCE_CRESTA + 1e-9);

/* ---------- Emboscada subterránea (Guadaña trémula) ----------
 * tray.emboscada = { tp, sig: la Guadaña, contra: el enemigo que se movió, hecho: ya lo atacó, antes: cómo estaba } mientras dura */
export const emboscadaDe = () => (tray && tray.emboscada && tray.emboscada.tp === tray.tp ? tray.emboscada : null);
// La Guadaña que está interrumpiendo la activación enemiga, o null
export function interrumpeMX() {
  const e = emboscadaDe(), op = e && OPS.find(o => o.id === e.sig);
  return op && op.alive && op.ready ? op : null;
}
// En la emboscada solo puede atacar a quien la provocó hasta que lo haga
export const otroEnEmboscada = (a, b) => { const e = emboscadaDe(); return !!e && !e.hecho && !!a && !!b && a.id === e.sig && b.team !== a.team && b.id !== e.contra; };

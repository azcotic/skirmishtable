/**
 * Reglas de los Orkomandos (sin DOM). Textos en src/i18n/es.js; perfiles en src/data/teams/kommandos.js; efectos sobre
 * tiradas y ardides en src/ui/kommandos.js.
 *
 * Con nuestras palabras:
 *  - Degolladorez (regla de facción): los Orkomandos (salvo el Garrapato Bomba) pueden Cargar con orden de ocultarse y
 *    conservan esa orden (por eso Aztutoz pero brutoz tiene sentido).
 *  - La hora de laz tortaz (Noble): dos acciones de Combatir en su activación.
 *  - Apoyo (¡Manoz a la obra! del Noble y Ezkuchadme del Teleko): un Orkomando amigo distinto (salvo Garrapato Bomba) a 6″
 *    o menos y visible suma 1 a su LPA hasta el final de su siguiente activación.
 *  - Ezkurridizo (Kanijo): sin orden de trabarse; tras cobertura no es blanco válido (salvo a 2″ o menos).
 *  - Eztúpido (Garrapato Bomba): sin orden de ocultarse; solo Cargar, Combatir, Correr, Disparar y Reposicionarse.
 *  - Prescindible (Garrapato Bomba): no cuenta en la operación de bajas.
 *  - Ez lo mejor ke zabez hazer? (Rajador): tras combatir o contraatacar, si sigue en pie, 1D3 de daño al enemigo.
 *  - Posición oculta (Francotiradork): su arma "oculto" solo se puede usar en el primer Disparar de la batalla.
 *  - Equipo de facción: Rebanadoraz, Dinamita (1 vez por batalla, comando), Arpón (1 vez por punto de inflexión, comando),
 *    Culata plegable (la Piztola y la Piztola kalambrazo pierden Alcance). Se reparten con repartirEquipo().
 *  - Explosiva* y ¡Bum! (Garrapato Bomba), Kachivachez táktikoz (Orkorraso), Abrir brecha (Orkoriete), Gancho pa' trepar
 *    (Kanijo) y los Orkomandos que pueden hacer el Correr libre de ¡Sssshhhh!: ver cada sección más abajo.
 */
import { enControl } from '../engine/control.js';
import { CTRL, WPN } from '../config.js';
import { KINDS } from '../engine/world.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { C_FREE, C_LIGHT, C_WALL, G, GRES, LEVELS, layerZ } from '../engine/grid.js';
import { buildNav, nearestFree, useBase } from '../engine/movement.js';
import { foesNear } from '../engine/engage.js';
import { danarVida, regla } from '../engine/dice.js';

export const COMANDO = '3348911404';
export const ALCANCE_APOYO = 6;
export const ARMA_DINAMITA = 'ok.dinamita', ARMA_ARPON = 'ok.arpon', ARMA_REBANADORA = 'ok.rebanadoraEquipo';

export const esOrko = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
export const esGarrapato = op => esOrko(op) && claveDe(op) === 'garrapatoBomba';
export const esGrot = op => esOrko(op) && claveDe(op) === 'kanijo';
// "ORKOMANDO (salvo GARRAPATO BOMBA)": Degolladorez, Apoyo, ardides de estrategia
export const orkoNoGarrapato = op => esOrko(op) && !esGarrapato(op);
// "ORKOMANDO (salvo GARRAPATO BOMBA o GROT)": equipo de facción y ardid Zolo ez un razguño
export const orkoGrande = op => esOrko(op) && !esGarrapato(op) && !esGrot(op);
export const prescindible = esGarrapato;

/* ---------- Apoyo (+1 LPA) ---------- */
// ¿Puede recibir Apoyo `t` de `op`? (otro Orkomando amigo, no Garrapato Bomba, a 6″ o menos; visible lo comprueba la interfaz)
export const puedeRecibirApoyo = (op, t) => !!t && t.alive && t.id !== op.id && t.team === op.team && orkoNoGarrapato(t) && opGap(op, t) <= ALCANCE_APOYO + 1e-9;
// Suma 1 al LPA. `noParez`: la tiene activa (No te parez): ignora cualquier cambio de LPA. true si lo recibe.
export function darApoyo(t, noParez = false) {
  if (!t || !t.alive || t.apoyo || noParez) return false;
  t.apoyo = true; t.apl += 1;
  if (t.ready && !(t.used || []).length && t.ap === t.apl - 1) t.ap += 1;   // aún no activó
  return true;
}
// Al terminar su activación se acaba el Apoyo. true si lo tenía.
export function quitarApoyo(t) {
  if (!t || !t.apoyo) return false;
  t.apoyo = false; t.apl = Math.max(1, t.apl - 1);
  return true;
}

/* ---------- Rajador ---------- */
// Tras combatir o contraatacar: si el Rajador sigue en pie, 1D3 de daño al otro. `d3()` da 1D3. Devuelve el paso o null.
export function rajadorTrasCombate(est, die) {
  const pasos = [];
  [0, 1].forEach(i => {
    const yo = est.ops[i], otro = est.ops[1 - i];
    if (claveDe(yo) !== 'rajador' || !esOrko(yo) || !est.vida[i].alive || !est.vida[1 - i].alive) return;
    const dado = die(), dmg = Math.ceil(dado / 2);
    const semilla = danarVida(est, 1 - i, dmg, die);
    pasos.push({ quien: i, tipo: 'rajador', dado, dmg, ...(semilla ? { semilla } : {}) });
  });
  return pasos;
}

/* ---------- Francotiradork: Posición oculta ---------- */
// El arma "oculto" solo vale la primera vez que el agente realiza Disparar en la batalla
export const posicionOculta = (op, k) => !!op && !!WPN[k] && !!regla(WPN[k].rules, 'Hidden*') && (op.disparosBatalla || 0) > 0;

/* ---------- Dinamita y Arpón ---------- */
// ¿Alguien del comando ya usó esa arma? (Dinamita: una vez por batalla; Arpón: se borra al empezar cada punto de inflexión)
export const usadaPorComando = (ops, team, k) => ops.some(o => o.team === team && ((o.usos || {})[k] || 0) > 0);
export const agotadaKommandos = (ops) => (op, k) => {
  const base = String(k).split('~')[0];
  if (posicionOculta(op, k)) return true;
  if ((base === ARMA_DINAMITA || base === ARMA_ARPON) && esOrko(op)) return usadaPorComando(ops, op.team, base);
  return false;
};
// Al empezar un punto de inflexión el Arpón vuelve a estar disponible
export function reiniciarArpon(ops) { for (const o of ops) if (o.usos && o.usos[ARMA_ARPON]) delete o.usos[ARMA_ARPON]; }

/* ---------- reparto del equipo de facción ---------- */
export const EQUIPO = ['rebanadoraz', 'dinamita', 'arpon', 'culata'];
const CULATA = { 'ok.piztola': 'ok.piztolaCulata', 'ok.piztolaKalambrazo': 'ok.piztolaKalambrazoCulata' };
// Al empezar la partida (tras cargar el mapa): da a cada agente las armas de su equipo de facción.
// faccionPorBando: tray.equipoFaccion. Además el Garrapato Bomba empieza con orden de trabarse (no puede ocultarse).
export function repartirEquipo(ops, faccionPorBando = []) {
  for (const o of ops) {
    if (!esOrko(o)) continue;
    const eq = (faccionPorBando || [])[o.team] || [];
    const quita = k => k === ARMA_DINAMITA || k === ARMA_ARPON || k === ARMA_REBANADORA;
    o.weapons = o.weapons.filter(k => !quita(k));
    if (esGarrapato(o)) { o.order = 'engage'; continue; }
    if (!orkoGrande(o)) continue;
    if (eq.includes('rebanadoraz') && !o.weapons.includes('ok.rebanadora')) o.weapons.push(ARMA_REBANADORA);   // el Orkorraso ya tiene una mejor
    if (eq.includes('dinamita')) o.weapons.push(ARMA_DINAMITA);
    if (eq.includes('arpon')) o.weapons.push(ARMA_ARPON);
    if (eq.includes('culata')) {
      o.weapons = o.weapons.map(k => CULATA[k] || k);
      if (CULATA[o.weapon]) o.weapon = CULATA[o.weapon];
    }
  }
}

/* ---------- Garrapato Bomba: Explosiva* y ¡Bum! ---------- */
// Explosiva*: puede Disparar con el arma aunque esté en la zona de control de un enemigo; no elige blanco: él mismo es el
// blanco principal (sin cobertura ni ofuscado) y el Área alcanza a los que estén cerca de él.
export const ARMA_EXPLOZIVOZ = 'ok.explozivoz';
export const esExplosiva = w => !!w && (w.rules || []).includes('Explosive*');
// ¡Bum!: incapacitado sin haber usado sus Explozivoz (Limitada 1) -> tira dados; con algún 4+ hace un Disparar libre con ellas
// (centrado en él) antes de retirarlo. SUPUESTO: se tiran siempre 2D6 (la regla deja elegir 1D6 o 2D6 y la app no ve
// motivo para tirar menos).
export const DADOS_BUM = 2;
export const debeBum = op => esGarrapato(op) && !op.alive && op.deployed !== false && !op.bumHecho
  && (op.weapons || []).includes(ARMA_EXPLOZIVOZ) && !((op.usos || {})[ARMA_EXPLOZIVOZ] > 0);
export const exitoBum = dados => (dados || []).some(v => v >= 4);

/* ---------- Kachivachez táktikoz (Orkorraso) ---------- */
// Una vez por punto de inflexión cada una, un Orkorraso amigo puede hacer la Granada de humo y uno la Granada aturdidora sin
// gastar las granadas del comando (aunque no las haya elegido). Se apunta en tray.kachivache[bando][granada] = punto de inflexión.
export const KACHIVACHEZ = ['granadaHumo', 'granadaAturdidora'];
export const esOrkorraso = op => esOrko(op) && claveDe(op) === 'orkorraso';
export const kachivacheLibre = (op, id, tray) => esOrkorraso(op) && KACHIVACHEZ.includes(id)
  && !(tray && tray.kachivache && tray.kachivache[op.team] && tray.kachivache[op.team][id] === tray.tp);
export function gastarKachivache(op, id, tray) {
  tray.kachivache = tray.kachivache || [{}, {}];
  tray.kachivache[op.team] = { ...(tray.kachivache[op.team] || {}), [id]: tray.tp };
}

/* ---------- ¡Sssshhhh! (ardid de estrategia) ---------- */
// Los Orkomandos del bando que pueden hacer el Correr libre: los que ningún enemigo tiene como blanco válido, o los que tienen
// orden de ocultarse y están a más de 6″ de todo enemigo. `esBlancoValido(enemigo, op)` lo presta la interfaz (shots.js).
export const DISTANCIA_SSSHHHH = 6;
export function candidatosSsshhhh(ops, bando, esBlancoValido) {
  const enemigos = ops.filter(o => o.alive && o.deployed !== false && o.team !== bando);
  return ops.filter(o => o.alive && o.deployed !== false && o.team === bando && esOrko(o) && !enemigos.some(e => enControl(o, e))
    && (!enemigos.some(e => esBlancoValido(e, o))
      || (o.order === 'conceal' && enemigos.every(e => opGap(o, e) > DISTANCIA_SSSHHHH + 1e-9))));
}

/* ---------- Abrir brecha (Orkoriete) ---------- */
// Coloca un marcador de Brecha en su zona de control, lo más cerca posible de un elemento de terreno que esté en ella. Las
// partes de ese terreno de 1″ de grosor o menos que estén a 1″ o menos del marcador pasan a ser terreno accesible: se
// atraviesan (sin trepar) pagando 1″ más, igual que las puertas de Volkus (G.acc en src/engine/grid.js).
// SUPUESTOS: lo accesible vale para todos los agentes, no solo para los que estén a 1″ del marcador (el motor de rutas no
// distingue agentes); el grosor se mide en horizontal o en vertical sobre la rejilla (lo más fino de las dos); la Brecha se
// coloca sola en el punto de terreno más cercano a la peana; "durante Cargar o Reposicionarse" se aproxima así: si en esta
// activación ya hizo Reposicionarse o Cargar, cuesta 1 PA menos, pero no puede seguir moviendo con lo que le quedara.
export const GROSOR_BRECHA = 1, ALCANCE_BRECHA = 1;
const bloquea = c => c >= C_WALL && c <= C_LIGHT;
// El punto de terreno (celda bloqueante) más cercano a la peana de `op`, dentro de su zona de control: { x, y } o null
export function puntoBrecha(op) {
  if (!G || !G.cls || !op) return null;
  const lim = opR(op) + CTRL, ri = Math.ceil(lim / GRES) + 1;
  const ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  let mejor = null, md = Infinity;
  for (let j = cj - ri; j <= cj + ri; j++) for (let i = ci - ri; i <= ci + ri; i++) {
    if (i < 0 || j < 0 || i >= G.nx || j >= G.ny || !bloquea(G.cls[j * G.nx + i])) continue;
    const x = (i + 0.5) * GRES, y = (j + 0.5) * GRES, d = dist(op.x, op.y, x, y);
    if (d <= lim + 1e-9 && d < md) { md = d; mejor = { x, y }; }
  }
  return mejor;
}
// Abrir brecha cuesta 1 PA, o 0 si en esta activación ya hizo Reposicionarse o Cargar
export const costeBrecha = op => ((op.used || []).includes('reposition') || (op.used || []).includes('charge')) ? 0 : 1;
// ¿Cuántas celdas bloqueantes seguidas hay en esa dirección (hasta un tope)?
function tramo(i, j, di, dj, tope) {
  let n = 0;
  for (let s = 1; s <= tope; s++) {
    const ii = i + di * s, jj = j + dj * s;
    if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.ny || !bloquea(G.cls[jj * G.nx + ii])) break;
    n++;
  }
  return n;
}
// Las celdas que abre una Brecha en (x, y) de radio r: bloqueantes, a 1″ o menos del marcador y de grosor ≤ 1″
export function celdasBrecha(x, y, r = 0) {
  if (!G || !G.cls) return [];
  const lim = r + ALCANCE_BRECHA, ri = Math.ceil(lim / GRES) + 1, tope = Math.round(GROSOR_BRECHA / GRES) + 1;
  const ci = Math.floor(x / GRES), cj = Math.floor(y / GRES), out = [];
  for (let j = cj - ri; j <= cj + ri; j++) for (let i = ci - ri; i <= ci + ri; i++) {
    if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) continue;
    const k = j * G.nx + i;
    if (!bloquea(G.cls[k]) || dist(x, y, (i + 0.5) * GRES, (j + 0.5) * GRES) > lim + GRES / 2) continue;
    const h = 1 + tramo(i, j, 1, 0, tope) + tramo(i, j, -1, 0, tope), v = 1 + tramo(i, j, 0, 1, tope) + tramo(i, j, 0, -1, tope);
    if (Math.min(h, v) <= tope) out.push(k);
  }
  return out;
}
// Aplica las Brechas de la mesa a la rejilla (solo si cambiaron o hay mapa nuevo) y rehace las rutas. true si cambió algo.
// Recuerda qué celdas abrió para poder cerrarlas (deshacer, otra partida) sin tocar las puertas del mapa.
let brechasG = null, brechasClave = '', abiertas = [];
export function sincronizarBrechas(marcadores) {
  if (!G || !G.acc) return false;
  const lista = (marcadores || []).filter(m => m.tipo === 'brecha');
  const clave = lista.map(m => `${m.id}@${m.x},${m.y},${m.r}`).join(';');
  if (brechasG === G && clave === brechasClave) return false;
  if (brechasG === G) for (const k of abiertas) G.acc[k] = 0;
  abiertas = [];
  for (const m of lista) for (const k of celdasBrecha(m.x, m.y, m.r)) if (!G.acc[k]) { G.acc[k] = 1; abiertas.push(k); }
  const habia = brechasG === G && brechasClave !== '';
  brechasG = G; brechasClave = clave;
  if (abiertas.length || habia) buildNav();
  return true;
}

/* ---------- Gancho pa' trepar (Kanijo) ---------- */
// Cuenta como Reposicionarse: elige un punto visible de un elemento de terreno y se redespliega a 1″ o menos en horizontal de
// ese punto (de la peana al punto), en un lugar válido y fuera de la zona de control enemiga. Prueba primero los pisos altos
// (es un gancho para trepar) y después la mesa. Desde el sitio nuevo tiene que ver el punto y, si reacciona, queda a 2″ o menos de
// donde estaba: lo comprueba `vale(sitio)`, que presta la interfaz.
export const ALCANCE_GANCHO = 1;
// ¿Hay terreno en el punto tocado (o a media pulgada)? -> { x, y } del terreno más cercano o null
export function terrenoEn(x, y, radio = 0.5) {
  if (!G || !G.cls) return null;
  const ri = Math.ceil(radio / GRES), ci = Math.floor(x / GRES), cj = Math.floor(y / GRES);
  let mejor = null, md = Infinity;
  for (let j = cj - ri; j <= cj + ri; j++) for (let i = ci - ri; i <= ci + ri; i++) {
    if (i < 0 || j < 0 || i >= G.nx || j >= G.ny || G.cls[j * G.nx + i] === C_FREE) continue;
    const px = (i + 0.5) * GRES, py = (j + 0.5) * GRES, d = dist(x, y, px, py);
    if (d <= radio + 1e-9 && d < md) { md = d; mejor = { x: px, y: py }; }
  }
  return mejor;
}
// Dónde se redespliega: { x, y, z } o null si no cabe en ningún sitio válido
export function sitioGancho(op, x, y, vale = () => true) {
  if (!G) return null;
  const R = opR(op), max = ALCANCE_GANCHO + R;
  useBase(R);
  const capas = [...LEVELS.map(L => L.l).sort((a, b) => layerZ(b) - layerZ(a)), 0];
  for (const l of capas) {
    const s = nearestFree(x, y, op.id, l, max);
    if (!s || dist(s[0], s[1], x, y) > max + 1e-6) continue;
    const z = layerZ(l);
    if (foesNear(s[0], s[1], op.team, op.id, R, z).length || !vale({ x: s[0], y: s[1], z })) continue;
    return { x: s[0], y: s[1], z };
  }
  return null;
}

/**
 * Los ANJ de la campaña del Red Terror, sin DOM: el mazo de activación, dónde cabe y hacia dónde va cada uno, y los dos
 * comportamientos del Red Terror (cazar y acechar). Lo que se ve y el orden de la jugada están en juego.js.
 *
 * Estado en tray.pve (se guarda con la partida y lo deshace el botón de deshacer):
 *   mision, tp (del último barajado), mazo [cartas por salir], fuera [descartadas], total (tus agentes al empezar),
 *   escaneos [ids que llevan un escaneo], salvos [ids que escaparon], madriguera {x, y} | null, vistos {escenas ya contadas}, fin,
 *   dif (dificultad), aparte [cartas del mazo de Búsqueda o de Emboscada], fichas (de Regeneración que ha ganado en toda la batalla)
 *   misión 4: buscados {objetivo: carta}, guaridas [objetivos], salta (puede ignorar una carta), gana (se cumplió al acabar un punto)
 *   misión 5: revisadas [zonas], falta (el Red Terror aún no ha salido). op.zona: la zona de la que un termagante no se mueve
 *   misión 7: falta, restan (las heridas que le quedan como máximo), quitadas [cartas fuera para siempre], porQuitar [[cartas entre las que eliges]],
 *   perdio (lo último que perdió, hasta que se enseña). op.muere: se quedó sin heridas y cae de verdad
 *   misión 8: baliza {x, y, faltan (activaciones), dado} | null, golpes (daño de bombardeo que lleva el Red Terror), impacto {x, y, r} | null (mientras cae)
 *   misión 1: oleada (ya salió la carta 1) · misión 2: volados {objetivo: 1}, vioTerror (salió una carta suya desde que volvieron al mazo), seFue
 *   misión 9: aguanto (pasó del cuarto punto de inflexión), esquina (ya salió por una), desafio [agentes que lo derribaron y aún no cobran], blanco (a quien ataca un ANJ)
 * En el Red Terror: op.acecho (comportamiento) y op.regenera (fichas de Regeneración).
 */
import { BH, BW, KINDS, MAP, OBJECTIVES, OPS, addOp } from '../engine/world.js';
import { CTRL } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { C_LIGHT, C_WALL, FEATS, G, GRES, LEVELS, clearAt, onLayer } from '../engine/grid.js';
import { agenteAlto, enControl } from '../engine/control.js';
import { SHOT_KINDS, blancoEnorme, judgeShot, sinBlancoEnCobertura } from '../engine/shots.js';
import { reglasOp } from '../engine/dice.js';
import { noCae } from '../engine/efectos.js';
import { distanciaAZona } from '../engine/deploy.js';
import { controlDe, enRangoDe } from '../engine/objetivos.js';
import { ARMAS_TERROR, DIFICULTADES, DANO_BOMBAS, VENTAJA, MAX_TERMAGANTES, FOSO, MISION, cartaDe } from './datos.js';

export const esTerror = op => !!op && op.kind === 'td.terror';
export const esTermagante = op => !!op && op.kind === 'td.termagante';
export const esEnjambre = op => !!op && op.kind === 'td.devoradores';
export const esANJ = op => !!op && (KINDS[op.kind] || {}).comando === 'pve.terror';
export const terror = () => OPS.find(esTerror) || null;
export const tuyos = () => OPS.filter(o => o.team === 0 && o.alive && o.deployed !== false);
const enMesa = o => o.alive && o.deployed !== false && !o.bajoTierra;

agenteAlto.push(esTerror);
blancoEnorme.push(esTerror);
reglasOp.push(op => esTerror(op) ? { sinLesion: true } : null);      // nunca está lesionado

sinBlancoEnCobertura.push((op, d) => esEnjambre(op) && op.order === 'conceal' && d > 2 ? 'horrores' : false);      // Horrores ocultos
export const dificultad = pve => DIFICULTADES[pve.dif || 0];

/* ---------- el mazo ---------- */
// aparte: las que están en el mazo de Búsqueda o de Emboscada
export function barajar(rng = Math.random, aparte = [], de = Array.from({ length: 13 }, (_, i) => i + 1)) {
  const m = de.filter(c => !aparte.includes(c));
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}
export const fueraDelMazo = pve => [...pve.aparte, ...(pve.quitadas || [])];
export function sacar(pve, rng = Math.random) {
  if (!pve.mazo.length) { pve.mazo = barajar(rng, fueraDelMazo(pve)); pve.fuera = []; }
  const c = pve.mazo.shift();
  pve.fuera.push(c);
  return { n: c, ...cartaDe(pve.mision, c) };
}
export const quedanCartas = (pve, hace) => pve.mazo.filter(c => cartaDe(pve.mision, c).hace === hace).length;

/* ---------- comportamiento del Red Terror ---------- */
export function ponerComportamiento(op, acecho) {
  op.acecho = !!acecho;
  op.weapons = [...ARMAS_TERROR[acecho ? 'acecho' : 'caza']]; op.weapon = op.weapons[0];
}
// Una ficha de Regeneración: la que gasta bajo tierra y la cuenta de toda la batalla (misión 5)
export const alGanarFicha = [];
export function ganaFicha(op) { op.regenera = (op.regenera || 0) + 1; for (const f of alGanarFicha) f(op); }
export function enterrar(op) { Object.assign(op, { x: -30, y: -30, z: 0, bajoTierra: true, wounds: op.maxW }); }
// Instinto de supervivencia: en vez de caer recupera todas sus heridas y pasa a acechar; si ya acechaba, gana una ficha de Regeneración
export const avisoAguanta = [];
noCae.push(op => {
  if (!esTerror(op)) return null;
  if (op.acecho) ganaFicha(op); else ponerComportamiento(op, true);
  if (op.muere) return null;      // misión 7: ya no le quedan heridas que recuperar
  op.wounds = op.maxW; op.alive = true;
  for (const f of avisoAguanta) { const t = f(op); if (t) return t; }
  return ' ';
});

/* ---------- dónde cabe ---------- */
const libreDe = (x, y, r, yo, lista = OPS) => !lista.some(o => o !== yo && enMesa(o) && dist(o.x, o.y, x, y) < opR(o) + r - 1e-6);
// El Red Terror cabe donde no haya muros: los escombros y demás terreno de menos de 3″ se aparta mientras está encima
export function cabeTerror(op, x, y) {
  const r = opR(op);
  if (x - r < 0 || y - r < 0 || x + r > BW || y + r > BH) return false;
  const n = Math.ceil(r / GRES), ci = Math.floor(x / GRES), cj = Math.floor(y / GRES), lim = (r - 0.06) * (r - 0.06);
  for (let j = Math.max(0, cj - n); j <= Math.min(G.ny - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(G.nx - 1, ci + n); i++) {
    const c = G.cls[j * G.nx + i];
    if (c < C_WALL || c > C_LIGHT) continue;
    const dx = (i + 0.5) * GRES - x, dy = (j + 0.5) * GRES - y;
    if (dx * dx + dy * dy <= lim && !/rubble|fire step/i.test((FEATS[G.fid[j * G.nx + i]] || {}).id || '')) return false;
  }
  return true;
}
const cabe = (op, x, y) => { const r = opR(op); return x - r >= 0 && y - r >= 0 && x + r <= BW && y + r <= BH && clearAt(x, y) >= r - 0.02; };
export const cercano = (op, lista = tuyos()) => lista.reduce((m, o) => { const g = Math.max(0, dist(o.x, o.y, op.x, op.y) - opR(o) - opR(op)); return !m || g < m.g ? { op: o, g } : m; }, null);
// Quien estorbe donde sale se coloca pegado a él, lo más cerca posible de donde estaba
export function empujar(op) {
  const movidos = [];
  for (const o of OPS) {
    if (o === op || !enMesa(o) || (o.z || 0) > 1 || dist(o.x, o.y, op.x, op.y) >= opR(o) + opR(op) - 1e-6) continue;
    const a0 = Math.atan2(o.y - op.y, o.x - op.x);
    let mejor = null;
    for (const g of [0.08, 0.4, 0.8, 1.6, 2.6]) {
      for (let k = 0; k < 48; k++) {
        const a = a0 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 24, d = opR(o) + opR(op) + g, x = op.x + Math.cos(a) * d, y = op.y + Math.sin(a) * d;
        if (!cabe(o, x, y) || !libreDe(x, y, opR(o), o)) continue;
        const q = dist(x, y, o.x, o.y);
        if (!mejor || q < mejor.q) mejor = { x, y, q };
      }
      if (mejor) break;
    }
    if (mejor) { o.x = +mejor.x.toFixed(2); o.y = +mejor.y.toFixed(2); movidos.push(o); }
  }
  return movidos;
}
export const colocar = (op, p) => { op.x = +p.x.toFixed(2); op.y = +p.y.toFixed(2); op.z = 0; delete op.bajoTierra; };

/* ---------- hacia dónde ---------- */
// Los puntos a `hasta` pulgadas o menos donde cabe (excava: no traza ruta). choca: ¿puede salir donde haya alguien (lo empuja)?
function* sitios(op, hasta, paso = 0.4) {
  for (let y = op.y - hasta; y <= op.y + hasta; y += paso) for (let x = op.x - hasta; x <= op.x + hasta; x += paso)
    if (dist(x, y, op.x, op.y) <= hasta && cabeTerror(op, x, y)) yield { x, y };
}
const hueco = (op, p, o) => dist(p.x, p.y, o.x, o.y) - opR(op) - opR(o);
// Cargar: al más cercano, por el camino más corto. Acaba con él en su zona de control
export function sitioCarga(op, hasta) {
  for (const { op: e } of tuyos().map(o => ({ op: o, g: opGap(op, o) })).sort((a, b) => a.g - b.g)) {
    let mejor = null;
    for (const p of sitios(op, hasta)) {
      const h = hueco(op, p, e);
      if (h > CTRL - 0.1 || h < -0.6) continue;
      const d = dist(p.x, p.y, op.x, op.y) + (h < 0 ? 1.5 : 0) + (libreDe(p.x, p.y, opR(op), op) ? 0 : 1);
      if (!mejor || d < mejor.d) mejor = { ...p, d, blanco: e };
    }
    if (mejor) return mejor;
  }
  return null;
}
// Reposicionarse o Correr hacia el más cercano, sin acabar en la zona de control de nadie
export function sitioAcercarse(op, hasta) {
  const c = cercano(op);
  if (!c) return null;
  let mejor = null;
  for (const p of sitios(op, hasta)) {
    if (tuyos().some(o => hueco(op, p, o) <= CTRL + 0.05) || !libreDe(p.x, p.y, opR(op), op)) continue;
    const d = hueco(op, p, c.op);
    if (!mejor || d < mejor.d) mejor = { ...p, d };
  }
  return mejor && mejor.d < c.g - 0.2 ? mejor : null;
}
// ¿Puede desaparecer bajo tierra ahí? Con todos los tuyos a más de 5″, o dentro de una zona de los ANJ
const enZonaANJ = (op, p) => (MAP.zonas ? MAP.zonas.anj : []).some(z => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h);
export const puedeHundirse = (op, p = op) => !(op.z > 0) && (!tuyos().some(o => hueco(op, p, o) <= 5) || enZonaANJ(op, p));
export function sitioHuida(op, hasta) {
  let mejor = null;
  for (const p of sitios(op, hasta)) {
    if (tuyos().some(o => hueco(op, p, o) <= CTRL + 0.05) || !libreDe(p.x, p.y, opR(op), op)) continue;
    const lejos = Math.min(99, ...tuyos().map(o => hueco(op, p, o))), d = (puedeHundirse(op, p) ? 100 : 0) + lejos - dist(p.x, p.y, op.x, op.y) * 0.2;
    if (!mejor || d > mejor.d) mejor = { ...p, d };
  }
  return mejor;
}
// Emerger: en su madriguera o, si no dejó, en una zona de los ANJ al azar (el sitio que más te perjudica: junto al más cercano)
export function sitioEmerger(op, madriguera, rng = Math.random, donde = MAP.zonas.anj) {
  if (madriguera && cabeTerror(op, madriguera.x, madriguera.y)) return madriguera;
  const zonas = [...donde].sort(() => rng() - 0.5), r = opR(op);
  for (const z of zonas) {
    let mejor = null;
    for (let y = Math.max(r, z.y); y <= Math.min(BH - r, z.y + z.h); y += 0.5) for (let x = Math.max(r, Math.min(z.x, BW - r)); x <= Math.min(BW - r, z.x + z.w); x += 0.5) {
      if (!cabeTerror(op, x, y)) continue;
      const fuera = Math.max(0, z.x - (x - r)) + Math.max(0, x + r - z.x - z.w) + Math.max(0, z.y - (y - r)) + Math.max(0, y + r - z.y - z.h);
      const g = Math.min(30, ...tuyos().map(o => Math.max(0, hueco(op, { x, y }, o)))), d = fuera * 3 + g;
      if (!mejor || d < mejor.d) mejor = { x, y, d };
    }
    if (mejor) return mejor;
  }
  return null;
}
// Un termagante nuevo en una zona al azar: a más de 2″ de los demás si puede, sin que lo vean y lo más cerca de los tuyos.
// junto: un punto: sale a 3″ o menos de él · zona: el número de la zona, si no es al azar · arriba: en un piso superior (terreno aventajado) · apostado: false si llega usado
export function llegaTermagante(pve, { zona = 0, arriba = false, apostado = true, junto = null } = {}, rng = Math.random) {
  const D = dificultad(pve), vivos = OPS.filter(o => esTermagante(o) && o.alive).length;
  if (vivos >= MAX_TERMAGANTES + D.mas) return null;
  for (let i = OPS.length - 1; i >= 0; i--) if (esTermagante(OPS[i]) && !OPS[i].alive) OPS.splice(i, 1);      // los caídos dejan sitio
  const op = addOp(1, 'Termagante', 'td.termagante');
  if (!op) return null;
  op.base = 28; op.name = KINDS['td.termagante'].nombre;
  if (D.voraz) { op.weapons = op.weapons.map(k => k === 'td.perforacarnes' ? 'td.perforavoraz' : k); op.weapon = op.weapons[0]; }
  const zonas = junto ? [{ x: Math.max(0, junto.x - 3), y: Math.max(0, junto.y - 3), w: Math.min(BW, junto.x + 3) - Math.max(0, junto.x - 3), h: Math.min(BH, junto.y + 3) - Math.max(0, junto.y - 3), n: 0 }] : MAP.zonas.anj.map((z, n) => ({ ...z, n: n + 1 })).filter(z => zona ? z.n === zona : !MISION[pve.mision].llegan || MISION[pve.mision].llegan.includes(z.n)).sort(() => rng() - 0.5), r = opR(op);
  let mejor = null;
  for (const z of zonas) {
    for (const L of arriba ? [...LEVELS, null] : [null]) {
      if (!L && mejor) break;
      for (let k = 0; k < 90; k++) {
        const x = z.x + r + rng() * Math.max(0, z.w - 2 * r), y = z.y + r + rng() * Math.max(0, z.h - 2 * r), alto = L ? L.z : 0;
        if (junto && dist(x, y, junto.x, junto.y) - r > 3) continue;
        if (!(L ? onLayer(L.l, () => clearAt(x, y)) >= r - 0.02 : cabe(op, x, y)) || !libreDe(x, y, r, op)) continue;
        const cerca = Math.min(9, ...OPS.filter(o => o !== op && enMesa(o)).map(o => dist(o.x, o.y, x, y) - opR(o) - r)), aqui = { ...op, x, y, z: alto, order: 'conceal' };
        const visto = k % 3 === 0 && tuyos().some(o => SHOT_KINDS[judgeShot({ x: o.x, y: o.y, z: o.z || 0, team: 0, op: o }, aqui).kind].valid);
        const c = cercano(aqui), d = (cerca > 2 ? 0 : 60 - 10 * cerca) + (visto ? 12 : 0) + (c ? c.g : 0);
        if (!mejor || d < mejor.d) mejor = { x, y, z: alto, d, zona: z.n };
      }
    }
    if (mejor) break;
  }
  if (!mejor) { OPS.splice(OPS.indexOf(op), 1); return null; }
  colocar(op, mejor); op.z = mejor.z; op.order = 'conceal'; op.ready = apostado; op.ap = op.apl;
  return { op, zona: mejor.zona };
}
// El Enjambre de Devoradores sale pegado a `junto` (misión 4: usado y trabado con él)
export function llegaEnjambre(junto, suelto = false) {
  const op = addOp(1, 'Enjambre de Devoradores', 'td.devoradores');
  if (!op) return null;
  op.base = 40; op.name = KINDS['td.devoradores'].nombre;
  const r = opR(op);
  for (const g of suelto ? [2.2, 1.6, 1, 2.9, 0.4] : [0.1, 0.4, 0.8]) for (let k = 0; k < 36; k++) {
    const t = k * Math.PI / 18, R0 = suelto ? 0 : opR(junto) + r, x = junto.x + Math.cos(t) * (R0 + g), y = junto.y + Math.sin(t) * (R0 + g);
    if (!cabe(op, x, y) || !libreDe(x, y, r, op)) continue;
    colocar(op, { x, y });
    if (suelto) { Object.assign(op, { order: 'conceal', ready: true, ap: op.apl }); return op; }      // misión 2: junto al túnel que se acaba de sellar
    if (!enControl(op, junto)) continue;
    Object.assign(op, { order: 'engage', ready: false, ap: op.apl });
    return op;
  }
  OPS.splice(OPS.indexOf(op), 1);
  return null;
}

/* ---------- misión 4: buscar en los túneles ---------- */
export const tunelDe = op => OBJECTIVES.find(o => enRangoDe(op, o)) || null;
// Por qué no puede Buscar ahí, o null
export function motivoBuscar(op, pve) {
  const t = tunelDe(op);
  if (!t) return 'sinTunel';
  if (pve.buscados[t.id]) return 'buscado';
  return controlDe(t, OPS).controla === op.team ? null : 'sinControl';
}
export const guaridasTuyas = pve => OBJECTIVES.filter(o => pve.guaridas.includes(o.id) && controlDe(o, OPS).controla === 0).length;
// Se mira al acabar un punto de inflexión, después del tercero
export const cumpleGuaridas = (pve, tp) => tp > 3 && pve.guaridas.length >= 3 && guaridasTuyas(pve) >= 2;

/* ---------- misión 5: las zonas ---------- */
export const FICHAS_FIN = 3;
// Las zonas sin revisar a las que ha llegado alguno de los tuyos (a 2″ o menos)
export const zonasPorRevisar = pve => MAP.zonas.anj.map((z, i) => ({ z, n: i + 1 })).filter(({ z, n }) => !pve.revisadas.includes(n)
  && tuyos().some(o => distanciaAZona(o.x, o.y, z) - opR(o) <= 2 + 1e-9)).map(k => k.n);
export const enSuZona = (op, x, y) => { const z = MAP.zonas.anj[op.zona - 1], r = opR(op); return !z || (x - r >= z.x - 0.05 && x + r <= z.x + z.w + 0.05 && y - r >= z.y - 0.05 && y + r <= z.y + z.h + 0.05); };
export const encerrado = (op, pve) => !!op.zona && !!pve.revisadas && !pve.revisadas.includes(op.zona);

/* ---------- misión 7: el foso ---------- */
// ¿Alguno de los tuyos ha llegado a 2″ del foso?
export const fosoALaVista = () => tuyos().some(o => distanciaAZona(o.x, o.y, MAP.zonas.anj[FOSO - 1]) - opR(o) <= 2 + 1e-9);

/* ---------- misión 8: el bombardeo ---------- */
// ¿Está entero bajo un piso alto? Ahí no le llega
export const aCubiertoDeBombas = op => LEVELS.some(L => (op.z || 0) < L.z - 0.1 && onLayer(L.l, () => clearAt(op.x, op.y)) >= opR(op) - 0.02);
// Los agentes de la mesa a `r` pulgadas o menos en horizontal (da igual la altura)
export const bajoBombas = (x, y, r) => OPS.filter(o => enMesa(o) && dist(o.x, o.y, x, y) - opR(o) <= r + 1e-9 && !aCubiertoDeBombas(o));

/* ---------- misión 2: sellar los túneles ---------- */
export const sellados = pve => Object.keys(pve.volados || {}).length;
export const porSellar = pve => OBJECTIVES.filter(o => !(pve.volados || {})[o.id]);

/* ---------- misión 6: reagruparse ---------- */
const entera = (o, z) => { const r = opR(o); return o.x - r >= z.x - 1e-9 && o.x + r <= z.x + z.w + 1e-9 && o.y - r >= z.y - 1e-9 && o.y + r <= z.y + z.h + 1e-9; };
// Por cada cuarto: cuántos de los tuyos están enteros en él, la diferencia de LPA (sin contar a quien tenga un enemigo encima) y si está el Red Terror
export function cuartos() {
  const p = (MAP.zonas && MAP.zonas.tuya.partes) || [], vivos = OPS.filter(enMesa), libres = vivos.filter(o => !vivos.some(e => e.team !== o.team && enControl(e, o)));
  return p.map((z, i) => {
    const suma = s => libres.filter(o => o.team === s && entera(o, z)).reduce((n, o) => n + Math.max(0, o.apl), 0), t = terror();
    return { i, z, mios: tuyos().filter(o => entera(o, z)).length, ventaja: suma(0) - suma(1), terror: !!t && enMesa(t) && entera(t, z) };
  });
}
// El cuarto donde están todos los que siguen en pie, si es seguro
export const reagrupados = () => { const n = tuyos().length; return n ? cuartos().find(c => c.mios === n && c.ventaja >= VENTAJA && !c.terror) || null : null; };

/* ---------- misión 9: la última defensa ---------- */
// La primera vez, el Red Terror sale por una esquina de la mesa
export const esquinas = () => [[0, 0], [BW - 4, 0], [0, BH - 4], [BW - 4, BH - 4]].map(([x, y]) => ({ x, y, w: 4, h: 4 }));

/* ---------- la misión ---------- */
export const hacenFalta = pve => Math.ceil(pve.total / 3);
// null mientras quede alguien; al salir o caer el último: 'gana' o 'pierde'
export function resultado(pve) {
  if (pve.gana) return 'gana';
  const t = terror();
  if (pve.mision === 5 && pve.fichas >= FICHAS_FIN && t && t.bajoTierra) return 'gana';
  if (pve.mision === 7 && pve.restan <= 0) return 'gana';
  if (pve.mision === 8 && pve.golpes >= DANO_BOMBAS) return pve.impacto ? null : 'gana';
  if (pve.mision === 2 && OBJECTIVES.length && !porSellar(pve).length) return 'gana';
  if (OPS.some(o => o.team === 0 && (o.alive || o.deployed === false))) return null;
  if (pve.mision === 1) return pve.salvos.length >= hacenFalta(pve) ? 'gana' : 'pierde';
  if (pve.mision === 9) return pve.aguanto ? 'gana' : 'pierde';
  return pve.mision === 3 && pve.salvos.length >= hacenFalta(pve) && pve.salvos.some(id => pve.escaneos.includes(id)) ? 'gana' : 'pierde';
}
export const juntoASalida = op => !!MAP.bordeSalida && op.x + opR(op) >= MAP.bordeSalida - 0.3;
// Escanear: 1D6 + la distancia al Red Terror; con 9 o menos, sale bien. Devuelve el resultado máximo del dado que sirve (0: imposible)
export const maximoEscaneo = op => { const t = terror(); return !t || t.bajoTierra ? 0 : Math.max(0, Math.min(6, Math.floor(9 - Math.max(0, opGap(op, t)) + 1e-9))); };
export function motivoEscaneo(op, pve) {
  const t = terror();
  if (pve.escaneos.includes(op.id)) return 'pveYaEscaneo';
  if (!t || t.bajoTierra) return 'pveSinTerror';
  if (!SHOT_KINDS[judgeShot({ x: op.x, y: op.y, z: op.z || 0, team: op.team, op }, t).kind].valid) return 'pveTerrorOculto';
  return maximoEscaneo(op) < 1 ? 'pveLejos' : null;
}

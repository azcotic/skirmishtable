/**
 * IA "fácil" (docs/IA.md §3): elige qué agente activar y qué hace, puntuando unos pocos planes
 * legales. Sin DOM: lee la partida (OPS, OBJECTIVES) y devuelve un plan; quien lo ejecuta es
 * la interfaz. Cada plan guarda sus razones para explicar la decisión en el registro.
 *
 * Planes por agente: disparar desde donde está · moverse y disparar · cargar y combatir ·
 * combatir si ya está trabado · ir a un objetivo · ponerse a cubierto.
 * Puntuación: daño esperado, probabilidad de incapacitar (y rematar a un lesionado), objetivos
 * (cambio en cuántos controla cada bando, con src/engine/objetivos.js; ver docs/IA.md §3),
 * menos el riesgo de terminar donde le pueden cargar o disparar sin cobertura, más un poco de azar.
 */
import { BH, BW, OBJECTIVES, OPS } from '../engine/world.js';
import { CTRL, WPN } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { controlDeTodos, enObjetivo, enRangoDe, objetivoControladoPor, objetivosControlados } from '../engine/objetivos.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { NAVVER, clampPath, nearestFree, planRoute, useBase } from '../engine/movement.js';
import { NAV_R } from '../engine/grid.js';
import { foesNear } from '../engine/engage.js';
import { threatMapPasos, threatsAt } from '../engine/threat.js';
import { effMove, isInjured } from '../engine/dice.js';
import { combate, disparo } from '../game/probabilidades.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import { aBordeNeutral, aZona, enTerritorio } from '../game/misiones.js';

export const PESOS = {
  dano: 1,            // por punto de daño esperado
  incapacitar: 12,    // por probabilidad de incapacitar (0–1)
  rematar: 4,         // extra si el blanco ya está lesionado
  recibido: 0.7,      // en combate, por punto de daño que recibiría
  riesgo: 2,          // por enemigo que podría cargarle donde termina
  expuesto: 0.8,      // por enemigo que podría dispararle sin cobertura donde termina
  // cada objetivo controlado al terminar un PI vale 1 PV (src/ui/ops.js): pesan casi como incapacitar a un enemigo
  objetivo: 7,        // por cada objetivo más que controlaría su bando si hace la jugada (libre o disputado)
  perder: 8,          // por cada objetivo que dejaría de controlar (no abandonar el que sostiene solo)
  disputar: 4,        // por cada objetivo que el enemigo dejaría de controlar por su jugada (queda disputado o mío)
  presencia: 2,       // por entrar en la zona de un objetivo que su bando aún no controla
  acercar: 0.9,       // por pulgada que se acerca a su objetivo meta (el más cercano que su bando no controla)
  romper: 4,          // por objetivo que cambia de manos si incapacita a un enemigo que lo sostiene (x prob. de incapacitar)
  sostener: 4,        // por quedarse oculto dentro de un objetivo que ya controla
  cubierto: 1.5,      // terminar oculto a cubierto cuando no hay nada mejor
  azar: 0.6,          // ruido para no ser idéntica cada partida
  // misión (ctx.mis, src/ui/misionjuego.js contextoIA; docs/IA.md «Misiones»)
  accionMision: 6,    // terminar controlando un objetivo donde puede hacer una acción de misión, con PA para hacerla
  recoger: 4,         // terminar junto a un marcador que puede recoger, con PA para hacerlo
  rastrear: 3,        // Rastrear: oculto, sin peligro de disparo, a 6″ o menos de un enemigo (fuera de su zona de control)
  cargaRiesgo: 0.5,   // quien lleva un marcador teme el riesgo un 50 % más
  desbandada: 3,      // Desbandada: por baja hecha a 6″ o menos de la zona de despliegue rival (x2 si tenía 12+ heridas)
  dominar: 2,         // Dominación: por baja (la ficha la da quien incapacita)
  robar: 2,           // Robar inteligencia: por baja (deja un marcador de Inteligencia)
  barrer: 2,          // Barrer y despejar: por baja de un enemigo que disputa un objetivo
};

// sin las armas que se disparan a sí mismo (Explosiva* del Garrapato Bomba): la IA no las usa a propósito
const ARMAS_DIST = op => op.weapons.filter(k => WPN[k] && WPN[k].type === "R" && !(WPN[k].rules || []).includes("Explosive*"));
const ARMAS_CC = op => op.weapons.filter(k => WPN[k] && WPN[k].type === "M");
const alcance = w => { const r = (w.rules || []).find(x => x.startsWith("Range ")); return r ? parseFloat(r.slice(6)) : Infinity; };

/* ---------- la misión (docs/IA.md «Misiones») ----------
 * `mis` lo arma la interfaz (contextoIA en src/ui/misionjuego.js) solo con lo que el bando de la IA puede saber: la crítica,
 * su táctica y lo que está a la vista, nunca los secretos del rival. Todo es barato: unas pocas distancias por destino. */
// Lo que vale incapacitar a `e` desde (x, y) para su táctica (se multiplica por la probabilidad de incapacitarlo)
export function bonoBaja(op, x, y, e, mis) {
  const b = mis && mis.bajas;
  if (!b) return 0;
  let v = 0;
  if (b.desbandada && aZona(mis.geo, e.team, x, y, opR(op)) <= 6 + 1e-9) v += PESOS.desbandada * ((e.maxW || 0) >= 12 ? 2 : 1);
  if (b.dominar) v += PESOS.dominar;
  if (b.robar) v += PESOS.robar;
  if (b.barrer && enObjetivo(e)) v += PESOS.barrer;
  return v;
}
// La meta de misión de `op` (adónde acercarse): la que más pesa por cercanía. -> { x, y, peso, motivo, tac } | null
function metaMision(op, mis) {
  if (!mis) return null;
  let mejor = null, vm = 0;
  for (const k of mis.metas) {
    if (k.op && k.op !== op.id) continue;
    const v = k.peso / (1 + dist(op.x, op.y, k.x, k.y) / 8);
    if (v > vm) { vm = v; mejor = k; }
  }
  return mejor && { ...mejor, valor: vm };
}
// La meta de `op`: la de la misión si pesa más que ir al objetivo más cercano sin controlar (peso 1)
function metaDe(op, mis) {
  const o = objetivoMeta(op), mm = metaMision(op, mis);
  const vo = o ? 1 / (1 + dist(op.x, op.y, o.x, o.y) / 8) : 0;
  return mm && mm.valor > vo ? mm : o;
}
// Lo que vale para la misión terminar en (x, y) con `pa` PA libres y la orden `orden`. vo: valorObjetivos ahí; rg: riesgo.
// -> { puntos, motivo: 'accion' | 'recoger' | 'territorio' | 'rastrear' | null, tac }
export function valorMision(op, x, y, vo, rg, pa, orden, mis) {
  const r = { puntos: 0, motivo: null, tac: false };
  if (!mis) return r;
  const pon = (p, motivo, tac) => { r.puntos += p; if (!r.motivo) { r.motivo = motivo; r.tac = tac; } };
  if (pa >= 1 && mis.tp >= 2) {
    const de = vo.obj && vo.sostiene ? mis.accionables[vo.obj.id] : null;
    if (de) pon(PESOS.accionMision, 'accion', de === 'tac');
    else if (!mis.lleva.includes(op.id) && mis.recoger.some(k => dist(x, y, k.x, k.y) - opR(op) - 0.4 <= CTRL + 1e-9)) pon(PESOS.recoger, 'recoger', false);
  }
  const t = mis.territorio;
  if (t && (!t.op || t.op === op.id) && enTerritorio(mis.geo, 1 - op.team, x, y, opR(op)) && (!t.borde || (pa >= 1 && aBordeNeutral(mis.geo, x, y) > 5.4)))
    pon(t.peso, 'territorio', true);
  if (mis.rastrear && orden === "conceal" && rg && rg.expuesto === 0) {
    const yo = { ...op, x, y };
    if (OPS.some(e => e.alive && e.team !== op.team && e.deployed !== false && opGap(yo, e) <= 6 + 1e-9 && opGap(yo, e) > CTRL)) pon(PESOS.rastrear, 'rastrear', true);
  }
  if (rg && mis.lleva.includes(op.id)) r.puntos -= rg.puntos * PESOS.cargaRiesgo;
  return r;
}

// El mejor disparo de `op` desde (x, y): {blanco, arma, r, puntos} o null
export function mejorDisparo(op, x, y, mis = null) {
  let mejor = null;
  const eye = { x, y, z: op.z || 0, team: op.team, op: { ...op, x, y, order: "engage" } };
  if (foesNear(x, y, op.team, op.id, opR(op)).length) return null;          // trabado: no dispara
  for (const e of OPS) {
    if (!e.alive || e.team === op.team) continue;
    const sh = judgeShot(eye, e);
    if (!SHOT_KINDS[sh.kind].valid) continue;
    for (const k of ARMAS_DIST(op)) {
      const w = WPN[k];
      if (sh.sight && sh.sight.gap > alcance(w)) continue;
      const r = disparo(w, { save: e.save, heridas: e.wounds },
        { cubierto: !!sh.save, alto: !!sh.vantage, ofuscado: sh.kind === "obscured" && !w.sinOfuscar, certera: sh.accurate || 0, lesionado: isInjured(op) });
      const romper = valorRomper(op, e, x, y);
      const puntos = PESOS.dano * r.esperado + PESOS.incapacitar * r.incapacitar + (isInjured(e) ? PESOS.rematar * r.incapacitar : 0)
        + PESOS.romper * romper * r.incapacitar + bonoBaja(op, x, y, e, mis) * r.incapacitar;
      if (!mejor || puntos > mejor.puntos) mejor = { blanco: e, arma: k, r, puntos, romper };
    }
  }
  return mejor;
}

// Posiciones a las que `op` llega con un movimiento (rutas reales, con escalada si se puede). Generador: cada `yield` es un
// punto en el que la interfaz puede respirar (decidirActivacionPoco)
function* destinos(op, tipo, cache) {
  const allow = tipo === "charge" ? effMove(op) + 2 : tipo === "dash" ? 3 : effMove(op);
  const hi = tipo === "dash" ? -1 : allow;   // correr no trepa
  const R = opR(op);
  useBase(R);
  const out = [], metas = [];
  for (let k = 0; k < 16; k++) for (const f of [0.5, 1]) {
    const a = 2 * Math.PI * k / 16;
    metas.push([op.x + Math.cos(a) * allow * f, op.y + Math.sin(a) * allow * f]);
  }
  // derecho hacia cada objetivo (hasta donde llega) y, si lo alcanza, a su centro: sin esto la IA no "ve" los objetivos
  for (const o of OBJECTIVES) {
    const d = dist(op.x, op.y, o.x, o.y);
    if (d < 1e-6) continue;
    const ux = (o.x - op.x) / d, uy = (o.y - op.y) / d, paso = Math.min(allow, d);
    metas.push([op.x + ux * paso, op.y + uy * paso], [op.x + ux * paso * .7, op.y + uy * paso * .7]);
    if (d <= allow) metas.push([o.x, o.y]);
  }
  for (const [mx, my] of metas) {
    yield;
    const gx = Math.min(BW - R, Math.max(R, mx)), gy = Math.min(BH - R, Math.max(R, my));
    const p = nearestFree(gx, gy, op.id, 0);
    if (!p) continue;
    const clave = p[0].toFixed(1) + "," + p[1].toFixed(1);
    if (cache.has(clave)) continue;
    cache.add(clave);
    const raw = planRoute(op, p[0], p[1], 0, hi, allow, tipo === "charge", 0);
    if (!raw) continue;
    const c = clampPath(raw, allow);
    if (c.clamped || raw.partial) continue;
    if (tipo !== "charge" && foesNear(p[0], p[1], op.team, op.id, R).length) continue;
    out.push({ x: p[0], y: p[1] });
  }
  return out;
}

// Riesgo de terminar en (x, y): enemigos sin activar que podrían cargarle o dispararle sin cobertura
function riesgo(mapa, x, y) {
  if (!mapa) return { puntos: 0, carga: 0, expuesto: 0 };
  const t = threatsAt(mapa, x, y);
  return { puntos: PESOS.riesgo * t.charge.length + PESOS.expuesto * t.close.length, carga: t.charge.length, expuesto: t.close.length };
}

// Valor de objetivos de poner a `op` en (x, y): cuántos objetivos más/menos controlaría cada bando
// (src/engine/objetivos.js, parámetro `mover`). Devuelve { puntos, ganan, pierden, disputa, obj, sostiene }.
export function valorObjetivos(op, x, y) {
  const cero = { puntos: 0, ganan: 0, pierden: 0, disputa: 0, obj: null, sostiene: false };
  if (!OBJECTIVES.length) return cero;
  const mover = { id: op.id, x, y }, otro = 1 - op.team;
  const mios = objetivosControlados(op.team), suyos = objetivosControlados(otro);
  const des = controlDeTodos(OPS, OBJECTIVES, mover);
  const mios2 = des.filter(c => c.controla === op.team).length, suyos2 = des.filter(c => c.controla === otro).length;
  const ganan = Math.max(0, mios2 - mios), pierden = Math.max(0, mios - mios2), disputa = Math.max(0, suyos - suyos2);
  const aqui = enObjetivo({ ...op, x, y });
  const c = aqui ? des.find(d => d.obj === aqui) : null;
  const sostiene = !!c && c.controla === op.team;
  const presencia = c && !sostiene ? 1 : 0;
  return { ganan, pierden, disputa, obj: aqui, sostiene,
    puntos: PESOS.objetivo * ganan - PESOS.perder * pierden + PESOS.disputar * disputa + PESOS.presencia * presencia };
}
// El objetivo al que conviene que vaya `op`: el más cercano que su bando no controla y que ningún amigo está ya
// disputando (o que controla el enemigo). Con él la IA avanza hacia objetivos lejanos, no solo hacia los que alcanza.
export function objetivoMeta(op) {
  if (!OBJECTIVES.length) return null;
  let mejor = null, dmin = Infinity;
  for (const c of controlDeTodos()) {
    if (c.controla === op.team) continue;
    const amigo = OPS.some(o => o.alive && o.id !== op.id && o.team === op.team && o.deployed !== false && enRangoDe(o, c.obj));
    if (amigo && c.controla === null) continue;   // ya hay un amigo disputándolo
    const d = dist(op.x, op.y, c.obj.x, c.obj.y);
    if (d < dmin) { dmin = d; mejor = c.obj; }
  }
  return mejor;
}
// Puntos por acercarse a la meta terminando en (x, y)
const valorAcercar = (op, meta, x, y) => meta ? Math.max(0, dist(op.x, op.y, meta.x, meta.y) - dist(x, y, meta.x, meta.y)) * PESOS.acercar : 0;
// Desde (x, y), adónde llega corriendo (3″, sin trepar) hacia la meta: { x, y } o null
function correrHacia(op, meta, x, y) {
  const d = dist(x, y, meta.x, meta.y);
  if (d < 0.5) return null;
  const paso = Math.min(3, d), R = opR(op);
  const p = nearestFree(Math.min(BW - R, Math.max(R, x + (meta.x - x) / d * paso)), Math.min(BH - R, Math.max(R, y + (meta.y - y) / d * paso)), op.id, 0);
  if (!p) return null;
  const desde = { ...op, x, y };
  useBase(R);
  const raw = planRoute(desde, p[0], p[1], 0, -1, 3, false, 0);
  if (!raw || raw.partial || clampPath(raw, 3).clamped) return null;
  if (foesNear(p[0], p[1], op.team, op.id, R).length) return null;
  return { x: p[0], y: p[1] };
}
// Cuántos objetivos cambian de manos a favor de `op` si el enemigo `e` sale del juego (0 si no sostiene ninguno)
export function valorRomper(op, e, x = op.x, y = op.y) {
  if (!OBJECTIVES.length || !enObjetivo(e)) return 0;
  const mover = { id: op.id, x, y }, cuenta = (l, t) => l.filter(c => c.controla === t).length;
  const antes = controlDeTodos(OPS, OBJECTIVES, mover), despues = controlDeTodos(OPS.filter(o => o.id !== e.id), OBJECTIVES, mover);
  const neto = cuenta(despues, op.team) - cuenta(antes, op.team) + cuenta(antes, e.team) - cuenta(despues, e.team);
  return Math.max(0, neto);
}

// Los planes de un agente, cada uno con sus puntos y razones
// ctx.corredor: este agente tiene el papel de ir a ganar objetivos (decidirActivacion): acercarse vale el triple, teme la
// mitad el riesgo de avanzar, y disparar quieto o esconderse lejos de los objetivos le vale poco.
// ctx.mis: la misión que ve su bando (valorMision, bonoBaja, metaDe); sin ella, solo objetivos y bajas.
export const planesDe = (op, rng = Math.random, ctx = {}) => deCorrido(planesPasos(op, rng, ctx));
function* planesPasos(op, rng, ctx) {
  const planes = [];
  if (!op.alive || !op.ready) return planes;
  const corre = !!ctx.corredor, kA = corre ? 3 : 1, kR = corre ? 0.5 : 1, mis = ctx.mis || null;
  const pa = op.ap ?? op.apl;   // PA que le quedan (al activarse, su LPA)
  let mapa = null;
  try { mapa = yield* threatMapPasos(op); } catch (e) { /* sin mapa de amenazas: no cuenta el riesgo */ }
  const comoTrabado = { ...op, order: "engage" };
  const ruido = () => PESOS.azar * (rng() - 0.5);

  // 1. trabado: combatir (o retroceder si pierde)
  const cerca = enZonaDeControl(op, OPS);
  if (cerca.length && ARMAS_CC(op).length) {
    for (const e of cerca) {
      const wB = ARMAS_CC(e)[0];
      const r = combate(WPN[ARMAS_CC(op)[0]], wB ? WPN[wB] : null, { heridas: op.wounds }, { heridas: e.wounds },
        { atacanteLesionado: isInjured(op), blancoLesionado: isInjured(e) });
      const puntos = PESOS.dano * r.alBlanco.esperado + PESOS.incapacitar * r.alBlanco.incapacitar
        - PESOS.recibido * r.alAtacante.esperado - PESOS.incapacitar * 0.5 * r.alAtacante.incapacitar
        + (PESOS.romper * valorRomper(op, e) + bonoBaja(op, op.x, op.y, e, mis)) * r.alBlanco.incapacitar + ruido();
      planes.push({ op, tipo: "combatir", orden: "engage", pasos: [{ accion: "fight", blanco: e }], puntos,
        razon: { blanco: e, romper: valorRomper(op, e), esperado: r.alBlanco.esperado, incapacitar: r.alBlanco.incapacitar, recibido: r.alAtacante.esperado } });
    }
  }

  // 2. disparar desde donde está
  if (!cerca.length && puede(comoTrabado, "shoot", OPS).ok) {
    const d = mejorDisparo(op, op.x, op.y, mis);
    if (d) planes.push({ op, tipo: "disparar", orden: "engage", pasos: [{ accion: "shoot", blanco: d.blanco, arma: d.arma }],
      puntos: d.puntos * (corre ? 0.4 : 1) - riesgo(mapa, op.x, op.y).puntos * 0.5 + ruido(), razon: { blanco: d.blanco, arma: d.arma, romper: d.romper, ...d.r } });
  }

  // 3. moverse (y disparar si puede), ir a un objetivo o ponerse a cubierto
  if (!cerca.length && op.apl >= 1) {
    const vistos = new Set(), meta = metaDe(op, mis);
    let avance = null;   // el mejor "reposicionarse y correr hacia la meta" (uno por agente: correr cuesta pensarlo)
    for (const p of yield* destinos(op, "reposition", vistos)) {
      yield;
      const rg0 = riesgo(mapa, p.x, p.y), rg = { ...rg0, puntos: rg0.puntos * kR }, vo = valorObjetivos(op, p.x, p.y), obj = vo.obj, ac = valorAcercar(op, meta, p.x, p.y) * kA;
      if (meta && !obj && op.apl >= 2 && (!avance || ac > avance.ac)) avance = { p, ac };
      const d = op.apl >= 2 ? mejorDisparo(op, p.x, p.y, mis) : null;
      if (d) {
        const vm = valorMision(op, p.x, p.y, vo, rg, pa - 2, "engage", mis);
        planes.push({ op, tipo: "moverYDisparar", orden: "engage",
          pasos: [{ accion: "reposition", x: p.x, y: p.y }, { accion: "shoot", blanco: d.blanco, arma: d.arma }],
          puntos: d.puntos - rg.puntos + vo.puntos + vm.puntos + ac * (corre ? 0.8 : 0.5) + ruido(), razon: { blanco: d.blanco, arma: d.arma, romper: d.romper, ...d.r, riesgo: rg, objetivo: obj, obj: vo, mision: vm } });
      }
      const vm = valorMision(op, p.x, p.y, vo, rg, pa - 1, "conceal", mis);
      if (obj) planes.push({ op, tipo: "objetivo", orden: "conceal", pasos: [{ accion: "reposition", x: p.x, y: p.y }],
        puntos: vo.puntos * (corre ? 1.5 : 1) + (vo.sostiene ? PESOS.sostener : 0) + vm.puntos - rg.puntos + ruido(), razon: { objetivo: obj, riesgo: rg, obj: vo, mision: vm } });
      planes.push({ op, tipo: "cubrirse", orden: "conceal", pasos: [{ accion: "reposition", x: p.x, y: p.y }],
        puntos: PESOS.cubierto + vo.puntos + vm.puntos + ac - rg.puntos + ruido(), razon: { riesgo: rg, obj: vo, meta: ac > 0 ? meta : null, mision: vm } });
    }
    // avanzar: reposicionarse y correr hacia un objetivo lejano (2 PA)
    if (avance) {
      yield;
      const q = correrHacia(op, meta, avance.p.x, avance.p.y);
      if (q) {
        const rg0 = riesgo(mapa, q.x, q.y), rg = { ...rg0, puntos: rg0.puntos * kR }, vo = valorObjetivos(op, q.x, q.y);
        const vm = valorMision(op, q.x, q.y, vo, rg, pa - 2, "conceal", mis);
        planes.push({ op, tipo: "avanzar", orden: "conceal", pasos: [{ accion: "reposition", x: avance.p.x, y: avance.p.y }, { accion: "dash", x: q.x, y: q.y }],
          puntos: PESOS.cubierto * 0.5 + valorAcercar(op, meta, q.x, q.y) * kA + vo.puntos * (corre ? 1.5 : 1) + (vo.sostiene ? PESOS.sostener : 0) + vm.puntos - rg.puntos + ruido(),
          razon: { riesgo: rg, obj: vo, meta, mision: vm } });
      }
    }
  }

  // 4. cargar y combatir
  if (!cerca.length && puede(comoTrabado, "charge", OPS).ok && ARMAS_CC(op).length) {
    const allow = effMove(op) + 2, R = opR(op);
    useBase(R);
    for (const e of OPS) {
      if (!e.alive || e.team === op.team || dist(op.x, op.y, e.x, e.y) > allow + R + opR(e) + CTRL) continue;
      yield;
      const a = Math.atan2(op.y - e.y, op.x - e.x), g = R + opR(e) + 0.4;
      const p = nearestFree(e.x + Math.cos(a) * g, e.y + Math.sin(a) * g, op.id, 0, 0.6);
      if (!p || opGap({ ...op, x: p[0], y: p[1] }, e) > CTRL) continue;
      const raw = planRoute(op, p[0], p[1], 0, allow, allow, true, 0);
      if (!raw || raw.partial || clampPath(raw, allow).clamped) continue;
      const wB = ARMAS_CC(e)[0];
      const r = combate(WPN[ARMAS_CC(op)[0]], wB ? WPN[wB] : null, { heridas: op.wounds }, { heridas: e.wounds },
        { atacanteLesionado: isInjured(op), blancoLesionado: isInjured(e) });
      const vo = valorObjetivos(op, p[0], p[1]), romper = valorRomper(op, e, p[0], p[1]);
      planes.push({ op, tipo: "cargar", orden: "engage", pasos: [{ accion: "charge", x: p[0], y: p[1], blanco: e }, { accion: "fight", blanco: e }],
        puntos: PESOS.dano * r.alBlanco.esperado + PESOS.incapacitar * r.alBlanco.incapacitar - PESOS.recibido * r.alAtacante.esperado
          + vo.puntos + (PESOS.romper * romper + bonoBaja(op, p[0], p[1], e, mis)) * r.alBlanco.incapacitar + ruido(),
        razon: { blanco: e, romper, obj: vo, esperado: r.alBlanco.esperado, incapacitar: r.alBlanco.incapacitar, recibido: r.alAtacante.esperado } });
    }
  }

  // 5. no hacer nada útil: quedarse oculto donde está
  // (si ya sostiene un objetivo, quedarse oculto dentro de él vale más)
  // (y si desde donde está puede hacer una acción de misión, quedarse a hacerla)
  const sostiene = !!objetivoControladoPor(op), rgAqui = riesgo(mapa, op.x, op.y);
  const vmAqui = cerca.length ? { puntos: 0, motivo: null } : valorMision(op, op.x, op.y, mis ? valorObjetivos(op, op.x, op.y) : {}, rgAqui, pa, "conceal", mis);
  planes.push({ op, tipo: "esperar", orden: "conceal", pasos: [],
    puntos: PESOS.cubierto * 0.5 + (sostiene ? PESOS.sostener : 0) - (corre && !sostiene && !vmAqui.motivo ? 3 : 0) + vmAqui.puntos - rgAqui.puntos + ruido(), razon: { sostiene, mision: vmAqui } });
  return planes;
}

// La activación que elige la IA para el bando `team`: el mejor plan de sus agentes apostados.
// Reparto de papeles: si quedan objetivos que su bando no controla, los agentes más cercanos a ellos (hasta la mitad
// del equipo, uno más que objetivos por ganar) son "corredores" y salen a ganarlos; el resto cubre y dispara.
export function corredoresDe(team) {
  const porGanar = OBJECTIVES.length ? controlDeTodos().filter(c => c.controla !== team).map(c => c.obj) : [];
  if (!porGanar.length) return new Set();
  const vivos = OPS.filter(o => o.alive && o.team === team && o.deployed !== false);
  const libres = vivos.filter(o => !objetivoControladoPor(o));   // los que ya sostienen uno, que lo sigan sosteniendo
  const cerca = o => Math.min(...porGanar.map(ob => dist(o.x, o.y, ob.x, ob.y)));
  const n = Math.min(porGanar.length + 1, Math.ceil(vivos.length / 2));
  return new Set(libres.sort((a, b) => cerca(a) - cerca(b)).slice(0, n).map(o => o.id));
}
// `mis`: la misión que ve su bando (contextoIA, src/ui/misionjuego.js), o null
export const decidirActivacion = (team, rng = Math.random, excluir = [], mis = null) => deCorrido(decidirPasos(team, rng, excluir, mis));
function* decidirPasos(team, rng, excluir, mis) {
  let mejor = null;
  const corredores = corredoresDe(team);
  for (const op of OPS.filter(o => o.alive && o.team === team && o.ready && !excluir.includes(o.id)))
    for (const p of yield* planesPasos(op, rng, { corredor: corredores.has(op.id), mis })) if (!mejor || p.puntos > mejor.puntos) mejor = p;
  return mejor;
}

/* ---------- pensar de corrido o por trozos ----------
 * El cálculo es un generador: de corrido (pruebas, sugerir) o cediendo el hilo cada pocos ms para no congelar la pantalla. Los
 * dos caminos hacen lo mismo en el mismo orden (también los números al azar), así que deciden lo mismo. */
function deCorrido(g) { let r; do r = g.next(); while (!r.done); return r.value; }
// un respiro para la página: un mensaje vuelve antes que setTimeout (que espera 4 ms o más) y deja pintar y atender toques
const respiro = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
// Lo que mira la IA para decidir: si cambia mientras piensa (deshacer, otro mapa…), lo pensado ya no vale
const firmaMesa = () => NAVVER + "|" + JSON.stringify(OPS) + "|" + JSON.stringify(OBJECTIVES);
// Como decidirActivacion, pero en trozos de unos `ms` milisegundos. Una promesa con el mismo plan.
export async function decidirActivacionPoco(team, rng = Math.random, excluir = [], mis = null, ms = 12) {
  for (let intento = 0; intento < 3; intento++) {
    const firma = firmaMesa(), g = decidirPasos(team, rng, excluir, mis);
    let t = performance.now();
    for (;;) {
      const r = g.next();
      if (r.done) return r.value;
      if (performance.now() - t < ms) continue;
      const base = NAV_R;         // quien dibuje entre medias puede cambiar la peana con la que se calculan las rutas
      await respiro();
      if (firmaMesa() !== firma) break;
      useBase(base);
      t = performance.now();
    }
  }
  return decidirActivacion(team, rng, excluir, mis);   // la mesa no se está quieta: de una vez
}

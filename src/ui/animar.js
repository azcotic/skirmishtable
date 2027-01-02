/**
 * Sensación de juego: lo que se mueve sobre la mesa (docs/GUIA-JUEGO.md §2). Solo pinta: el estado de la partida ya cambió
 * cuando algo se anima aquí, así que nada de esto lo retrasa ni viaja en línea.
 *
 * - Mover: una copia de la ficha recorre la ruta y la de verdad espera, transparente, en su destino.
 * - Disparar y combatir: trazado o tajo, impacto, número de daño y la ficha que cae. Van en una cola que espera a que se
 *   cierre la escena de combate (combate.js).
 * - Los PV ganados vuelan al marcador.
 *
 * Quién sufrió daño, cayó o ganó PV se nota comparando cada pintado con el anterior (comparar), sin tocar las reglas: cubre
 * también los blancos secundarios, el veneno o los ajustes a mano. Deshacer o abrir otra partida cambia los objetos de los
 * agentes, y entonces no se anima nada.
 *
 * Rendimiento: todo son elementos sueltos en una capa encima del mapa (.fx2d, vista2d.js), animados con transform y opacity por
 * la tarjeta gráfica (Web Animations). El SVG del mapa no se redibuja, en 2D no hay ningún requestAnimationFrame y al acabar
 * no queda nada en la capa.
 */
import { state } from '../state.js';
import { BH, BW, OBJECTIVES, OPS } from '../engine/world.js';
import { opR, px } from '../engine/geometry.js';
import { controlDe } from '../engine/objetivos.js';
import { net, online } from '../net/sync.js';
import { boardToScreen, mover3D, view3D } from '../view3d/table3d.js';
import { pintadoHooks } from './board.js';
import { control, esDeLaIA } from './control.js';
import { NS } from './dom.js';
import { fxDeArma, sonidoDeArma } from './fx-armas.js';
import { options } from './options.js';
import { tray } from './panels.js';
import { saltandoIA as saltando } from './ritmo.js';
import { sonar } from './sonido.js';
import { vibrar } from './tacto.js';
import { aVistaMesa, capaFx, hoja, seguir, transformRaiz } from './vista2d.js';

const dormir = ms => new Promise(r => setTimeout(r, ms));
const reducidas = () => options.animaciones !== "si";
// el turno de la computadora con «Saltar» no anima nada; con «Rápida», más corto
const prisa = () => (control.jugando && options.velocidadIA !== "x1" ? 0.6 : 1);

/* ---------- dónde se pinta: sobre el mapa 2D o, con la mesa 3D, sobre la pantalla ---------- */
let pantalla = null;
function capaPantalla() {
  if (!pantalla) { pantalla = document.createElement("div"); pantalla.className = "fxpantalla"; document.body.appendChild(pantalla); }
  return pantalla;
}
const en3D = p => boardToScreen(p.x, p.y, (p.z || 0) + 1) || { x: innerWidth / 2, y: innerHeight / 2 };
const capa = () => (view3D ? capaPantalla() : capaFx);
const lugar = p => (view3D ? en3D(p) : aVistaMesa(p.x, p.y));
// un píxel de pantalla en unidades de la capa (la del mapa está escalada con el zoom)
const uni = () => (view3D ? 1 : parseFloat(capaFx.style.getPropertyValue("--inv")) || 1);

// Un elemento que vive lo que dura su animación. La limpieza va por reloj: con la pestaña oculta las animaciones no avisan.
function efecto(clase, { x, y }, cuadros, opt, texto = "") {
  const e = document.createElement("div");
  e.className = clase; e.textContent = texto;
  e.style.left = x + "px"; e.style.top = y + "px";
  capa().appendChild(e);
  e.animate(cuadros, { fill: "both", ...opt });
  setTimeout(() => e.remove(), (opt.delay || 0) + opt.duration + 30);
  return e;
}

/* ---------- copias de fichas ---------- */
let copias = 0;
function copiaDe(g, op, conAros) {
  const c = g.cloneNode(true), n = ++copias;
  c.removeAttribute("data-oid"); c.style.opacity = "";
  if (!conAros) for (const e of c.querySelectorAll("[data-ring],[data-sel]")) e.remove();
  for (const e of c.querySelectorAll("[data-heridas]")) e.removeAttribute("data-heridas");
  // el recorte del retrato se busca por id: el de la copia es suyo
  for (const e of c.querySelectorAll("[id]")) {
    const viejo = e.id; e.id = `${viejo}-fx${n}`;
    for (const u of c.querySelectorAll("[clip-path]")) if (u.getAttribute("clip-path") === `url(#${viejo})`) u.setAttribute("clip-path", `url(#${e.id})`);
  }
  const p = aVistaMesa(op.x, op.y), r = px(opR(op)) + 16, s = document.createElementNS(NS, "svg"), raiz = document.createElementNS(NS, "g");
  s.setAttribute("viewBox", `${p.x - r} ${p.y - r} ${2 * r} ${2 * r}`); s.setAttribute("class", "fx-ficha");
  Object.assign(s.style, { left: p.x - r + "px", top: p.y - r + "px", width: 2 * r + "px", height: 2 * r + "px" });
  raiz.setAttribute("transform", transformRaiz());
  raiz.appendChild(c); s.appendChild(raiz);
  return s;
}

/* ---------- mover ---------- */
const andando = new Map();   // id del agente -> { x, y, pts, tramos, ms, nodo?, reloj }
function dejarDeAndar(id) {
  const m = andando.get(id);
  if (!m) return;
  andando.delete(id); clearTimeout(m.reloj);
  if (m.nodo) m.nodo.remove();
  const g = document.querySelector(`#board g[data-oid="${id}"]`);
  if (g) g.style.opacity = "";
  avisar();
}
// Justo antes de poner al agente en su destino (input.js): su ficha recorrerá la ruta en el siguiente pintado. ruta: [[x, y], ...]
export function animarMovimiento(op, ruta) {
  dejarDeAndar(op.id);
  if (saltando()) return;
  if (reducidas()) { sonar("paso"); return; }
  const pts = [[op.x, op.y], ...ruta.map(p => [p[0], p[1]])].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.01);
  const [x, y] = pts[pts.length - 1], tramos = [0];
  for (let i = 1; i < pts.length; i++) tramos.push(tramos[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const largo = tramos[tramos.length - 1];
  if (largo < 0.1) return;
  const ms = Math.min(600, Math.max(250, 190 + largo * 48)) * prisa();
  for (let t = 0; t < ms - 60; t += 140) sonar("paso", { demora: t / 1000, vol: 0.8 });
  andando.set(op.id, { x, y, pts, tramos, ms, reloj: setTimeout(() => dejarDeAndar(op.id), ms + 40) });
  if (view3D) mover3D(op.id, pts, tramos, ms);
}
// «Saltar»: las que van de camino llegan ya
export const terminarMovimientos = () => { for (const id of [...andando.keys()]) dejarDeAndar(id); };
function alPintarFicha(op, g) {
  const m = andando.get(op.id);
  if (!m || view3D) return;
  if (Math.abs(op.x - m.x) > 0.02 || Math.abs(op.y - m.y) > 0.02) { dejarDeAndar(op.id); return; }   // deshizo, o ya está en otro sitio
  const s = copiaDe(g, op, true);
  g.style.opacity = 0;                       // sigue ahí para los toques
  if (m.nodo) { m.nodo.replaceChildren(...s.childNodes); return; }   // un redibujado a mitad: sigue la misma animación
  m.nodo = s; capaFx.appendChild(s);
  const fin = aVistaMesa(m.x, m.y), largo = m.tramos[m.tramos.length - 1];
  s.animate(m.pts.map(([x, y], i) => {
    const p = aVistaMesa(x, y);
    return { offset: m.tramos[i] / largo, transform: `translate(${(p.x - fin.x).toFixed(1)}px,${(p.y - fin.y).toFixed(1)}px)` };
  }), { duration: m.ms, easing: "cubic-bezier(.45,.05,.3,1)", fill: "both" });
}

/* ---------- qué cambió desde el pintado anterior ---------- */
const vistos = new Map();                    // id -> { op, w, vivo, x, y }
let pv = null, ardides = 0;                  // PV de cada bando y ardides usados en el pintado anterior
let cola = [], ocupado = false, escena = false, esperan = [];
// ¿es de quien mira este teléfono? (con dos jugadores en el mismo, de ninguno)
const mio = team => (control.ia !== null ? !esDeLaIA(team) : online() ? team === net.seat : false);

const cuantosArdides = () => (tray.ardides || []).reduce((n, l) => n + (l || []).length, 0);

function comparar() {
  const remoto = online() || state.replay;   // cada estado que llega trae agentes nuevos: se comparan por su id
  const enMesa = OPS.filter(o => o.deployed !== false);
  const seguimos = remoto ? enMesa.length > 0 && enMesa.every(o => vistos.has(o.id)) : enMesa.some(o => (vistos.get(o.id) || {}).op === o);
  if (!seguimos) {                           // otra partida, o se deshizo algo: nada que animar
    cola = [];
    for (const b of capaFx.querySelectorAll(".fx-caido")) b.remove();
    terminarMovimientos();
  } else {
    const movidos = remoto ? enMesa.filter(o => { const v = vistos.get(o.id); return v.op !== o && o.alive && Math.hypot(o.x - v.x, o.y - v.y) > 0.05; }) : [];
    if (movidos.length === 1) {              // el rival en línea movió a uno: llega sin la ruta, va en línea recta
      const o = movidos[0], v = vistos.get(o.id);
      if (Math.hypot(o.x - v.x, o.y - v.y) < 15) animarMovimiento({ ...o, x: v.x, y: v.y }, [[o.x, o.y]]);
    }
    for (const o of enMesa) {
      const v = vistos.get(o.id);
      if (!v || !v.vivo || (!remoto && v.op !== o)) continue;
      const en = { x: o.x, y: o.y, z: o.z || 0 };
      if (o.wounds !== v.w) cola.push({ t: "dano", id: o.id, team: o.team, en, n: v.w - o.wounds });
      if (o.alive || o.escapo || o.huidoSK) continue;
      const g = !view3D && document.querySelector(`#board g[data-oid="${o.id}"]`);
      const nodo = g ? copiaDe(g, o, false) : null;   // su ficha sigue a la vista hasta que le toque caer
      if (nodo) { nodo.classList.add("fx-caido"); capaFx.appendChild(nodo); }
      cola.push({ t: "baja", id: o.id, team: o.team, en, nodo });
    }
    if (cuantosArdides() > ardides) sonar("ardid");
    if (pv) for (const s of [0, 1]) if (tray.vp[s] > pv[s]) cola.push({ t: "pv", s, n: tray.vp[s] - pv[s] });
  }
  vistos.clear();
  for (const o of OPS) vistos.set(o.id, { op: o, w: o.wounds, vivo: o.alive && o.deployed !== false, x: o.x, y: o.y });
  pv = [...tray.vp]; ardides = cuantosArdides();
  if (cola.length) setTimeout(procesar, 0);
}

/* ---------- la cola: un ataque y lo que causó, juntos ---------- */
const libre = () => !escena && !ocupado && !andando.size && !cola.some(e => e.t !== "pv");
function avisar() { if (esperan.length && libre()) { const l = esperan; esperan = []; for (const f of l) f(); } }
// Se cumple cuando la mesa se quedó quieta: la computadora lo espera antes de seguir (ia.js). Nunca más de 8 s,
// salvo con la escena de combate abierta: esa la cierra el jugador.
export const asentado = () => (libre() ? Promise.resolve() : Promise.race([new Promise(r => esperan.push(r)), (async () => { do await dormir(8000); while (escena); })()]));
// La escena de combate se abre o se cierra (combate.js)
export function escenaAbierta(si) {
  if (si) { escena = true; return; }
  setTimeout(() => { escena = false; procesar(); avisar(); }, 120);
}
// Un disparo o un combate que se acaba de resolver (combate.js, con o sin escena). c: lo mismo que recibe escenaCombate
export function registrarAtaque(c) {
  const de = o => ({ x: o.x, y: o.y, z: o.z || 0 });
  cola.push({ t: "ataque", tipo: c.tipo, a: c.a.id, b: c.b.id, de: de(c.a), en: de(c.b), armas: c.armas || [],
    conEscena: c.conEscena, crit: c.atq.dice.includes(6), critB: c.tipo === "fight" && c.def.dice.includes(6) });
}
async function procesar() {
  if (ocupado || escena || !cola.length) return;
  ocupado = true;
  try {
    while (cola.length && !escena) {
      if (cola.every(e => e.t === "pv") && !marcadorALaVista()) break;   // esperan a que se vea el marcador
      const atq = cola[0].t === "ataque" ? cola.shift() : null, hasta = cola.findIndex(e => e.t === "ataque");
      await jugar(atq, cola.splice(0, hasta < 0 ? cola.length : hasta));
    }
  } finally { ocupado = false; avisar(); }
}

async function jugar(atq, hechos) {
  const danos = hechos.filter(e => e.t === "dano"), bajas = hechos.filter(e => e.t === "baja"), pvs = hechos.filter(e => e.t === "pv");
  const pleno = !reducidas() && !saltando();
  if (atq) {
    if (atq.a !== atq.b) seguir(atq.en);     // con zoom, el blanco tiene que verse
    // si ya sonó en la escena de combate, aquí va más bajo
    sonar(sonidoDeArma(atq.armas[0], atq.tipo), { vol: atq.conEscena ? 0.45 : 1 });
    if (pleno) await dormir(trazado(atq));
    if (!danos.some(d => d.id === atq.b)) numero({ en: atq.en, n: 0 });
  }
  const veces = {};
  for (const d of danos) {
    const k = veces[d.id] = (veces[d.id] || 0) + 1, delMismo = atq && (d.id === atq.b || d.id === atq.a);
    const crit = d.n > 0 && !!atq && (d.id === atq.b ? atq.crit : d.id === atq.a && atq.critB);
    if (pleno && d.n > 0) impacto(d.en, delMismo ? fxDeArma(atq.armas[d.id === atq.b ? 0 : 1], atq.tipo) : "impacto");
    // cuerpo a cuerpo los dos números salen pegados: cada uno se aparta hacia su lado
    const aparte = atq && atq.tipo === "fight" && delMismo ? (d.id === atq.b ? 1 : -1) * Math.sign(lugar(atq.en).x - lugar(atq.de).x || 1) * 20 : 0;
    numero({ ...d, crit, aparte }, (k - 1) * 160);
    if (d.n > 0) sonar("impacto", { vol: 0.8 });
    if (d.n > 0) vibrar(mio(d.team) ? [35, 40, 55] : crit ? 45 : 20);
    if (crit && pleno) sacudir();
  }
  for (const b of bajas) { caer(b, pleno); sonar("baja"); }
  if (atq || danos.length || bajas.length) await dormir(saltando() ? 250 : (bajas.length ? 900 : 620) * prisa());
  const quedan = [];
  for (const p of pvs) { if (marcadorALaVista()) await volarPV(p, pleno); else quedan.push(p); }
  cola.push(...quedan);
}

/* ---------- los efectos ---------- */
function numero({ en, n, crit, aparte = 0 }, delay = 0) {
  const p = lugar(en), u = uni(), paso = (y, e) => `translate(-50%,-50%) translateY(${(y * u).toFixed(1)}px) scale(${e})`;
  const cls = n < 0 ? " cura" : n === 0 ? " nada" : crit ? " critico" : "";
  efecto("fx-num" + cls, { x: p.x + aparte * u, y: p.y - 14 * u }, reducidas()
    ? [{ opacity: 1, transform: paso(-14, 1) }, { opacity: 1, transform: paso(-14, 1), offset: 0.75 }, { opacity: 0, transform: paso(-14, 1) }]
    : [{ opacity: 0, transform: paso(6, 0.5) }, { opacity: 1, transform: paso(-8, crit ? 1.5 : 1.25), offset: 0.16 }, { opacity: 1, transform: paso(-16, 1), offset: 0.35 },
      { opacity: 1, transform: paso(-26, 1), offset: 0.75 }, { opacity: 0, transform: paso(-40, 0.95) }],
  { duration: 1100, delay }, n < 0 ? "+" + -n : n === 0 ? "0" : "−" + n);
}
function impacto(en, tipo) {
  const p = lugar(en), o = e => `translate(-50%,-50%) scale(${e})`;
  efecto("fx-spr fx-" + tipo, p, [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 420 });
  efecto("fx-golpe", p, [{ opacity: 0.95, transform: o(0.35) }, { opacity: 0, transform: o(1.5) }], { duration: 260, easing: "ease-out" });
}
// El trazado del disparo o el tajo. Devuelve los ms que tarda en llegar al blanco.
function trazado(atq) {
  const a = lugar(atq.de), b = lugar(atq.en), u = uni(), k = prisa();
  const dx = b.x - a.x, dy = b.y - a.y, largo = Math.hypot(dx, dy), giro = Math.atan2(dy, dx), tipo = fxDeArma(atq.armas[0], atq.tipo);
  if (atq.tipo === "fight" || largo < 4) {   // tajo: un arco de luz que cruza al blanco
    const t = r => `translate(-50%,-50%) rotate(${(giro + r).toFixed(2)}rad) scale(${r > 0 ? 1.15 : 0.7})`;
    efecto("fx-tajo", b, [{ opacity: 0, transform: t(-1.1) }, { opacity: 1, offset: 0.35, transform: t(-0.2) }, { opacity: 0, transform: t(0.9) }], { duration: 300 * k, easing: "ease-out" });
    return 130 * k;
  }
  const g = `rotate(${giro.toFixed(3)}rad)`, desde = `translate(-50%,-50%) ${g}`, hasta = `translate(-50%,-50%) translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) ${g}`;
  efecto("fx-boca fx-t-" + tipo, a, [{ opacity: 1, transform: "translate(-50%,-50%) scale(.5)" }, { opacity: 0, transform: "translate(-50%,-50%) scale(1.4)" }], { duration: 200 });
  if (tipo === "laser") {
    const t = e => `translateY(-50%) ${g} scaleX(${e})`;
    efecto("fx-rayo", a, [{ opacity: 1, transform: t(0) }, { opacity: 1, offset: 0.3, transform: t(1) }, { opacity: 0, transform: t(1) }], { duration: 420 * k, easing: "ease-out" }).style.width = largo + "px";
    return 140 * k;
  }
  if (tipo === "llamas") {
    for (let i = 0; i < 6; i++) {
      const f = 0.55 + 0.45 * i / 5, al = (i % 2 ? 1 : -1) * 5 * u;
      efecto("fx-llama", a, [{ opacity: 0.95, transform: "translate(-50%,-50%) scale(.3)" },
        { opacity: 0, transform: `translate(-50%,-50%) translate(${(dx * f - dy / largo * al).toFixed(1)}px,${(dy * f + dx / largo * al).toFixed(1)}px) scale(1.7)` }],
      { duration: 420 * k, delay: i * 45 * k, easing: "ease-out" });
    }
    return 330 * k;
  }
  const vuelo = Math.min(280, Math.max(130, largo / u * 0.8)) * k;
  if (tipo === "plasma" || tipo === "explosion") {
    efecto("fx-bola fx-t-" + tipo, a, [{ opacity: 1, transform: desde }, { opacity: 1, transform: hasta }], { duration: vuelo * 1.2, easing: "ease-in" });
    return vuelo * 1.2;
  }
  const n = 3;                                // ráfaga corta de bólter
  for (let i = 0; i < n; i++) efecto("fx-bala", a, [{ opacity: 1, transform: desde }, { opacity: 1, transform: hasta }], { duration: vuelo, delay: i * 70 * k });
  return vuelo + (n - 1) * 35 * k;
}
// la ficha se apaga y cae; una calavera sube de ella
function caer({ nodo, en }, pleno) {
  if (nodo) {
    nodo.classList.add("fx-apagado");
    nodo.animate(pleno
      ? [{ opacity: 1, transform: "none" }, { opacity: 1, transform: "rotate(-10deg) scale(1.06)", offset: 0.2 }, { opacity: 0.85, transform: "rotate(74deg) scale(.86)", offset: 0.62 }, { opacity: 0, transform: "rotate(80deg) scale(.8)" }]
      : [{ opacity: 1 }, { opacity: 0 }], { duration: 800, easing: "ease-in", fill: "both" });
    setTimeout(() => nodo.remove(), 830);
  }
  const p = lugar(en), u = uni(), t = (y, e) => `translate(-50%,-50%) translateY(${(y * u).toFixed(1)}px) scale(${e})`;
  efecto("fx-calavera", p, pleno ? [{ opacity: 0, transform: t(4, 0.5) }, { opacity: 1, transform: t(-6, 1.15), offset: 0.35 }, { opacity: 1, transform: t(-14, 1), offset: 0.7 }, { opacity: 0, transform: t(-24, 1) }]
    : [{ opacity: 1, transform: t(0, 1) }, { opacity: 0, transform: t(0, 1) }], { duration: 950, delay: pleno ? 420 : 0 });
}
// sacudida corta (solo críticos): se suma al sitio del mapa, sin tocar la colocación de vista2d.js
function sacudir() {
  const e = view3D ? document.getElementById("board3d") : hoja;
  if (!e) return;
  e.animate([[0, 0], [-5, 3], [5, -3], [-3, -2], [2, 1], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px,${y}px)` })), { duration: 230, composite: "add" });
}

/* ---------- los PV vuelan al marcador ---------- */
const casillaPV = s => document.querySelector(`#hudbug .mc-lado.s${s} .mc-pv`);
function marcadorALaVista() {
  const e = casillaPV(0), r = e && e.getBoundingClientRect();
  if (!r || !r.width) return false;
  const encima = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!encima && !!encima.closest("#hudtop");
}
async function volarPV({ s, n }, pleno) {
  const e = casillaPV(s);
  if (!e) return;
  if (pleno) {
    const r = e.getBoundingClientRect(), x1 = r.left + r.width / 2, y1 = r.top + r.height / 2;
    // salen de los objetivos que controla ese bando; si no controla ninguno, del centro de la mesa
    const suyos = OBJECTIVES.filter(o => controlDe(o, OPS).controla === s), de = suyos.length ? suyos : [{ x: BW / 2, y: BH / 2 }];
    const m = hoja.getBoundingClientRect(), caja = hoja.parentElement.getBoundingClientRect(), u = uni();
    for (let i = 0; i < Math.min(n, 5); i++) {
      const o = de[i % de.length], p = aVistaMesa(o.x, o.y), v = view3D ? en3D(o) : { x: m.left + p.x / u, y: m.top + p.y / u };
      const x0 = Math.min(caja.right - 20, Math.max(caja.left + 20, v.x)), y0 = Math.min(caja.bottom - 20, Math.max(caja.top + 20, v.y));
      const c = document.createElement("div"), t = (x, y, k) => `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%) scale(${k})`;
      c.className = "fx-pv"; capaPantalla().appendChild(c);
      c.animate([{ opacity: 0, transform: t(x0, y0, 0.4) }, { opacity: 1, transform: t(x0, y0 - 18, 1.35), offset: 0.25 },
        { opacity: 1, transform: t(x0, y0 - 18, 1.2), offset: 0.4, easing: "cubic-bezier(.5,0,.8,.6)" }, { opacity: 1, transform: t(x1, y1, 0.7) }],
      { duration: 850, delay: i * 90, fill: "both" });
      setTimeout(() => c.remove(), 870 + i * 90);
    }
    await dormir(850);
    const ya = casillaPV(s);                  // el marcador pudo redibujarse mientras volaban
    if (ya) ya.animate([{ transform: "scale(1)" }, { transform: "scale(1.6)", offset: 0.3 }, { transform: "scale(1)" }], { duration: 380, easing: "ease-out" });
  }
  sonar("pv"); vibrar(15);
}

export function wireAnimar() {
  pintadoHooks.antes = comparar;
  pintadoHooks.ficha = alPintarFicha;
}

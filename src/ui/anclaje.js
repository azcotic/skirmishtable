/**
 * Dónde va la tarjeta de una decisión (tirada.js): junto al agente que decide, con una línea hacia él, del
 * lado que deje libres a los implicados (el que decide, el agente seleccionado y su blanco); sin ancla, abajo.
 * Mientras está abierta, un aro marca en la mesa a cada implicado. La posición se recalcula en cada cuadro,
 * así la tarjeta sigue al agente si giras la cámara o mueves el mapa.
 * La proyección a pantalla es la de siempre: boardToScreen en la mesa 3D (table3d.js, la usan los toques y
 * las pruebas) y la matriz del grupo raíz del SVG en el mapa 2D (la misma que usa input.js, con giro y zoom).
 */
import { state } from '../state.js';
import { S } from '../config.js';
import { OPS } from '../engine/world.js';
import { opR } from '../engine/geometry.js';
import { boardToScreen, three, view3D } from '../view3d/table3d.js';
import { lienzo, svg } from './dom.js';
import { tiradaHooks } from './tirada.js';

const NS = "http://www.w3.org/2000/svg";
const MARGEN = 8, HUECO = 14;
let raf = 0, capa = null, lado = null;

// el agente que decide (por nombre o id) y los demás implicados: el seleccionado y su blanco
function implicados(quien) {
  const vivo = o => o && o.alive && o.deployed !== false;
  const sel = vivo(state.sel) ? state.sel : null, blanco = vivo(state.target) ? state.target : null;
  const q = quien == null ? "" : String(quien);
  const es = o => o && q && (o.name === q || o.id === q);
  const decide = [sel, blanco].find(es) || (q && OPS.find(o => vivo(o) && es(o))) || sel || blanco || null;
  return { decide, otros: [sel, blanco].filter(o => o && o !== decide) };
}

// centro y radio en pantalla de un agente, o null si no se ve en la mesa
function aPantalla(op) {
  const stage = document.querySelector(".stage");
  const caja = stage && stage.getBoundingClientRect();
  if (!caja || !caja.width) return null;
  const r0 = opR(op);
  let c, e;
  if (view3D && three) {
    const z = (op.z || 0) + 0.3;
    c = boardToScreen(op.x, op.y, z); e = boardToScreen(op.x + r0, op.y, z);
  } else {
    const m = (lienzo.g || svg).getScreenCTM();
    if (!m) return null;
    c = new DOMPoint(op.x * S, op.y * S).matrixTransform(m); e = new DOMPoint((op.x + r0) * S, op.y * S).matrixTransform(m);
  }
  if (!c || !e) return null;
  if (c.x < caja.left || c.x > caja.right || c.y < caja.top || c.y > caja.bottom) return null;
  return { x: c.x, y: c.y, r: Math.max(16, Math.min(60, Math.hypot(e.x - c.x, e.y - c.y) + 6)) };
}

const solape = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// la pantalla menos las muescas (env(safe-area-inset-*), leídas de un elemento de prueba) y la barra superior
// (en el teléfono de pie, la franja de iniciativa y el marcador que cuelga de ella)
let sonda = null;
function limites() {
  if (!sonda) {
    sonda = document.createElement("div");
    sonda.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;inset:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.body.appendChild(sonda);
  }
  const cs = getComputedStyle(sonda), px = k => parseFloat(cs[k]) || 0;
  const abajoDe = sel => { const e = document.querySelector(sel); return e && e.offsetParent ? e.getBoundingClientRect().bottom : 0; };
  const bb = Math.max(abajoDe(".topbar"), document.body.classList.contains("vertical") ? Math.max(abajoDe("#hudtop"), abajoDe("#hudbug")) : 0);
  return { l: MARGEN + px("paddingLeft"), t: Math.max(MARGEN + px("paddingTop"), bb + 4), r: innerWidth - MARGEN - px("paddingRight"), b: innerHeight - MARGEN - px("paddingBottom") };
}

// elige el lado (derecha, izquierda, abajo, arriba) que menos tape a los implicados
function colocar(d, imp) {
  const w = d.offsetWidth, h = d.offsetHeight, L = limites();
  const ancla = imp.decide && aPantalla(imp.decide);
  const otros = imp.otros.map(aPantalla).filter(Boolean);
  const encaja = p => ({ x: Math.max(L.l, Math.min(L.r - w, p.x)), y: Math.max(L.t, Math.min(L.b - h, p.y)), w, h });
  let pos;
  if (!ancla) {
    lado = null;
    pos = encaja({ x: (innerWidth - w) / 2, y: L.b - h });
  } else {
    const g = ancla.r + HUECO;
    const cand = {
      der: { x: ancla.x + g, y: ancla.y - h / 2 }, izq: { x: ancla.x - g - w, y: ancla.y - h / 2 },
      aba: { x: ancla.x - w / 2, y: ancla.y + g }, arr: { x: ancla.x - w / 2, y: ancla.y - g - h },
    };
    const zonas = [ancla, ...otros].map(p => ({ x: p.x - p.r - 4, y: p.y - p.r - 4, w: 2 * p.r + 8, h: 2 * p.r + 8 }));
    const nota = {};
    for (const [k, p] of Object.entries(cand)) {
      const q = encaja(p);
      nota[k] = { q, n: zonas.reduce((s, z, i) => s + solape(q, z) * (i === 0 ? 3 : 2), 0) + Math.hypot(q.x - p.x, q.y - p.y) * 2 };
    }
    let mejor = Object.keys(nota).sort((a, b) => nota[a].n - nota[b].n)[0];
    if (lado && nota[lado] && nota[lado].n <= nota[mejor].n + 400) mejor = lado;   // no salta de lado por un píxel
    lado = mejor;
    pos = nota[mejor].q;
  }
  d.style.left = Math.round(pos.x) + "px"; d.style.top = Math.round(pos.y) + "px"; d.style.bottom = "auto";
  d.dataset.lado = lado || "abajo";
  pintarCapa(pos, ancla, otros);
}

// aros en los implicados y la línea de la tarjeta al que decide
function pintarCapa(pos, ancla, otros) {
  if (!capa) {
    capa = document.createElementNS(NS, "svg");
    capa.setAttribute("class", "tjcapa"); capa.setAttribute("aria-hidden", "true");
    document.body.appendChild(capa);
  }
  let html = "";
  for (const p of otros) html += `<circle class="tj-otro" cx="${p.x}" cy="${p.y}" r="${p.r}"/>`;
  if (ancla) {
    const bx = Math.max(pos.x, Math.min(pos.x + pos.w, ancla.x)), by = Math.max(pos.y, Math.min(pos.y + pos.h, ancla.y));
    const dx = ancla.x - bx, dy = ancla.y - by, dd = Math.hypot(dx, dy);
    if (dd > ancla.r + 2) {
      const ex = ancla.x - dx / dd * ancla.r, ey = ancla.y - dy / dd * ancla.r;
      html += `<line class="tj-linea" x1="${bx}" y1="${by}" x2="${ex}" y2="${ey}"/><circle class="tj-punta" cx="${bx}" cy="${by}" r="4"/>`;
    }
    html += `<circle class="tj-decide" cx="${ancla.x}" cy="${ancla.y}" r="${ancla.r}"/>`;
  }
  capa.innerHTML = html;
  capa.style.display = "";
}

function seguir(d, quien) {
  cancelAnimationFrame(raf);
  lado = null;
  const imp = implicados(quien);
  const paso = () => { if (!d.open) return soltar(); colocar(d, imp); raf = requestAnimationFrame(paso); };
  paso();
}
function soltar() {
  cancelAnimationFrame(raf); raf = 0; lado = null;
  if (capa) { capa.innerHTML = ""; capa.style.display = "none"; }
}

export function wireAnclaje() {
  tiradaHooks.seguir = seguir;
  tiradaHooks.soltar = soltar;
}

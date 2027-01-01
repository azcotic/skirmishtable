/**
 * La tarjeta de una decisión (tirada.js) va acoplada en el sitio de la barra de mando (hud.css), con una línea hacia
 * el agente que decide; un aro marca en la mesa a cada implicado (el que decide, el seleccionado y su blanco).
 * Los aros y la línea se recalculan en cada cuadro: siguen al agente si giras la cámara o mueves el mapa.
 * La proyección a pantalla es la de siempre: boardToScreen en la mesa 3D (table3d.js, la usan los toques y
 * las pruebas) y la matriz del grupo raíz del SVG en el mapa 2D (la misma que usa input.js, con giro y zoom).
 */
import { state } from '../state.js';
import { S } from '../config.js';
import { OPS } from '../engine/world.js';
import { opR } from '../engine/geometry.js';
import { boardToScreen, three, view3D } from '../view3d/table3d.js';
import { lienzo, svg } from './dom.js';
import { decisionMirable, tiradaHooks } from './tirada.js';
import { botonMirar } from './mirar.js';

const NS = "http://www.w3.org/2000/svg";
let raf = 0, capa = null;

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

// La tarjeta va acoplada en el sitio de la barra de mando (hud.css: abajo de pie, en la columna derecha acostado), así
// nunca tapa a los implicados: la barra toma el tamaño de la tarjeta (--alto-decision) y la mesa se reencuadra encima
// (apaisado.js). Aquí solo se mide la tarjeta y se dibujan los aros y la línea hacia el que decide.
let medida = "";
function colocar(d, imp) {
  if (state.mirando) { botonMirar(null); if (capa) capa.style.display = "none"; medida = ""; return; }      // con el mapa a la vista no se marca a nadie
  const r = d.getBoundingClientRect();
  const m = Math.round(r.height) + "px";
  if (m !== medida) { medida = m; document.documentElement.style.setProperty("--alto-decision", m); }
  botonMirar(decisionMirable() ? r : null);
  const ancla = imp.decide && aPantalla(imp.decide);
  const otros = imp.otros.map(aPantalla).filter(Boolean);
  d.dataset.lado = "acoplada";
  pintarCapa({ x: r.left, y: r.top, w: r.width, h: r.height }, ancla, otros);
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
  const imp = implicados(quien);
  const paso = () => { if (!d.open) return soltar(); colocar(d, imp); raf = requestAnimationFrame(paso); };
  paso();
}
function soltar() {
  cancelAnimationFrame(raf); raf = 0; medida = "";
  document.documentElement.style.removeProperty("--alto-decision");
  botonMirar(null);
  if (capa) { capa.innerHTML = ""; capa.style.display = "none"; }
}

export function wireAnclaje() {
  tiradaHooks.seguir = seguir;
  tiradaHooks.soltar = soltar;
}

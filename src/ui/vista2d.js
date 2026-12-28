/**
 * Vista del mapa 2D: orientación y zoom (Fase 4).
 *
 * - Vertical: si la caja del tablero es más alta que ancha (un teléfono de pie), el mapa gira
 *   90° para usar todo el alto. Todo se dibuja dentro de un grupo raíz (#raiz, dom.js) que
 *   lleva el giro; los textos se giran al revés para leerse derechos. El primer bando queda
 *   abajo, del lado del jugador.
 * - Zoom: pellizcar con dos dedos, la rueda del ratón, o arrastrar con un dedo el espacio
 *   vacío cuando hay zoom; al soltar sigue un poco con el impulso del dedo.
 *
 * Rendimiento: el viewBox no cambia nunca. El svg mide lo que mide el mapa con su zoom y se coloca con left/top; mientras dura
 * un gesto solo se le pone un `transform` (la tarjeta gráfica desliza lo que ya estaba dibujado) y al terminar se asienta en
 * left/top. Antes cada cuadro cambiaba el viewBox y el teléfono redibujaba el mapa entero. Las coordenadas de la mesa se
 * leen siempre con la matriz de #raiz (input.js), así que el resto del código no cambia.
 */
import { svg, lienzo } from './dom.js';
import { BH, BW } from '../engine/world.js';
import { px } from '../engine/geometry.js';
import { state } from '../state.js';
import { buildStatic, renderAll } from './board.js';
import { options } from './options.js';
import { alReiniciarGestos, alPerderCaptura } from './gestos.js';

const ZOOM_MAX = 4.5;
export const vista = { vertical: false, s: 1, cx: null, cy: null };

// el tamaño del mapa en unidades del viewBox, ya girado si toca
function base() {
  const W = px(BW), H = px(BH);
  return vista.vertical ? { w: H, h: W } : { w: W, h: H };
}
// el giro del grupo raíz: (x, y) de la mesa -> (y, W - x), el borde x = 0 abajo
export const transformRaiz = () => vista.vertical ? `translate(0 ${px(BW)}) rotate(-90)` : "";

// El svg va dentro de un contenedor que es el que se coloca y se desliza: con el transform en el propio svg, el navegador
// recalcula todos sus textos en cada cuadro.
const mesa = svg.parentElement;
export const hoja = document.createElement("div");
hoja.className = "hoja2d";
mesa.insertBefore(hoja, svg); hoja.appendChild(svg);
// Encima del mapa y deslizándose con él: las animaciones (animar.js). Se escala al asentar; vacía, no cuesta.
export const capaFx = document.createElement("div");
capaFx.className = "fx2d"; hoja.appendChild(capaFx);
// un punto de la mesa (pulgadas) en unidades del viewBox, con el giro del mapa
export const aVistaMesa = (x, y) => (vista.vertical ? { x: px(y), y: px(BW) - px(x) } : { x: px(x), y: px(y) });

// la caja donde se ve el mapa (.stage), medida una vez por gesto: leerla en cada cuadro obligaría a recalcular la página
let caja = null;
// total: el alto entero; h: el que no tapa la hoja de abajo (registro, misión), para poder llevar a la parte libre cualquier punto
const medirCaja = () => {
  const r = mesa.getBoundingClientRect(), a = document.querySelector(".main.hoja-abierta .hoja"), t = a && innerHeight > innerWidth ? a.getBoundingClientRect().top : Infinity;
  caja = { x: r.left, y: r.top, w: r.width, h: Math.min(r.height, Math.max(120, t - r.top)), total: r.height };
  return caja;
};
// píxeles de pantalla por unidad del mapa, sin zoom: el mapa entero cabe en la caja
const encaje = () => { const b = base(), c = caja || medirCaja(); return Math.min(c.w / b.w, c.total / b.h); };
let puesta = null;            // { l, t, w }: dónde está asentado el svg (left, top y ancho)

// Coloca el mapa según `vista`. gesto = true: solo lo desliza (transform), sin redibujar; al soltar se llama sin él.
export function aplicarVista(gesto = false) {
  if (!gesto || !caja) medirCaja();
  if (!caja.w || !caja.h) return;          // la mesa aún no se ve
  const b = base(), k = encaje() * vista.s, w = b.w * k, h = b.h * k;
  if (vista.cx === null) { vista.cx = b.w / 2; vista.cy = b.h / 2; }
  // el centro no deja huecos: si el mapa es más grande que la caja, su borde llega hasta el de la caja; si no, va centrado
  const mx = caja.w / 2 / k, my = caja.h / 2 / k;
  vista.cx = w <= caja.w ? b.w / 2 : Math.min(b.w - mx, Math.max(mx, vista.cx));
  vista.cy = h <= caja.h ? b.h / 2 : Math.min(b.h - my, Math.max(my, vista.cy));
  const l = caja.w / 2 - vista.cx * k, t = caja.h / 2 - vista.cy * k;
  if (gesto && puesta) {
    hoja.style.transform = `translate3d(${(l - puesta.l).toFixed(2)}px,${(t - puesta.t).toFixed(2)}px,0) scale(${(w / puesta.w).toFixed(5)})`;
    return;
  }
  puesta = { l: Math.round(l), t: Math.round(t), w };
  const vb = `0 0 ${b.w} ${b.h}`;
  if (svg.getAttribute("viewBox") !== vb) svg.setAttribute("viewBox", vb);
  Object.assign(hoja.style, { width: w + "px", height: h + "px", left: puesta.l + "px", top: puesta.t + "px", transform: "none" });
  capaFx.style.transform = `scale(${k})`; capaFx.style.setProperty("--inv", (1 / k).toFixed(4));   // --inv: un píxel de pantalla
  const btn = document.getElementById("vistareset");
  if (btn) btn.hidden = vista.s <= 1.001;
}
// zoom con botones (menú ☰): f > 1 acerca, f < 1 aleja
export function zoomPaso(f) { vista.s = Math.min(ZOOM_MAX, Math.max(1, vista.s * f)); aplicarVista(); }
export function reiniciarVista() { vista.s = 1; vista.cx = vista.cy = null; aplicarVista(); }

// ¿Vertical u horizontal?
//  · Teléfono de pie (pantalla estrecha y más alta que ancha): siempre vertical, aunque las barras del
//    navegador le dejen poco alto al tablero.
//  · Lo demás (tablet, ventana mediana, teléfono acostado): por la forma de la caja del tablero.
export function deseaVertical(caja) {
  if (document.body.classList.contains("apaisado")) return false;
  if (options.orientacion === "vertical" && Math.min(innerWidth, innerHeight) < 500) return true;   // el jugador lo pidió, en teléfono
  if (innerWidth < 700 && innerHeight > innerWidth) return true;
  return caja.height > caja.width * 1.05;
}
// Si cambia, se vuelve a dibujar el mapa entero (el giro va en el grupo raíz y en cada texto).
export function revisarOrientacion() {
  const caja = mesa.getBoundingClientRect();
  if (!caja || !caja.width || !caja.height) return false;
  const v = deseaVertical(caja);
  if (v === vista.vertical) return false;
  vista.vertical = v; lienzo.girarTextos = v;
  vista.s = 1; vista.cx = vista.cy = null;
  buildStatic(); renderAll(); aplicarVista();
  return true;
}

// Con zoom, lleva la vista a un agente que quedó fuera (la jugada de la computadora): se desliza, no salta. No interrumpe tus dedos.
export function seguir(op) {
  if (vista.s <= 1.001 || punteros.size || impulso || !op || op.bajoTierra) return;
  medirCaja();
  const k = encaje() * vista.s, u = vista.vertical ? [px(op.y), px(BW - op.x)] : [px(op.x), px(op.y)];
  const dx = (u[0] - vista.cx) * k, dy = (u[1] - vista.cy) * k;
  if (Math.abs(dx) < caja.w * 0.36 && Math.abs(dy) < caja.h * 0.36) return;   // ya se ve bien
  const x0 = vista.cx, y0 = vista.cy, t0 = performance.now();
  const paso = ahora => {
    const p = Math.min(1, Math.max(0, (ahora - t0) / 320)), e = 1 - (1 - p) ** 3;
    vista.cx = x0 + (u[0] - x0) * e; vista.cy = y0 + (u[1] - y0) * e;
    if (p >= 1) { impulso = 0; asentar(); return; }
    aplicarVista(true);
    impulso = requestAnimationFrame(paso);
  };
  impulso = requestAnimationFrame(paso);
}

// Señala a un agente en el mapa (al tocar su nombre en el registro): lo acerca si hace falta y late un anillo sobre él
export function enfocar(op, color) {
  if (!hoja.offsetWidth || op.bajoTierra) return;   // en la mesa 3D no hay mapa que mover (ni bajo tierra)
  medirCaja();
  const c = aVistaMesa(op.x, op.y);
  if (Math.min(caja.w, caja.total) < 700) vista.s = Math.max(1.5, vista.s);
  vista.cx = c.x; vista.cy = c.y; aplicarVista();
  for (const v of capaFx.querySelectorAll(".fx-foco")) v.remove();
  const p = aVistaMesa(op.x, op.y), a = document.createElement("i");
  a.className = "fx-foco"; Object.assign(a.style, { left: p.x + "px", top: p.y + "px", width: a.style.height = px(op.base ? op.base / 25.4 : 1) + 14 + "px", borderColor: color });
  capaFx.appendChild(a);
  setTimeout(() => a.remove(), 3200);
}

/* ---------- gestos ---------- */
const punteros = new Map();   // pointerId -> {x, y}
let pellizco = null;          // {d0, s0, p0: punto de la vista bajo el centro de los dedos}
let arrastre = null;          // {x0, y0, cx0, cy0, movido}

// unidades del mapa por píxel de pantalla
const escala = () => 1 / (encaje() * vista.s);
// un punto de la pantalla en unidades del mapa (sin el giro: el del svg, no el de #raiz)
function aVista(x, y) {
  const c = caja || medirCaja(), k = escala();
  return { x: vista.cx + (x - c.x - c.w / 2) * k, y: vista.cy + (y - c.y - c.h / 2) * k };
}
function zoomEn(sx, sy, factor, gesto = false) {
  const s = Math.min(ZOOM_MAX, Math.max(1, vista.s * factor));
  if (s === vista.s) return;
  const p = aVista(sx, sy), k = vista.s / s;
  vista.cx = p.x + (vista.cx - p.x) * k;
  vista.cy = p.y + (vista.cy - p.y) * k;
  vista.s = s;
  if (!gesto) aplicarVista();
}
// un solo dibujo por cuadro aunque lleguen varios movimientos del dedo
let pedido = 0;
const deslizar = () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; aplicarVista(true); }); };
const asentar = () => { cancelAnimationFrame(pedido); pedido = 0; aplicarVista(); };

/* ---------- impulso: al soltar, el mapa sigue y se va frenando ---------- */
let impulso = 0;
const FRENO = 320;            // ms en que la velocidad baja a un tercio
const parar = () => { if (!impulso) return false; cancelAnimationFrame(impulso); impulso = 0; asentar(); return true; };
function lanzar(vx, vy) {     // velocidad en píxeles por ms
  let antes = performance.now();
  const paso = ahora => {
    const dt = Math.min(48, Math.max(0, ahora - antes)); antes = ahora;
    const k = escala(), x = vista.cx, y = vista.cy;
    vista.cx -= vx * dt * k; vista.cy -= vy * dt * k;
    aplicarVista(true);
    const f = Math.exp(-dt / FRENO); vx *= f; vy *= f;
    const quieto = dt > 0 && Math.hypot(vista.cx - x, vista.cy - y) / k < 0.2;   // llegó al borde o ya casi no se mueve
    if (quieto || Math.hypot(vx, vy) < 0.03) { impulso = 0; asentar(); return; }
    impulso = requestAnimationFrame(paso);
  };
  impulso = requestAnimationFrame(paso);
}
const medio = () => { const [a, b] = [...punteros.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };

export function wireVista2D() {
  // orientación inicial, antes de dibujar el primer mapa
  const caja = mesa.getBoundingClientRect();
  if (caja && caja.width && caja.height) vista.vertical = lienzo.girarTextos = deseaVertical(caja);
  svg.style.touchAction = "none";   // el pellizco es del mapa, no de la página
  alReiniciarGestos(() => { punteros.clear(); pellizco = null; arrastre = null; if (!parar()) asentar(); });
  alPerderCaptura(id => {
    if (mesa.hasPointerCapture(id)) return;    // la ficha tocada se redibujó, pero el arrastre ya lo lleva la mesa
    if (!punteros.delete(id)) return;
    if (punteros.size < 2) pellizco = null;
    if (!punteros.size) { arrastre = null; if (!impulso) asentar(); }
  });
  // los gestos se escuchan en toda la caja: con el mapa entero a la vista quedan márgenes a los lados
  const enMapa = ev => ev.target === mesa || svg.contains(ev.target);
  mesa.style.touchAction = "none";
  svg.addEventListener("wheel", ev => {
    ev.preventDefault();
    zoomEn(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * 0.0015));
  }, { passive: false });
  mesa.addEventListener("pointerdown", ev => {
    if (!enMapa(ev)) return;
    if (parar()) state.suppressClick = true;     // tocar mientras corre lo frena: ese toque no mueve ni elige a nadie
    else if (!punteros.size) state.suppressClick = false;
    if (!punteros.size) medirCaja();
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (punteros.size === 2) {                     // segundo dedo: pellizco; se suelta lo que el primero arrastraba
      if (state.drag) { state.drag = null; renderAll(); }
      arrastre = null;
      const m = medio();
      pellizco = { d0: m.d || 1, s0: vista.s, ultimo: m };
      return;
    }
    // un dedo (o el ratón) sobre espacio vacío con zoom: mover la vista
    const sobreFicha = ev.target.closest && ev.target.closest("[data-oid]");
    // (con el dedo también si empieza sobre una ficha: con el dedo las fichas no se arrastran, y con el mapa lleno no se podía mover)
    if (punteros.size === 1 && (!sobreFicha || ev.pointerType === "touch") && vista.s > 1.001 && state.mode !== "ruler")
      arrastre = { x0: ev.clientX, y0: ev.clientY, cx0: vista.cx, cy0: vista.cy, movido: false, ruta: [] };
  });
  window.addEventListener("pointermove", ev => {
    if (!punteros.has(ev.pointerId)) return;
    punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pellizco && punteros.size === 2) {
      const m = medio(), k = escala();
      vista.cx -= (m.x - pellizco.ultimo.x) * k;   // los dedos arrastran la vista
      vista.cy -= (m.y - pellizco.ultimo.y) * k;
      pellizco.ultimo = m;
      zoomEn(m.x, m.y, (pellizco.s0 * m.d / pellizco.d0) / vista.s, true);
      deslizar();
      return;
    }
    if (arrastre) {
      const dx = ev.clientX - arrastre.x0, dy = ev.clientY - arrastre.y0;
      if (!arrastre.movido && Math.hypot(dx, dy) < 8) return;
      if (!arrastre.movido) { try { mesa.setPointerCapture(ev.pointerId); } catch (e) { /* ya soltó */ } }
      arrastre.movido = true;
      const k = escala();
      vista.cx = arrastre.cx0 - dx * k; vista.cy = arrastre.cy0 - dy * k;
      const ahora = performance.now();
      arrastre.ruta.push([ahora, ev.clientX, ev.clientY]);
      while (arrastre.ruta.length > 2 && ahora - arrastre.ruta[0][0] > 90) arrastre.ruta.shift();   // la velocidad del final del gesto
      deslizar();
    }
  });
  const soltar = ev => {
    if (!punteros.delete(ev.pointerId)) return;
    if (punteros.size < 2 && pellizco) { pellizco = null; asentar(); }
    if (arrastre && arrastre.movido) {               // fue un arrastre de la vista, no un toque
      state.suppressClick = true; setTimeout(() => { state.suppressClick = false; }, 60);
      asentar();                                       // deja `vista` dentro de los bordes antes del impulso
      const r = arrastre.ruta, a = r[0], z = r[r.length - 1], ms = a && z ? z[0] - a[0] : 0;
      if (ev.type === "pointerup" && ms > 12 && performance.now() - z[0] < 60) {
        const vx = (z[1] - a[1]) / ms, vy = (z[2] - a[2]) / ms, v = Math.hypot(vx, vy), tope = Math.min(1, 4 / v);
        if (v > 0.15) lanzar(vx * tope, vy * tope);
      }
    } else if (state.suppressClick) setTimeout(() => { state.suppressClick = false; }, 60);
    if (!punteros.size) arrastre = null;
  };
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
  // Tras deslizar el mapa rápido, el navegador se traga el clic del siguiente toque (cree que solo frena el impulso): si un toque
  // corto y quieto no trae su clic, se lo damos nosotros; y si el suyo llega tarde, no cuenta dos veces.
  let toque = null, propio = 0;
  mesa.addEventListener("pointerdown", ev => {
    toque = ev.pointerType === "touch" && enMapa(ev) && punteros.size === 1 && !state.suppressClick
      ? { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: performance.now() } : null;
  });
  mesa.addEventListener("click", ev => {
    if (ev.isTrusted && performance.now() - propio < 400) { ev.stopPropagation(); return; }
    toque = null;
  }, true);
  window.addEventListener("pointerup", ev => {
    const t = toque;
    if (!t || t.id !== ev.pointerId) return;
    if (performance.now() - t.t > 400 || Math.hypot(ev.clientX - t.x, ev.clientY - t.y) > 8) { toque = null; return; }
    setTimeout(() => {
      if (toque !== t) return;               // el navegador sí mandó el clic
      toque = null;
      const en = document.elementFromPoint(t.x, t.y);
      if (!en || !(en === mesa || svg.contains(en))) return;
      propio = performance.now();
      en.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, clientX: t.x, clientY: t.y, pointerType: "touch", pointerId: t.id }));
    }, 70);
  });
  const btn = document.getElementById("vistareset");
  if (btn) btn.onclick = reiniciarVista;
  window.addEventListener("resize", () => { if (!revisarOrientacion()) aplicarVista(); });
}

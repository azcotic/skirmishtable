/**
 * DOM helpers: the SVG board, element factory, hint line and battle log.
 */
import { T } from '../i18n/es.js';
export const capName = s => s[0].toUpperCase() + s.slice(1);
export function fmtDice(dice) { return dice.map(v => v===6?`<span class="crit">${v}</span>`:v).join(" "); }
// pantalla táctil (dedo): se mueve con toques, no arrastrando (input.js, tocarDestino)
export const esTactil = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
export const HINT0 = esTactil ? T.ayuda.inicioToque : T.ayuda.inicio;
export const logEl = document.getElementById("log");
// tap: online play collects this browser's lines to send; rec: the replay recorder's
// copy of every game line (replayer.js); mute: lines that stay local
export const logHooks = { tap: null, rec: null, mute: false };
// conAviso: además del registro, un aviso en el centro de la pantalla (resultados de los dados)
export function logLine(html, hit, conAviso = false) {
  const p = document.createElement("p"); if (hit) p.className = "hit";
  p.innerHTML = html; logEl.prepend(p);
  if (conAviso) aviso(html, hit);
  if (logHooks.tap && !logHooks.mute) logHooks.tap(html, !!hit);
  if (logHooks.rec && !logHooks.mute) logHooks.rec(p.textContent);
}
// A line from another browser: only <b> and <span class="dice|crit"> survive, the rest
// becomes plain text, so nothing sent over the network can run in this page.
function safeCopy(from, to) {
  for (const c of from.childNodes) {
    if (c.nodeType === 3) { to.appendChild(document.createTextNode(c.textContent)); continue; }
    if (c.nodeType !== 1) continue;
    const tag = c.tagName.toLowerCase();
    if (tag !== "b" && tag !== "span") { safeCopy(c, to); continue; }
    const e = document.createElement(tag), cls = c.getAttribute("class");
    if (tag === "span" && (cls === "dice" || cls === "crit")) e.className = cls;
    safeCopy(c, e); to.appendChild(e);
  }
}
export function logRemote(html, hit) {
  const t = document.createElement("template"); t.innerHTML = html;   // inert: nothing loads or runs
  const p = document.createElement("p"); if (hit) p.className = "hit";
  safeCopy(t.content, p); logEl.prepend(p);
  if (/atq \[| vs /.test(p.textContent)) aviso(p.innerHTML, hit);   // dados del otro jugador
  if (logHooks.rec) logHooks.rec(p.textContent);
}
// `corto`: versión de una línea para el teléfono horizontal (la pista no se recorta); el texto completo queda en el título
// Teléfono horizontal: ninguna tira de texto fija sobre el mapa. La pista sale como una etiqueta de una línea unos segundos
// y se va; con opt.cerca queda sobre el abanico de acciones (el motivo de un botón atenuado, al tocarlo).
// Sale en la misma pila de avisos breves del borde (aviso, abajo), y reemplaza a la pista anterior.
let pistaT = null, pistaUltima = "";
export function pistaBreve(t, opt = {}) {
  if (!t) return;
  const ms = opt.ms || 3500;
  aviso(String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), false, { siempre: true, ms, clave: "pista", clase: "pista" });
  clearTimeout(pistaT);
  pistaT = setTimeout(() => { pistaUltima = ""; }, ms);
}
export function hint(t, corto) {
  const h = document.getElementById("hint");
  // teléfono acostado o de pie: la pista no queda fija sobre el mapa, sale como aviso breve
  const apaisado = document.body.classList.contains("apaisado") || document.body.classList.contains("vertical");
  h.textContent = corto && apaisado ? corto : t;
  if (corto) h.title = t; else h.removeAttribute("title");
  const txt = corto && apaisado ? corto : t;
  if (apaisado && txt && txt !== T.ayuda.inicio && txt !== pistaUltima) { pistaUltima = txt; pistaBreve(txt); }
}

// Avisos breves apilados en el borde de arriba (styles.css, .avisos): el resultado de los dados, que en el
// teléfono no se ve porque el registro está en su pestaña, y las explicaciones. Se van solos (más tiempo cuanto
// más largos) y no reciben toques: la mesa de debajo sigue respondiendo; solo la ✕ los cierra antes.
// En escritorio, con el panel lateral a la vista, solo si el panel está plegado.
// alCerrar: al cerrarlo con la ✕, las cajas de dados se cierran también (dicebox.js lo pone).
export const avisoHooks = { alCerrar: () => {} };
const ANCHO = typeof matchMedia === "function" ? matchMedia("(min-width: 1024px)") : { matches: false };
// opt.siempre: también en escritorio con el panel a la vista (las explicaciones de por qué no se puede algo);
// opt.ms: se cierra a los ms (si no, según el largo); opt.clave: reemplaza al aviso anterior con esa clave (no se apilan);
// opt.clase: una clase propia en lugar de «explica» (p. ej. la pista breve)
export function aviso(html, golpe = false, opt = {}) {
  const caja = document.getElementById("avisos");
  if (!caja) return;
  const main = document.querySelector(".main");
  if (!opt.siempre && ANCHO.matches && main && !main.classList.contains("folded")) return;
  // teléfono de pie: justo debajo de la fila de iniciativa (la barra de arriba cambia de alto)
  const stage = document.body.classList.contains("vertical") && document.querySelector(".stage");
  caja.style.top = stage ? Math.round(stage.getBoundingClientRect().top + 52) + "px" : "";
  if (opt.clave) for (const v of caja.querySelectorAll(`.aviso[data-clave="${opt.clave}"]`)) v.remove();
  const a = document.createElement("div");
  a.className = "aviso" + (golpe ? " golpe" : "") + (opt.clase ? " " + opt.clase : opt.siempre ? " explica" : "");
  a.setAttribute("role", "status");
  if (opt.clave) a.dataset.clave = opt.clave;
  a.innerHTML = `<button class="aviso-cerrar" aria-label="${T.dados.cerrarAviso}">✕</button>${html}`;
  const ms = opt.ms || Math.max(4500, Math.min(9000, 2500 + 45 * a.textContent.length));
  const quitar = () => { if (!a.isConnected || a.classList.contains("saliendo")) return; a.classList.add("saliendo"); setTimeout(() => a.remove(), 250); };
  setTimeout(quitar, ms);
  a.querySelector(".aviso-cerrar").onclick = ev => { ev.stopPropagation(); quitar(); avisoHooks.alCerrar(); };
  caja.prepend(a);
  while (caja.children.length > 3) caja.lastElementChild.remove();
}

/* ---------- board rendering ---------- */
export const svg = document.getElementById("board");
// Todo el mapa se dibuja dentro de un grupo raíz (#raiz, lo crea board.js) que lleva el giro
// del mapa en vertical (vista2d.js); girarTextos: los textos se giran al revés, para leerse derechos.
export const lienzo = { g: null, girarTextos: false };
export const NS = "http://www.w3.org/2000/svg";
// Una imagen o un icono dentro del mapa girado (vertical): gira al revés sobre su centro para verse derecho,
// igual que los textos. Sin giro del mapa no hace nada. Devuelve el mismo elemento.
export function derecho(e, cx, cy) {
  if (lienzo.girarTextos) e.setAttribute("transform", `rotate(90 ${cx} ${cy})`);
  return e;
}
export function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  const p = parent || lienzo.g || svg;
  if (tag === "text" && lienzo.girarTextos && p !== svg && attrs && attrs.x !== undefined && !attrs.transform)
    e.setAttribute("transform", `rotate(90 ${attrs.x} ${attrs.y})`);
  p.appendChild(e); return e;
}

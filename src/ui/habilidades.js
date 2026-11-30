/**
 * Panel de habilidades (modo horizontal del teléfono, body.apaisado): un panel semitransparente a la derecha del
 * mapa, con tarjetas compactas de lo que el agente seleccionado puede elegir: acciones únicas, armas, habilidades
 * y ardides. No tiene lógica propia: lee los mismos botones de la ficha (panels.js, #opcard) y al confirmar pulsa
 * el original, igual que la barra de acciones (acciones.js); así las reglas de «puede o no» siguen en un solo lugar.
 * Tocar una tarjeta de acción la elige; tocarla otra vez (o «Usar») la ejecuta. Un arma se cambia con un toque.
 */
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { UNICAS } from '../game/unicas.js';
import { habilidadesDe } from './ardides.js';

const H = T.habilidadesHud;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let abierto = false, elegida = null, ultimo = "", seccion = null;
const ICONO = { unicas: "⚡", armas: "⌖", habilidades: "✦", ardides: "♟" };

const panel = () => document.getElementById("habpanel");
export const habilidadesAbiertas = () => abierto;
export function abrirHabilidades() { abierto = true; elegida = null; renderHabilidades(); }
export function cerrarHabilidades() { abierto = false; elegida = null; renderHabilidades(); }
export function alternarHabilidades() { abierto ? cerrarHabilidades() : abrirHabilidades(); }

// las tarjetas, leídas de la ficha: { k, sec, nombre, pa, desc, estado, no, sel, accion }
function tarjetas() {
  const op = state.sel, fuera = [];
  if (!op || !op.alive) return fuera;
  const card = document.getElementById("opcard");
  if (card) {
    for (const b of card.querySelectorAll("[data-unica]")) {
      const id = b.dataset.unica, m = b.textContent.trim().match(/^⚡\s*(.*?)\s+(\d+)\s*\S+$/), u = UNICAS[id] || {};
      const no = b.disabled, t = b.title || "";
      fuera.push({ k: "u:" + id, sec: "unicas", nombre: m ? m[1] : b.textContent.trim(), pa: m ? +m[2] : u.pa, desc: no ? "" : t,
        estado: no ? H.noDisponible(t) : u.unaPorPI ? H.unaPorPI : "", no, accion: () => b.click() });
    }
    for (const r of card.querySelectorAll("input[name=wpn]")) {
      const l = r.closest("label");
      fuera.push({ k: "w:" + r.value, sec: "armas", nombre: l.querySelector(".wname").textContent.trim(), desc: l.querySelector(".wstat").textContent.trim(),
        estado: r.checked ? H.enMano : "", no: r.disabled, sel: r.checked, arma: true, accion: () => r.click() });
    }
  }
  for (const h of habilidadesDe(op)) {
    const tx = T.habilidades[h.id] || {}, gastada = h.usos === "batalla" && (op.habUsadas || []).includes(h.id);
    fuera.push({ k: "h:" + h.id, sec: "habilidades", nombre: tx.titulo || h.id, desc: "", estado: gastada ? H.usada : h.usos === "batalla" ? H.unaPorBatalla : "", no: gastada, info: true });
  }
  const ard = document.getElementById("ardidestiroteo");
  if (ard) fuera.push({ k: "a:tiroteo", sec: "ardides", nombre: H.ardidesTiroteo, desc: ard.title || "", estado: "", no: false, accion: () => ard.click() });
  return fuera;
}

export function renderHabilidades() {
  const box = panel();
  if (!box) return;
  const vis = abierto && document.body.classList.contains("apaisado");
  box.hidden = !vis;
  if (!vis) { ultimo = ""; return; }
  const lista = tarjetas();
  const orden = ["unicas", "armas", "habilidades", "ardides"].filter(sec => lista.some(c => c.sec === sec));
  if (!orden.includes(seccion)) seccion = orden.includes("unicas") && lista.some(c => c.sec === "unicas" && !c.no) ? "unicas" : orden[0] || null;
  const tabs = orden.length > 1 ? `<div class="hb-tabs" role="tablist">${orden.map(sec => `<button class="hb-tab" role="tab" data-sec="${sec}" aria-selected="${sec === seccion}">${H[sec]}</button>`).join("")}</div>` : "";
  const cuerpo = [seccion].filter(Boolean).map(sec => {
    const cs = lista.filter(c => c.sec === sec);
    return cs.map(c => {
      const pa = c.pa !== undefined ? `<span class="hb-pa" title="${esc(H.coste(c.pa))}" aria-label="${esc(H.coste(c.pa))}">${c.pa}</span>` : "";
      const ico = c.arma ? "" : ICONO[sec];
      return `<button class="hb-card${ico ? " con-ico" : ""}${c.sel || elegida === c.k ? " sel" : ""}${c.no ? " no" : ""}" data-k="${esc(c.k)}"${c.info ? " tabindex=-1" : ""}${c.no && !c.info ? ' aria-disabled="true"' : ""}>` +
        `${ico ? `<i class="hb-ico" aria-hidden="true">${ico}</i>` : ""}<b>${esc(c.nombre)}</b>${pa}${c.desc ? `<small>${esc(c.desc)}</small>` : ""}${c.estado ? `<em>${esc(c.estado)}</em>` : ""}</button>`;
    }).join("");
  }).join("");
  const c = lista.find(x => x.k === elegida), puede = c && !c.no && c.accion && !c.arma;
  const html = `<div class="hb-cab"><b>${H.titulo}</b><button class="mini icono" id="hbcerrar" aria-label="${H.cerrar}" title="${H.cerrar}">✕</button></div>` +
    tabs + `<div class="hb-cuerpo">${cuerpo || `<p class="hint">${H.vacio}</p>`}</div>` +
    `<div class="hb-pie"><button class="mini fuerte" id="hbusar"${puede ? "" : " disabled"}>${puede ? esc(H.usar(c.nombre)) : H.eligeUna}</button></div>`;
  if (html !== ultimo) { box.innerHTML = html; ultimo = html; }
}

export function wireHabilidades() {
  const box = panel();
  if (!box) return;
  box.addEventListener("click", ev => {
    if (ev.target.closest("#hbcerrar")) { cerrarHabilidades(); return; }
    const lista = tarjetas();
    if (ev.target.closest("#hbusar")) {
      const c = lista.find(x => x.k === elegida);
      if (c && !c.no && c.accion) { cerrarHabilidades(); c.accion(); }
      return;
    }
    const tb = ev.target.closest(".hb-tab");
    if (tb) { seccion = tb.dataset.sec; elegida = null; renderHabilidades(); return; }
    const b = ev.target.closest(".hb-card");
    if (!b) return;
    const c = lista.find(x => x.k === b.dataset.k);
    if (!c || c.info) return;
    if (c.arma) { if (!c.no) c.accion(); return; }      // el arma se cambia al instante (la ficha vuelve a dibujarse)
    if (c.no) { elegida = c.k; renderHabilidades(); return; }
    if (elegida === c.k) { cerrarHabilidades(); c.accion(); return; }   // segundo toque: la usa
    elegida = c.k; renderHabilidades();
  });
  // un toque fuera del panel lo cierra
  document.addEventListener("pointerdown", ev => {
    if (abierto && !ev.target.closest("#habpanel, [data-habilidades]")) cerrarHabilidades();
  });
}

/**
 * El agente seleccionado, en la franja de arriba (index.html #agentesel): una placa delgada con el retrato en un
 * escudo, el nombre, los PA (●●○), las heridas, los atributos con icono, el perfil del arma en mano y unos iconos
 * pequeños de sus habilidades y acciones únicas. Tocar el retrato abre la ficha completa (ficha.js); tocar un icono
 * muestra su explicación en una etiqueta debajo (#mtip), que se va sola o al tocar fuera.
 *
 * Solo lee el estado (state.sel, la ficha de reglas y las acciones únicas de habilidades.js): no decide nada.
 */
import { state } from '../state.js';
import { T, G, pulg } from '../i18n/es.js';
import { TEAMCOL, WPN } from '../config.js';
import { KINDS } from '../engine/world.js';
import { effHit, isInjured } from '../engine/dice.js';
import { RULES } from '../rules/index.js';
import { retrato } from '../view3d/units.js';
import { activables } from './habilidades.js';
import { ICONO } from './iconos.js';

const A = T.agenteSel;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// lo que explica cada icono, por su clave (se rellena al dibujar)
let tips = {};

// los PA: llenos los libres, vacíos los gastados
export const pipsPA = (libres, total) => Array.from({ length: total }, (_, i) => `<i class="${i < libres ? "on" : ""}"></i>`).join("");
const tramo = pct => pct <= 33 ? "crit" : pct <= 66 ? "dano" : "";

function iconos(op, perfil) {
  const fuera = [];
  for (const c of activables()) {
    if (c.sec !== "unicas") continue;
    fuera.push({ k: c.k, ico: ICONO.habilidad, cls: c.no ? "no" : "", titulo: c.nombre + (c.pa !== undefined ? ` · ${c.pa} ${G.pa.abrev}` : ""), texto: c.desc || c.estado || "" });
  }
  for (const [i, r] of (T.fichaDatos.reglasAgente[perfil.comando + ":" + perfil.clave] || []).entries())
    fuera.push({ k: "r" + i, ico: ICONO.calavera, cls: "regla", titulo: r[0], texto: r[1] + (r[2] ? " " + T.fichaDatos.noImplementada : "") });
  return fuera;
}
// caben MAX iconos; si hay más, los primeros MAX-1 y un «+N» que abre la ficha completa (ahí están todos)
const MAX = 5;

export function renderAgenteSel() {
  const box = document.getElementById("agentesel");
  if (!box) return;
  const op = state.sel && state.sel.alive && state.sel.deployed !== false ? state.sel : null;
  document.body.classList.toggle("con-agente", !!op);
  box.hidden = false;
  box.classList.toggle("vacio", !op);
  // sin agente, la placa muestra la pista de la jugada (dom.js, hint): la franja no cambia de alto al seleccionar
  if (!op) { const p = pistaActual(); const html = `<p class="as-vacio" aria-hidden="true">${esc(p)}</p>`; if (box._html !== html) { box.innerHTML = html; box._html = html; ocultarTip(); } return; }
  const perfil = KINDS[op.kind] || {}, r = retrato(op), w = WPN[op.weapon];
  const pct = Math.max(0, Math.min(100, Math.round(100 * op.wounds / op.maxW)));
  const libres = Math.max(0, op.ap), total = Math.max(op.apl, op.ap);
  const cara = r ? `<img src="${esc(r)}" alt="" draggable="false">` : `<span class="as-letra">${esc(op.id)}</span>`;
  const orden = RULES.orders && (op.order === "engage" || op.order === "conceal")
    ? `<span class="as-orden ${op.order}" title="${esc(T.ordenColor[op.order])}" aria-label="${esc(T.ordenColor[op.order])}">${op.order === "engage" ? ICONO.trabarse : ICONO.ocultarse}</span>` : "";
  const estados = [isInjured(op) ? `<em class="lesion">${esc(T.acciones.fichaHud.lesionado)}</em>` : "", !op.ready ? `<em class="usado">${esc(T.acciones.fichaHud.activado)}</em>` : ""].join("");
  tips = {};
  const todos = iconos(op, perfil), ics = todos.length > MAX ? todos.slice(0, MAX - 1) : todos, resto = todos.length - ics.length;
  for (const c of ics) tips[c.k] = c;
  if (w) tips.arma = { titulo: w.name, texto: [w.type === "R" ? T.fichaDatos.distancia : T.fichaDatos.combate, w.rules.length ? T.ficha.reglas(w.rules) : ""].filter(Boolean).join(" · ") };
  const arma = w ? `<button class="as-arma" data-tip="arma" aria-label="${esc(A.armaAria(w.name))}">${w.type === "R" ? ICONO.distancia : ICONO.cuerpo}` +
    `<span class="as-wn">${esc(w.name)}</span><span class="as-wp"><b>${w.atk}</b>${A.ataques}<b>${effHit(op, w)}+</b><b>${w.dmgN}/${w.dmgC}</b></span></button>` : "";
  const html =
    `<button class="as-retrato verficha" style="--eq:${TEAMCOL[op.team]}" aria-label="${esc(A.verFicha(op.name))}" title="${esc(A.verFicha(op.name))}">${cara}<span class="as-id">${esc(op.id)}</span></button>` +
    `<div class="as-cuerpo">` +
      `<div class="as-f1 verficha" title="${esc(A.verFicha(op.name))}"><b class="as-nom">${esc(op.name)}</b>${perfil.lider ? `<span class="as-lider">${esc(T.fichaDatos.lider)}</span>` : ""}${orden}${estados}</div>` +
      `<div class="as-f2 verficha"><span class="as-pa${op.ready ? "" : " usado"}" title="${esc(T.acciones.paTitulo(libres, op.apl))}" aria-label="${esc(T.acciones.paTitulo(libres, op.apl))}">${pipsPA(libres, total)}</span>` +
        `<span class="as-h" aria-label="${esc(A.heridasAria(op.wounds, op.maxW))}"><span class="as-barra"><i class="${tramo(pct)}" style="width:${pct}%"></i></span><b>${op.wounds}/${op.maxW}</b></span></div>` +
      `<div class="as-f3"><span class="as-st" title="${esc(G.movimiento.es)}">${ICONO.statMov}<b>${pulg(RULES.moves.primary.allow(op))}</b></span>` +
        `<span class="as-st" title="${esc(G.salvacion.es)}">${ICONO.statSalv}<b>${op.save}+</b></span>${arma}` +
        (ics.length ? `<span class="as-ics">${ics.map(c => `<button class="as-ic ${c.cls}" data-tip="${esc(c.k)}" aria-label="${esc(c.titulo)}">${c.ico}</button>`).join("")}` +
          (resto ? `<button class="as-ic mas verficha" aria-label="${esc(A.masIconos(resto))}" title="${esc(A.masIconos(resto))}">+${resto}</button>` : "") + `</span>` : "") +
      `</div></div>` +
    `<button class="as-x" data-press="quitarsel" aria-label="${esc(T.acciones.deseleccionarTitulo)}" title="${esc(T.acciones.deseleccionarTitulo)}">${ICONO.cerrar}</button>`;
  if (box._html !== html) { box.innerHTML = html; box._html = html; ocultarTip(); }
}

// la pista de la jugada que escribió dom.js en #hint
function pistaActual() { const h = document.getElementById("hint"); return (h && h.textContent) || T.ayuda.inicio; }

function ocultarTip() { const t = document.getElementById("mtip"); if (t && !t.hidden) t.hidden = true; }
let tipT = null;
function mostrarTip(b) {
  const t = document.getElementById("mtip"), c = tips[b.dataset.tip];
  if (!t || !c) return;
  if (!t.hidden && t.dataset.de === b.dataset.tip) { ocultarTip(); return; }
  t.innerHTML = `<b>${esc(c.titulo)}</b>${c.texto ? `<span>${esc(c.texto)}</span>` : ""}`;
  t.dataset.de = b.dataset.tip;
  t.hidden = false;
  const f = t.parentElement.getBoundingClientRect(), r = b.getBoundingClientRect();
  t.style.left = Math.max(6, Math.min(f.width - t.offsetWidth - 6, r.left - f.left + r.width / 2 - t.offsetWidth / 2)) + "px";
  t.style.top = (r.bottom - f.top + 6) + "px";
  clearTimeout(tipT);
  tipT = setTimeout(ocultarTip, 7000);
}

export function wireAgenteSel() {
  const box = document.getElementById("agentesel");
  if (!box) return;
  box.addEventListener("click", ev => {
    const tip = ev.target.closest("[data-tip]");
    if (tip) { mostrarTip(tip); return; }
    const p = ev.target.closest("[data-press]");
    if (p) { const src = document.getElementById(p.dataset.press); if (src) src.click(); }
  });
  document.addEventListener("pointerdown", ev => { if (!ev.target.closest("#mtip, [data-tip]")) ocultarTip(); });
}

/**
 * Tira de agentes por activar (modo horizontal del teléfono, body.apaisado): arriba a la izquierda, una
 * miniatura redonda por cada agente del bando activo que aún no se ha activado en este punto de inflexión.
 * No implica orden: cada jugador elige cuál activa. El agente en activación va primero y marcado «Activo»;
 * los ya usados (apostado → usado) desaparecen de la tira. Tocar una miniatura selecciona a ese agente y
 * centra el mapa 2D en él. Usa el estado que ya existe (op.ready, op.used, state.sel); no cambia reglas.
 */
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { TEAMCOL, TEAMNAME } from '../config.js';
import { OPS } from '../engine/world.js';
import { isInjured } from '../engine/dice.js';
import { retrato, teamOf } from '../view3d/units.js';
import { alternasObligatorias, bandoEnTurno } from './turno.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let ultimo = "", alElegir = () => {}, alPlegar = () => {};
export const alPlegarPendientes = fn => { alPlegar = fn; };
export const wirePendientes = fn => {
  alElegir = fn;
  const box = document.getElementById("pendientes");
  if (box) box.addEventListener("click", ev => {
    if (ev.target.closest("#plegarpend")) { alPlegar(); return; } const b = ev.target.closest("button[data-oid]"); if (b) alElegir(b.dataset.oid); });
};

// el bando que se ve: el del agente seleccionado; si no, el que tiene el turno; si no, el primero
function bando() {
  if (state.sel) return state.sel.team;
  return alternasObligatorias() ? bandoEnTurno() : 0;
}
// «activando»: seleccionado y aún sin usar, o con acciones a medias (igual que hud.js)
const activando = op => op.ready && ((state.sel && state.sel.id === op.id) || op.used.length > 0);

export function renderPendientes() {
  const box = document.getElementById("pendientes");
  if (!box) return;
  if (!document.body.classList.contains("apaisado") || OPS.some(o => o.deployed === false)) {
    if (ultimo !== "") { box.innerHTML = ""; ultimo = ""; }
    box.hidden = true; return;
  }
  const lado = bando();
  const lista = OPS.filter(o => o.team === lado && o.alive && o.deployed !== false && o.ready)
    .sort((a, b) => activando(b) - activando(a));
  if (!lista.length) { box.hidden = true; ultimo = ""; box.innerHTML = ""; return; }
  const nombre = (teamOf(lado) && teamOf(lado).name) || TEAMNAME[lado];
  const html = lista.map(o => {
    const r = retrato(o), act = activando(o), pct = Math.max(0, Math.round(100 * o.wounds / o.maxW));
    const cara = r ? `<img class="pe-cara" src="${r}" alt="">` : `<span class="pe-cara pe-letra">${esc(o.id)}</span>`;
    return `<button class="pe${act ? " activo" : ""}" data-oid="${esc(o.id)}" style="--tc:${TEAMCOL[o.team]}" aria-label="${esc(o.id + " " + o.name)}${act ? ", " + T.pendientes.activo : ""}" title="${esc(o.name)}">` +
      `${cara}<span class="pe-barra"><i class="${isInjured(o) ? "herido" : ""}" style="width:${pct}%"></i></span>` +
      (act ? `<small>${T.pendientes.activo}</small>` : "") + `</button>`;
  }).join("");
  const asa = `<button class="asa-pend" id="plegarpend" aria-label="${T.apaisadoHud.plegarPend}" title="${T.apaisadoHud.plegarPend}">${document.body.classList.contains("pend-plegada") ? "▸" : "◂"}</button>`;
  const todo = asa + `<div class="pe-lista" role="group" aria-label="${esc(T.pendientes.titulo(nombre))}">${html}</div>`;
  box.hidden = false;
  if (todo !== ultimo) { box.innerHTML = todo; ultimo = todo; }
}

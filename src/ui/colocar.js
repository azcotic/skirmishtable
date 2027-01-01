/**
 * Colocar algo en el mapa siempre se confirma: el primer toque lo enseña donde quedaría (state.propuesta, lo dibuja board.js), tocar otro
 * punto lo mueve, y la barra de abajo lo coloca o vuelve atrás. Hasta «Colocar» no se gasta nada (ni PM, ni PA, ni usos).
 *
 * Cada cosa que se coloca registra su modo (state.mode) con registrarColocacion:
 *   tipo: marcador que se dibuja (src/game/marcadores.js), o función; nombre(): cómo se llama
 *   valida(x, y): null, o el motivo por el que ahí no se puede
 *   alcance(): círculo { x, y, r } donde se puede (opcional); zonas(): cuadros [x, y, ancho, alto] donde vale (opcional)
 *   ajusta(x, y): el punto exacto donde quedaría (opcional); forma(): { r… } si no mide lo de su tipo (opcional)
 *   puedeGirar(), girar() y repite(x, y): el botón que cambia hacia dónde mira sin mover el punto (opcional); detalle(): qué va a pasar (opcional)
 *   hacer(x, y): colocarlo de verdad; volver(): dejarlo sin gastar nada; coste(): «1 PA», «1 PM»… (opcional)
 */
import { state } from '../state.js';
import { T } from '../i18n/es.js';
import { TIPOS } from '../game/marcadores.js';
import { ICONO } from './iconos.js';
import { setModoEspecial } from './acciones.js';
import { renderAll } from './board.js';
import { vibrar } from './tacto.js';

const MODOS = {};
export const registrarColocacion = (modo, def) => { MODOS[modo] = def; };
const actual = () => state.propuesta ? MODOS[state.propuesta.modo] : MODOS[state.mode];
export const colocando = () => !!actual();
// hasta dónde se puede colocar: { x, y, r } o null (lo dibuja board.js)
export const alcanceColocacion = () => { const m = actual(); return m && m.alcance ? m.alcance() : null; };
export const zonasColocacion = () => { const m = actual(); return m && m.zonas ? m.zonas() : null; };
const esc = s => String(s ?? "").replace(/<[^>]+>/g, "").replace(/&(?!\w+;)/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const val = v => typeof v === "function" ? v() : v;

export function proponer(modo, x, y, extra = {}) {
  const m = MODOS[modo];
  if (!m) return false;
  const t = val(m.tipo), base = TIPOS[t] || {};
  if (m.ajusta) [x, y] = m.ajusta(x, y);
  state.propuesta = { modo, tipo: t, x, y, r: base.r, largo: base.largo, ...(m.forma ? m.forma() : {}), ...extra };
  state.propuesta.no = m.valida ? m.valida(x, y) || null : null;
  renderAll();
  return true;
}
// Un toque en el mapa 2D con algo por colocar. true si el toque era para esto
export function tocarColocacion(x, y) {
  const m = MODOS[state.mode];
  return m ? proponer(state.mode, x, y) : false;
}
function confirmar() {
  const p = state.propuesta, m = p && MODOS[p.modo];
  if (!m || p.no) return;
  state.propuesta = null;
  vibrar(15);
  m.hacer(p.x, p.y, p);
  renderAll();
}
// Volver sin gastar nada (el botón, o Escape). false si no había nada por colocar
export function volverColocacion() {
  const m = actual();
  if (!m) return false;
  state.propuesta = null;
  m.volver();
  renderAll();
  return true;
}

export function wireColocar() {
  setModoEspecial({
    html() {
      const m = actual(), C = T.colocar;
      if (!m) { state.propuesta = null; return null; }
      const p = state.propuesta && MODOS[state.propuesta.modo] === m ? state.propuesta : null, coste = m.coste ? m.coste() : "";
      const detalle = !p ? C.toca : p.no || (m.detalle && m.detalle()) || (coste ? C.cuesta(coste) : C.mueve), orienta = !!p && !!m.puedeGirar && m.puedeGirar();
      return `<div class="de-fila"><div class="de-info${p && p.no ? " mal" : ""}" aria-live="polite"><b>${esc(val(m.nombre))}</b><small>${esc(detalle)}</small></div>` +
        `<button class="accion de-no" data-esp="col:no" aria-label="${esc(C.volver)}">${ICONO.volver}<small>${esc(C.volver)}</small></button>` +
        (orienta || (p && m.girar && p.largo && p.tipo !== "escalera") ? `<button class="accion de-no" data-esp="col:giro" aria-label="${esc(orienta ? T.exoditas.orientar : C.girar)}">${ICONO.girar}<small>${esc(orienta ? T.exoditas.orientar : C.girar)}</small></button>` : "") +
        (p ? `<button class="accion de-si" data-esp="col:si"${p.no ? " disabled" : ""}>${ICONO.ok}<b>${esc(C.colocar)}</b></button>` : "") + `</div>`;
    },
    click(b) {
      if (b.dataset.esp === "col:si") confirmar();
      else if (b.dataset.esp === "col:no") volverColocacion();
      else if (b.dataset.esp === "col:giro") { const m = actual(), p = state.propuesta; if (m && p) { m.girar(); m.repite(p.x, p.y); } }
    },
  });
}

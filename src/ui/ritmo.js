/**
 * El ritmo del turno de la computadora: Normal, Rápida o Saltar (⚙ y, durante su turno, tres botones en la barra de mando, que
 * entonces no tiene acciones que mostrar: el tablero queda libre).
 */
import { T } from '../i18n/es.js';
import { renderAcciones, setModoEspecial } from './acciones.js';
import { control } from './control.js';
import { onOptionChange, options, setOption } from './options.js';

const FACTOR = { x1: 1, x2: 0.45, saltar: 0 };
const ICO = { x1: "M7 4v16l12-8z", x2: "M3 5v14l9-7zM12 5v14l9-7z", saltar: "M3 5v14l7-7zM10 5v14l7-7zM18 5h3v14h-3z" };
export const saltandoIA = () => control.jugando && options.velocidadIA === "saltar";

// Las pausas de la computadora entre un paso y otro. Al tocar «Saltar» se cortan las que estén en marcha.
const pendientes = new Set();
export function esperar(ms) {
  const f = Math.min(FACTOR[options.velocidadIA] ?? 1, control.saltando ? FACTOR.x2 : 1);
  if (!f) return Promise.resolve();
  return new Promise(r => { const fin = () => { clearTimeout(t); pendientes.delete(fin); r(); }, t = setTimeout(fin, ms * f); pendientes.add(fin); });
}

function botones() {
  if (!control.jugando) return null;
  const R = T.ritmo, actual = control.saltando && options.velocidadIA === "x1" ? "x2" : options.velocidadIA;
  return `<div class="rt-vel" role="group" aria-label="${R.titulo}">` + Object.keys(FACTOR).map(v =>
    `<button class="accion${actual === v ? " active" : ""}" data-esp="${v}" aria-pressed="${actual === v}" title="${R.ayuda[v]}">` +
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[v]}"/></svg><span class="ac-txt">${R[v]}</span></button>`).join("") + `</div>`;
}
// alSaltar: lo que hay que terminar de golpe (la escena de combate, las fichas en camino); lo pasa ia.js
export function wireRitmo(alSaltar) {
  setModoEspecial({ html: botones, click: b => setOption("velocidadIA", b.dataset.esp) });
  onOptionChange(k => {
    if (k !== "velocidadIA") return;
    if (saltandoIA()) { alSaltar(); for (const f of [...pendientes]) f(); }
    renderAcciones();
  });
}

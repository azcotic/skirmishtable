/**
 * Vibración breve del teléfono (⚙ Vibración). Sin importar nada de la partida, para no crear ciclos. Donde el navegador no
 * sabe vibrar (iPhone, escritorio) no hace nada.
 */
import { options } from './options.js';

export function vibrar(patron) {
  if (options.vibracion !== "si" || typeof navigator === "undefined" || !navigator.vibrate) return;
  try { navigator.vibrate(patron); } catch (e) { /* el navegador no lo permite */ }
}
// los botones que confirman algo (los demás no vibran)
const CONFIRMAN = '.accion.principal, .accion.fin, [data-press="shootbtn"], [data-press="fightbtn"], .re-ok, .tar-si, .topc, .du-confirmar';
export function wireTacto() {
  document.addEventListener("click", ev => {
    if (ev.isTrusted && ev.target.closest && ev.target.closest(CONFIRMAN)) vibrar(12);
  }, true);
}

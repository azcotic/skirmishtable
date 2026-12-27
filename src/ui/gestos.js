/**
 * Un único punto para soltar todos los gestos a medias cuando la página pierde el foco, se oculta (cambio de app,
 * notificación, bloqueo) o un puntero pierde su captura: sin esto un dedo «fantasma» deja el mapa en modo pellizco,
 * un arrastre armado, el HUD casi invisible o la cámara 3D bloqueada. No importa nada de la interfaz, a propósito:
 * cada módulo se apunta con alReiniciarGestos() y aquí no hay ciclos.
 */
const lista = [], alPerder = [];
export const alReiniciarGestos = fn => { lista.push(fn); };
// un puntero perdió su captura (p. ej. su ficha se redibujó): cada módulo suelta solo lo de ESE puntero; no se reinicia todo,
// porque la captura también se pierde al soltar normalmente o al redibujar la ficha que se arrastra
export const alPerderCaptura = fn => { alPerder.push(fn); };
export function reiniciarGestos() {
  for (const f of lista) { try { f(); } catch (e) { /* un módulo roto no impide soltar los demás */ } }
}
// Espera a que los dedos lleven un momento quietos: para el trabajo pesado que puede esperar (pintar retratos) sin dar tirones
let ultimoToque = -1e9;
export async function calma(ms = 700) {
  while (performance.now() - ultimoToque < ms) await new Promise(r => setTimeout(r, 250));
}
if (typeof window !== "undefined") {
  for (const t of ["pointerdown", "pointermove", "wheel"]) window.addEventListener(t, () => { ultimoToque = performance.now(); }, { passive: true, capture: true });
  window.addEventListener("blur", reiniciarGestos);
  document.addEventListener("visibilitychange", () => { if (document.hidden) reiniciarGestos(); });
  document.addEventListener("lostpointercapture", ev => { for (const f of alPerder) { try { f(ev.pointerId); } catch (e) { /* ver arriba */ } } }, true);
}

/**
 * Orientación del teléfono. El HUD de la partida es uno solo y se reacomoda con CSS (src/hud.css); aquí solo quedan las
 * clases que usa el mapa 2D para decidir su giro (vista2d.js) y la opción «Orientación» (options.js):
 *   · body.apaisado: teléfono acostado (pantalla de poco alto) con la opción en Automático u Horizontal: el mapa va sin giro;
 *   · body.vertical: teléfono de pie: el mapa gira para llenar la pantalla alta.
 * Con la opción en Horizontal y el teléfono de pie, se avisa una vez de que conviene girarlo.
 * Además: reencuadrar la mesa cuando cambia su caja, el botón único de dados y cerrar la hoja al tocar fuera.
 */
import { T } from '../i18n/es.js';
import { options, onOptionChange } from './options.js';
import { aviso } from './dom.js';
import { cerrarHoja } from './sidepanel.js';
import { cerrarMenu } from './menuunico.js';
import { renderAll } from './board.js';
import { alternarDados } from './dadounico.js';

const ACOSTADO = typeof matchMedia === "function" ? matchMedia("(orientation: landscape) and (max-height: 500px)") : { matches: false, addEventListener() {} };
const DE_PIE = typeof matchMedia === "function" ? matchMedia("(orientation: portrait) and (max-width: 699px)") : { matches: false, addEventListener() {} };
let avisado = false, listo = false;   // listo: tras el primer ajuste (aún no hay mapa dibujado)

// "auto" y "horizontal": con la pantalla acostada y de poco alto; "vertical": nunca
export const esApaisado = () => options.orientacion !== "vertical" && ACOSTADO.matches;
export const esVertical = () => DE_PIE.matches && !esApaisado();

function ajustar() {
  const antes = document.body.className;
  document.body.classList.toggle("apaisado", esApaisado());
  document.body.classList.toggle("vertical", esVertical());
  if (options.orientacion === "horizontal" && DE_PIE.matches) {
    if (!avisado) { avisado = true; aviso(T.opciones.orientacion.avisoGirar, false, { siempre: true, ms: 6000, clave: "girar" }); }
  } else avisado = false;
  if (antes !== document.body.className) { cerrarMenu(); if (listo) renderAll(); window.dispatchEvent(new Event("resize")); }   // el mapa revisa su giro
}

// La mesa ocupa la caja que le dejan la franja y la barra de mando (hud.css). Cuando esa caja cambia de tamaño (la placa
// del agente, la lista de despliegue, la barra de grabación), el mapa 2D y la mesa 3D se reencuadran: ambos escuchan
// «resize» de la ventana. También se guarda el alto de la franja (--alto-franja) para los avisos y los paneles laterales.
function vigilarMesa() {
  const stage = document.querySelector(".stage"), franja = document.getElementById("franja");
  if (typeof ResizeObserver !== "function" || !stage) return;
  let w = 0, h = 0, pend = false;
  new ResizeObserver(() => {
    if (franja) document.documentElement.style.setProperty("--alto-franja", Math.round(franja.getBoundingClientRect().bottom) + "px");
    const r = stage.getBoundingClientRect();
    if ((Math.round(r.width) === w && Math.round(r.height) === h) || pend) return;
    w = Math.round(r.width); h = Math.round(r.height); pend = true;
    requestAnimationFrame(() => { pend = false; window.dispatchEvent(new Event("resize")); });
  }).observe(stage);
  if (franja) new ResizeObserver(() => document.documentElement.style.setProperty("--alto-franja", Math.round(franja.getBoundingClientRect().bottom) + "px")).observe(franja);
  // los avisos salen en el sitio de la placa del agente (hud.css): nunca sobre la mesa
  const placa = document.getElementById("agentesel");
  const medirPlaca = () => {
    const r = placa.getBoundingClientRect(), st = document.documentElement.style;
    if (!r.width) { for (const k of ["--av-x", "--av-y", "--av-w", "--av-h"]) st.removeProperty(k); return; }   // fuera de la partida
    st.setProperty("--av-x", Math.round(r.left) + "px"); st.setProperty("--av-y", Math.round(r.top) + "px");
    st.setProperty("--av-w", Math.round(r.width) + "px"); st.setProperty("--av-h", Math.round(r.height) + "px");
  };
  if (placa) { new ResizeObserver(medirPlaca).observe(placa); window.addEventListener("resize", medirPlaca); }
}

export function wireApaisado() {
  vigilarMesa();
  const dado = document.getElementById("dadoflot");
  if (dado) dado.onclick = alternarDados;
  // la hoja de paneles flota sobre la mesa: un toque fuera la cierra
  document.addEventListener("pointerdown", ev => {
    if (!document.querySelector(".main.hoja-abierta")) return;
    if (ev.target.closest("#sidepanel, #menuhud, #registrobtn, dialog, #avisos")) return;
    cerrarHoja();
  });
  ACOSTADO.addEventListener("change", ajustar);
  DE_PIE.addEventListener("change", ajustar);
  onOptionChange(k => { if (k !== "orientacion") return; ajustar(); window.dispatchEvent(new Event("resize")); });   // también cambia el giro del mapa (Vertical)
  ajustar();
  listo = true;
}

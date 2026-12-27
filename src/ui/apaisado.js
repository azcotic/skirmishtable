/**
 * Teléfono acostado (opción "Orientación" = Automático u Horizontal, src/ui/options.js; Vertical lo desactiva).
 * Con la opción activa y la pantalla acostada y de poco alto, el cuerpo lleva la clase .apaisado
 * (styles.css): el tablero ocupa toda la pantalla y cada cosa tiene su zona (docs/DISENO-UI.md):
 * arriba al centro el marcador, arriba a la derecha el menú único ☰ (menuunico.js: pestañas, vistas, zoom,
 * deshacer, descarga, dados y opciones), abajo al centro la barra de comandos y a la derecha el panel de
 * habilidades. Abajo a la izquierda no hay nada. El mapa 2D va sin giro (vista2d.js: deseaVertical).
 * Si el teléfono está de pie con la opción activa, solo se avisa una vez: el juego sigue con el diseño de siempre.
 */
import { T } from '../i18n/es.js';
import { options, onOptionChange } from './options.js';
import { aviso } from './dom.js';
import { cerrarHoja } from './sidepanel.js';
import { renderAcciones } from './acciones.js';
import { cerrarMenu } from './menuunico.js';
import { renderAll } from './board.js';
import { alReiniciarGestos } from './gestos.js';
import { alternarDados } from './dadounico.js';

const ACOSTADO = typeof matchMedia === "function" ? matchMedia("(orientation: landscape) and (max-height: 500px)") : { matches: false, addEventListener() {} };
const DE_PIE = typeof matchMedia === "function" ? matchMedia("(orientation: portrait) and (max-width: 699px)") : { matches: false, addEventListener() {} };
let avisado = false, listo = false;   // listo: tras el primer ajuste (aún no hay mapa dibujado)

// "auto" y "horizontal": con la pantalla acostada y de poco alto; "vertical": nunca
export const esApaisado = () => options.orientacion !== "vertical" && ACOSTADO.matches;

// Teléfono de pie (body.vertical): arriba una sola franja con la fila de iniciativa y sus retratos (hud.js), el
// marcador colgando de ella y el mismo menú ☰ del modo acostado (menuunico.js: vistas, pestañas, descarga, opciones);
// el tablero a pantalla completa, abajo a la izquierda la tarjeta del agente y abajo a la derecha el abanico de
// acciones (acciones.js). Las pestañas (agente, registro, misión, más) se abren desde el ☰ y salen en la hoja.
export const esVertical = () => DE_PIE.matches && !esApaisado();

function ajustar() {
  const antes = document.body.classList.contains("apaisado"), antesV = document.body.classList.contains("vertical");
  document.body.classList.toggle("apaisado", esApaisado());
  document.body.classList.toggle("vertical", esVertical());
  if (antesV !== document.body.classList.contains("vertical")) { cerrarMenu(); renderAcciones(); if (listo) renderAll(); }
  if (options.orientacion === "horizontal" && DE_PIE.matches) {
    if (!avisado) { avisado = true; aviso(T.opciones.orientacion.avisoGirar, false, { siempre: true, ms: 6000, clave: "girar" }); }
  } else avisado = false;
  if (antes !== document.body.classList.contains("apaisado")) { cerrarMenu(); if (listo) renderAll(); renderAcciones(); window.dispatchEvent(new Event("resize")); }   // renderAll: los colores de bando y de orden cambian con el modo; el mapa y la mesa 3D se ajustan
}

const KEY = "skirmishtable.hudplegado";   // {desp}: la lista de despliegue plegada
let plegado = { desp: false };
try { plegado = { ...plegado, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* sin almacenamiento: empieza desplegado */ }
function aplicarPlegado() {
  document.body.classList.toggle("desp-plegada", !!plegado.desp);
  const pd = document.getElementById("plegardesp");
  if (pd) pd.setAttribute("aria-expanded", String(!plegado.desp));
  try { localStorage.setItem(KEY, JSON.stringify({ desp: !!plegado.desp })); } catch (e) { /* ventana privada: no se recuerda */ }
}

export function wireApaisado() {
  aplicarPlegado();
  const pdb = document.getElementById("plegardesp");
  if (pdb) pdb.onclick = () => { plegado.desp = !plegado.desp; aplicarPlegado(); };
  const dado = document.getElementById("dadoflot");
  if (dado) dado.onclick = alternarDados;
  // al arrastrar o hacer zoom en el mapa, el HUD se desvanece (y deja pasar los toques) hasta soltar
  const stage = document.querySelector(".stage");
  if (stage) {
    let t = null;
    let seguro = null;   // temporizador de seguridad: si se pierde el pointerup, el HUD vuelve solo a los ~3 s
    const quieto = on => {
      clearTimeout(t); clearTimeout(seguro);
      if (on) { document.body.classList.add("hud-quieto"); seguro = setTimeout(() => document.body.classList.remove("hud-quieto"), 3000); }
      else t = setTimeout(() => document.body.classList.remove("hud-quieto"), 150);
    };
    alReiniciarGestos(() => { clearTimeout(t); clearTimeout(seguro); document.body.classList.remove("hud-quieto"); });
    stage.addEventListener("pointerdown", ev => { if (!ev.target.closest(".duelo button, .du-etq, .habpanel, .hud, .scards, .dicedock")) quieto(true); });   // los botones del HUD no lo apagan
    window.addEventListener("pointermove", () => { if (seguro && document.body.classList.contains("hud-quieto")) { clearTimeout(seguro); seguro = setTimeout(() => document.body.classList.remove("hud-quieto"), 3000); } }, { passive: true });
    window.addEventListener("pointerup", () => quieto(false));
    window.addEventListener("pointercancel", () => quieto(false));
    stage.addEventListener("wheel", () => { quieto(true); quieto(false); t = setTimeout(() => document.body.classList.remove("hud-quieto"), 600); }, { passive: true });
  }
  // la hoja de pestañas es un panel flotante: un toque fuera la cierra
  document.addEventListener("pointerdown", ev => {
    if (!document.body.classList.contains("apaisado") || !document.querySelector(".main.hoja-abierta")) return;
    if (ev.target.closest("#sidepanel, #menuhud, dialog, #avisos")) return;
    cerrarHoja();
  });
  ACOSTADO.addEventListener("change", ajustar);
  DE_PIE.addEventListener("change", ajustar);
  onOptionChange(k => { if (k !== "orientacion") return; ajustar(); window.dispatchEvent(new Event("resize")); });   // también cambia el giro del mapa (Vertical)
  ajustar();
  listo = true;
}

/**
 * Teléfono acostado (opción "Orientación" = Horizontal, src/ui/options.js).
 * Con la opción activa y la pantalla acostada y de poco alto, el cuerpo lleva la clase .apaisado
 * (styles.css): el tablero ocupa todo el alto a la izquierda y el pulgar encuentra la barra superior,
 * la pista, las acciones y las pestañas en una columna a la derecha. El mapa 2D va sin giro
 * (vista2d.js: deseaVertical). Si el teléfono está de pie con la opción activa, solo se avisa una vez:
 * el juego sigue con el diseño de siempre.
 */
import { T } from '../i18n/es.js';
import { options, onOptionChange } from './options.js';
import { aviso } from './dom.js';
import { cerrarHoja } from './sidepanel.js';
import { renderPendientes, alPlegarPendientes } from './pendientes.js';
import { renderAcciones } from './acciones.js';

const ACOSTADO = typeof matchMedia === "function" ? matchMedia("(orientation: landscape) and (max-height: 500px)") : { matches: false, addEventListener() {} };
const DE_PIE = typeof matchMedia === "function" ? matchMedia("(orientation: portrait) and (max-width: 699px)") : { matches: false, addEventListener() {} };
let avisado = false;

export const esApaisado = () => options.orientacion === "horizontal" && ACOSTADO.matches;

function ajustar() {
  const antes = document.body.classList.contains("apaisado");
  document.body.classList.toggle("apaisado", esApaisado());
  if (options.orientacion === "horizontal" && DE_PIE.matches) {
    if (!avisado) { avisado = true; aviso(T.opciones.orientacion.avisoGirar, false, { siempre: true, ms: 6000, clave: "girar" }); }
  } else avisado = false;
  if (antes !== document.body.classList.contains("apaisado")) { renderPendientes(); renderAcciones(); window.dispatchEvent(new Event("resize")); }   // la tira de pendientes, el mapa y la mesa 3D se ajustan
}

const KEY = "skirmishtable.hudplegado";   // {pend, inf, desp}: qué asas están plegadas
let plegado = { pend: false, inf: false, desp: false };
try { plegado = { ...plegado, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* sin almacenamiento: empieza desplegado */ }
function aplicarPlegado() {
  document.body.classList.toggle("pend-plegada", !!plegado.pend);
  document.body.classList.toggle("inf-plegada", !!plegado.inf);
  document.body.classList.toggle("desp-plegada", !!plegado.desp);
  const pd = document.getElementById("plegardesp");
  if (pd) pd.setAttribute("aria-expanded", String(!plegado.desp));
  const b = document.getElementById("plegarinf");
  if (b) b.setAttribute("aria-expanded", String(!plegado.inf));
  try { localStorage.setItem(KEY, JSON.stringify(plegado)); } catch (e) { /* ventana privada: no se recuerda */ }
  renderPendientes();
}

export function wireApaisado() {
  aplicarPlegado();
  alPlegarPendientes(() => { plegado.pend = !plegado.pend; aplicarPlegado(); });
  const pdb = document.getElementById("plegardesp");
  if (pdb) pdb.onclick = () => { plegado.desp = !plegado.desp; aplicarPlegado(); };
  const pi = document.getElementById("plegarinf");
  if (pi) pi.onclick = () => { plegado.inf = !plegado.inf; aplicarPlegado(); };
  // al arrastrar o hacer zoom en el mapa, el HUD se desvanece (y deja pasar los toques) hasta soltar
  const stage = document.querySelector(".stage");
  if (stage) {
    let t = null;
    const quieto = on => { clearTimeout(t); if (on) document.body.classList.add("hud-quieto"); else t = setTimeout(() => document.body.classList.remove("hud-quieto"), 150); };
    stage.addEventListener("pointerdown", ev => { if (!ev.target.closest(".pendientes, .duelo button, .du-etq, .habpanel, .hud, .scards, .dicedock")) quieto(true); });   // los botones del HUD no lo apagan
    window.addEventListener("pointerup", () => quieto(false));
    window.addEventListener("pointercancel", () => quieto(false));
    stage.addEventListener("wheel", () => { quieto(true); quieto(false); t = setTimeout(() => document.body.classList.remove("hud-quieto"), 600); }, { passive: true });
  }
  // deshacer a mano en la esquina (es el mismo botón del menú Más)
  const und = document.getElementById("undoflot");
  if (und) und.onclick = () => document.getElementById("undo").click();
  // la hoja de pestañas es un panel flotante: un toque fuera la cierra
  document.addEventListener("pointerdown", ev => {
    if (!document.body.classList.contains("apaisado") || !document.querySelector(".main.hoja-abierta")) return;
    if (ev.target.closest("#sidepanel, .hojatabs, dialog, #avisos")) return;
    cerrarHoja();
  });
  ACOSTADO.addEventListener("change", ajustar);
  DE_PIE.addEventListener("change", ajustar);
  onOptionChange(k => { if (k !== "orientacion") return; ajustar(); window.dispatchEvent(new Event("resize")); });   // también cambia el giro del mapa (Vertical)
  ajustar();
}

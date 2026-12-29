/**
 * The Options menu (header button → dialog): player preferences, remembered in this browser.
 * Add a setting by giving it a default in `options` and a row in OPTION_ROWS (a slider, or
 * `choices` for a drop-down).
 */
import { T } from '../i18n/es.js';
import { NIVELES, calidadActual, detectarCalidad, elegirNivel, nivelElegido } from '../view3d/calidad.js';
import { espacioMesa, liberarEspacioMesa } from '../view3d/models.js';

const KEY = "skirmishtable.options";
// panSpeed: WASD camera pan, × the base speed; cardLayout: the status cards on the table
// edges, as "chips" (a tab per card) or a "drawer" (one tab per side); idle: the selected
// miniature breathes and its ring moves on the 3D table — "auto" follows the quality level
// (calidad.js); off by default if the system asks for less motion
const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const options = {panSpeed: 1, cardLayout: "chips", idle: calm ? "off" : "auto", despliegue: "turnos", activaciones: "alternas", orientacion: "auto", objetivosColocables: "no", escenaCombate: "si",
  animaciones: calm ? "reducidas" : "si", vibracion: "si", velocidadIA: "x1", texturaMapa: "auto", contraste: 100, brillo: 100, penumbra: 36, sonido: "bajo", ambiente: "no"};
// only what the player set is stored, so a default (idle under reduced motion) stays a default
let stored = {};
try { stored = JSON.parse(localStorage.getItem(KEY)) || {}; Object.assign(options, stored); } catch (e) {}
if (typeof stored !== "object" || Array.isArray(stored)) stored = {};   // a hand-edited value must not break setOption
if (!(options.panSpeed >= 0.25 && options.panSpeed <= 3)) options.panSpeed = 1;   // a hand-edited or corrupt value must not NaN the camera
if (!["chips", "drawer"].includes(options.cardLayout)) options.cardLayout = "chips";
if (!["auto", "on", "off"].includes(options.idle)) options.idle = calm ? "off" : "auto";
if (!["turnos", "auto", "azar"].includes(options.despliegue)) options.despliegue = "turnos";
if (!["alternas", "libres"].includes(options.activaciones)) options.activaciones = "alternas";
if (!["auto", "vertical", "horizontal"].includes(options.orientacion)) options.orientacion = "auto";
if (!["no", "si"].includes(options.objetivosColocables)) options.objetivosColocables = "no";
if (!["no", "si"].includes(options.escenaCombate)) options.escenaCombate = "si";
if (!["si", "reducidas"].includes(options.animaciones)) options.animaciones = calm ? "reducidas" : "si";
if (!["si", "no"].includes(options.vibracion)) options.vibracion = "si";
if (!["no", "bajo", "alto"].includes(options.sonido)) options.sonido = "bajo";
if (!["no", "si"].includes(options.ambiente)) options.ambiente = "no";
if (!["auto", "si", "no"].includes(options.texturaMapa)) options.texturaMapa = "auto";
if (!["x1", "x2", "saltar"].includes(options.velocidadIA)) options.velocidadIA = "x1";
const hooks = [];
export const onOptionChange = fn => hooks.push(fn);
// la animación de las miniaturas, resuelta: en «auto», según el nivel de calidad
export const animacionMiniaturas = () => options.idle === "on" || (options.idle === "auto" && calidadActual().respiracion);
export function setOption(k, v) {
  options[k] = v; stored[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(stored)); } catch (e) { /* private window: just don't remember */ }
  const sel = document.getElementById(`opt-${k}`);   // cambiada desde fuera de ⚙ (la velocidad de la computadora)
  if (sel && sel.tagName === "SELECT") sel.value = v;
  for (const fn of hooks) fn(k);
}

const OPTION_ROWS = [
  {key: "sonido", label: T.opciones.sonido.label, help: T.opciones.sonido.help,
   choices: [["no", T.opciones.sonido.no], ["bajo", T.opciones.sonido.bajo], ["alto", T.opciones.sonido.alto]]},
  {key: "ambiente", label: T.opciones.ambiente.label, help: T.opciones.ambiente.help,
   choices: [["no", T.opciones.ambiente.no], ["si", T.opciones.ambiente.si]]},
  {key: "vibracion", label: T.opciones.vibracion.label, help: T.opciones.vibracion.help,
   choices: [["si", T.opciones.vibracion.si], ["no", T.opciones.vibracion.no]]},
  {key: "animaciones", label: T.opciones.animaciones.label, help: T.opciones.animaciones.help,
   choices: [["si", T.opciones.animaciones.si], ["reducidas", T.opciones.animaciones.reducidas]]},
  {key: "velocidadIA", label: T.opciones.velocidadIA.label, help: T.opciones.velocidadIA.help,
   choices: [["x1", T.opciones.velocidadIA.x1], ["x2", T.opciones.velocidadIA.x2], ["saltar", T.opciones.velocidadIA.saltar]]},
  {key: "escenaCombate", label: T.opciones.escenaCombate.label, help: T.opciones.escenaCombate.help,
   choices: [["si", T.opciones.escenaCombate.si], ["no", T.opciones.escenaCombate.no]]},
  {key: "objetivosColocables", label: T.opciones.objetivosColocables.label, help: T.opciones.objetivosColocables.help,
   choices: [["no", T.opciones.objetivosColocables.no], ["si", T.opciones.objetivosColocables.si]]},
  {key: "texturaMapa", label: T.opciones.texturaMapa.label, help: T.opciones.texturaMapa.help,
   choices: [["auto", T.opciones.texturaMapa.auto], ["si", T.opciones.texturaMapa.si], ["no", T.opciones.texturaMapa.no]]},
  {key: "orientacion", label: T.opciones.orientacion.label, help: T.opciones.orientacion.help,
   choices: [["auto", T.opciones.orientacion.auto], ["vertical", T.opciones.orientacion.vertical], ["horizontal", T.opciones.orientacion.horizontal]]},
  {key: "activaciones", label: T.opciones.activaciones.label, help: T.opciones.activaciones.help,
   choices: [["alternas", T.opciones.activaciones.alternas], ["libres", T.opciones.activaciones.libres]]},
  {key: "despliegue", label: T.opciones.despliegue.label, help: T.opciones.despliegue.help,
   choices: [["turnos", T.opciones.despliegue.turnos], ["auto", T.opciones.despliegue.auto], ["azar", T.opciones.despliegue.azar]]},
  {key: "panSpeed", label: T.opciones.panSpeed.label, help: T.opciones.panSpeed.help,
   min: 0.25, max: 3, step: 0.25, fmt: v => `${v}×`},
  {key: "cardLayout", label: T.opciones.cardLayout.label, help: T.opciones.cardLayout.help,
   choices: [["chips", T.opciones.cardLayout.chips], ["drawer", T.opciones.cardLayout.drawer]]},
  {key: "idle", label: T.opciones.idle.label, help: T.opciones.idle.help,
   choices: [["auto", T.opciones.idle.auto], ["on", T.opciones.idle.on], ["off", T.opciones.idle.off]]},
  // la calidad se guarda aparte (calidad.js): también la leen la mesa 3D y la carga de modelos
  {key: "calidad", label: T.opciones.calidad.label, help: T.opciones.calidad.help, get: nivelElegido, set: elegirNivel,
   choices: [["auto", T.opciones.calidad.auto(T.opciones.calidad[detectarCalidad()].toLowerCase())],
     ...Object.keys(NIVELES).map(k => [k, T.opciones.calidad[k]])]},
];

export function wireOptions() {
  const dlg = document.getElementById("options"), body = document.getElementById("optionrows");
  body.innerHTML = OPTION_ROWS.map(r => r.choices ? `<label class="optrow">
    <span class="optlabel">${r.label}</span>
    <select id="opt-${r.key}">${r.choices.map(([v, n]) => `<option value="${v}"${(r.get ? r.get() : options[r.key]) === v ? " selected" : ""}>${n}</option>`).join("")}</select>
    <span class="hint">${r.help}</span></label>` : `<label class="optrow">
    <span class="optlabel">${r.label} <b id="opt-${r.key}-v">${r.fmt(options[r.key])}</b></span>
    <input type="range" id="opt-${r.key}" min="${r.min}" max="${r.max}" step="${r.step}" value="${options[r.key]}">
    <span class="hint">${r.help}</span></label>`).join("");
  for (const r of OPTION_ROWS) {
    const input = document.getElementById(`opt-${r.key}`);
    if (r.set) { input.onchange = () => { r.set(input.value); for (const fn of hooks) fn(r.key); }; continue; }
    if (r.choices) { input.onchange = () => setOption(r.key, input.value); continue; }
    const out = document.getElementById(`opt-${r.key}-v`);
    input.oninput = () => { setOption(r.key, +input.value); out.textContent = r.fmt(+input.value); };
  }
  const mesa = wireMesaGuardada(body);
  document.getElementById("optionsbtn").onclick = () => { dlg.showModal(); mesa(); };
  document.getElementById("optionsclose").onclick = () => dlg.close();
  dlg.addEventListener("click", ev => { if (ev.target === dlg) dlg.close(); });   // a click on the backdrop
}

// Cuánto ocupa la mesa 3D guardada en este navegador y el botón para borrarla (docs/PLAN-2.0.md, 1.2). Devuelve la
// función que actualiza la cifra (al abrir Opciones).
function wireMesaGuardada(body) {
  const M = T.opciones.mesaGuardada, fila = document.createElement("div");
  fila.className = "optrow"; fila.id = "mesaguardada";
  fila.innerHTML = `<span class="optlabel">${M.titulo}</span><span class="hint" id="mesaguardada-txt"></span>
    <button class="mini" id="mesaguardada-liberar" type="button">${M.liberar}</button><span class="hint">${M.ayuda}</span>`;
  body.after(fila);
  const txt = fila.querySelector("#mesaguardada-txt"), btn = fila.querySelector("#mesaguardada-liberar");
  const mb = n => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);
  const medir = async () => {
    txt.textContent = M.calculando;
    try {
      const e = await espacioMesa(), total = e.procesada + e.fichas;
      txt.textContent = total + e.steam ? M.ocupa(mb(total), mb(e.steam)) : M.vacia;
    } catch (err) { console.warn("SkirmishTable: no se pudo medir la mesa guardada:", err); txt.textContent = ""; }
  };
  btn.onclick = async () => {
    btn.disabled = true; txt.textContent = M.liberando;
    await liberarEspacioMesa();
    btn.disabled = false;
    await medir();
    txt.textContent = M.liberado + " " + txt.textContent;
  };
  return medir;
}

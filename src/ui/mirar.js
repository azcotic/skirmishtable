/**
 * Mirar el mapa sin cerrar la pantalla de ardides (inicio.js) y medir con la regla. Mientras se mira (state.mirando), la pantalla sigue
 * abierta pero transparente: se puede tocar un agente para ver sus datos, abrir el registro y medir, pero no mover ni atacar (input.js).
 * La barra de abajo lleva a los ardides de vuelta. La regla usa la misma barra durante la partida: ahí dice lo medido y cómo salir.
 */
import { state } from '../state.js';
import { T, pulg } from '../i18n/es.js';
import { dist } from '../engine/geometry.js';
import { ICONO } from './iconos.js';
import { renderAcciones, setModoEspecial } from './acciones.js';
import { abrirPestana, cerrarHoja } from './sidepanel.js';
import { decisionAbierta, tiradaHooks } from './tirada.js';
import { renderAll } from './board.js';

const pantalla = () => document.getElementById("inicio");
const midiendo = () => state.mode === "ruler";
const regla = () => document.getElementById("rulerbtn").click();      // la de siempre (controls.js): pasa al mapa 2D si hace falta

function poner(si) {
  state.mirando = si;
  pantalla().classList.toggle("mirando", si);
  document.body.classList.toggle("mirando", si);
}
/* Mirar el mapa en mitad de una decisión: una tarjeta (tirada.js) o el cuerpo a cuerpo (pelea.js). Se aparta sin cerrarla, se puede tocar
 * a cualquier agente para ver sus datos y, al volver, queda elegido lo que había: la tirada sigue donde estaba. */
let antes = null;
export function mirarDecision() {
  if (state.mirando) return;
  const en = document.body.classList;
  antes = { sel: state.sel, target: state.target, mode: state.mode, moveType: state.moveType, lastShot: state.lastShot, decide: en.contains("decidiendo"), pelea: en.contains("en-pelea") };
  en.add("mirando-decision"); en.remove("decidiendo");
  state.target = null;      // nadie marcado: se mira el campo entero
  mirarMapa("mapa"); renderAll();
}
function recuperar() {
  const a = antes, en = document.body.classList;
  antes = null;
  en.remove("mirando-decision"); en.toggle("decidiendo", a.decide && decisionAbierta());
  if (midiendo()) regla();
  for (const k of ["sel", "target", "mode", "moveType", "lastShot"]) state[k] = a[k];
  renderAll();
}
// la pestaña «Ver mapa», pegada a la tarjeta de la decisión (anclaje.js dice dónde está en cada cuadro)
let tapa = null, donde = "";
export function botonMirar(r) {
  if (!tapa && r) {
    tapa = document.createElement("button"); tapa.id = "vermapa"; tapa.type = "button"; tapa.className = "ver-mapa";
    tapa.innerHTML = ICONO.mapa + `<b>${T.mirar.ver}</b>`; tapa.onclick = ev => { ev.stopPropagation(); mirarDecision(); };
    document.body.appendChild(tapa);
  }
  if (!tapa) return;
  const si = !!r && !state.leccion, lado = si && r.left > 60;      // acostado, la tarjeta va a la derecha: la pestaña, a su izquierda
  const d = !si ? "" : lado ? `right:${Math.round(innerWidth - r.left)}px;bottom:10px` : `right:${Math.round(innerWidth - r.right + 8)}px;bottom:${Math.round(innerHeight - r.top)}px`;
  if (d !== donde) { donde = d; tapa.style.cssText = d; }
  tapa.hidden = !si;
}
// que: 'mapa' | 'registro' | 'regla' (con qué se abre)
export function mirarMapa(que) {
  poner(true);
  if (que === "registro") abrirPestana("registro");
  if (que === "regla" && !midiendo()) regla(); else renderAcciones();
}
export function dejarDeMirar() {
  if (!state.mirando) return;
  poner(false);
  cerrarHoja();
  if (antes) recuperar();
  if (midiendo()) regla(); else renderAcciones();
}

export function wireMirar() {
  tiradaHooks.volver = () => { const si = state.mirando && !!antes; if (si) dejarDeMirar(); return si; };
  const M = T.mirar, b = (id, ico, txt, cls = "de-no", activa = false) =>
    `<button class="accion ${cls}${activa ? " active" : ""}" data-esp="mirar:${id}"${id === "regla" ? ` aria-pressed="${activa}"` : ""}>${ico}${cls === "de-si" ? `<b>${txt}</b>` : `<small>${txt}</small>`}</button>`;
  const medir = document.getElementById("medirbtn");   // la regla, a un toque: junto al registro
  if (medir) medir.onclick = regla;
  setModoEspecial({
    html() {
      if (medir) medir.setAttribute("aria-pressed", String(midiendo()));   // se marca mientras la regla está puesta
      if (!state.mirando && !midiendo()) return null;
      const [p, q] = state.rulerPts, detalle = !midiendo() ? M.pista : p && q ? M.otra : p ? M.segundo : M.primero;
      return `<div class="de-fila"><div class="de-info" aria-live="polite"><b>${!midiendo() ? M.titulo : p && q ? pulg(Math.round(dist(p[0], p[1], q[0], q[1]) * 10) / 10) : M.regla}</b><small>${detalle}</small></div>` +
        (state.mirando ? b("registro", ICONO.registro, M.registro) + b("regla", ICONO.regla, M.regla, "de-no", midiendo()) + b("volver", ICONO.volver, antes ? M.volverDecision : M.volver, "de-si") : b("regla", ICONO.ok, M.listo, "de-si")) + "</div>";
    },
    click(x) {
      if (x.dataset.esp === "mirar:registro") abrirPestana("registro");
      else if (x.dataset.esp === "mirar:regla") regla();
      else if (x.dataset.esp === "mirar:volver") dejarDeMirar();
    },
  }, true);
}

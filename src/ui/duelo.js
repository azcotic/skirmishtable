/**
 * Vista previa del duelo (modo horizontal del teléfono, body.apaisado): al elegir un blanco, sobre el tablero,
 * una tarjeta pequeña del atacante arriba a la izquierda y otra del defensor arriba a la derecha (miniatura,
 * nombre, heridas, estados en iconos), y a la izquierda una etiqueta con lo esperado del ataque (Impactar,
 * daño esperado, probabilidad de incapacitar; src/game/probabilidades.js, lo mismo que usa la IA) y el botón de
 * confirmar. El botón pulsa el original de la ficha (#shootbtn / #fightbtn), así las reglas no se duplican.
 * Se cancela con ✕ o con un toque en el mapa vacío.
 */
import { enControl } from '../engine/control.js';
import { T, G } from '../i18n/es.js';
import { state } from '../state.js';
import { TEAMCOL, WPN } from '../config.js';
import { effHit, isInjured, penalizaLesion } from '../engine/dice.js';
import { retrato } from '../view3d/units.js';
import { disparo, combate } from '../game/probabilidades.js';
import { SHOT_KINDS } from '../engine/shots.js';
import { previstoCombate, previstoDisparo } from '../game/mandragoras.js';
import { guarnecida } from '../game/fortaleza.js';
import { mayControl } from '../net/sync.js';
import { control, esDeLaIA } from './control.js';
import { porQueNoActua } from './turno.js';
import { controlaAtacante } from './relevancia.js';

// ¿este dispositivo decide el ataque del agente `a`? (si no, solo se avisa; relevancia.js explica la regla)
export const controlaElAtaque = a => controlaAtacante({ puedeControlar: mayControl(a), esIA: esDeLaIA(a.team), motivoNoActua: porQueNoActua(a) });

const D = T.duelo;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = n => (Math.round(n * 10) / 10).toString().replace(".", ",");
let ultimo = "", alCancelar = () => {};

function tarjeta(op, rol) {
  const r = retrato(op), pct = Math.max(0, Math.round(100 * op.wounds / op.maxW));
  const cara = r ? `<img class="du-cara" src="${r}" alt="" style="border-color:${TEAMCOL[op.team]}">`
    : `<span class="du-cara du-letra" style="background:${TEAMCOL[op.team]}">${esc(op.id)}</span>`;
  const iconos = [];
  if (isInjured(op)) iconos.push(["✚", T.ficha.lesionado]);
  if (op.order === "conceal") iconos.push(["◔", D.ordenOculto]); else if (op.order === "engage") iconos.push(["✹", D.ordenTrabado]);
  iconos.push(op.ready ? ["●", T.estado.ready] : ["○", T.estado.spent]);
  return `<div class="du-card ${rol}" role="group" aria-label="${esc(D[rol === "atq" ? "atacante" : "defensor"] + ": " + op.id + " " + op.name)}">${cara}` +
    `<div class="du-txt"><b>${esc(op.id)} · ${esc(op.name)}</b>` +
    `<span class="du-barra"><i class="${isInjured(op) ? "herido" : ""}" style="width:${pct}%"></i></span>` +
    `<small>${op.wounds}/${op.maxW}${iconos.map(([g, t]) => ` <span class="du-ico" title="${esc(t)}" aria-label="${esc(t)}">${g}</span>`).join("")}</small></div></div>`;
}

// lo esperado del ataque: { lineas: [...], confirmar: {id, texto} | null, aviso }
function resumen(a, b) {
  const cuerpo = a.x !== undefined && enControl(a, b);
  if (cuerpo) {
    const k = WPN[a.weapon] && WPN[a.weapon].type === "M" ? a.weapon : a.weapons.find(x => WPN[x].type === "M");
    if (!k) return { lineas: [D.sinArma], confirmar: null };
    const w = WPN[k], wb = b.weapons.map(x => WPN[x]).find(x => x.type === "M");
    const wp = previstoCombate(w, a, b), r = combate(wp, previstoCombate(wb, b, a, "contraataque") || null, { heridas: a.wounds }, { heridas: b.wounds }, { atacanteLesionado: penalizaLesion(a), blancoLesionado: penalizaLesion(b) });
    return { tipo: D.tipoCombate, lineas: [D.impactar(effHit(a, wp), w.atk) + (wp.asiste ? ` (${D.asistido(wp.asiste)})` : ""), D.esperado(fmt(r.alBlanco.esperado)), D.incapacitar(Math.round(100 * r.alBlanco.incapacitar)),
      D.recibe(fmt(r.alAtacante.esperado)), wb && guarnecida(a, b) ? D.guarnecida : ""].filter(Boolean), confirmar: { id: "fightbtn", texto: G.combatir.es } };
  }
  const sh = state.lastShot, w = WPN[a.weapon];
  if (!sh) return null;
  if (!SHOT_KINDS[sh.kind].valid) return { tipo: D.tipoDisparo, lineas: [T.veredicto.grande[sh.kind], sh.sight.invisible ? T.veredicto[sh.sight.invisible] : ""].filter(Boolean), confirmar: null };
  if (!w || w.type !== "R") return { tipo: D.tipoDisparo, lineas: [D.sinArma], confirmar: null };
  const q = previstoDisparo(w, a, b);   // Mandrágoras: Rompealmas, Entes umbríos, Mortaja…
  const r = disparo(q.w, q.blanco,
    { cubierto: !!sh.save, alto: !!sh.vantage, ofuscado: sh.kind === "obscured" && !w.sinOfuscar, certera: sh.accurate || 0, lesionado: penalizaLesion(a) });
  return { tipo: D.tipoDisparo, lineas: [D.impactar(effHit(a, w), w.atk), D.esperado(fmt(r.esperado)), D.incapacitar(Math.round(100 * r.incapacitar)), sh.accurate ? D.arriba(sh.accurate) : sh.vantage ? D.arribaVe : "", q.w.compacta ? D.compacta : ""].filter(Boolean),
    confirmar: { id: "shootbtn", texto: G.disparar.es } };
}

export function renderDuelo() {
  const box = document.getElementById("duelo");
  if (!box) return;
  const a = state.sel, b = state.target;
  const apaisado = !!(a && b && a.alive && b.alive && a.team !== b.team);
  // ataca el oponente o la computadora: quien defiende no decide nada. Solo una indicación breve, sin cálculo ni botones.
  const ajeno = apaisado && !controlaElAtaque(a);
  // y solo mientras de verdad ataca: en el turno de la computadora o, en línea, con un agente del otro jugador
  const ataca = ajeno && mayControl(b) && (esDeLaIA(a.team) ? control.jugando : !mayControl(a));
  document.body.classList.toggle("duelo-info", ataca);
  if (ajeno) {
    document.body.classList.remove("duelo-activo");
    if (!ataca) { box.hidden = true; ultimo = ""; return; }
    const cuerpo = enControl(a, b);
    const html = `<div class="du-etq info" role="status">${esc(cuerpo ? D.teAtaca(a.name) : D.teDispara(a.name))}</div>`;
    box.hidden = false;
    if (html !== ultimo) { box.innerHTML = html; ultimo = html; }
    return;
  }
  // solo mientras eliges blanco (modo «target»): después del ataque la franja vuelve a mostrar al agente
  const activo = apaisado && state.mode === "target";
  let res = null;
  if (activo) { try { res = resumen(a, b); } catch (e) { res = null; } }
  document.body.classList.toggle("duelo-activo", !!(activo && res));
  if (!activo || !res) { box.hidden = true; ultimo = ""; return; }
  const html = tarjeta(a, "atq") + tarjeta(b, "def") +
    `<div class="du-etq" role="group" aria-label="${esc(res.tipo || "")}"><div class="du-lineas">${res.lineas.map((l, i) => `<span${i === 0 ? ' class="du-l0"' : ""}>${esc(l)}</span>`).join("")}</div>` +
    `<div class="du-botones">` +
    `<button class="du-x" id="dux" aria-label="${D.cancelar}" title="${D.cancelar}">✕</button></div></div>`;
  box.hidden = false;
  if (html !== ultimo) { box.innerHTML = html; ultimo = html; }
}

export function wireDuelo(onCancelar) {
  alCancelar = onCancelar || alCancelar;
  const box = document.getElementById("duelo");
  if (!box) return;
  box.addEventListener("click", ev => {
    if (ev.target.closest("#dux")) { if (state.sel && controlaElAtaque(state.sel)) alCancelar(); return; }
    const ok = ev.target.closest("#duok");
    if (ok && !ok.disabled) { const src = document.getElementById(ok.dataset.press); if (src) src.click(); }
  });
  // un toque en el mapa vacío (2D) cancela la elección del blanco; sobre un agente, selecciona como siempre
  const svg = document.getElementById("board");
  if (svg) svg.addEventListener("click", ev => {
    if (!document.body.classList.contains("duelo-activo") || state.suppressClick || !state.sel || !controlaElAtaque(state.sel)) return;
    if (ev.target.closest && ev.target.closest("[data-oid]")) return;
    alCancelar();
  });
}

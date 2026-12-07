/**
 * Misiones en la interfaz: el botón «Misión» de la barra superior y su hoja (operaciones, cómo se puntúan y PV de cada
 * bando por operación y por PI, con los topes), el mazo animado que revela la operación crítica al empezar, el aviso
 * al terminar cada PI, la acción de misión en la barra de acciones y las marcas de los objetivos en el mapa 2D.
 * La lógica pura está en src/game/misiones.js; el estado y la puntuación, en ops.js.
 */
import { G, T } from '../i18n/es.js';
import { TEAMCOL_LT, TEAMNAME } from '../config.js';
import { OPS_CRITICAS, TOPE_OP, MAZO_2025 } from '../data/misiones.js';
import { TTS_OPS } from '../data/tts-ops.js';
import { accionDeOp, pvCrit, pvCritPI } from '../game/misiones.js';
import { UNICAS, paUnica, puedeUnica } from '../game/unicas.js';
import { OPS } from '../engine/world.js';
import { controlDeTodos } from '../engine/objetivos.js';
import { alPintarOps, asesPorPI, cardImage, decidirCritica, desglosePV, faltanNota, gradoActual, hacerAccionMision, misionActual, opsState,
  pvObjetivos, registrarAccionesMision, scoreTotal, setAlRevelar } from './ops.js';
import { tray } from './panels.js';
import { marcasObjetivo } from './board.js';
import { aviso, hint } from './dom.js';
import { abrirPestana } from './sidepanel.js';
import { teamOf } from '../view3d/units.js';
import { mayControl } from '../net/sync.js';

const M = T.mision;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const nombreBando = s => (teamOf(s) && teamOf(s).name) || TEAMNAME[s];
const dado = n => 1 + Math.floor(Math.random() * n);
const reducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const carta = id => { const o = OPS_CRITICAS[id]; return o ? (TTS_OPS.sets[MAZO_2025] || TTS_OPS.sets[0]).crit[o.tts] : null; };

/* ---------- la operación crítica se decide al fijar la iniciativa del 1.er PI (inicio.js) ---------- */
export function revelarCritica(quien) {
  const m = decidirCritica(quien, dado);
  if (m) mostrarMazo(m);
}
// Por si la partida pasó del 1.er PI sin decidirla (sin fase de estrategia): sale ahora, con quien tenga la iniciativa
export function revelarSiFalta() { if (!misionActual().op) revelarCritica(tray.ini === 1 ? 1 : 0); }

/* ---------- el mazo animado: las cartas salen del mazo, una se da la vuelta y se lee ---------- */
export function mostrarMazo(m) {
  if (!m || !m.op || typeof document === "undefined") return;
  document.getElementById("mazomision")?.remove();
  const c = carta(m.op), tx = M.ops[m.op], dorso = c && c.back ? ` style="background-image:url('${c.back}')"` : "";
  const quien = m.quien === 0 || m.quien === 1 ? esc(nombreBando(m.quien)) : "";
  const cab = m.modo === "aprobadas" ? M.mazoRoba(quien) : M.mazoTirada(quien, m.tirada);
  const el = document.createElement("div");
  el.id = "mazomision"; el.className = "mazo" + (reducido() ? " quieto" : "");
  el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", M.mazoAria(tx.nombre));
  el.innerHTML = `<div class="mz-caja">
    <p class="mz-titulo">${M.mazoTitulo}</p>
    <p class="mz-cab">${cab}</p>
    ${m.modo === "aprobadas" ? "" : `<div class="mz-dado" aria-hidden="true"><span>1D3</span><b>${m.tirada}</b></div>`}
    <div class="mz-mesa">
      <div class="mz-mazo" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i class="mz-dorso" style="--i:${i}"${dorso}></i>`).join("")}</div>
      <div class="mz-carta"><div class="mz-giro">
        <div class="mz-cara mz-reverso"${dorso}></div>
        <div class="mz-cara mz-frente"><div class="mz-propia"><span class="mz-sello">◎</span><b>${esc(tx.nombre)}</b><small>${esc(M.critica)}</small></div><img alt="" hidden></div>
      </div></div>
    </div>
    <div class="mz-texto"><h3>${esc(tx.nombre)}</h3><p>${esc(tx.resumen)}</p>
      ${OPS_CRITICAS[m.op].auto ? (tx.pasos ? `<ol>${tx.pasos.map(p => `<li>${esc(p)}</li>`).join("")}</ol>` : "") : `<p class="mz-manual">${M.mazoManual}</p>`}</div>
    <button class="mz-seguir">${M.mazoSeguir}</button></div>`;
  document.body.appendChild(el);
  if (c) cardImage(c).then(u => { const im = el.querySelector(".mz-frente img"); if (im) { im.src = u; im.hidden = false; el.querySelector(".mz-propia").hidden = true; } }, () => {});
  el.addEventListener("click", () => { el.classList.add("saliendo"); setTimeout(() => el.remove(), reducido() ? 0 : 220); });
  setTimeout(() => el.querySelector(".mz-seguir")?.focus(), 50);
}

/* ---------- aviso al terminar cada PI ---------- */
export function avisoFinPI(tp, ganados) {
  if (!ganados) return;
  aviso(M.finPI(tp, esc(nombreBando(0)), ganados[0], esc(nombreBando(1)), ganados[1], tray.vp[0], tray.vp[1]), false, { siempre: true, ms: 6000, clave: "finpi" });
}

/* ---------- la hoja «Misión» ---------- */
function estadoCritica(m) {
  const ctl = controlDeTodos(), total = ctl.length;
  if (tray.tp <= 1) return M.estado.pi1;
  if (m.op === "asegurar") {
    const n = s => Object.values(m.asegurado).filter(v => v === s).length;
    return M.estado.asegurar(n(0), n(1));
  }
  if (m.op === "transmision") {
    const t = ctl.filter(c => m.transmite.includes(c.obj.id));
    return M.estado.transmision(t.filter(c => c.controla === 0).length, t.filter(c => c.controla === 1).length, t.length);
  }
  if (m.op === "saquear") return M.estado.saquear(m.saqueado.length);
  return M.estado.controlas(ctl.filter(c => c.controla === 0).length, total);
}
function htmlMision() {
  const m = misionActual(), tope = OPS_CRITICAS[m.op] ? OPS_CRITICAS[m.op].topePI : null;
  const tot = `<div class="ms-total">${[0, 1].map(s => `<span class="eq${s}"><small>${esc(nombreBando(s))}</small><b style="color:${TEAMCOL_LT[s]}">${scoreTotal(s)}</b></span>`).join(`<i>–</i>`)}<em>${G.pv.abrev} · ${T.hud.pi(tray.tp)}</em></div>`;
  const fila = (s, txt) => `<li><b style="color:${TEAMCOL_LT[s]}">${esc(nombreBando(s))}</b> ${txt}</li>`;
  const tx = m.op ? M.ops[m.op] : null, c = m.op ? carta(m.op) : null;
  const lista = p => p ? `<ol class="ms-pasos">${p.map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : "";
  const crit = !m.op ? `<section class="ms-op"><h3><span class="ms-et">${M.critica}</span> ${M.pendiente}</h3>
      <p>${esc(m.modo === "aprobadas" ? M.aprobadasDesc : M.preliminarDesc)}</p></section>`
    : `<section class="ms-op"><h3><span class="ms-et">${M.critica}</span> ${esc(tx.nombre)}${c ? ` <button class="mini ms-carta" data-carta="crit">${M.verCarta}</button>` : ""}</h3>
      <p>${esc(tx.resumen)}</p>${lista(tx.pasos)}
      ${OPS_CRITICAS[m.op].auto ? `<p class="ms-estado">${esc(estadoCritica(m))}</p>` : `<p class="ms-estado">${M.mazoManual}</p>`}
      <ul class="ms-pv">${[0, 1].map(s => fila(s, `${esc(tx.nombre)} ${M.tope(pvCrit(m, opsState.score, s), TOPE_OP)} · ${M.estePI(pvCritPI(m, opsState.score, s, tray.tp), tope)}`)).join("")}</ul></section>`;
  const A = M.ops.asesinato;
  const ases = `<section class="ms-op"><h3><span class="ms-et">${M.asesinato}</span> ${esc(A.nombre)}</h3><p>${esc(A.resumen)}</p>${lista(A.pasos)}
    <ul class="ms-pv">${[0, 1].map(s => { const d = desglosePV(s);
      return fila(s, `${esc(M.nota(gradoActual(s), faltanNota(s)))} · ${M.tope(d.asesinato, TOPE_OP)}${d.bono ? ` · ${M.bonoNota}` : ""}`); }).join("")}</ul></section>`;
  const sencillo = m.sencillo ? `<section class="ms-op"><h3><span class="ms-et">+</span> ${M.sencilloFila}</h3><p>${esc(M.sencilloDesc)}</p>
    <ul class="ms-pv">${[0, 1].map(s => fila(s, `${pvObjetivos(s)} ${G.pv.abrev}`)).join("")}</ul></section>` : "";
  const porPI = s => tp => { const i = tp - 1;
    return (m.pv[s][i] | 0) + (m.sencillo ? (opsState.pvObj[s][i] | 0) : 0) + opsState.score[s][i].reduce((a, v) => a + v, 0) + asesPorPI(s)[i]; };
  const tabla = `<table class="ms-tabla"><caption>${M.porPI}</caption><thead><tr><th></th>${[0, 1].map(s => `<th style="color:${TEAMCOL_LT[s]}">${esc(nombreBando(s))}</th>`).join("")}</tr></thead>
    <tbody>${[1, 2, 3, 4].map(tp => `<tr class="${tp === tray.tp ? "ahora" : ""}"><th>${T.hud.pi(tp)}</th>${[0, 1].map(s => `<td>${porPI(s)(tp)}</td>`).join("")}</tr>`).join("")}
    ${[0, 1].some(s => desglosePV(s).bono) ? `<tr><th>${M.bonoNota}</th>${[0, 1].map(s => `<td>${desglosePV(s).bono}</td>`).join("")}</tr>` : ""}</tbody>
    <tfoot><tr><th>${M.total}</th>${[0, 1].map(s => `<td><b>${scoreTotal(s)}</b></td>`).join("")}</tr></tfoot></table>`;
  return tot + crit + ases + sencillo + tabla;
}
export function renderMision() {
  const box = typeof document !== "undefined" && document.getElementById("misionbox");
  if (!box) return;
  const h = htmlMision();
  if (box._html !== h) { box.innerHTML = h; box._html = h; }
  const b = document.getElementById("misionhud");
  if (b) b.classList.toggle("sin-op", !misionActual().op);
}

/* ---------- la acción de misión del agente seleccionado (barra de acciones, en oro) ---------- */
// el botón de la ficha (panels.js) que la barra de acciones refleja; solo si se puede hacer ahora
export function botonMision(op) {
  const id = accionDeOp(misionActual().op);
  if (!op || !id || !UNICAS[id] || !mayControl(op) || !puedeUnica(op, id, OPS, tray).ok) return "";
  const tx = T.unicas[id];
  return `<button id="misionbtn" class="mision" data-mision="${id}" title="${esc(tx.desc)}">◎ ${esc(tx.nombre)} · ${paUnica(op, id)} ${G.pa.abrev}</button>`;
}
export function usarAccionMision(op, id) {
  const p = puedeUnica(op, id, OPS, tray);
  if (!p.ok) { hint(T.unicas.motivo[p.motivo] || ""); return false; }
  return hacerAccionMision(op, id);
}

/* ---------- marcas de los objetivos en el mapa 2D (board.js) ---------- */
// { asegurado: bando | null, transmite: bool, saqueado: bool }
export function marcasDe(objId) {
  const m = misionActual();
  if (!m.op) return null;
  const a = m.asegurado[objId];
  return { asegurado: a === 0 || a === 1 ? a : null, transmite: m.transmite.includes(objId), saqueado: m.saqueado.includes(objId) };
}

export function wireMisiones() {
  registrarAccionesMision();
  setAlRevelar(mostrarMazo);
  marcasObjetivo.de = marcasDe;
  alPintarOps(renderMision);
  const b = document.getElementById("misionhud");
  if (b) b.onclick = () => { renderMision(); abrirPestana("mision"); };
  const box = document.getElementById("misionbox");
  if (box) box.addEventListener("click", ev => {
    const k = ev.target.closest("[data-carta]");
    if (!k) return;
    const c = carta(misionActual().op);
    if (c) mostrarCarta(c);
  });
  renderMision();
}
// la carta en grande (imagen del mod de Steam, cargada en este navegador)
function mostrarCarta(c) {
  let ov = document.getElementById("cardview");
  if (!ov) { ov = document.createElement("div"); ov.id = "cardview"; ov.onclick = () => ov.remove(); document.body.appendChild(ov); }
  ov.innerHTML = `<figure><img alt="${esc(c.name)}"><figcaption>${esc(c.name)}${T.operaciones.cerrarCarta}</figcaption></figure>`;
  cardImage(c).then(u => { const im = ov.querySelector("img"); if (im) im.src = u; }, () => {});
}

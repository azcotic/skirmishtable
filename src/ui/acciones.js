/**
 * Barra de acciones contextual (zona del pulgar, index.html #acciones).
 * Con un agente seleccionado: sus movimientos, orden, Apuntar, Disparar, Combatir y Terminar.
 * Sin selección: Fin del PI, Deshacer y Regla.
 *
 * No tiene lógica propia: cada botón es un reflejo de un botón de la ficha del agente
 * (panels.js) o del marcador (index.html), con su texto, título y estado, y al tocarlo pulsa
 * el original. Así las reglas de qué se puede hacer siguen en un solo lugar.
 */
import { state } from '../state.js';
import { T, pulg } from '../i18n/es.js';
import { TEAMCOL, WPN } from '../config.js';
import { OPS } from '../engine/world.js';
import { RULES } from '../rules/index.js';
import { accionesLegales, enZonaDeControl } from '../game/acciones.js';
import { retrato } from '../view3d/units.js';
import { aviso, pistaBreve } from './dom.js';
import { renderHabilidades, alternarHabilidades, activables } from './habilidades.js';
import { relevancia, controlaAtacante } from './relevancia.js';
import { mayControl } from '../net/sync.js';
import { esDeLaIA } from './control.js';
import { porQueNoActua } from './turno.js';
import { pintarBotonDados } from './dadounico.js';
import { isInjured } from '../engine/dice.js';

// [id del botón original, clase extra]
const DEL_AGENTE = [["mv-reposition", "mov"], ["mv-dash", "mov"], ["mv-charge", "mov"], ["ordbtn", ""],
  ["tgtbtn", ""], ["shootbtn", "fuerte"], ["fightbtn", "fuerte"], ["misionbtn", "mision"], ["endact", ""]];   // misionbtn: solo si se puede (misiones.js)
// ("ardidestiroteo": los ardides de tiroteo se eligen y cuestan PM, pero aún no tienen efecto)
const DE_LA_PARTIDA = [["endtp", ""], ["undo", ""], ["rulerbtn", ""], ["ardidestiroteo", ""], ["iasugerir", "ia"], ["iajugar", "ia"]];

let alQuitarSeleccion = () => {};
// 🪽 volar (Vuelo inmaterial): input.js dice si el agente seleccionado puede y si ya lo eligió
// movRevertible: el último movimiento del agente seleccionado si aún se puede revertir ({ tipos }) o null; revertir: lo revierte (panels.js)
export const accionesHooks = { volar: () => false, volando: () => false, porQue: () => null, movRevertible: () => null, revertir: () => {} };
// un modo que pone sus propios botones (p. ej. el despliegue): { html() -> string|null, click(boton) }
// modos que ponen sus propios botones (despliegue, reacción): el primero que devuelva html manda
const especiales = [];
let especial = null;
export const setModoEspecial = m => { especiales.push(m); };


/* ---------- abanico del teléfono horizontal (body.apaisado) ----------
   Abajo a la derecha: el botón principal (la acción más relevante) al lado de «Fin», y el resto en arco encima.
   Qué botones salen y en qué orden lo decide relevancia.js (función pura); aquí solo se dibujan. Las posiciones
   son px desde el centro de «Fin»: x hacia la izquierda, y hacia arriba. */
const FIN = { x: 0, y: 0, w: 56 }, PRINCIPAL = { x: 98, y: 6, w: 72 };
const ARCO = [[118, 36], [118, 64], [118, 92], [190, 14], [190, 34], [190, 54], [190, 74], [190, 94]];   // [radio, ángulo desde la izquierda]
const lugar = i => { const [r, a] = ARCO[Math.min(i, ARCO.length - 1)], t = a * Math.PI / 180; return { x: Math.round(r * Math.cos(t)), y: Math.round(r * Math.sin(t)), w: 48 }; };
let sub = null, subDe = null;   // submenú abierto del abanico: "mover" | "arma" (se cierra al cambiar de agente)
const attr = s => String(s).replace(/"/g, "&quot;");
function boton(b, pos, extra = "") {
  const cls = ["accion", ...(b.cls || []), pos === PRINCIPAL ? "principal" : ""].filter(Boolean).join(" ");
  return `<button class="${cls}" ${b.attrs || ""} style="--dx:${pos.x};--dy:${pos.y};--w:${pos.w}" data-ico="${attr(b.ico)}" data-corto="${attr(b.corto)}"` +
    `${b.title ? ` title="${attr(b.title)}" aria-label="${attr(b.title)}"` : ""}${b.estado === "atenuado" ? ' aria-disabled="true"' : ""}${extra}>${b.html || ""}</button>`;
}
// un botón reflejo del original de la ficha (mismas clases, título y estado)
function dePanel(id, estado, extra = {}) {
  const src = document.getElementById(id);
  if (!src) return null;
  const [ico, corto] = T.acciones.corto[id] || (id.startsWith("misionbtn-") ? T.acciones.corto.misionbtn : null) || ["", ""];
  return { id, ico, corto, cls: [...src.classList].filter(c => c !== "mini" && c !== "restricted"), attrs: `data-press="${id}"`, title: src.title, estado: src.disabled ? "atenuado" : estado, ...extra };
}
function abanico(conAgente) {
  const piezas = [];   // [botón, posición]
  const B = T.acciones.abanico;
  if (!conAgente) {   // sin selección: Fin del PI al lado de la esquina, y lo demás en arco
    const fin = dePanel("endtp", "ok", { corto: B.fin, cls: ["fin"] });
    if (fin) piezas.push([fin, FIN]);
    const resto = DE_LA_PARTIDA.slice(1).map(([id]) => document.getElementById(id) && !document.getElementById(id).hidden ? dePanel(id, "ok") : null).filter(Boolean);
    resto.forEach((b, i) => piezas.push([b, i === 0 ? PRINCIPAL : lugar(i - 1)]));
    return piezas;
  }
  const s = state.sel;
  // el turno del oponente (en línea), de la computadora o del otro bando: ningún botón de acción
  if (!controlaAtacante({ puedeControlar: mayControl(s), esIA: esDeLaIA(s.team), motivoNoActua: porQueNoActua(s) })) return piezas;
  if (subDe !== s.id) { sub = null; subDe = s.id; }
  const legal = Object.fromEntries(accionesLegales(s, OPS).map(a => [a.accion, a]));
  if (!document.getElementById("mv-charge")) delete legal.charge;
  const ord = RULES.orders && document.getElementById("ordbtn") ? { fija: document.getElementById("ordbtn").classList.contains("fijada") } : null;
  const r = relevancia({
    listo: !!s.ready, oculto: !!ord && s.order === "conceal", trabado: enZonaDeControl(s, OPS).length > 0, disparaTrabado: !!(s.contundente && s.gratisDisparar), legal,
    armaDistancia: s.weapons.some(k => WPN[k] && WPN[k].type === "R"), apuntando: state.mode === "target", conBlanco: !!state.target,
    nArmas: s.weapons.length, habilidades: activables().length, objetos: 0, orden: ord });
  // Si acaba de mover, correr o cargar (y no hizo nada después), ese mismo botón pasa a ser «Revertir»
  const rev = accionesHooks.movRevertible();
  const claveRev = rev && rev.tipos.length ? (rev.tipos.includes("charge") ? "cargar" : "mover") : null;
  if (claveRev) {
    if (claveRev === "mover") sub = null;
    if (!r.botones.some(b => b.id === claveRev)) {
      const i = r.botones.findIndex(b => ["orden", "arma", "habilidad", "objetos"].includes(b.id));
      r.botones.splice(i < 0 ? r.botones.length : i, 0, { id: claveRev, estado: "ok" });
    }
  }
  const fin = r.fin ? dePanel("endact", "ok", { corto: B.fin, cls: ["fin"] }) : null;
  if (fin) piezas.push([fin, FIN]);
  if (sub === "mover" && !r.mover.length) sub = null;
  if (sub === "arma" && s.weapons.length < 2) sub = null;
  if (sub) {   // solo las opciones del submenú y una ✕ en el lugar del principal
    const [ico, corto] = B.volver;
    piezas.push([{ id: "volver", ico, corto, cls: ["volver"], attrs: 'data-sub-cerrar="1"', title: B.volverTitulo, estado: "ok" }, PRINCIPAL]);
    const ops = sub === "mover"
      ? r.mover.map(m => dePanel("mv-" + m.id, m.estado, { cls: ["mov"], attrs: `data-press="mv-${m.id}" data-cierra-sub="1"` })).filter(Boolean)
      : s.weapons.map(k => ({ id: "w:" + k, ico: WPN[k].type === "R" ? "⌖" : "⚔", corto: WPN[k].name.replace(/ (.*)$/, ""), cls: s.weapon === k ? ["active"] : [], attrs: `data-arma="${attr(k)}" data-cierra-sub="1"`, title: WPN[k].name, estado: "ok" }));
    ops.forEach((b, i) => piezas.push([b, lugar(i)]));
    return piezas;
  }
  const por = {
    mover: () => ({ id: "mover", ico: B.mover[0], corto: B.mover[1], cls: ["mov"], attrs: 'data-sub="mover"', title: B.moverTitulo }),
    cargar: () => dePanel("mv-charge", null, { cls: ["mov"] }),
    apuntar: () => dePanel("tgtbtn", null), disparar: () => dePanel("shootbtn", null, { cls: ["fuerte"] }), combatir: () => dePanel("fightbtn", null, { cls: ["fuerte"] }),
    orden: () => {
      const src = document.getElementById("ordbtn"), o = src.classList.contains("engage") ? "engage" : "conceal";
      return { ...dePanel("ordbtn", null), ico: T.orden.icono[o], corto: T.ordenColor[o + "Corto"], title: T.ordenColor[o] };
    },
    arma: () => ({ id: "arma", ico: B.arma[0], corto: B.arma[1], attrs: 'data-sub="arma"', title: B.armaTitulo }),
    habilidad: () => ({ id: "habilidad", ico: "✦", corto: T.habilidadesHud.corto, attrs: 'data-habilidades="1"', title: T.habilidadesHud.titulo }),
  };
  if (claveRev) por[claveRev] = () => ({ id: "revertir", ico: B.revertir[0], corto: B.revertir[1], cls: ["mov", "revertir"], attrs: 'data-revertir="1"',
    title: B.revertirTitulo(T.mover.nombre[rev.tipos[rev.tipos.length - 1]] || ""), estado: "ok" });
  let i = 0;
  for (const b of r.botones) {
    const mk = por[b.id] && por[b.id]();
    if (!mk) continue;
    mk.estado = b.estado === "atenuado" || mk.estado === "atenuado" ? "atenuado" : "ok";
    if (b.id === "mover" && sub === "mover") mk.cls.push("active");
    piezas.push([mk, b.id === r.principal ? PRINCIPAL : lugar(i++)]);
  }
  // la acción de misión (Asegurar, Saquear, Transmitir), en oro, cuando se puede hacer
  for (const mis of document.querySelectorAll("[id^=misionbtn-]"))
    piezas.push([dePanel(mis.id, "ok", { ico: "◎", corto: mis.textContent.replace(/^◎\s*/, "").split(" · ")[0], cls: ["mision"] }), lugar(i++)]);
  return piezas;
}

export function renderAcciones() {
  const bar = document.getElementById("acciones");
  if (!bar) return;
  let propio = null;
  especial = null;
  for (const m of especiales) { const h = m.html(); if (h != null) { propio = h; especial = m; break; } }
  if (propio != null) {
    for (const id of ["quitarsel", "fichasel", "volarsel", "minicard", "fichahud"]) { const b = document.getElementById(id); if (b) b.hidden = true; }
    bar.classList.remove("con-agente");
    bar.classList.remove("abanico");
    bar.classList.add("especial");
    if (bar._html !== propio) { bar.innerHTML = propio; bar._html = propio; }
    return;
  }
  bar.classList.remove("especial");
  const conAgente = !!(state.sel && state.sel.alive);
  // trabado no puede correr: en su lugar, Retroceder (si la ficha lo muestra)
  const lista = conAgente ? DEL_AGENTE.map(([id, x]) => id === "mv-dash" && document.getElementById("mv-fallBack") ? ["mv-fallBack", "mov"] : [id, x]) : DE_LA_PARTIDA;
  // las acciones de misión que se pueden hacer ahora (una por botón, en oro), antes de «Terminar activación»
  if (conAgente) lista.splice(lista.length - 1, 0, ...[...document.querySelectorAll("[id^=misionbtn-]")].map(b => [b.id, "mision"]));
  const botones = lista.map(([id, extra]) => {
    const src = document.getElementById(id);
    if (!src) return "";
    const cls = ["accion", extra, ...[...src.classList].filter(c => c !== "mini")].filter(Boolean).join(" ");
    let [ico, corto] = T.acciones.corto[id] || (id.startsWith("misionbtn-") ? T.acciones.corto.misionbtn : null) || ["", ""];   // el modo horizontal los muestra como círculos con glifo
    // el botón de Orden es propio y dice la orden vigente, con su color (naranja = trabarse, azul = ocultarse)
    if (id === "ordbtn" && document.body.classList.contains("apaisado")) { const o = src.classList.contains("engage") ? "engage" : "conceal"; ico = T.orden.icono[o]; corto = T.ordenColor[o + "Corto"]; }
    return `<button class="${cls}" data-press="${id}" data-ico="${ico}" data-corto="${corto}"${src.title ? ` title="${src.title.replace(/"/g, "&quot;")}"` : ""}${id === "ordbtn" && document.body.classList.contains("apaisado") ? ` aria-label="${(T.ordenColor[(src.classList.contains("engage") ? "engage" : "conceal")] || "").replace(/"/g, "&quot;")}"` : ""}` +
      `${src.disabled ? ' aria-disabled="true"' : ""}>${src.innerHTML}</button>`;
  });
  // ✕ quitar la selección y 📋 ver su ficha, en la línea de la pista (la barra no cambia de alto)
  for (const id of ["quitarsel", "fichasel"]) { const b = document.getElementById(id); if (b) b.hidden = !conAgente; }
  // la tarjeta mini del agente (teléfono: a la izquierda, junto a sus acciones): retrato, nombre y atributos
  const mc = document.getElementById("minicard");
  if (mc) {
    mc.hidden = !conAgente;
    if (conAgente) {
      const s = state.sel, r = retrato(s);
      const cara = r ? `<img class="mc-cara" src="${r}" alt="" style="border-color:${TEAMCOL[s.team]}">` : `<span class="mc-cara mc-letra" style="background:${TEAMCOL[s.team]}">${s.id}</span>`;
      // teléfono de pie (styles.css, body.vertical): además, los PA en círculos y la orden vigente
      const pct = Math.max(0, Math.min(100, Math.round(100 * s.wounds / s.maxW))), libres = Math.max(0, s.ap), total = Math.max(s.apl, s.ap);
      const orden = s.order === "engage" || s.order === "conceal" ? `<em class="mc-orden ${s.order}">${T.ordenColor[s.order + "Corto"]}</em>` : "";
      const html = `${cara}<span class="mc-txt"><b>${s.id} · ${s.name.replace(/[<>&"]/g, "")}</b><small>${pulg(s.move)} · ${s.save}+ · ${s.wounds}/${s.maxW} H</small>` +
        `<span class="mc-barra"><i class="${pct <= 33 ? "crit" : pct <= 66 ? "dano" : ""}" style="width:${pct}%"></i></span>` +
        `<span class="mc-pie"><span class="mc-pa${s.ready ? "" : " usado"}" title="${attr(T.acciones.paTitulo(libres, s.apl))}">${Array.from({ length: total }, (_, i) => `<i class="${i < libres ? "on" : "off"}"></i>`).join("")}</span>${orden}</span></span>`;
      if (mc._html !== html) { mc.innerHTML = html; mc._html = html; }
    }
  }
  // panel translúcido arriba a la izquierda (teléfono horizontal): retrato, nombre, heridas, perfil y estados del agente seleccionado
  const fh = document.getElementById("fichahud");
  if (fh) {
    const ver = document.body.classList.contains("apaisado") && conAgente;
    fh.hidden = !ver;
    if (ver) {
      const s = state.sel, r = retrato(s), St = T.hud.stat, E = T.acciones.fichaHud, limpio = x => String(x).replace(/[<>&"]/g, "");
      const cara = r ? `<img class="fh-cara" src="${r}" alt="" style="border-color:${TEAMCOL[s.team]}">` : `<span class="fh-cara fh-letra" style="background:${TEAMCOL[s.team]}">${limpio(s.id)}</span>`;
      const estados = [];
      if (isInjured(s)) estados.push(["lesion", E.lesionado]);
      if (s.venenoPlaga === 0 || s.venenoPlaga === 1) estados.push(["veneno", E.envenenado]);
      if (s.aturdido) estados.push(["aturdido", E.aturdido]);
      if (s.order === "engage" || s.order === "conceal") estados.push([s.order, T.ordenColor[s.order + "Corto"]]);
      if (!s.ready) estados.push(["usado", E.activado]);
      const pct = Math.max(0, Math.min(100, Math.round(100 * s.wounds / s.maxW)));
      const html = `<div class="fh-cab">${cara}<div class="fh-nom"><b>${limpio(s.id)} · ${limpio(s.name)}</b><span class="fh-barra"><i class="${pct <= 33 ? "crit" : pct <= 66 ? "dano" : ""}" style="width:${pct}%"></i></span></div>` +
        `<span class="fh-h"><b>${s.wounds}/${s.maxW}</b><small>H</small></span></div>` +
        `<div class="fh-stats"><span><small>${St.mov}</small><b>${pulg(s.move)}</b></span><span><small>${St.salv}</small><b>${s.save}+</b></span><span><small>${St.lpa}</small><b>${s.apl}</b></span></div>` +
        (estados.length ? `<div class="fh-estados">${estados.map(([k, t]) => `<em class="${k}">${limpio(t)}</em>`).join("")}</div>` : "");
      if (fh._html !== html) { fh.innerHTML = html; fh._html = html; }
    }
  }
  // PA que le quedan al agente seleccionado: círculos llenos = libres, vacíos = gastados
  const pa = document.getElementById("pasel");
  if (pa) {
    pa.hidden = !conAgente;
    if (conAgente) {
      const s = state.sel, total = Math.max(s.apl, s.ap), libres = Math.max(0, s.ap);
      const html = `<span class="pasel-t">${T.acciones.paEtiqueta}</span>` +
        Array.from({ length: total }, (_, i) => `<i class="${i < libres ? "on" : "off"}"></i>`).join("") +
        `<b>${libres}/${s.apl}</b>`;
      pa.className = "pasel" + (!s.ready ? " usado" : libres === 0 ? " cero" : "");
      pa.title = T.acciones.paTitulo(libres, s.apl);
      pa.setAttribute("aria-label", pa.title);
      if (pa._html !== html) { pa.innerHTML = html; pa._html = html; }
    }
  }
  const volar = document.getElementById("volarsel");
  if (volar) { volar.hidden = !(conAgente && accionesHooks.volar()); volar.classList.toggle("activo", accionesHooks.volando()); }
  // teléfono acostado o de pie: el abanico redondo abajo a la derecha
  const apaisado = document.body.classList.contains("apaisado") || document.body.classList.contains("vertical");
  const ancho = conAgente && !apaisado && document.body.classList.contains("ancho");
  // Pantalla ancha: la ficha oculta su fila de acciones únicas (styles.css, .main.ancho #opcard .btnrow), así que van aquí
  const unicas = [];
  if (ancho) {
    for (const src of document.querySelectorAll("#opcard [data-unica]")) {
      unicas.push(`<button class="accion unica" data-unica-press="${attr(src.dataset.unica)}"${src.title ? ` title="${attr(src.title)}"` : ""}` +
        `${src.disabled ? ' aria-disabled="true"' : ""}>${src.innerHTML}</button>`);
    }
  }
  // Pantalla ancha: las acciones en grupos con título (Mover · Atacar · Habilidades · Orden) y «Terminar activación» al final, destacado
  let lineal = botones.concat(unicas).join("");
  if (ancho) {
    const ids = lista.map(([id]) => id), de = pred => ids.map((id, i) => pred(id) ? botones[i] : "").join("");
    const GR = T.disenoUI.grupos;
    const grupo = (t, html, cls = "") => html ? `<h3 class="acc-grupo${cls}">${t}</h3>${html}` : "";
    lineal = grupo(GR.mover, de(id => id.startsWith("mv-"))) +
      grupo(GR.atacar, de(id => ["tgtbtn", "shootbtn", "fightbtn"].includes(id))) +
      grupo(GR.habilidades, de(id => id.startsWith("misionbtn-")) + unicas.join("")) +
      grupo(GR.orden, de(id => id === "ordbtn")) +
      de(id => id === "endact").replace('class="accion', 'class="accion terminar');
  }
  const html = apaisado ? abanico(conAgente).map(([b, pos]) => boton(b, pos)).join("") : lineal;
  bar.classList.toggle("con-agente", conAgente);
  bar.classList.toggle("abanico", apaisado);
  bar.classList.toggle("agrupada", ancho);
  if (bar._html !== html) { bar.innerHTML = html; bar._html = html; }
  renderHabilidades();
  pintarBotonDados();
}

// onQuitar: qué hacer al tocar ✕ (quitar la selección); lo pasa main.js para no crear ciclos.
export function wireAcciones(onQuitar) {
  if (onQuitar) alQuitarSeleccion = onQuitar;
  const bar = document.getElementById("acciones");
  if (!bar) return;
  bar.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.revertir) { accionesHooks.revertir(); return; }
    if (b.dataset.habilidades) { alternarHabilidades(); return; }
    if (b.dataset.sub) { sub = sub === b.dataset.sub ? null : b.dataset.sub; renderAcciones(); return; }
    if (b.dataset.subCerrar) { sub = null; renderAcciones(); return; }
    if (b.dataset.arma) {   // cambiar de arma: pulsa el botón de la ficha
      const r = document.querySelector(`#opcard input[name=wpn][value="${CSS.escape(b.dataset.arma)}"]`);
      sub = null; if (r) r.click(); else renderAcciones();
      return;
    }
    if (b.dataset.cierraSub) sub = null;
    if (b.dataset.esp && especial) { especial.click(b); return; }
    if (b.dataset.unicaPress) {   // acción única (pantalla ancha): si no se puede, explica por qué; si se puede, pulsa la de la ficha
      if (b.getAttribute("aria-disabled") === "true") { if (b.title) aviso(b.title, false, { siempre: true, ms: 7000, clave: "explica" }); return; }
      const src = document.querySelector(`#opcard [data-unica="${CSS.escape(b.dataset.unicaPress)}"]`);
      if (src) src.click();
      return;
    }
    const noDisponible = b.getAttribute("aria-disabled") === "true";
    // un botón que no se puede usar (o que las reglas restringen) explica por qué, en un aviso
    if (noDisponible || b.classList.contains("restricted")) {
      const razon = accionesHooks.porQue && accionesHooks.porQue(b.dataset.press);
      if (razon) { if (document.body.classList.contains("apaisado")) pistaBreve(razon, { cerca: true, ms: 4500 }); else aviso(razon, false, { siempre: true, ms: 7000, clave: "explica" }); }
    }
    if (noDisponible) return;
    const src = b.dataset.press && document.getElementById(b.dataset.press);
    if (src) src.click();
  });
  const quitar = document.getElementById("quitarsel");
  if (quitar) quitar.onclick = () => alQuitarSeleccion();
  renderAcciones();
}

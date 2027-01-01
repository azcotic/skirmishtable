/**
 * El agente seleccionado, en la franja de arriba (index.html #agentesel): una placa delgada con el retrato en un
 * escudo, el nombre, los PA (●●○), las heridas, los atributos con icono, el perfil del arma en mano y unos iconos
 * pequeños de sus habilidades y acciones únicas. Tocar el retrato abre la ficha completa (ficha.js); tocar un icono
 * muestra su explicación en una etiqueta debajo (#mtip), que se va sola o al tocar fuera.
 *
 * Solo lee el estado (state.sel, la ficha de reglas y las acciones únicas de habilidades.js): no decide nada.
 */
import { state } from '../state.js';
import { T, G, pulg, queHaceRegla, traducirRegla } from '../i18n/es.js';
import { TEAMCOL, WPN } from '../config.js';
import { KINDS } from '../engine/world.js';
import { armaPara, effHit, isInjured } from '../engine/dice.js';
import { RULES } from '../rules/index.js';
import { retrato, teamOf } from '../view3d/units.js';
import { emblemaDe } from './facciones.js';
import { activables } from './habilidades.js';
import { ICONO } from './iconos.js';
import { iconoArmaDe, partesArma } from './armas.js';
import { haySprite, nombreBase, sprite } from './sprites.js';
import { tray } from './panels.js';
import { effSave } from '../engine/dice.js';
import { paInicial } from '../game/acciones.js';
import { esMD } from '../game/mandragoras.js';
import { esPN } from '../game/noblez.js';
import { equipoEnFicha } from './ficha.js';

// iconos de estado que ponen otras reglas (Mandrágoras: ensombrecida, Fuegoimpío…): (op) => [{ k, ico, cls, titulo, texto }]
export const estadosExtra = [];

const A = T.agenteSel;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Durante el despliegue la placa muestra al agente que se va a poner: despliegue.js dice cuál (o null) y si se puede colocar el resto solo
export const placaDespliegue = { agente: () => null, auto: () => false };
// lo que explica cada icono, por su clave (se rellena al dibujar)
let tips = {};

// los PA: llenos los libres, vacíos los gastados
export const pipsPA = (libres, total) => Array.from({ length: total }, (_, i) => `<i class="${i < libres ? "on" : ""}"></i>`).join("");
const tramo = pct => pct <= 33 ? "crit" : pct <= 66 ? "dano" : "";

// el icono de una habilidad por lo que hace (lo dice su nombre o su explicación): así dos habilidades no se ven iguales
const TIPOS = [
  ["habCurar", /cura|recupera|sana|regenera|recobra/],
  ["habDefensa", /salvaci|cobertura|defens|ignora|armadura|resist|invulnera|reduce el da|aguant/],
  ["habDisparo", /dispar|a distancia|punter|precisi|francotir|apunta/],
  ["habCombate", /combat|cuerpo a cuerpo|golpe|carga|cargar|cuchill|espada|garra|desgarr|furia/],
  ["habMover", /mueve|moverse|movimiento|correr|retroced|vuel|salt|reposicion|recoloc|trepa/],
  ["habAura", /aura|visib|ocult|psiqu|vista|detect|enemigos? a|aliados? a/],
];
const sinTilde = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function tipoIcono(titulo, texto, porDefecto) {
  const t = sinTilde(titulo + " " + texto);
  for (const [ico, re] of TIPOS) if (re.test(t)) return ICONO[ico];
  return ICONO[porDefecto];
}

// El arma como está ahora, con lo que le dan los ardides y las habilidades en uso, y las reglas que ha ganado por ellos
export function armaAhora(op, w) {
  try {
    const x = armaPara(w, op, state.target && state.target.team !== op.team ? state.target : null, w.type === "R" ? "disparo" : "combate") || w;
    return { w: x, ganadas: x.rules.filter(r => !w.rules.includes(r)) };
  } catch (e) { return { w, ganadas: [] }; }   // alguna regla necesita un blanco para decidir
}
function iconos(op, perfil) {
  // primero, los ardides de estrategia en uso de su bando: su token, encendido mientras dura el punto de inflexión
  const enUso = ((tray.ardides || [])[op.team] || []).map(n => ({ k: "ar:" + n, dibujo: sprite(n, perfil.comando), cls: "enuso", titulo: n + " · " + A.enUso, texto: T.ardidDescDe(n, perfil.comando) || "" }));
  const fuera = [], cid = perfil.comando, dibujo = id => (haySprite(id, cid) ? sprite(id, cid) : null), D = T.fichaDatos;
  if (perfil.astartes) fuera.push({ k: "astartes", dibujo: dibujo("Astartes"), ico: ICONO.calavera, cls: "regla", titulo: D.astartes,
    texto: perfil.astartesBolter ? D.astartesBolterDesc : perfil.astartesPlasma ? D.astartesPlasmaDesc : D.astartesDesc });
  for (const c of activables()) {
    if (c.sec !== "unicas") continue;
    fuera.push({ k: c.k, dibujo: dibujo(c.k.slice(2)), ico: tipoIcono(c.nombre, c.desc || "", "habilidad"), cls: c.no ? "no" : "", titulo: c.nombre + (c.pa !== undefined ? ` · ${c.pa} ${G.pa.abrev}` : ""), texto: c.desc || c.estado || "" });
  }
  const yaEsta = new Set(fuera.map(c => nombreBase(c.titulo.split(" · ")[0]).toLowerCase()));   // su acción única ya sale arriba, con su botón
  for (const [i, r] of (T.fichaDatos.reglasAgente[perfil.comando + ":" + perfil.clave] || []).entries())
    if (!yaEsta.has(nombreBase(r[0]).toLowerCase())) fuera.push({ k: "r" + i, dibujo: dibujo(r[0]), ico: tipoIcono(r[0], r[1], "calavera"), cls: "regla", titulo: r[0], texto: r[1] + (r[2] ? " " + T.fichaDatos.noImplementada : "") });
  for (const e of equipoEnFicha(op)) fuera.push({ k: "eq:" + e.id, dibujo: dibujo(e.id), ico: tipoIcono(e.nombre, e.texto, "habilidad"), cls: "regla", titulo: e.nombre + " · " + T.fichaDatos.equipo, texto: e.texto });
  return [...estadosExtra.flatMap(f => f(op)), ...enUso, ...fuera.sort((a, b) => !!b.dibujo - !!a.dibujo)];   // las que tienen sprite, primero
}
// caben MAX iconos (menos de pie); si hay más, los primeros MAX-1 y un «+N» que abre la ficha completa (ahí están todos)
const DE_PIE = typeof matchMedia === "function" ? matchMedia("(orientation: portrait)") : { matches: true };
const maxIconos = () => DE_PIE.matches || innerHeight <= 500 ? 3 : 5;
// las iniciales de una habilidad (dos palabras con peso): distinguen dos iconos del mismo tipo
const iniciales = t => String(t).split(" · ")[0].split(/\s+/).filter(p => p.length > 2).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join("") || String(t).charAt(0).toUpperCase();

export function renderAgenteSel() {
  const box = document.getElementById("agentesel");
  if (!box) return;
  const porPoner = placaDespliegue.agente(), op = porPoner || (state.sel && state.sel.alive && state.sel.deployed !== false ? state.sel : null);
  document.body.classList.toggle("con-agente", !!op);
  box.hidden = false;
  box.classList.toggle("vacio", !op);
  // sin agente, la placa muestra la pista de la jugada (dom.js, hint): la franja no cambia de alto al seleccionar
  if (!op) { const p = pistaActual(); const html = `<p class="as-vacio" aria-hidden="true">${esc(p)}</p>`; if (box._html !== html) { box.innerHTML = html; box._html = html; ocultarTip(); } return; }
  const perfil = KINDS[op.kind] || {}, r = retrato(op), wb = WPN[op.weapon], { w, ganadas } = wb && !porPoner ? armaAhora(op, wb) : { w: wb, ganadas: [] };
  const pct = Math.max(0, Math.min(100, Math.round(100 * op.wounds / op.maxW)));
  box.classList.toggle("poniendo", !!porPoner);
  const libres = Math.max(0, op.ap), total = Math.max(paInicial(op), op.ap);
  // debajo siempre el emblema del comando (o la inicial): si el retrato aún no está o sale vacío, nunca queda un escudo hueco
  const t = teamOf(op.team), emb = t && emblemaDe(t.id);
  const cara = `<span class="as-letra${emb ? ` emb-${emb}` : ""}">${emb ? "" : esc((op.name || op.id).charAt(0))}</span>` + (r ? `<img src="${esc(r)}" alt="" draggable="false">` : "");
  const orden = !porPoner && RULES.orders && (op.order === "engage" || op.order === "conceal")
    ? `<span class="as-orden ${op.order}" title="${esc(T.ordenColor[op.order])}" aria-label="${esc(T.ordenColor[op.order])}">${op.order === "engage" ? ICONO.trabarse : ICONO.ocultarse}</span>` : "";
  const estados = [isInjured(op) ? `<em class="lesion">${esc(T.acciones.fichaHud.lesionado)}</em>` : "", !op.ready && !porPoner ? `<em class="usado">${esc(T.acciones.fichaHud.activado)}</em>` : ""].join("");
  const bajo = !porPoner && op.bajoTierra ? `<em class="usado">${esc(op.reserva ? T.legion.estado.reserva[0] : T.mantifex.tagBajo)}</em>` : !porPoner && (op.venenoMX === 0 || op.venenoMX === 1) ? `<em class="lesion">${esc(T.mantifex.tagVeneno)}</em>` : "";   // Mántifex
  const frag = !porPoner && op.fragmentos ? `<em class="lesion" title="${esc(T.vespid.tagFragmentos(op.fragmentos))}">✦${op.fragmentos}</em>` : "";   // Fragmento de neutrones
  tips = {};
  const todos = iconos(op, perfil), MAX = maxIconos() + (todos.length && todos[0].cls === "enuso" ? 1 : 0), ics = todos.length > MAX ? todos.slice(0, MAX - 1) : todos, resto = todos.length - ics.length;
  for (const c of ics) tips[c.k] = c;
  if (w) tips.arma = { titulo: w.name, texto: [w.type === "R" ? T.fichaDatos.distancia : T.fichaDatos.combate, w.rules.length ? T.ficha.reglas(w.rules) : ""].filter(Boolean).join(" · "),
    extra: ganadas.map(g => `<span class="tip-gana"><em>${esc(A.ahora)}: ${esc(traducirRegla(g))}</em>${esc(queHaceRegla(g))}</span>`).join("") };
  const arma = w ? `<button class="as-arma" data-tip="arma" aria-label="${esc(A.armaAria(w.name))}">${iconoArmaDe(op, w, true)}` +
    `<span class="as-wn">${esc(partesArma(w.name).base)}</span>${partesArma(w.name).modo ? `<i class="ar-modo">${esc(partesArma(w.name).modo)}</i>` : ""}<span class="as-wp"><b>${w.atk}</b>${A.ataques}<b>${effHit(op, w)}+</b><b>${w.dmgN}/${w.dmgC}</b></span>${ganadas.length ? `<em class="as-gana">${esc(A.gana(ganadas.map(traducirRegla)))}</em>` : ""}</button>` : "";
  const html =
    `<button class="as-retrato verficha" style="--eq:${TEAMCOL[op.team]}" aria-label="${esc(A.verFicha(op.name))}" title="${esc(A.verFicha(op.name))}">${cara}<span class="as-id">${esc(op.id)}</span></button>` +
    `<div class="as-cuerpo">` +
      `<div class="as-f1 verficha" title="${esc(A.verFicha(op.name))}"><b class="as-nom">${esc(op.name)}</b>${perfil.lider ? `<span class="as-lider">${esc(T.fichaDatos.lider)}</span>` : ""}${orden}${op.z && !porPoner ? `<span class="as-alt" title="${esc(T.mover.destino.arriba)}">▲ ${pulg(op.z)}</span>` : ""}${estados}${frag}${bajo}</div>` +
      `<div class="as-f2">` + (porPoner ? `<span class="as-poner">${esc(T.despliegue.arrastra)}</span>` : `<span class="as-pa verficha${op.ready ? "" : " usado"}" title="${esc(T.acciones.paTitulo(libres, op.apl))}" aria-label="${esc(T.acciones.paTitulo(libres, op.apl))}">${pipsPA(libres, total)}</span>` +
        `<span class="as-h verficha" aria-label="${esc(A.heridasAria(op.wounds, op.maxW))}"><span class="as-barra"><i class="${tramo(pct)}" style="width:${pct}%"></i></span><b>${op.wounds}/${op.maxW}</b></span>`) +
        (ics.length ? `<span class="as-ics">${ics.map(c => `<button class="as-ic ${c.cls}${c.dibujo ? " con-sprite" : ""}" data-tip="${esc(c.k)}" aria-label="${esc(c.titulo)}">${c.dibujo || `${c.ico}<i class="as-ini" aria-hidden="true">${esc(c.ini ?? iniciales(c.titulo))}</i>`}</button>`).join("")}` +
          (resto ? `<button class="as-ic mas verficha" aria-label="${esc(A.masIconos(resto))}" title="${esc(A.masIconos(resto))}">+${resto}</button>` : "") + `</span>` : "") + `</div>` +
      `<div class="as-f3"><span class="as-st" title="${esc(G.movimiento.es)}">${ICONO.statMov}<b>${pulg(RULES.moves.primary.allow(op))}</b></span>` +
        `<span class="as-st" title="${esc(G.salvacion.es)}">${ICONO.statSalv}<b>${esPN(op) || (esMD(op) && !porPoner) ? effSave(op) : op.save}+</b></span>${porPoner ? `<span class="as-st" title="${esc(G.heridas.es)}">${ICONO.statVida}<b>${op.maxW}</b></span>` : ""}${arma}` +
      `</div></div>` +
    (porPoner ? (placaDespliegue.auto() ? `<button class="as-auto" data-auto="1" title="${esc(T.despliegue.restoAzarTitulo)}">${ICONO.dado}<span>${T.despliegue.auto}</span></button>` : "") :
    `<button class="as-x" data-press="quitarsel" aria-label="${esc(T.acciones.deseleccionarTitulo)}" title="${esc(T.acciones.deseleccionarTitulo)}">${ICONO.cerrar}</button>`);
  if (box._html !== html) { box.innerHTML = html; box._html = html; ocultarTip(); }
}

// la pista de la jugada que escribió dom.js en #hint
function pistaActual() { const h = document.getElementById("hint"); return (h && h.textContent) || T.ayuda.inicio; }

function ocultarTip() { const t = document.getElementById("mtip"); if (t && !t.hidden) t.hidden = true; }
let tipT = null;
function mostrarTip(b) {
  const t = document.getElementById("mtip"), c = tips[b.dataset.tip];
  if (!t || !c) return;
  if (!t.hidden && t.dataset.de === b.dataset.tip) { ocultarTip(); return; }
  t.innerHTML = `${c.dibujo || ""}<b>${esc(c.titulo)}</b>${c.texto ? `<span>${esc(c.texto)}</span>` : ""}${c.extra || ""}`;
  t.dataset.de = b.dataset.tip;
  t.hidden = false;
  const f = t.parentElement.getBoundingClientRect(), r = b.getBoundingClientRect();
  t.style.left = Math.max(6, Math.min(f.width - t.offsetWidth - 6, r.left - f.left + r.width / 2 - t.offsetWidth / 2)) + "px";
  t.style.top = (r.bottom - f.top + 6) + "px";
  clearTimeout(tipT);
  tipT = setTimeout(ocultarTip, 7000);
}

export function wireAgenteSel() {
  const box = document.getElementById("agentesel");
  if (!box) return;
  box.addEventListener("click", ev => {
    const tip = ev.target.closest("[data-tip]");
    if (tip) { mostrarTip(tip); return; }
    if (ev.target.closest("[data-auto]")) { placaDespliegue.alAuto(); return; }
    const p = ev.target.closest("[data-press]");
    if (p) { const src = document.getElementById(p.dataset.press); if (src) src.click(); }
  });
  document.addEventListener("pointerdown", ev => { if (!ev.target.closest("#mtip, [data-tip]")) ocultarTip(); });
}

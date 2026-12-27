/**
 * El registro se puede tocar: los nombres de agentes, bandos, ardides, habilidades y armas salen en color (al agente, el de su
 * bando) y al tocar uno aparece arriba, en el sitio de la placa, una tarjeta con lo que hace falta para entender la jugada. Si es
 * un agente, el mapa lo busca y lo señala.
 *
 * dom.js llama a enlazar() con cada línea nueva; aquí solo se marcan los nombres sobre el texto ya escrito, así que lo que viaja
 * en línea y las grabaciones no cambian.
 */
import { G, REGLAS_ARMA, T, pulg, queHaceRegla, traducirRegla } from '../i18n/es.js';
import { ARDIDES } from '../i18n/nombres.js';
import { TEAMCOL, TEAMCOL_LT, TEAMNAME, WPN } from '../config.js';
import { KINDS, OPS } from '../engine/world.js';
import { effHit, isInjured } from '../engine/dice.js';
import { RULES } from '../rules/index.js';
import { unicasDe } from '../game/unicas.js';
import { state } from '../state.js';
import { teamOf } from '../view3d/units.js';
import { logEl, logHooks } from './dom.js';
import { tray } from './panels.js';
import { emblemaDe } from './facciones.js';
import { ICONO } from './iconos.js';
import { abrirFicha } from './ficha.js';
import { cara } from './pantalla-fin.js';
import { nombreBase, sprite } from './sprites.js';
import { enfocar } from './vista2d.js';

const R = T.registroCtx;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/* ---------- qué nombres se reconocen: los de los dos comandos en la mesa ---------- */
let terminos = new Map(), patron = null, firma = "";
function preparar() {
  const f = OPS.map(o => o.id + o.name).join() + [0, 1].map(s => (teamOf(s) || {}).id).join();
  if (f === firma) return;
  firma = f; terminos = new Map();
  // el primero que llega se queda con el nombre: agentes, bandos, ardides, habilidades y, al final, armas
  const poner = (n, d) => { if (n && n.length > 2 && !terminos.has(n)) terminos.set(n, d); };
  for (const o of OPS) { const t = terminos.get(o.name); if (t) t.ids.push(o.id); else poner(o.name, { tipo: "agente", ids: [o.id] }); }
  for (const s of [0, 1]) {
    poner(TEAMNAME[s], { tipo: "bando", s });
    const t = teamOf(s), a = t && ARDIDES[t.id];
    if (t && !(teamOf(1 - s) && teamOf(1 - s).id === t.id)) poner(t.name, { tipo: "bando", s });
    if (a) for (const n of [...a.estrategia, ...a.tiroteo]) poner(n, { tipo: "ardid", comando: t.id });
  }
  for (const o of OPS) {
    const k = KINDS[o.kind] || {};
    for (const r of T.fichaDatos.reglasAgente[k.comando + ":" + k.clave] || []) poner(nombreBase(r[0]), { tipo: "habilidad", id: r[0], texto: r[1], comando: k.comando });
    for (const id of unicasDe(o)) { const u = T.unicas[id]; if (u && u.nombre && !/^mision/.test(id)) poner(u.nombre, { tipo: "habilidad", id, texto: u.desc, comando: k.comando }); }
  }
  for (const o of OPS) for (const w of o.weapons || []) if (WPN[w]) poner(WPN[w].name, { tipo: "arma", w, op: o.id });
  for (const [en, es] of Object.entries(REGLAS_ARMA)) if (!/\*/.test(en) && !/^(Toxic|Poison|PSYCHIC|Sensory)$/.test(en)) poner(es, { tipo: "regla", en });
  const lista = [...terminos.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  patron = lista.length ? new RegExp(`(?<![\\p{L}\\d])(?:${lista.join("|")})(?![\\p{L}\\d])`, "gu") : null;
}
// Con varios agentes del mismo nombre, el que está en la jugada (elegido o blanco); si no se sabe, todos
function cuales(ids) {
  const enJuego = [state.sel, state.target].filter(o => o && ids.includes(o.id)).map(o => o.id);
  return ids.length > 1 && enJuego.length === 1 ? enJuego : ids;
}
function enlazar(p) {
  preparar();
  if (new RegExp(`^${G.puntoInflexion.es} \\d`, "i").test(p.textContent)) p.classList.add("hito");
  if (!patron) return;
  const textos = [], w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) textos.push(w.currentNode);
  for (const t of textos) {
    const s = t.textContent, f = document.createDocumentFragment();
    let i = 0;
    for (const m of s.matchAll(patron)) {
      const d = terminos.get(m[0]), a = document.createElement("a");
      a.className = "rg rg-" + d.tipo; a.setAttribute("role", "button"); a.tabIndex = 0; a.textContent = m[0];
      if (d.tipo === "agente") {
        const ids = cuales(d.ids), bandos = new Set(ids.map(id => id[0]));
        a.dataset.ids = ids.join();
        if (bandos.size === 1) a.classList.add("eq" + OPS.find(o => o.id === ids[0]).team);
      } else { a.dataset.n = m[0]; if (d.tipo === "bando") a.classList.add("eq" + d.s); }
      f.append(s.slice(i, m.index), a);
      i = m.index + m[0].length;
    }
    if (i) { f.append(s.slice(i)); t.replaceWith(f); }
  }
}

/* ---------- la tarjeta de arriba ---------- */
const caja = () => document.getElementById("regctx");
let elegido = null;
const arma = (op, w) => `<li>${w.type === "R" ? ICONO.distancia : ICONO.cuerpo}<b>${esc(w.name)}</b><span>${w.atk} · ${op ? effHit(op, w) : w.hit}+ · ${w.dmgN}/${w.dmgC}</span>${w.rules.length ? `<small>${esc(w.rules.map(traducirRegla).join(", "))}</small>` : ""}</li>`;
function deAgente(ids, id) {
  const op = OPS.find(o => o.id === id);
  if (!op) return "";
  const k = KINDS[op.kind] || {}, t = teamOf(op.team), pct = Math.round(100 * (op.alive ? op.wounds : 0) / op.maxW);
  const estado = op.deployed === false ? R.sinDesplegar : !op.alive ? T.fichaDatos.caido : [isInjured(op) ? T.fichaDatos.lesionado : "", op.ready ? R.apostado : R.usado, op.order === "conceal" ? R.oculto : R.trabado].filter(Boolean).join(" · ");
  return `<div class="rc-ag" style="--eq:${TEAMCOL[op.team]};--eqlt:${TEAMCOL_LT[op.team]}">${cara(op, k.comando || (t || {}).id)}<div class="rc-t"><h3>${esc(op.name)}<em>${esc(op.id)}</em></h3><p>${esc(estado)}</p>` +
    `<div class="fi-vida"><span class="as-barra"><i class="${pct <= 33 ? "crit" : pct <= 66 ? "dano" : ""}" style="width:${pct}%"></i></span><b>${op.alive ? op.wounds : 0}/${op.maxW}</b></div>` +
    `<div class="rc-st"><span>${ICONO.statMov}${pulg(RULES.moves.primary.allow(op))}</span><span>${ICONO.statSalv}${op.save}+</span><span>${ICONO.habilidad}${op.apl} ${G.lpa.abrev}</span><button data-rcficha="${esc(op.id)}">${T.fichaDatos.ver}</button></div></div></div>` +
    (ids.length > 1 ? `<div class="rc-otros"><span>${R.varios}</span>${ids.map(x => `<button data-rcid="${esc(x)}" aria-pressed="${x === id}">${esc(x)}</button>`).join("")}</div>` : "");
}
function contenido(a, id) {
  if (a.dataset.ids) return deAgente(a.dataset.ids.split(","), id);
  const n = a.dataset.n, d = terminos.get(n);
  if (!d) return "";
  if (d.tipo === "bando") {
    const t = teamOf(d.s), suyos = OPS.filter(o => o.team === d.s), e = t && emblemaDe(t.id);
    return `<div class="rc-ag" style="--eq:${TEAMCOL[d.s]};--eqlt:${TEAMCOL_LT[d.s]}"><span class="rc-emb${e ? ` emb-${e}` : ""}"></span><div class="rc-t"><h3>${esc(t ? t.name : n)}</h3>` +
      `<p>${esc(R.bando(tray.vp[d.s], tray.cp[d.s]))}</p><p>${esc(T.fin.enPie(suyos.filter(o => o.alive).length, suyos.length))}</p></div></div>`;
  }
  if (d.tipo === "arma") return `<ul class="rc-arma">${arma(OPS.find(o => o.id === d.op), WPN[d.w])}</ul>`;
  if (d.tipo === "regla") return `<div class="rc-t"><h3>${esc(n)}</h3><p>${R.regla}</p></div><p class="rc-que">${esc(queHaceRegla(d.en === "Seek" ? d.en : d.en + " x"))}</p>`;
  const texto = d.tipo === "ardid" ? T.ardidDescDe(n, d.comando) || T.pantallaArdides.sinDesc : d.texto || "";
  return `<div class="rc-hab">${sprite(d.tipo === "ardid" ? n : d.id, d.comando)}<div class="rc-t"><h3>${esc(n)}</h3><p>${esc(d.tipo === "ardid" ? R.ardid : R.habilidad)}</p></div></div><p class="rc-que">${esc(texto)}</p>`;
}
// en el sitio de la placa del agente (de pie) o en la esquina libre de la izquierda (acostado, la hoja va a la derecha)
function colocar(c) {
  const p = document.getElementById("agentesel").getBoundingClientRect();
  Object.assign(c.style, { top: p.top + "px", left: p.left + "px", width: Math.min(p.width, 560) + "px" });
}
function abrir(a, id) {
  const c = caja(), ids = a.dataset.ids && a.dataset.ids.split(","), html = contenido(a, ids && (id || ids[0]));
  if (!html) return;
  if (elegido) elegido.classList.remove("viendo");
  elegido = a; a.classList.add("viendo");
  c.innerHTML = `${html}<button class="rc-x" data-rcx="1" aria-label="${R.cerrar}">${ICONO.cerrar}</button>`;
  c.hidden = false; colocar(c);
  const op = ids && OPS.find(o => o.id === (id || ids[0]));
  if (op && op.alive && op.deployed !== false) enfocar(op, TEAMCOL_LT[op.team]);
}
export function cerrarContexto() {
  const c = caja();
  if (!c || c.hidden) return;
  c.hidden = true;
  if (elegido) { elegido.classList.remove("viendo"); elegido = null; }
}

export function wireRegistro() {
  const c = caja();
  if (!c || !logEl) return;
  logHooks.pintar = enlazar;
  for (const p of logEl.children) enlazar(p);
  const tocar = ev => { const a = ev.target.closest(".rg"); if (!a) return; ev.preventDefault(); if (a === elegido) cerrarContexto(); else abrir(a); };
  logEl.addEventListener("click", tocar);
  logEl.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") tocar(ev); });
  c.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.rcx) cerrarContexto();
    else if (b.dataset.rcid) abrir(elegido, b.dataset.rcid);
    else if (b.dataset.rcficha) { const op = OPS.find(o => o.id === b.dataset.rcficha); cerrarContexto(); abrirFicha(op); }
  });
  // al cerrar el registro o empezar otra cosa en la mesa, la tarjeta se va con él
  new MutationObserver(() => { if (document.getElementById("sidepanel").dataset.tab !== "registro") cerrarContexto(); }).observe(document.getElementById("sidepanel"), { attributes: true, attributeFilter: ["data-tab"] });
  window.addEventListener("resize", () => { if (!c.hidden) colocar(c); });
}

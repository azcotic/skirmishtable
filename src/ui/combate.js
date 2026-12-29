/**
 * Escena de combate (estilo "Advance Wars"): al resolverse un disparo o un combate cuerpo a cuerpo, una pantalla completa
 * muestra al atacante a la izquierda y al defensor a la derecha (borde verde = aliado, rojo = enemigo) con sus barras de
 * heridas, el tapete con los dados de las dos tiradas en el centro y, debajo, un resumen corto. Las barras bajan al
 * final y la escena se queda hasta que el jugador toca «Continuar»; la computadora espera (animar.js, asentado) y, si hay otro ataque, sale
 * después. Con la velocidad Saltar no sale. Se apaga en ⚙ ("Escena de combate").
 *
 * Solo dibuja: las reglas y el registro siguen en panels.js. Devuelve true si se mostró (entonces panels.js no lanza el
 * aviso de texto, que taparía los dados).
 */
import { vibrar } from './tacto.js';
import { T } from '../i18n/es.js';
import { COLOR_ALIADO, COLOR_ENEMIGO, esAliado } from '../config.js';
import { retrato } from '../view3d/units.js';
import { options } from './options.js';
import { avisoHooks } from './dom.js';
import { cargarFx, crearFx, cuerpoDe, efectoDeArma } from './fx-canvas.js';
import { KINDS } from '../engine/world.js';
import { emblemaDe } from './facciones.js';
import { escenaAbierta, registrarAtaque } from './animar.js';
import { saltandoIA } from './ritmo.js';
import { control } from './control.js';
import { sonar } from './sonido.js';

const esc = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
const lado = op => (esAliado(op.team) ? "ali" : "ene");
export const colorDe = op => (esAliado(op.team) ? COLOR_ALIADO.lt : COLOR_ENEMIGO.lt);
// nombre de un agente para el resumen: "B4 Siembramiedos", en verde o rojo según su bando (dos agentes pueden llamarse igual)
export const nombreColor = op => `<b class="ec-n ${lado(op)}">${esc(op.id)} ${esc(op.name)}</b>`;

// cd: desde qué valor es crítico (Letal x+)
const resultado = (v, hit, cd = 6) => (v >= cd ? "crit" : v === 1 || v < hit ? "miss" : "hit");
const cuenta = (dice, hit, cd = 6) => ({ crit: dice.filter(v => v >= cd).length, ok: dice.filter(v => v < cd && v !== 1 && v >= hit).length });
// contra Rompealmas se salva con resultados iguales o menores que la LPA: el 1 es crítico
const conLpa = (v, lpa) => (v === 1 ? "crit" : v <= lpa ? "hit" : "miss");
const dado = (v, hit, i, cd, lpa = null) => `<span class="mdie ${lpa === null ? resultado(v, hit, cd) : conLpa(v, lpa)}" data-f="${v}" style="--i:${i}">${"<i></i>".repeat(9)}</span>`;
const GOTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c3.6 5 7 8.7 7 12.6A7 7 0 0 1 5 14.6C5 10.7 8.4 7 12 2z"/></svg>';   // un éxito de ataque guardado sin tirar (Certera)
const ESCUDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l8.4 3v6.2c0 5.2-3.5 8.8-8.4 10.8-4.9-2-8.4-5.6-8.4-10.8V5z"/></svg>';
const pct = (w, max) => Math.max(0, Math.min(100, Math.round(100 * w / Math.max(1, max))));
const tono = p => (p <= 33 ? "crit" : p <= 66 ? "dano" : "");

// Los efectos de la escena (fx-canvas.js) sobre el lado que recibe el daño: el del arma, cómo sangra cada cual y, si cae, su grito y
// la figura que se deshace. de y a: heridas antes y después; op: quien lo recibe; arma: la del otro
const cuerpoOp = op => cuerpoDe(emblemaDe((KINDS[op.kind] || {}).comando), op.name);
function herir(s, op, arma, tipo, veneno) {
  const f = s.querySelector(".ec-fig"), Q = cuerpoOp(op), A = efectoDeArma(arma, tipo), cae = +s.dataset.h1 <= 0, hacia = s.classList.contains("der") ? 1 : -1;
  if (!f || !lienzo) return;
  const c = lienzo.centro(f), tam = Math.max(c.w, c.h) * 1.35, serie = A.son === "bolter" ? 3 : 1;
  for (let i = 0; i < serie; i++) lienzo.sprite(A.fx, { x: c.x + (serie > 1 ? (i - 1) * c.w * .2 : 0), y: c.y + (serie > 1 ? [.1, -.18, .05][i] * c.h : 0), tam: tam * (serie > 1 ? .62 : 1), demora: i * 85, ms: 560, espejo: hacia < 0 });
  lienzo.sprite("chispas", { x: c.x, y: c.y, tam: tam * .8, demora: 40 });
  lienzo.sprite(Q.sangre, { x: c.x, y: c.y, tam: tam * .85, demora: 90, ms: 700, espejo: hacia < 0, desde: 1 }); sonar("sangre", { vol: .7, demora: .1 });
  if (veneno) lienzo.sprite("icor", { x: c.x, y: c.y, tam, demora: 450, ms: 800 });
  if (!cae) return;
  sonar(Q.grito, { demora: .16 }); if (!control.jugando || esAliado(op.team)) vibrar([60, 40, 140, 50, 220]);
  if (Q.extra) lienzo.sprite(Q.extra, { x: c.x, y: c.y, tam: tam * 1.2, demora: 120, ms: 900 });
  if (f.tagName === "IMG") { lienzo.deshacer(f, { empuje: hacia * 150, espejo: getComputedStyle(f).transform.startsWith("matrix(-1"), ceniza: Q.ceniza }); f.style.visibility = "hidden"; }
  lienzo.sprite("humo", { x: c.x, y: c.y + c.h * .2, tam: tam * 1.2, demora: 260, ms: 1400, vy: -26, alfa: .8 });
}

let golpe = null, salida = null, raiz = null;
let lienzo = null;   // el de la escena abierta
let lista = 0;   // hasta entonces no la cierra un toque: el de Disparar o el de la última decisión podría caer encima
let pendientes = [];   // ataques que llegaron con una escena sin leer: salen de uno en uno, al cerrar la anterior
function ocultar() {
  clearTimeout(golpe);
  if (!raiz || raiz.hidden) return;
  raiz.classList.add("saliendo");
  const r = raiz; salida = setTimeout(() => { r.hidden = true; r.classList.remove("saliendo"); if (lienzo) { lienzo.quitar(); lienzo = null; } r.innerHTML = ""; }, 220);
  if (pendientes.length) { const c = pendientes.shift(); setTimeout(() => mostrar(c), 230); return; }   // la computadora sigue esperando
  document.body.classList.remove("en-combate");
  escenaAbierta(false);
  avisoHooks.alCerrar();          // las cajas de dados se cierran con la escena
}

function lateral(op, antes, fin, quien, bando = lado(op)) {
  const r = retrato(op), p0 = pct(antes, op.maxW), p1 = pct(fin, op.maxW);
  const cara = r ? `<img class="ec-cara" src="${r}" alt="">` : `<span class="ec-cara ec-letra">${esc(op.id)}</span>`;
  const grande = r ? `<img class="ec-fig" src="${r}" alt="">` : `<span class="ec-fig ec-letra grande">${esc(op.id)}</span>`;
  return `<section class="ec-lado ${quien} ${bando}" data-h0="${antes}" data-h1="${fin}">
    <div class="ec-panel">${cara}<div class="ec-nom"><b>${esc(op.id)} · ${esc(op.name)}</b><span class="ec-barra"><i class="${tono(p0)}" style="width:${p0}%" data-a="${p1}"></i></span></div>
      <div class="ec-h"><small>${T.hud.stat.heridas}</small><b>${antes}</b></div></div>
    <div class="ec-mini">${grande}<span class="ec-ped"></span></div></section>`;
}

// c: { tipo: "shoot" | "fight", a, b, atq: {dice, hit}, def: {dice, hit}, antes: [heridas de a, de b], resumen: html, veneno?: [a, b] (quién queda envenenado), armas?: [nombre del arma de a, de b] }
export function escenaCombate(c) {
  const conEscena = options.escenaCombate !== "no" && !saltandoIA() && typeof document !== "undefined";
  registrarAtaque({ ...c, conEscena });   // en el mapa: trazado, impacto y daño, al cerrarse la escena
  if (!conEscena) return false;
  c = { ...c, fin: [c.a.wounds, c.b.wounds], motivo: control.jugando ? control.motivo : "" };   // tal como quedó este ataque
  if (raiz && !raiz.hidden && !raiz.classList.contains("saliendo")) pendientes.push(c); else mostrar(c);
  return true;
}
function mostrar(c) {
  if (!raiz) { raiz = document.createElement("div"); raiz.id = "escenacombate"; raiz.className = "escenacombate"; raiz.hidden = true; document.body.appendChild(raiz); raiz.addEventListener("click", ev => { if (ev.target.closest(".ec-seguir") && performance.now() >= lista) ocultar(); }); }
  const E = T.escenaCombate, f = c.tipo === "fight";
  const ba = lado(c.a), bb = lado(c.b) !== ba ? lado(c.b) : ba === "ali" ? "ene" : "ali";   // fuego amigo (Área): el blanco va enfrente igual
  // de pie es un duelo vertical: el aliado abajo y el enemigo arriba (como en el mapa), cada uno con sus dados al lado (ficha.css)
  raiz.classList.toggle("a-abajo", ba === "ali");
  const fila = (t, eti, quien) => `<div class="ec-fila ${quien} ${quien === "a" ? ba : bb}"><span class="ec-eti">${eti}${quien === "a" && c.armas && c.armas[0] ? `<small>${esc(c.armas[0])}</small>` : ""}</span><span class="ec-dados">${t.dice.map((v, i) => dado(v, t.hit, i, t.cd, t.lpa ?? null)).join("")}${`<span class="ec-extra seguro" title="${esc(T.enCurso.certera)}">${GOTA}<small>${esc(T.enCurso.certeraCorto)}</small></span>`.repeat(t.seguros || 0)}${`<span class="ec-extra cob" title="${esc(T.enCurso.guardado)}">${ESCUDO}<small>${esc(T.enCurso.guardadoCorto)}</small></span>`.repeat(t.guardados || 0)}${t.cobertura ? `<span class="ec-extra cob" title="${esc(T.enCurso.cobertura)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l8.4 3v6.2c0 5.2-3.5 8.8-8.4 10.8-4.9-2-8.4-5.6-8.4-10.8V5z"/></svg><small>${esc(T.enCurso.cobCorto)}</small></span>` : ""}${`<span class="ec-extra quitado" title="${esc(T.enCurso.quitado)}">✕</span>`.repeat(t.quitados || 0)}</span>` +
    `<span class="ec-cuenta">${(k => E.cuenta(k.crit, k.ok + (t.cobertura ? 1 : 0) + (t.guardados || 0) + (t.seguros || 0)))(t.lpa == null ? cuenta(t.dice, t.hit, t.cd) : { crit: t.dice.filter(v => v === 1).length, ok: t.dice.filter(v => v > 1 && v <= t.lpa).length })}</span></div>`;
  raiz.innerHTML = `<header class="ec-titulo"><span>${E.titulo[c.tipo]}</span></header>` +
    lateral(c.a, c.antes[0], c.fin[0], "izq", ba) +
    `<section class="ec-centro"><div class="ec-tapete">${fila(c.atq, f ? E.golpes : E.ataque, "a")}${fila(c.def, f ? E.golpes : E.salvacion, "b")}</div>` +
    `<div class="ec-paso">${c.paso ? `<p class="ec-blanco">${esc(c.paso)}${lado(c.a) === lado(c.b) ? ` · ${esc(T.disparo.amigoEnArea)}` : ""}</p>` : ""}${(c.reglas || []).length ? `<div class="ec-reglas">${c.reglas.map((r, i) => `<span style="--n:${i}">${esc(r)}</span>`).join("")}</div>` : ""}<p class="ec-res">${c.resumen}</p>${c.motivo ? `<p class="ec-motivo">${esc(E.motivo(c.motivo))}</p>` : ""}</div></section>` +
    lateral(c.b, c.antes[1], c.fin[1], "der", bb) +
    `<button class="ec-seguir" type="button">${E.continuar}</button>`;
  clearTimeout(salida); clearTimeout(golpe);   // una escena detrás de otra: la anterior ya no la cierra
  lienzo = crearFx(raiz); cargarFx([...(c.armas || []).filter(Boolean).map(n => efectoDeArma(n, c.tipo).fx), cuerpoOp(c.a).sangre, cuerpoOp(c.b).sangre, cuerpoOp(c.a).extra, cuerpoOp(c.b).extra, "chispas", "humo", ...((c.veneno || []).some(Boolean) ? ["icor"] : [])].filter(Boolean));
  raiz.hidden = false; raiz.classList.remove("saliendo");
  document.body.classList.add("en-combate"); escenaAbierta(true);
  sonar("dados");
  // al final de la caída de los dados, las barras bajan y el número de heridas cuenta hacia atrás
  const v = control.jugando && options.velocidadIA === "x2" ? 0.6 : 1;
  golpe = setTimeout(() => {
    sonar(efectoDeArma((c.armas || [])[0], c.tipo).son, { vol: 0.9 });
    if (c.antes[1] !== c.fin[1] || c.antes[0] !== c.fin[0]) sonar("impacto", { demora: 0.12 });
    for (const s of raiz.querySelectorAll(".ec-lado")) {
      const i = s.querySelector(".ec-barra i"), h = s.querySelector(".ec-h b"), de = +s.dataset.h0, a = +s.dataset.h1;
      if (i) { i.style.width = i.dataset.a + "%"; i.className = tono(+i.dataset.a); }
      if (h && de !== a) { let v = de; const paso = setInterval(() => { v += a < v ? -1 : 1; h.textContent = v; if (v === a) clearInterval(paso); }, Math.min(60, 500 / Math.abs(de - a))); }
      if (a < de) {   // cuánto le quitó y, si cayó, el sello de la baja
        const m = s.querySelector(".ec-mini"), n = document.createElement("b"); n.className = "ec-dano"; n.textContent = "−" + (de - a); m.appendChild(n);
        if (a <= 0) { const k = document.createElement("b"); k.className = "ec-baja"; k.textContent = E.baja; m.appendChild(k); s.classList.add("caido"); }
      }
      if (de !== a) { const k = s.classList.contains("izq") ? 0 : 1; s.classList.add("golpeado"); herir(s, k ? c.b : c.a, (c.armas || [])[1 - k] || (c.armas || [])[0], c.tipo, c.veneno && c.veneno[k]); }   // el efecto lo pone el arma de quien golpea
    }
  }, 950 * v);   // después de caer las dos tiradas
  // cada regla que contó cae como un sello, una tras otra, con su golpe y su vibración
  const nr = (c.reglas || []).length, prop = !control.jugando;
  for (let i = 0; i < nr; i++) setTimeout(() => { if (!raiz.hidden && !raiz.classList.contains("saliendo")) { sonar("pv", { vol: 0.6 }); if (prop) vibrar(18); } }, 1150 + i * 230);
  lista = performance.now() + 700;   // no se cierra sola nunca: solo con «Continuar»
}
// al cambiar la velocidad de la computadora a «Saltar» (ia.js): fuera todo lo pendiente
export const cerrarEscenaCombate = () => { pendientes = []; ocultar(); };

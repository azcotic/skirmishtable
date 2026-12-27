/**
 * Escena de combate (estilo "Advance Wars"): al resolverse un disparo o un combate cuerpo a cuerpo, una pantalla completa
 * muestra al atacante a la izquierda y al defensor a la derecha (borde verde = aliado, rojo = enemigo) con sus barras de
 * heridas, el tapete con los dados de las dos tiradas en el centro y, debajo, un resumen corto. Las barras bajan al
 * final y la escena se queda hasta que el jugador toca en cualquier parte; la computadora espera (animar.js, asentado). En su turno a
 * velocidad Rápida se va sola; con Saltar no sale. Se apaga en ⚙ ("Escena de combate").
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
import { fxDeArma, sonidoDeArma } from './fx-armas.js';
import { escenaAbierta, registrarAtaque } from './animar.js';
import { saltandoIA } from './ritmo.js';
import { control } from './control.js';
import { sonar } from './sonido.js';

const esc = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
const lado = op => (esAliado(op.team) ? "ali" : "ene");
export const colorDe = op => (esAliado(op.team) ? COLOR_ALIADO.lt : COLOR_ENEMIGO.lt);
// nombre de un agente para el resumen: "B4 Siembramiedos", en verde o rojo según su bando (dos agentes pueden llamarse igual)
export const nombreColor = op => `<b class="ec-n ${lado(op)}">${esc(op.id)} ${esc(op.name)}</b>`;

const resultado = (v, hit) => (v === 6 ? "crit" : v === 1 || v < hit ? "miss" : "hit");
const cuenta = (dice, hit) => ({ crit: dice.filter(v => v === 6).length, ok: dice.filter(v => v !== 6 && v !== 1 && v >= hit).length });
const dado = (v, hit, i) => `<span class="mdie ${resultado(v, hit)}" data-f="${v}" style="--i:${i}">${"<i></i>".repeat(9)}</span>`;
const pct = (w, max) => Math.max(0, Math.min(100, Math.round(100 * w / Math.max(1, max))));
const tono = p => (p <= 33 ? "crit" : p <= 66 ? "dano" : "");

// un efecto de sprite (tira de 6 cuadros de pixel art, src/assets/ui/fx-*.png) sobre la miniatura de ese lado
function fx(lado, tipo, retraso) {
  const m = lado.querySelector(".ec-mini");
  if (!m) return;
  const e = document.createElement("span");
  e.className = "ec-fx fx-" + tipo; e.style.animationDelay = retraso + "ms";
  m.appendChild(e);
  setTimeout(() => e.remove(), 1500 + retraso);
}

let cierre = null, golpe = null, salida = null, raiz = null;
let lista = 0;   // hasta entonces no la cierra un toque: el de Disparar o el de la última decisión podría caer encima
function ocultar() {
  clearTimeout(cierre); clearTimeout(golpe); cierre = null;
  if (!raiz || raiz.hidden) return;
  raiz.classList.add("saliendo");
  const r = raiz; salida = setTimeout(() => { r.hidden = true; r.classList.remove("saliendo"); r.innerHTML = ""; }, 220);
  document.body.classList.remove("en-combate");
  escenaAbierta(false);
  avisoHooks.alCerrar();          // las cajas de dados se cierran con la escena
}

function lateral(op, antes, quien) {
  const r = retrato(op), p0 = pct(antes, op.maxW), p1 = pct(op.wounds, op.maxW);
  const cara = r ? `<img class="ec-cara" src="${r}" alt="">` : `<span class="ec-cara ec-letra">${esc(op.id)}</span>`;
  const grande = r ? `<img class="ec-fig" src="${r}" alt="">` : `<span class="ec-fig ec-letra grande">${esc(op.id)}</span>`;
  return `<section class="ec-lado ${quien} ${lado(op)}" data-h0="${antes}" data-h1="${op.wounds}">
    <div class="ec-panel">${cara}<div class="ec-nom"><b>${esc(op.id)} · ${esc(op.name)}</b><span class="ec-barra"><i class="${tono(p0)}" style="width:${p0}%" data-a="${p1}"></i></span></div>
      <div class="ec-h"><small>${T.hud.stat.heridas}</small><b>${antes}</b></div></div>
    <div class="ec-mini">${grande}<span class="ec-ped"></span></div></section>`;
}

// c: { tipo: "shoot" | "fight", a, b, atq: {dice, hit}, def: {dice, hit}, antes: [heridas de a, de b], resumen: html, veneno?: [a, b] (quién queda envenenado), armas?: [nombre del arma de a, de b] }
export function escenaCombate(c) {
  const conEscena = options.escenaCombate !== "no" && !saltandoIA() && typeof document !== "undefined";
  registrarAtaque({ ...c, conEscena });   // en el mapa: trazado, impacto y daño, al cerrarse la escena
  if (!conEscena) return false;
  if (!raiz) { raiz = document.createElement("div"); raiz.id = "escenacombate"; raiz.className = "escenacombate"; raiz.hidden = true; document.body.appendChild(raiz); raiz.addEventListener("click", () => { if (performance.now() >= lista) ocultar(); }); }
  const E = T.escenaCombate, f = c.tipo === "fight";
  // de pie es un duelo vertical: el aliado abajo y el enemigo arriba (como en el mapa), cada uno con sus dados al lado (ficha.css)
  raiz.classList.toggle("a-abajo", lado(c.a) === "ali" || lado(c.b) !== "ali");
  const fila = (t, eti, quien) => `<div class="ec-fila ${quien} ${lado(quien === "a" ? c.a : c.b)}"><span class="ec-eti">${eti}</span><span class="ec-dados">${t.dice.map((v, i) => dado(v, t.hit, i)).join("")}</span>` +
    `<span class="ec-cuenta">${(k => E.cuenta(k.crit, k.ok))(cuenta(t.dice, t.hit))}</span></div>`;
  raiz.innerHTML = `<header class="ec-titulo"><span>${E.titulo[c.tipo]}</span></header>` +
    lateral(c.a, c.antes[0], "izq") +
    `<section class="ec-centro"><div class="ec-tapete">${fila(c.atq, f ? E.golpes : E.ataque, "a")}${fila(c.def, f ? E.golpes : E.salvacion, "b")}</div>` +
    `<div class="ec-paso">${(c.reglas || []).length ? `<div class="ec-reglas">${c.reglas.map((r, i) => `<span style="--n:${i}">${esc(r)}</span>`).join("")}</div>` : ""}<p class="ec-res">${c.resumen}</p></div></section>` +
    lateral(c.b, c.antes[1], "der") +
    `<button class="ec-seguir" type="button">${E.continuar}</button>`;
  clearTimeout(salida); clearTimeout(golpe);   // una escena detrás de otra: la anterior ya no la cierra
  raiz.hidden = false; raiz.classList.remove("saliendo");
  document.body.classList.add("en-combate"); escenaAbierta(true);
  sonar("dados");
  // al final de la caída de los dados, las barras bajan y el número de heridas cuenta hacia atrás
  const v = control.jugando && options.velocidadIA === "x2" ? 0.6 : 1;
  golpe = setTimeout(() => {
    sonar(sonidoDeArma((c.armas || [])[0], c.tipo), { vol: 0.8 });
    if (c.antes[1] !== c.b.wounds || c.antes[0] !== c.a.wounds) sonar("impacto", { demora: 0.12 });
    for (const s of raiz.querySelectorAll(".ec-lado")) {
      const i = s.querySelector(".ec-barra i"), h = s.querySelector(".ec-h b"), de = +s.dataset.h0, a = +s.dataset.h1;
      if (i) { i.style.width = i.dataset.a + "%"; i.className = tono(+i.dataset.a); }
      if (h && de !== a) { let v = de; const paso = setInterval(() => { v += a < v ? -1 : 1; h.textContent = v; if (v === a) clearInterval(paso); }, Math.min(60, 500 / Math.abs(de - a))); }
      if (a < de) {   // cuánto le quitó y, si cayó, el sello de la baja
        const m = s.querySelector(".ec-mini"), n = document.createElement("b"); n.className = "ec-dano"; n.textContent = "−" + (de - a); m.appendChild(n);
        if (a <= 0) { const k = document.createElement("b"); k.className = "ec-baja"; k.textContent = E.baja; m.appendChild(k); s.classList.add("caido"); }
      }
      if (de !== a) { s.classList.add("golpeado"); fx(s, fxDeArma((c.armas || [])[s.classList.contains("izq") ? 1 : 0], c.tipo), 0); }   // el efecto lo pone el arma de quien golpea
      if (c.veneno && c.veneno[s.classList.contains("izq") ? 0 : 1]) fx(s, "veneno", 450);
    }
  }, 950 * v);   // después de caer las dos tiradas
  // cada regla que contó cae como un sello, una tras otra, con su golpe y su vibración
  const nr = (c.reglas || []).length, prop = !control.jugando;
  for (let i = 0; i < nr; i++) setTimeout(() => { if (!raiz.hidden && !raiz.classList.contains("saliendo")) { sonar("pv", { vol: 0.6 }); if (prop) vibrar(18); } }, 1150 + i * 230);
  // se queda hasta que el jugador la cierre: hay cosas que leer. Solo se va sola en el turno de la computadora a velocidad Rápida
  clearTimeout(cierre); cierre = v < 1 ? setTimeout(ocultar, (3500 + nr * 450) * v) : null;
  lista = performance.now() + 700;
  return true;
}
export const cerrarEscenaCombate = ocultar;

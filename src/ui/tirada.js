/**
 * Decisiones del jugador en mitad de una tirada (solo fuera de línea: en línea el otro
 * navegador vuelve a calcular la tirada y no puede saber lo que se eligió).
 * - elegirRepeticion: Repetición de mando (1 PM): qué dado fallado repetir, o no usarla.
 * - elegirCombate: en un combate, en tu turno, golpear con un dado o bloquear uno del rival.
 * Tarjeta NO modal (index.html, dialog#tirada abierto con show()) junto al agente que decide, con una línea
 * hacia él; el tablero sigue a la vista y la cámara se puede mover. Cada función devuelve una promesa con
 * la elección; Esc elige la opción por defecto. Dónde se coloca y a quién resalta lo decide anclaje.js
 * (tiradaHooks), así este módulo no importa nada de la partida y no crea ciclos de módulos.
 */
import { T } from '../i18n/es.js';

const dlg = () => document.getElementById("tirada");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// anclaje.js los pone: seguir(d, quien) coloca la tarjeta junto al agente `quien` y resalta a los implicados
// mientras está abierta; soltar() lo deshace.
export const tiradaHooks = { seguir: () => {}, soltar: () => {} };
let abierta = null;   // { alEsc } mientras hay una decisión pendiente
// ¿hay una decisión a la espera? (input.js no deja elegir ni mover agentes en la mesa mientras tanto)
export const decisionAbierta = () => !!abierta;
let escuchaEsc = false;
function abrirTarjeta(d, quien, alEsc) {
  abierta = { alEsc };
  if (!escuchaEsc) {   // una tarjeta no modal no recibe «cancel» con Esc: se escucha aquí, antes que el resto de la página
    escuchaEsc = true;
    window.addEventListener("keydown", ev => {
      if (ev.key !== "Escape" || !abierta) return;
      ev.preventDefault(); ev.stopPropagation(); abierta.alEsc();
    }, true);
  }
  d.classList.add("tarjeta");
  d.oncancel = ev => { ev.preventDefault(); if (abierta) abierta.alEsc(); };
  document.body.classList.add("decidiendo");
  if (!d.open) d.show();
  try { tiradaHooks.seguir(d, quien); } catch (e) { /* sin ancla: la tarjeta queda abajo, por CSS */ }
}
function cerrarTarjeta(d) {
  abierta = null;
  d.onclick = null; d.oncancel = null;
  document.body.classList.remove("decidiendo");
  try { tiradaHooks.soltar(); } catch (e) { /* nada que soltar */ }
  if (d.open) d.close();
}

// Muestra la tarjeta y espera a que se toque un [data-v]; Esc elige `porDefecto`.
function preguntar(html, porDefecto, quien) {
  return new Promise(resolve => {
    const d = dlg();
    if (!d) { resolve(porDefecto); return; }
    d.innerHTML = html;
    const fin = v => { cerrarTarjeta(d); resolve(v); };
    abrirTarjeta(d, quien, () => fin(porDefecto));
    d.onclick = ev => { const b = ev.target.closest && ev.target.closest("[data-v]"); if (b && !b.disabled) fin(JSON.parse(b.dataset.v)); };
  });
}

// dados: valores; exito: [bool] por dado. Devuelve el índice a repetir o null.
// contexto: líneas de texto con lo que hace falta saber para decidir (lo que sacó el rival, el
// daño que recibirías ahora y si repetir puede cambiarlo)
export function elegirRepeticion({ titulo, quien, dados, exito, pm, contexto = [] }) {
  const R = T.repeticion;
  const ctx = contexto.length ? `<div class="tctx">${contexto.map(l => `<p>${esc(l)}</p>`).join("")}</div>` : "";
  const caras = dados.map((v, i) => `<button class="tdado${exito[i] ? " exito" : ""}" data-v="${i}"${exito[i] ? " disabled" : ""}` +
    ` aria-label="${esc(R.dadoAria(v, exito[i]))}">${v}</button>`).join("");
  return preguntar(`<h2>${esc(titulo)}</h2><p class="tquien">${esc(quien)}</p>${ctx}
    <p>${esc(R.explica(pm))}</p><div class="tdados">${caras}</div>
    <button class="tno" data-v="null">${R.noUsar}</button>
    <button class="tno" data-v='"silencio"'>${R.noAvisar}</button>`, null, quien);
}

// Habilidad con ventana de sí o no: un texto de pregunta y dos botones. Devuelve true (sí) o false (no / Esc).
// textos: T.habilidades[id] = { titulo, pregunta(contexto), si, no }
export function preguntarHabilidad(id, args, quien) {
  const H = T.habilidades[id], general = T.habilidades.general;
  return preguntar(`<h2>${esc(H.titulo)}</h2><p class="tquien">${esc(general.quien(quien))}</p>
    <div class="tctx"><p>${esc(H.pregunta(...args))}</p></div>
    <div class="topciones"><button class="topc" data-v="true">${esc(H.si)}</button><button class="topc" data-v="false">${esc(H.no)}</button></div>`, false, quien);
}

// Ventana de ardides de tiroteo: lista = [{ id, nombre, desc, bando, quien }] (todos los que
// coinciden en este momento); pm = PM por bando. Devuelve { activar: [id], silenciar: [id] }.
// Un ardid sin tocar no se activa ni se silencia (se preguntará de nuevo la próxima vez).
export function ofrecerArdides({ lista, pm }) {
  const V = T.ventanaArdid;
  return new Promise(resolve => {
    const d = dlg();
    if (!d) { resolve({ activar: [], silenciar: [] }); return; }
    const fin = r => { cerrarTarjeta(d); resolve(r); };
    const tarjeta = a => `<div class="tctx" data-id="${esc(a.id)}"><p><b>${esc(a.nombre)}</b> · ${esc(a.quien)}</p>
      <p>${esc(a.desc)}</p><p>${esc(a.gratis ? V.pmEquipo(a.quien) : V.pm(a.quien, pm[a.bando], a.coste))}</p>
      <div class="topciones">
        <button class="topc" data-v='${JSON.stringify({ activar: [a.id], silenciar: [] })}'>${esc(a.gratis ? V.usar : V.activar(a.coste))}</button>
        <button class="topc" data-v='${JSON.stringify({ activar: [], silenciar: [] })}'>${esc(V.noActivar)}</button>
        <button class="topc" data-v='${JSON.stringify({ activar: [], silenciar: [a.id] })}'>${esc(V.noAvisar)}</button>
      </div></div>`;
    // varios ardides en la misma ventana: se responden uno por uno, sin cerrarla
    const pendientes = [...lista], acum = { activar: [], silenciar: [] };
    const pintar = () => {
      const a = pendientes[0];
      d.innerHTML = `<h2>${esc(V.titulo)}</h2>${tarjeta(a)}<p class="tnota">${esc(V.nota)}</p>`;
    };
    const elegir = ev => {
      const b = ev.target.closest && ev.target.closest("[data-v]");
      if (!b || b.disabled) return;
      const r = JSON.parse(b.dataset.v);
      acum.activar.push(...r.activar); acum.silenciar.push(...r.silenciar);
      pendientes.shift();
      if (pendientes.length) pintar(); else fin(acum);
    };
    pintar();
    abrirTarjeta(d, null, () => fin(acum));   // los ardides son del bando: la tarjeta se ancla al agente activo
    d.onclick = elegir;
  });
}

// Elegir una opción de una lista: opciones = [{ id, etiqueta, detalle? }]. Devuelve el id o `porDefecto` (Esc).
export function elegirOpcion({ titulo, quien, texto, opciones, porDefecto = null }) {
  const botones = opciones.map(o => `<button class="topc" data-v='${JSON.stringify(o.id)}'>${esc(o.etiqueta)}${o.detalle ? `<small>${esc(o.detalle)}</small>` : ""}</button>`).join("");
  return preguntar(`<h2>${esc(titulo)}</h2><p class="tquien">${esc(quien)}</p>
    <div class="tctx"><p>${esc(texto)}</p></div><div class="topciones">${botones}</div>`, porDefecto, quien);
}

// Sigilosos: elegir cómo guardar la salvación por cobertura. ids: 'extra' | 'critico' | 'ambas'.
// ataque: {crit, norm} lo que sacó el atacante. Devuelve el id elegido.
export function elegirSigilosos({ quien, atacante, ids, ataque }) {
  const S = T.sigilosos;
  const botones = ids.map(id => `<button class="topc" data-v='"${id}"'>${esc(S.opcion[id])}<small>${esc(S.desc[id])}</small></button>`).join("");
  return preguntar(`<h2>${esc(S.titulo)}</h2><p class="tquien">${esc(S.quien(quien))}</p>
    <div class="tctx"><p>${esc(S.ataque(atacante, ataque.crit, ataque.norm))}</p></div>
    <div class="topciones">${botones}</div><p class="tnota">${esc(S.nota)}</p>`, ids[0], quien);
}

// El destino es mi arma: elegir uno de los dados guardados y el dado de ataque que reemplaza.
// grupos: [{nombre, dados, exito: [bool]}]. Devuelve {g, grupo, i} o null (no usarlo ahora).
export function elegirDestino({ quien, guardados, grupos }) {
  const D = T.destino;
  return new Promise(resolve => {
    const d = dlg();
    if (!d) { resolve(null); return; }
    let g = 0;
    const pintar = () => {
      d.innerHTML = `<h2>${esc(D.titulo)}</h2><p class="tquien">${esc(D.quien(quien))}</p>
        <div class="tdados">${guardados.map((v, k) => `<button class="tdado guardado${k === g ? " elegido" : ""}" data-g="${k}"` +
          ` aria-label="${esc(D.guardadoAria(v))}">${v}</button>`).join("")}</div><p>${esc(D.explica)}</p>
        ${grupos.map((gr, j) => `<p class="tquien">${esc(D.dadosDe(gr.nombre))}</p><div class="tdados">${gr.dados.map((v, i) =>
          `<button class="tdado${gr.exito[i] ? " exito" : ""}" data-r='${JSON.stringify({ grupo: j, i })}'>${v}</button>`).join("")}</div>`).join("")}
        <button class="tno" data-no="1">${esc(D.noUsar)}</button>`;
    };
    const fin = v => { cerrarTarjeta(d); resolve(v); };
    pintar();
    abrirTarjeta(d, quien, () => fin(null));
    d.onclick = ev => {
      const b = ev.target.closest && ev.target.closest("button");
      if (!b) return;
      if (b.dataset.g !== undefined) { g = +b.dataset.g; pintar(); return; }
      if (b.dataset.r) { fin({ g, ...JSON.parse(b.dataset.r) }); return; }
      if (b.dataset.no) fin(null);
    };
  });
}

// est: el combate (src/engine/dice.js); nombres/equipos de [atacante, defensor].
export function elegirCombate(est, { nombres, opciones }) {
  const C = T.combateInt, i = est.turno;
  const pool = (k) => {
    const p = est.pools[k], v = est.vida[k];
    return `<div class="tlado${k === i ? " turno" : ""}"><b>${esc(nombres[k])}</b> <span>${v.wounds} H</span>
      <div class="texitos">${C.exitos(p.crit, p.w.dmgC, p.norm, p.w.dmgN)}</div></div>`;
  };
  const etiqueta = o => o.tipo === "golpe"
    ? C.golpe(o.con, o.con === "crit" ? est.pools[i].w.dmgC : est.pools[i].w.dmgN)
    : C.bloqueo(o.con, o.contra, !!o.hojas);
  const botones = opciones.map(o => `<button class="topc ${o.tipo}" data-v='${JSON.stringify(o)}'>${esc(etiqueta(o))}</button>`).join("");
  return preguntar(`<h2>${esc(C.titulo)}</h2><p class="tquien">${esc(C.turno(nombres[i]))}</p>
    ${pool(0)}${pool(1)}<div class="topciones">${botones}</div><p class="tnota">${esc(C.nota)}</p>`,
    opciones.find(o => o.tipo === "golpe") || opciones[0], nombres[i]);
}

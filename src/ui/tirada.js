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
import { sprite, spriteDibujo } from './sprites.js';
import { T } from '../i18n/es.js';
import { sonar } from './sonido.js';
import { vibrar } from './tacto.js';

const dlg = () => document.getElementById("tirada");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// anclaje.js los pone: seguir(d, quien) coloca la tarjeta junto al agente `quien` y resalta a los implicados
// mientras está abierta; soltar() lo deshace.
// volver: si se está mirando el mapa con la decisión abierta (mirar.js), vuelve a ella y devuelve true.
export const tiradaHooks = { seguir: () => {}, soltar: () => {}, volver: () => false };
// La tirada que se está resolviendo (panels.js la pone y la quita): toda decisión a mitad de un disparo la enseña arriba, con los dados
// de los dos, para no decidir a ciegas. { a: {nombre, arma, dados, exito, critico}, d?: {nombre, dados, exito, cobertura, quitados}, dano?, vida? }
export const enCurso = { tirada: null };
// Los dados que cuentan pero no se tiran, al lado de los tirados. fuera: { seguros: éxitos de ataque que guarda Certera } o
// { cobertura, guardados, quitados } de una defensa. Con `nota`, además, una línea que lo explica.
const HERIDA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c3.6 5 7 8.7 7 12.6A7 7 0 0 1 5 14.6C5 10.7 8.4 7 12 2z"/></svg>';
export const dadosSeguros = n => `<span class="tdado exito seguro" role="img" aria-label="${esc(T.enCurso.certera)}" title="${esc(T.enCurso.certera)}">${HERIDA}<small>${esc(T.enCurso.certeraCorto)}</small></span>`.repeat(n || 0);
const dadosFuera = f => (f ? dadosSeguros(f.seguros) + filaDefensa({ dados: [], cobertura: f.cobertura, guardados: f.guardados, quitados: f.quitados }) : "");
const notaFuera = f => {
  const E = T.enCurso, l = f ? [f.seguros ? E.notaCertera(f.seguros) : "", f.cobertura ? E.notaCobertura : "", f.guardados ? E.notaGuardados(f.guardados) : "", f.quitados ? E.notaQuitados(f.quitados) : ""].filter(Boolean) : [];
  return l.length ? `<p class="tfuera">${l.map(esc).join(" ")}</p>` : "";
};
export function filaDefensa({ dados, exito, critico = v => v === 6, cobertura, guardados, quitados }) {   // los dados que tira, los que guarda la cobertura y los que quitó la Penetración
  const E = T.enCurso;
  return dados.map(v => `<span class="tdado${exito(v) ? " exito" : ""}${critico(v) ? " critico" : ""}">${v}</span>`).join("") +
    `<span class="tdado exito cob" title="${esc(E.guardado)}">${ESCUDO}<small>${esc(E.guardadoCorto)}</small></span>`.repeat(guardados || 0) +
    (cobertura ? `<span class="tdado exito cob" title="${esc(E.cobertura)}">${ESCUDO}<small>${esc(E.cobCorto)}</small></span>` : "") +
    `<span class="tdado quitado" title="${esc(E.quitado)}">✕<small>${esc(E.quitadoCorto)}</small></span>`.repeat(quitados || 0);
}
const esEquipo = nombre => Object.values(T.equipo.nombre).includes(nombre);      // un objeto que se ofrece a mitad de la jugada no es un ardid
const ESCUDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l8.4 3v6.2c0 5.2-3.5 8.8-8.4 10.8-4.9-2-8.4-5.6-8.4-10.8V5z"/></svg>';
function resumenEnCurso() {
  const t = enCurso.tirada, E = T.enCurso;
  if (!t) return "";
  const { a, d } = t;
  return `<div class="tcurso"><div class="tc-fila"><b>${esc(a.nombre)}<small>${esc(a.arma)}</small></b><span class="tdados">${a.dados.map(v => `<span class="tdado${a.exito(v) ? " exito" : ""}${a.critico(v) ? " critico" : ""}">${v}</span>`).join("")}${dadosSeguros(a.seguros)}</span></div>` +
    (d ? `<div class="tc-fila"><b>${esc(d.nombre)}<small>${esc(E.defiende)}</small></b><span class="tdados">${filaDefensa(d)}</span></div>${d.nota ? `<p class="tc-nota">${esc(d.nota)}</p>` : ""}` : "") +
    (t.dano !== undefined ? barraVida({ vida: t.vida, max: t.max, dano: t.dano }) : "") + "</div>";
}
// Cuánta vida queda y cuánta se va: la barra, el daño y «14 → 7». hasta: es lo máximo que puede entrar, no lo que ya entra
function barraVida({ vida, max, dano, hasta = false, nombre = "" }) {
  const E = T.enCurso, m = Math.max(max || vida, vida), queda = Math.max(0, vida - dano), cae = dano > 0 && queda === 0, p = n => (100 * n / m).toFixed(1) + "%";
  return `<div class="tvida${cae ? " cae" : ""}${hasta ? " hasta" : ""}" role="img" aria-label="${esc(E.vidaAria(nombre, vida, queda, dano, hasta))}"><b class="tv-dano">${dano ? (hasta ? `${esc(E.hasta)} ` : "") + "−" + dano : E.sinDano}</b>` +
    `<span class="tv-barra"><i style="width:${p(vida)}"></i><u style="width:${p(queda)}"></u></span><b class="tv-queda">${vida}${dano ? ` <em>→</em> ${cae ? esc(E.cae) : queda}` : ""}</b></div>`;
}
const DADOS = '<svg viewBox="0 0 48 48"><path fill="#fff" fill-rule="evenodd" d="M7 20l15-6 4 1 7 16-1 4-15 6-4-1-7-16zM12 24a2.300 2.300 0 1 0 .1 0zM19 27.500a2.300 2.300 0 1 0 .1 0zM26 31a2.300 2.300 0 1 0 .1 0zM24 7a18 18 0 0 1 17.600 14.200l3.900-.700-6 8.500-8.300-6.200 4.500-.800A12.500 12.500 0 0 0 25 12.600z"/></svg>';
// La tarjeta de toda repetición: arriba los dados de los dos y la vida; abajo el dibujo, qué hace en una línea y los botones
function tarjetaDados({ filas, icono, etiqueta, nombre, texto, si, no, callar }) {
  return `<div class="tcurso trep">${filas.map(f => `<div class="tc-fila${f.mia ? " mia" : ""}"><b>${esc(f.nombre)}<small>${esc(f.sub || "")}</small></b><span class="tdados">${f.dados}</span></div>${f.nota ? `<p class="tc-nota">${esc(f.nota)}</p>` : ""}${f.vida ? barraVida({ ...f.vida, nombre: f.nombre }) : ""}`).join("")}</div>
    <div class="tar">${icono}<h2><span class="tar-quien">${esc(etiqueta)}</span>${esc(nombre)}</h2><p>${esc(texto)}</p>
    <div class="tar-botones">${si.map(([t, v], i) => `<button class="${i ? "" : "tar-si"}" data-v="${esc(JSON.stringify(v))}">${esc(t)}</button>`).join("")}<button data-v="null">${esc(no)}</button>${callar ? `<button class="tar-callar" data-v='"silencio"'>${esc(callar)}</button>` : ""}</div></div>`;
}
const incognitas = (n, cubierto) => `<span class="tdado incognita">?</span>`.repeat(n) + filaDefensa({ dados: [], cobertura: cubierto });
const caraFija = f => f.dados.map(v => `<span class="tdado${f.exito(v) ? " exito" : ""}${f.critico(v) ? " critico" : ""}">${v}</span>`).join("") + dadosFuera(f.fuera);
// La fila del rival. vista.rival: { nombre, sub, vida?, nota? } y sus dados, o `faltan`: los que aún no ha tirado
const filaRival = r => ({ nombre: r.nombre, sub: r.sub, vida: r.vida, nota: r.nota, dados: r.dados ? caraFija(r) : incognitas(r.faltan || 0, r.cubierto) });
let abierta = null;   // { alEsc } mientras hay una decisión pendiente
// ¿hay una decisión a la espera? (input.js no deja elegir ni mover agentes en la mesa mientras tanto)
export const decisionAbierta = () => !!abierta;
export const decisionMirable = () => !!abierta && abierta.mirable;
let escuchaEsc = false;
// mirable: hay algo que decidir, así que se ofrece mirar el mapa antes (las que solo enseñan un dado, no)
function abrirTarjeta(d, quien, alEsc, mirable = true) {
  abierta = { alEsc, mirable };
  if (!escuchaEsc) {   // una tarjeta no modal no recibe «cancel» con Esc: se escucha aquí, antes que el resto de la página
    escuchaEsc = true;
    window.addEventListener("keydown", ev => {
      if (ev.key !== "Escape" || !abierta) return;
      ev.preventDefault(); ev.stopPropagation(); if (!tiradaHooks.volver()) abierta.alEsc();
    }, true);
  }
  d.classList.add("tarjeta");
  d.oncancel = ev => { ev.preventDefault(); if (abierta) abierta.alEsc(); };
  document.body.classList.add("decidiendo");
  if (!d.open) d.show();
  try { tiradaHooks.seguir(d, quien); } catch (e) { /* sin ancla: la tarjeta queda abajo, por CSS */ }
}
function cerrarTarjeta(d) {
  tiradaHooks.volver();
  abierta = null;
  d.onclick = null; d.oncancel = null;
  document.body.classList.remove("decidiendo");
  try { tiradaHooks.soltar(); } catch (e) { /* nada que soltar */ }
  if (d.open) d.close();
}

// Muestra la tarjeta y espera a que se toque un [data-v]; Esc elige `porDefecto`.
const preguntarSolo = (html, quien) => preguntar(html, null, quien, false);      // la tarjeta ya enseña los dados de los dos
function preguntar(html, porDefecto, quien, conResumen = true) {
  return new Promise(resolve => {
    const d = dlg();
    if (!d) { resolve(porDefecto); return; }
    d.innerHTML = (conResumen ? resumenEnCurso() : "") + html;
    const fin = v => { cerrarTarjeta(d); resolve(v); };
    abrirTarjeta(d, quien, () => fin(porDefecto));
    d.onclick = ev => { const b = ev.target.closest && ev.target.closest("[data-v]"); if (b && !b.disabled) fin(JSON.parse(b.dataset.v)); };
  });
}

// Repetición de mando. dados: valores; exito: [bool] por dado. Devuelve el índice a repetir, 'silencio' o null.
// vista: { sub, vida, rival, gana }: lo que hace falta para decidir (el arma, tu vida, el rival y qué ganarías). Tocar un dado lo repite
export function elegirRepeticion({ quien, comando, dados, exito, critico = () => false, pm, gratis = false, vista = {}, fuera = null }) {
  const R = T.repeticion, peor = dados.map((v, i) => [v, i]).filter(([, i]) => !exito[i]).sort((x, y) => x[0] - y[0])[0][1];
  const caras = dados.map((v, i) => `<button class="tdado${exito[i] ? " exito" : " repetible"}${exito[i] && critico(v) ? " critico" : ""}${i === peor ? " elegido" : ""}" data-v="${i}"${exito[i] ? " disabled" : ""} aria-label="${esc(R.dadoAria(v, exito[i]))}">${v}</button>`).join("");
  const mia = { mia: true, nombre: quien, sub: vista.sub, vida: vista.vida, dados: caras + dadosFuera(fuera) }, rival = vista.rival && filaRival(vista.rival);
  return preguntarSolo(tarjetaDados({ filas: !rival ? [mia] : vista.rivalAntes ? [rival, mia] : [mia, rival], icono: spriteDibujo(DADOS, comando), etiqueta: R.etiqueta, nombre: R.nombre,
    texto: `${R.toca}${vista.gana ? " " + vista.gana : ""}`, si: [[gratis ? R.siGratis(dados[peor]) : R.si(dados[peor], pm), peor]], no: R.noUsar, callar: R.noAvisar }), quien);
}

// Elegir un dado cualquiera de los propios (Comunión de los Véspid): puede: [bool por dado]. Devuelve el índice, 'silencio' o null.
export function elegirDado({ titulo, quien, comando, vista = {}, texto, dados, exito, critico, puede, no, callar, fuera = null }) {
  const R = T.repeticion, peor = (dados.map((v, i) => [v, i]).filter(([, i]) => puede[i] && !exito[i]).sort((x, y) => x[0] - y[0])[0] || [])[1];
  const caras = dados.map((v, i) => `<button class="tdado${exito[i] ? " exito" : ""}${critico[i] ? " critico" : ""}${puede[i] ? " repetible" : ""}${i === peor ? " elegido" : ""}" data-v="${i}"${puede[i] ? "" : " disabled"} aria-label="${esc(R.dadoAria(v, exito[i]))}">${v}</button>`).join("");
  const mia = { mia: true, nombre: quien, sub: vista.sub, dados: caras + dadosFuera(fuera) };
  return preguntarSolo(tarjetaDados({ filas: vista.rival ? [mia, filaRival(vista.rival)] : [mia], icono: spriteDibujo(DADOS, comando), etiqueta: "", nombre: titulo, texto, si: peor === undefined ? [] : [[R.siGratis(dados[peor]), peor]], no, callar }), quien);
}

// Repetición de una regla de arma (Incesante, Equilibrada, Implacable): enseña la tirada y ofrece qué dados repetir.
// puede: [bool por dado]; exito: [bool por dado]. Devuelve los índices a repetir, o null si no quiere.
export function elegirRelanzo({ regla, nombre, quien, comando, arma, dados, exito, critico = () => false, puede, vista = {}, fuera = null }) {
  const R = T.relanzo, por = new Map();
  dados.forEach((v, i) => { if (puede[i]) por.set(v, [...(por.get(v) || []), i]); });
  const falla = v => dados.some((x, i) => x === v && puede[i] && !exito[i]) ? 0 : 1;
  const grupos = [...por].sort((a, b) => falla(a[0]) - falla(b[0]) || b[1].length - a[1].length || a[0] - b[0]);
  const si = regla === "Relentless" ? [[R.todos(grupos.reduce((n, g) => n + g[1].length, 0)), grupos.flatMap(g => g[1])]]
    : grupos.map(([v, is]) => regla === "Balanced" ? [R.uno(v), is.slice(0, 1)] : [R.iguales(v, is.length), is]);
  const caras = dados.map((v, i) => `<span class="tdado${exito[i] ? " exito" : ""}${exito[i] && critico(v) ? " critico" : ""}${si[0] && si[0][1].includes(i) ? " elegido" : ""}" aria-label="${esc(R.dado(v, exito[i]))}">${v}</span>`).join("");
  const mia = { mia: true, nombre: quien, sub: arma, dados: caras + dadosFuera(fuera) };
  return preguntarSolo(tarjetaDados({ filas: vista.rival ? [mia, filaRival(vista.rival)] : [mia], icono: spriteDibujo(DADOS, comando), etiqueta: vista.etiqueta || R.etiqueta, nombre: nombre || R.nombre[regla], texto: vista.texto || R.explica[regla], si, no: R.no }), quien);
}

// La recompensa de repetir: los dados elegidos ruedan en la misma tarjeta, caen en su nuevo valor y el rótulo dice qué ganaste.
// antes y dados: todos los valores, antes y después; cuales: los repetidos. Un toque la salta.
export function celebrarRelanzo({ titulo, quien, antes, dados, cuales, exito, critico, fuera = null }) {
  const R = T.relanzo, crit = cuales.filter(i => critico(dados[i])).length, ok = cuales.filter(i => exito(dados[i])).length - crit;
  return new Promise(resolve => {
    const d = dlg();
    if (!d) { resolve(); return; }
    let t1 = 0, t2 = 0;
    const fin = () => { clearTimeout(t1); clearTimeout(t2); cerrarTarjeta(d); resolve(); };
    const cara = (v, i, cls) => `<span class="tdado${exito(v) ? " exito" : ""}${critico(v) ? " critico" : ""}${cls}" style="--n:${cuales.indexOf(i)}">${v}</span>`;
    d.innerHTML = `<h2>${esc(titulo)}</h2><p class="tquien">${esc(quien)}</p><div class="tdados">${antes.map((v, i) => cara(v, i, cuales.includes(i) ? " rueda" : "")).join("")}${dadosFuera(fuera)}</div><p class="tpremio" aria-live="polite">&nbsp;</p>`;
    abrirTarjeta(d, quien, fin, false);
    d.onclick = fin;
    sonar("dados");
    t1 = setTimeout(() => {
      d.querySelector(".tdados").innerHTML = dados.map((v, i) => cara(v, i, cuales.includes(i) ? " cae" : "")).join("") + dadosFuera(fuera);
      const p = d.querySelector(".tpremio");
      p.textContent = crit ? R.criticos(crit, ok) : ok ? R.exitos(ok) : R.nada; p.className = "tpremio " + (crit ? "critico" : ok ? "bien" : "nada");
      if (crit || ok) { sonar(crit ? "ardid" : "pv"); vibrar(crit ? [30, 40, 60] : 30); }
      t2 = setTimeout(fin, crit || ok ? 1500 : 1000);
    }, 620);
  });
}

// Los dados de una regla (Cabreado, ¡Boom!, Garrapato pikón…): ruedan en la tarjeta, caen en su valor y debajo se lee qué significan.
// ok: si sale bien; exito(v): qué dados cuentan. Se cierra solo; un toque lo salta.
export function ensenarDado({ titulo, quien, dados, exito = () => true, ok = true, texto }) {
  return new Promise(resolve => {
    const d = dlg();
    if (!d) { resolve(); return; }
    let t1 = 0, t2 = 0;
    const fin = () => { clearTimeout(t1); clearTimeout(t2); cerrarTarjeta(d); resolve(); };
    d.innerHTML = `<h2>${esc(titulo)}</h2><p class="tquien">${esc(quien)}</p><div class="tdados">${dados.map((v, i) => `<span class="tdado rueda" style="--n:${i}">${1 + (v + i + 2) % 6}</span>`).join("")}</div><p class="tpremio" aria-live="polite">&nbsp;</p>`;
    abrirTarjeta(d, quien, fin, false);
    d.onclick = fin;
    sonar("dados");
    t1 = setTimeout(() => {
      d.querySelector(".tdados").innerHTML = dados.map((v, i) => `<span class="tdado cae${exito(v) ? " exito" : ""}" style="--n:${i}">${v}</span>`).join("");
      const p = d.querySelector(".tpremio");
      p.textContent = texto; p.className = "tpremio texto " + (ok ? "bien" : "nada");
      sonar(ok ? "pv" : "boton"); vibrar(ok ? 30 : 10);
      t2 = setTimeout(fin, 1700);
    }, 620);
  });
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
    const dato = (activar, silenciar) => `data-v='${JSON.stringify({ activar, silenciar })}'`;
    const tarjeta = a => `<div class="tar" data-id="${esc(a.id)}">${sprite(a.nombre, a.comando)}
      <h2><span class="tar-quien">${esc(V.deQuien(a.quien, lista.length - pendientes.length + 1, lista.length, esEquipo(a.nombre), a.ficha))}</span>${esc(a.nombre)}</h2>
      <p>${esc(a.desc)}</p>
      <div class="tar-botones">
        <button class="tar-si" ${dato([a.id], [])}>${esc(a.gratis ? V.usar : V.activar(a.coste, pm[a.bando]))}</button>
        <button ${dato([], [])}>${esc(V.noActivar)}</button>
        <button class="tar-callar" ${dato([], [a.id])}>${esc(V.noAvisar)}</button>
      </div></div>`;
    // varios ardides en la misma ventana: se responden uno por uno, sin cerrarla
    const pendientes = [...lista], acum = { activar: [], silenciar: [] };
    const pintar = () => {
      const a = pendientes[0];
      d.innerHTML = resumenEnCurso() + tarjeta(a);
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
  const botones = opciones.map(o => `<button class="topc${o.id === null || o.id === 'no' ? ' atras' : ''}" data-v='${JSON.stringify(o.id)}'>${esc(o.etiqueta)}${o.detalle ? `<small>${esc(o.detalle)}</small>` : ""}</button>`).join("");
  return preguntar(`<h2>${esc(titulo)}</h2><p class="tquien">${esc(quien)}</p>
    <div class="tctx"><p>${esc(texto)}</p></div><div class="topciones">${botones}</div>`, porDefecto, quien);
}

// Sigilosos: elegir cómo guardar la salvación por cobertura. ids: 'extra' | 'critico' | 'ambas'.
// ataque: {crit, norm} lo que sacó el atacante. Devuelve el id elegido.
export function elegirSigilosos({ quien, atacante, ids, ataque, regla = null }) {
  const S = T.sigilosos;
  const botones = ids.map(id => `<button class="topc" data-v='"${id}"'>${esc(S.opcion[id])}<small>${esc(S.desc[id])}</small></button>`).join("");
  return preguntar(`<h2>${esc(regla ? S.tituloDe(regla) : S.titulo)}</h2><p class="tquien">${esc(S.quien(quien))}</p>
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
        ${grupos.map((gr, j) => `<p class="tdeq${gr.rival ? " rival" : ""}"><b>${esc(gr.rival ? D.delRival : D.tuyos)}</b> ${esc(D.dadosDe(gr.nombre))}</p><div class="tdados">${gr.dados.map((v, i) =>
          `<button class="tdado${gr.exito[i] ? " exito" : ""}" data-r='${JSON.stringify({ grupo: j, i })}'>${v}</button>`).join("")}${dadosFuera(gr.fuera)}</div>`).join("")}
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

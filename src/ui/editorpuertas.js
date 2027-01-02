/**
 * Editor de puertas (?editor=puertas): sobre el mapa 2D arrastras un rectángulo sobre cada puerta de las
 * Fortalezas y las Ruinas grandes de Volkus. Se ve en ámbar al instante, se guarda en el navegador
 * (src/data/puertas-usuario.js) y se aplica al construir el mundo. Se exporta como código listo para
 * pegar en src/data/volkus-puertas.js (PUERTAS_PIEZA, en el marco de la pieza) o como JSON.
 * Táctil y ratón (Pointer Events); el panel es una hoja inferior pensada para el teléfono.
 */
import { S } from '../config.js';
import { FEATS, G, GRES, rectaAPieza, rectaATablero } from '../engine/grid.js';
import { MAP, refrescarPuertas } from '../engine/world.js';
import { PUERTAS_PIEZA } from '../data/volkus-puertas.js';
import { VOLKUS_PIECES } from '../data/volkus-pieces.js';
import { ARMAGEDDON_PIECES } from '../data/armageddon-pieces.js';
import { exportarCodigo, exportarJSON, fijarPuertasUsuario, importarPuertas, puertasUsuario } from '../data/puertas-usuario.js';
import { T } from '../i18n/es.js';
import { buildStatic, renderAll } from './board.js';
import { NS, lienzo, svg } from './dom.js';
import { build3DScene, setView, three } from '../view3d/table3d.js';

const E = () => T.editorPuertas;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const copia = o => JSON.parse(JSON.stringify(o));
const PASO = 0.05, MIN = 0.15;      // pulgadas: lo que mueve cada flecha, y el lado mínimo de una puerta

let panel = null, capa = null, plegado = false, dibujando = false, sel = null, historia = [], abierto = false;   // sel: { k, i }

// la pieza colocada de esta clave que se ve en el mapa (la primera): el marco para las flechas
const colocada = k => (MAP.place || []).find(p => p.k === k);
const nombrePieza = k => { const n = VOLKUS_PIECES.names[k] || ARMAGEDDON_PIECES.names[k]; return E().pieza[n] || n || k.slice(0, 6); };

// la pieza (clave y colocación) que está bajo un rectángulo de la mesa: la de más celdas de muro entre las que admiten puertas
function piezaBajo([x0, y0, x1, y1]) {
  const cuenta = new Map();
  for (let j = Math.max(0, Math.floor(y0 / GRES)); j <= Math.min(G.ny - 1, Math.floor(y1 / GRES)); j++)
    for (let i = Math.max(0, Math.floor(x0 / GRES)); i <= Math.min(G.nx - 1, Math.floor(x1 / GRES)); i++) {
      const k = j * G.nx + i, c = G.cls[k];
      if (c < 1 || c > 3) continue;
      const f = FEATS[G.fid[k]];
      if (f && f.pi !== undefined && PUERTAS_PIEZA[f.piece] !== undefined) cuenta.set(f.pi, (cuenta.get(f.pi) || 0) + 1);
    }
  let mejor = null, n = 0;
  for (const [pi, c] of cuenta) if (c > n) { n = c; mejor = pi; }
  return mejor === null ? null : MAP.place[mejor];
}

function guardarYMostrar(nuevo, mensaje) {
  fijarPuertasUsuario(nuevo);
  refrescarPuertas();
  buildStatic(); renderAll();
  montarCapa(); pintarPanel();
  if (mensaje) estado(mensaje);
}
const cambiar = (nuevo, mensaje) => { historia.push(copia(puertasUsuario())); if (historia.length > 60) historia.shift(); guardarYMostrar(nuevo, mensaje); };

const estado = txt => { const e = panel && panel.querySelector('#epestado'); if (e) e.textContent = txt || ''; };

/* ---------- la capa del mapa: recoge el arrastre y marca la puerta elegida ---------- */
function montarCapa() {
  const raiz = lienzo.g || svg;
  if (capa) capa.remove();
  capa = document.createElementNS(NS, 'g'); capa.id = 'epcapa';
  if (dibujando) {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', 0); r.setAttribute('y', 0); r.setAttribute('width', 10000); r.setAttribute('height', 10000);
    r.setAttribute('fill', 'transparent'); r.style.touchAction = 'none'; r.style.cursor = 'crosshair'; r.id = 'epcaptura';
    capa.appendChild(r);
    enlazar(r);
  }
  if (sel) {
    const p = colocada(sel.k), r = (puertasUsuario()[sel.k] || [])[sel.i];
    if (p && r) {
      const [x0, y0, x1, y1] = rectaATablero(p, r), o = document.createElementNS(NS, 'rect');
      for (const [a, v] of [['x', x0 * S - 3], ['y', y0 * S - 3], ['width', (x1 - x0) * S + 6], ['height', (y1 - y0) * S + 6]]) o.setAttribute(a, v);
      o.setAttribute('fill', 'none'); o.setAttribute('stroke', '#ffffff'); o.setAttribute('stroke-width', 2); o.setAttribute('stroke-dasharray', '4 3');
      o.setAttribute('pointer-events', 'none');
      capa.appendChild(o);
    }
  }
  raiz.appendChild(capa);
}
function punto(ev) {
  const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform((lienzo.g || svg).getScreenCTM().inverse());
  return [p.x / S, p.y / S];
}
function enlazar(r) {
  let ini = null, vista = null, pid = null;
  const caja = f => { const a = ini, b = f; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
  const pinta = f => {
    if (!vista) { vista = document.createElementNS(NS, 'rect'); vista.setAttribute('fill', 'rgba(224,164,58,.35)'); vista.setAttribute('stroke', '#e0a43a'); vista.setAttribute('stroke-width', 2); vista.setAttribute('pointer-events', 'none'); capa.appendChild(vista); }
    const [x0, y0, x1, y1] = caja(f);
    for (const [a, v] of [['x', x0 * S], ['y', y0 * S], ['width', (x1 - x0) * S], ['height', (y1 - y0) * S]]) vista.setAttribute(a, v);
  };
  r.addEventListener('pointerdown', ev => {
    if (!ev.isPrimary || ev.button > 0) return;
    ini = punto(ev); pid = ev.pointerId; r.setPointerCapture(pid); ev.preventDefault();
  });
  r.addEventListener('pointermove', ev => { if (ini && ev.pointerId === pid) { pinta(punto(ev)); ev.preventDefault(); } });
  r.addEventListener('pointerup', ev => {
    if (!ini || ev.pointerId !== pid) return;
    const b = caja(punto(ev)); ini = null;
    if (vista) { vista.remove(); vista = null; }
    if (b[2] - b[0] < MIN || b[3] - b[1] < MIN) { estado(E().muyPequena); return; }
    const p = piezaBajo(b);
    if (!p) { estado(E().sinMuro); return; }
    const nuevo = copia(puertasUsuario());
    (nuevo[p.k] = nuevo[p.k] || []).push(rectaAPieza(p, b));
    sel = { k: p.k, i: nuevo[p.k].length - 1 };
    cambiar(nuevo, E().dibujada);
  });
  r.addEventListener('pointercancel', () => { ini = null; if (vista) { vista.remove(); vista = null; } });
  for (const t of ['touchstart', 'touchmove']) r.addEventListener(t, ev => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
}

/* ---------- ajustar la puerta elegida ---------- */
function ajustar(dx, dy, dw, dh) {
  if (!sel) return;
  const p = colocada(sel.k), nuevo = copia(puertasUsuario()), lista = nuevo[sel.k];
  if (!p || !lista || !lista[sel.i]) return;
  let [x0, y0, x1, y1] = rectaATablero(p, lista[sel.i]);
  x0 += dx - dw / 2; x1 += dx + dw / 2; y0 += dy - dh / 2; y1 += dy + dh / 2;
  if (x1 - x0 < MIN || y1 - y0 < MIN) return;
  lista[sel.i] = rectaAPieza(p, [x0, y0, x1, y1]);
  cambiar(nuevo);
}
function borrar(k, i) {
  const nuevo = copia(puertasUsuario());
  nuevo[k].splice(i, 1);
  if (!nuevo[k].length) delete nuevo[k];
  sel = null;
  cambiar(nuevo);
}

/* ---------- el panel (hoja inferior) ---------- */
const ESTILOS = `
#epanel { position: fixed; left: 8px; bottom: 8px; z-index: 9000; width: 260px; max-width: calc(100vw - 16px); box-sizing: border-box; display: flex; flex-direction: column;
  max-height: min(62dvh, 460px); background: #1b1712; color: #f5e9d8; border: 2px solid #e0a43a; border-radius: 10px; font-size: 13px;
  box-shadow: 0 4px 16px rgba(0,0,0,.5); padding: 6px 8px; padding-left: max(8px, env(safe-area-inset-left)); }
#epanel.plegado { width: auto; padding: 0; border-radius: 22px; }
#epanel .ephead { display: flex; align-items: center; gap: 6px; justify-content: space-between; }
#epanel .ephead b { font-size: 14px; }
#epanel .epfila { display: flex; flex-wrap: wrap; gap: 4px; margin: 5px 0; align-items: center; }
#epanel .epcuerpo { overflow: auto; min-height: 0; flex: 0 1 auto; max-height: 24dvh; overscroll-behavior: contain; }
#epanel summary { cursor: pointer; min-height: 32px; display: flex; align-items: center; }
#epanel p { margin: 3px 0 6px; opacity: .85; font-size: 12px; }
#epanel button { min-height: 44px; min-width: 44px; padding: 0 9px; border-radius: 8px; border: 1px solid #5b4f3d; background: #2b251c; color: inherit; font: inherit; }
#epanel button.activo { background: #e0a43a; color: #1b1712; border-color: #e0a43a; }
#epanel.plegado button { border-radius: 22px; border-color: #e0a43a; }
#epanel .eppuerta { display: flex; align-items: center; gap: 3px; flex-wrap: wrap; padding: 2px 0; border-bottom: 1px solid #3a3226; }
#epanel .eppuerta.ahora { background: #2d2417; }
#epanel .eppuerta .eptit { flex: 1 1 100px; text-align: left; }
#epanel textarea { width: 100%; box-sizing: border-box; min-height: 64px; background: #14110e; color: #f5e9d8; border: 1px solid #5b4f3d; border-radius: 6px; font: 11px monospace; }
#epestado { min-height: 1.2em; margin: 2px 0 0; color: #e0a43a; font-size: 12px; }
@media (max-width: 600px) and (orientation: portrait) {
  #epanel { left: 0; right: 0; bottom: 0; width: auto; max-width: none; border-radius: 10px 10px 0 0; border-width: 2px 0 0; max-height: 25dvh; padding-bottom: calc(4px + env(safe-area-inset-bottom)); }
  #epanel.plegado { left: auto; right: 8px; bottom: calc(8px + env(safe-area-inset-bottom)); border-width: 2px; border-radius: 22px; }
  #epanel .epcuerpo { max-height: 12dvh; }
}
@media (max-height: 500px) and (orientation: landscape) {
  #epanel { top: 0; bottom: 0; left: 0; width: 230px; max-height: none; border-radius: 0 10px 10px 0; border-width: 0 2px 0 0; }
  #epanel.plegado { top: auto; bottom: 8px; left: 8px; border-width: 2px; border-radius: 22px; }
  #epanel .epcuerpo { max-height: none; flex: 1 1 auto; }
}`;

function pintarPanel() {
  if (!panel) return;
  const X = E(), u = puertasUsuario(), filas = [];
  for (const k of Object.keys(u)) u[k].forEach((r, i) => filas.push({ k, i }));
  const guardaTexto = (panel.querySelector('#eptexto') || {}).value || '';
  const mov = (id, txt, glifo) => `<button data-m="${id}" title="${esc(txt)}" aria-label="${esc(txt)}">${glifo}</button>`;
  panel.classList.toggle('plegado', plegado);
  if (plegado) {
    panel.innerHTML = `<button id="epplegar" aria-expanded="false" title="${esc(X.desplegar)}">✎ ${X.titulo}</button>`;
    panel.querySelector('#epplegar').onclick = () => { plegado = false; pintarPanel(); };
    return;
  }
  panel.innerHTML = `
    <div class="ephead"><b>${X.titulo}</b><button id="epplegar" aria-expanded="true" title="${esc(X.plegar)}" aria-label="${esc(X.plegar)}">▾</button></div>
    <div class="epfila">
      <button id="epdibujar" class="${dibujando ? 'activo' : ''}">${X.dibujar}</button>
      <button id="epdeshacer"${historia.length ? '' : ' disabled'}>${X.deshacer}</button>
      <button id="epcodigo">${X.exportarCodigo}</button>
    </div>
    <p id="epestado" aria-live="polite">${dibujando ? X.dibujando : ''}</p>
    <div class="epcuerpo">
      <details><summary>${X.ayudaTitulo}</summary><p>${X.ayuda}</p></details>
      <b>${X.lista}</b>
      ${filas.length ? filas.map(({ k, i }) => {
        const ahora = sel && sel.k === k && sel.i === i;
        return `<div class="eppuerta${ahora ? ' ahora' : ''}" data-k="${k}" data-i="${i}">
          <button class="eptit" data-sel="1">${esc(X.puerta(nombrePieza(k), i + 1))}</button>
          ${ahora ? mov('izq', X.mover.izq, '◀') + mov('arriba', X.mover.arriba, '▲') + mov('abajo', X.mover.abajo, '▼') + mov('der', X.mover.der, '▶') + mov('mas', X.mover.mas, '＋') + mov('menos', X.mover.menos, '－') : ''}
          <button data-del="1" title="${esc(X.borrar)}" aria-label="${esc(X.borrar)}">🗑</button></div>`;
      }).join('') : `<p>${X.sinPuertas}</p>`}
      <div class="epfila">
        <button id="epjson">${X.exportarJson}</button><button id="epcopiar">${X.copiar}</button><button id="epimportar">${X.importar}</button>
        <button id="epborrartodas"${filas.length ? '' : ' disabled'}>${X.borrarTodas}</button>
        ${three ? `<button id="ep3d">${X.actualizar3d}</button>` : ''}<button id="epcerrar">${X.cerrar}</button>
      </div>
      <textarea id="eptexto" aria-label="${esc(X.textoTitulo)}" placeholder="${esc(X.textoPista)}" spellcheck="false">${esc(guardaTexto)}</textarea>
    </div>`;
  panel.querySelector('#epplegar').onclick = () => { plegado = true; pintarPanel(); };
  const $ = id => panel.querySelector('#' + id);
  $('epdibujar').onclick = () => { dibujando = !dibujando; montarCapa(); pintarPanel(); };
  $('epdeshacer').onclick = () => {
    if (!historia.length) return;
    sel = null; guardarYMostrar(historia.pop(), E().deshecho);
  };
  $('epborrartodas').onclick = () => { sel = null; cambiar({}, E().borradas); };
  $('epcerrar').onclick = cerrarEditorPuertas;
  $('epcodigo').onclick = () => { const t = exportarCodigo(puertasUsuario()); $('eptexto').value = t; estado(E().exportado(filas.length)); };
  $('epjson').onclick = () => { const t = exportarJSON(puertasUsuario()); $('eptexto').value = t; estado(E().exportado(filas.length)); };
  $('epcopiar').onclick = async () => {
    const t = $('eptexto').value || exportarCodigo(puertasUsuario()); $('eptexto').value = t;
    try { await navigator.clipboard.writeText(t); estado(E().copiado); } catch (e) { $('eptexto').select(); estado(E().noCopiado); }
  };
  $('epimportar').onclick = () => {
    const r = importarPuertas($('eptexto').value);
    if (!r.ok) { estado(E().errorImportar[r.error]); return; }
    sel = null;
    cambiar(r.piezas, E().importado(Object.values(r.piezas).reduce((a, l) => a + l.length, 0)));
  };
  if ($('ep3d')) $('ep3d').onclick = () => { if (three) build3DScene(); };
  for (const fila of panel.querySelectorAll('.eppuerta')) {
    const k = fila.dataset.k, i = +fila.dataset.i;
    fila.querySelector('[data-sel]').onclick = () => { sel = sel && sel.k === k && sel.i === i ? null : { k, i }; montarCapa(); pintarPanel(); };
    fila.querySelector('[data-del]').onclick = () => borrar(k, i);
    for (const b of fila.querySelectorAll('[data-m]')) b.onclick = () => {
      const m = b.dataset.m;
      if (m === 'izq') ajustar(-PASO, 0, 0, 0); else if (m === 'der') ajustar(PASO, 0, 0, 0);
      else if (m === 'arriba') ajustar(0, -PASO, 0, 0); else if (m === 'abajo') ajustar(0, PASO, 0, 0);
      else if (m === 'mas') ajustar(0, 0, 2 * PASO, 2 * PASO); else ajustar(0, 0, -2 * PASO, -2 * PASO);
    };
  }
}

export function abrirEditorPuertas() {
  if (abierto) return;
  abierto = true;
  if (!MAP || !MAP.fine) return;
  try { setView(false); } catch (e) { /* sin vista 3D */ }
  const est = document.createElement('style'); est.id = 'epestilos'; est.textContent = ESTILOS; document.head.appendChild(est);
  panel = document.createElement('div'); panel.id = 'epanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', E().titulo);
  document.body.appendChild(panel);
  historia = []; sel = null; dibujando = false; plegado = false;
  montarCapa(); pintarPanel();
}
export function cerrarEditorPuertas() {
  if (!abierto) return;
  abierto = false; dibujando = false; sel = null;
  if (capa) capa.remove(); capa = null;
  if (panel) panel.remove(); panel = null;
  const est = document.getElementById('epestilos'); if (est) est.remove();
  if (three) build3DScene();
}

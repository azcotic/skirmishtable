/**
 * La pantalla de carga: una escena en pixel art (dibujo propio, public/fx/carga-*.webp), qué se está cargando, una barra y un consejo.
 * La usan el montaje de la mesa (montaje.js: partidas, campaña y lecciones) y la formación mientras llegan las miniaturas (inicio.js).
 * Tocar el consejo pasa al siguiente; desde ese momento no se cierra sola al terminar: espera a «Seguir», para poder leer con calma.
 * Los consejos están en T.carga.consejos. Todo lo que se mueve va con transform, así no se para aunque la página esté ocupada.
 */
import { T } from '../i18n/es.js';

const V = 1, ESCENAS = ['tirador', 'orkos', 'tumba', 'mesa'], MINIMO = 2600, CLAVE = 'skirmishtable.carga';
let telon = null, desde = 0, leyendo = false, turno = 0, seguir = null;
const q = s => telon && telon.querySelector(s);
const C = () => T.carga;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Por dónde va: el consejo y la escena siguen de una carga a la siguiente, para que no salgan siempre los primeros
let va = null;
const leer = () => { if (!va) { let n = NaN; try { n = parseInt(localStorage.getItem(CLAVE), 10); } catch (e) { /* sin memoria */ } va = { n: Number.isInteger(n) && n >= 0 ? n : 0 }; } return va.n; };
const avanzar = () => { va = { n: leer() + 1 }; try { localStorage.setItem(CLAVE, String(va.n)); } catch (e) { /* sin memoria */ } };
let escena = null;
const urlEscena = () => { escena ??= Math.floor(Math.random() * ESCENAS.length); return `./fx/carga-${ESCENAS[escena % ESCENAS.length]}.webp?v=${V}`; };
// La escena de la próxima carga, bajada en un rato libre
export function prepararCarga() { if (typeof Image !== 'undefined') new Image().src = urlEscena(); }

function pintarConsejo() {
  const L = C().consejos, n = leer() % L.length;
  q('.cg-n').textContent = C().consejo(n + 1, L.length);
  q('.cg-t').textContent = L[n];
}
// con la pantalla puesta el teclado no llega a lo de debajo
const teclas = ev => { if (telon && !telon.contains(ev.target)) { ev.stopImmediatePropagation(); if (ev.cancelable) ev.preventDefault(); } };
export const cargando = () => !!telon;
// boton: { texto, alTocar } para dejarla antes de tiempo (Cancelar, Entrar ya)
export function abrirCarga({ titulo, boton = null }) {
  cerrarCarga();
  telon = document.createElement('div');
  telon.id = 'montando'; telon.className = 'carga'; telon.tabIndex = -1;
  telon.setAttribute('role', 'dialog'); telon.setAttribute('aria-modal', 'true'); telon.setAttribute('aria-label', titulo);
  telon.innerHTML = `<div class="cg-escena" aria-hidden="true"><i style="background-image:url('${urlEscena()}')"></i></div>
    <div class="cg-caja"><p class="cg-titulo" role="status">${esc(titulo)}</p><div class="cg-barra" aria-hidden="true"><i></i></div>
      <button type="button" class="cg-consejo"><b class="cg-n"></b><span class="cg-t"></span><small>${esc(C().otro)}</small></button>
      <button type="button" class="cg-boton">${esc(boton ? boton.texto : '')}</button></div>`;
  q('.cg-boton').hidden = !boton;
  q('.cg-boton').onclick = () => { if (seguir) seguir(); else if (boton) boton.alTocar(); };
  q('.cg-consejo').onclick = () => { leyendo = true; avanzar(); pintarConsejo(); };
  desde = performance.now(); leyendo = false; seguir = null; turno++;
  pintarConsejo();
  addEventListener('keydown', teclas, true);
  document.body.appendChild(telon);
  telon.focus({ preventScroll: true });
}
export const botonCarga = visible => { const b = q('.cg-boton'); if (b && !seguir) b.hidden = !visible; };
// hecho: de 0 a 1. Sin llamarla, la barra solo va y viene
export function avanceCarga(hecho, titulo) {
  const b = q('.cg-barra');
  if (!b) return;
  b.classList.add('medida'); b.firstChild.style.transform = `scaleX(${Math.max(.03, Math.min(1, hecho))})`;
  if (titulo) q('.cg-titulo').textContent = titulo;
}
// Terminó de cargar: espera lo justo para leer el consejo (o a «Seguir», si pidió otro). -> false si entretanto se cerró o se abrió otra
export async function terminarCarga() {
  const mio = turno, viva = () => !!telon && mio === turno;
  if (!viva()) return false;
  avanceCarga(1);
  while (viva() && !leyendo && performance.now() - desde < MINIMO) await new Promise(ok => setTimeout(ok, 80));
  if (viva() && leyendo) {
    const b = q('.cg-boton');
    q('.cg-titulo').textContent = C().listo; telon.classList.add('lista');
    await new Promise(ok => { seguir = ok; b.textContent = C().seguir; b.hidden = false; });
  }
  if (!viva()) return false;
  cerrarCarga();
  return true;
}
export function cerrarCarga() {
  if (!telon) return;
  removeEventListener('keydown', teclas, true);
  telon.remove(); telon = null; turno++; escena = null; avanzar();
  const s = seguir; seguir = null;
  if (s) s();
  setTimeout(prepararCarga, 3000);
}

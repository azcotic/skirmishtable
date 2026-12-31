/**
 * Entrar a la mesa sin congelar la pantalla. Tres tiempos, con un telón («Montando la mesa…») que tapa todo y se mueve de verdad:
 *  1. el mundo del mapa (cuadrícula, huecos, pisos y rutas) se calcula en un worker; mientras, la pantalla responde y se puede cancelar.
 *     Hasta aquí no cambió nada: la partida que hubiera, o la pantalla de la que venías, siguen intactas debajo;
 *  2. el estado cambia de una sola vez (`armar`, síncrono, con el mundo ya hecho): nunca hay una partida a medias;
 *  3. lo dibujado se pone por partes, cediendo el hilo entre una y otra (board.js, pausarPintado).
 * Si el worker falla o no responde, el mundo se calcula aquí mismo, como siempre.
 */
import MundoWorker from '../engine/mundo-worker.js?worker&inline';
import { puertasUsuario } from '../data/puertas-usuario.js';
import { MAPS } from '../engine/world.js';
import { RULES } from '../rules/index.js';
import { T } from '../i18n/es.js';
import { pausarPintado, reanudarPintado, siguientePintado } from './board.js';

// ms: lo que se espera al worker, lo que se queda abierto sin trabajo y lo que se dibuja seguido antes de ceder el hilo
const PACIENCIA = 8000, OCIO = 60000, RATO = 35;

/* ---------- el worker ---------- */
let obrero = null, ocio = 0, pedido = 0;
const pendientes = new Map();      // id -> resolver
function soltar() {
  clearTimeout(ocio);
  if (obrero) obrero.terminate();
  obrero = null;
  for (const ok of pendientes.values()) ok(null);
  pendientes.clear();
}
const enOcio = () => { clearTimeout(ocio); ocio = setTimeout(soltar, OCIO); };
// Deja el worker abierto antes de que haga falta: leer su código es parte de la espera
export function calentarMontaje() {
  if (obrero || typeof Worker === 'undefined') return;
  try {
    obrero = new MundoWorker();
    obrero.onmessage = ({ data: { id, hecho, error } }) => {
      if (error) console.warn('SkirmishTable: el mundo no se pudo calcular aparte:', error);
      const ok = pendientes.get(id);
      pendientes.delete(id); enOcio();
      if (ok) ok(hecho || null);
    };
    obrero.onerror = e => { console.warn('SkirmishTable: worker de la mesa:', e.message); soltar(); };
    enOcio();
  } catch (e) { obrero = null; }
}
function calcular(mapa, puertas) {
  calentarMontaje();
  if (!obrero) return Promise.resolve(null);
  return new Promise(ok => {
    const id = ++pedido;
    clearTimeout(ocio);
    pendientes.set(id, ok);
    setTimeout(() => { if (pendientes.has(id)) soltar(); }, PACIENCIA);
    try { obrero.postMessage({ id, mapa, reglas: RULES.id, puertas }); } catch (e) { console.warn('SkirmishTable: worker de la mesa:', e); pendientes.delete(id); ok(null); }
  });
}
// El mundo adelantado de un mapa: uno solo, y se gasta al usarlo (la partida se queda con sus arreglos)
let adelanto = null;
const mismo = (a, mapa) => a && a.mapa === mapa && a.reglas === RULES.id && a.puertas === JSON.stringify(puertasUsuario());
// Empieza a calcular el mapa elegido antes de «¡A jugar!»
export function adelantarMundo(mapa) {
  if (!mapa || mismo(adelanto, mapa)) return;
  adelanto = { mapa, reglas: RULES.id, puertas: JSON.stringify(puertasUsuario()), hecho: calcular(mapa, puertasUsuario()) };
}
function mundoDe(mapa) {
  if (!mapa) return Promise.resolve(null);
  adelantarMundo(mapa);
  const a = adelanto;
  return a.hecho.then(h => { if (adelanto === a) adelanto = null; return h; });
}

/* ---------- el telón ---------- */
let telon = null, turno = 0, alCancelar = null;
export const montando = () => !!telon;
const M = () => T.montaje;
// con el telón puesto el teclado no llega a la mesa ni a la pantalla de debajo
const teclas = ev => { if (telon && !telon.contains(ev.target)) { ev.stopImmediatePropagation(); if (ev.cancelable) ev.preventDefault(); } };
function abrirTelon() {
  if (!telon) {
    telon = document.createElement('div');
    telon.id = 'montando'; telon.className = 'montando'; telon.tabIndex = -1;
    telon.setAttribute('role', 'dialog'); telon.setAttribute('aria-modal', 'true'); telon.setAttribute('aria-label', M().titulo);
    telon.innerHTML = `<div class="mo-caja"><span class="mo-emblema" aria-hidden="true"></span><p role="status">${M().titulo}</p>` +
      `<div class="mo-barra" aria-hidden="true"><i></i></div><button type="button" class="mo-no">${M().cancelar}</button></div>`;
    telon.querySelector('.mo-no').onclick = cancelarMontaje;
    addEventListener('keydown', teclas, true);
    document.body.appendChild(telon);
    telon.focus({ preventScroll: true });
  }
  telon.classList.remove('cierra');
}
function cerrarTelon() {
  if (!telon) return;
  removeEventListener('keydown', teclas, true);
  telon.remove(); telon = null;
}
// Deja el montaje en curso (el botón, o quien abre el menú principal). Mientras se calcula el mundo no pasó nada y se vuelve a donde se
// estaba; si la partida ya empezó, termina de dibujarse debajo pero no da ningún paso más.
export function cancelarMontaje() {
  const f = alCancelar;
  alCancelar = null; turno++; cerrarTelon();
  if (f) f();
}
// Un cuadro para que el telón se mueva y entren los toques (con la página oculta no hay cuadros: se sigue igual)
const ceder = () => new Promise(ok => {
  let hecho = false;
  const ya = () => { if (!hecho) { hecho = true; ok(); } };
  requestAnimationFrame(() => setTimeout(ya)); setTimeout(ya, 250);
});

// Monta la mesa de `clave` (MAPS). armar(hecho): cambia el estado de una vez y pasa `hecho` a loadMap. luego(): lo que necesita la mesa
// ya dibujada (medir, encuadrar). -> true si se montó; false si se canceló o empezó otro montaje.
export async function montarMesa(clave, armar, { luego = null, cancelado = () => {} } = {}) {
  const mio = ++turno;
  abrirTelon();
  alCancelar = cancelado;
  telon.querySelector('.mo-no').hidden = false;
  await ceder();
  const hecho = mio === turno ? await mundoDe(MAPS[clave]) : null;
  if (mio !== turno) return false;
  telon.querySelector('.mo-no').hidden = true;
  await ceder();
  if (mio !== turno) return false;
  alCancelar = null;
  try {
    pausarPintado();
    try {
      let desde = performance.now();
      armar(hecho);
      // cada parte dibuja el estado de ese momento; si algo cambia por el medio (llega una miniatura), se vuelve a apuntar
      for (let f, n = 0; n < 40 && (f = siguientePintado()); n++) {
        if (performance.now() - desde > RATO) { await ceder(); desde = performance.now(); }      // las partes pequeñas van juntas
        f();
      }
    } finally { reanudarPintado(); }
    if (mio !== turno) return false;
    if (luego) { await ceder(); if (mio !== turno) return false; luego(); }
    await ceder();
    return mio === turno;
  } finally { if (mio === turno) cerrarTelon(); }
}

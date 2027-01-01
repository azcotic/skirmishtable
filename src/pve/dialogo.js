/**
 * Los diálogos de la campaña: la caja por la que hablan los personajes por radio (se toca para seguir), los avisos cortos de radio, la carta
 * que roban los ANJ y la tarjeta del final. Solo pintan: cuándo sale cada cosa lo decide juego.js. Los retratos son dibujo propio.
 */
import { T } from '../i18n/es.js';
import { control } from '../ui/control.js';
import { aviso, logLine } from '../ui/dom.js';
import { esperar } from '../ui/ritmo.js';
import { sonar } from '../ui/sonido.js';
import oriel from '../assets/ui/cara-oriel.webp';
import morn from '../assets/ui/cara-morn.webp';
import terror from '../assets/ui/cara-terror.webp';

const CARA = { oriel, morn, terror };
const cara = q => `<span class="vx-cara vx-${q}"><img src="${CARA[q] || CARA.oriel}" alt="" draggable="false"></span>`;
const quien = q => T.campana.personajes[q];

let cola = Promise.resolve();
// Una conversación: [[quién, texto], …]. Se cumple al terminar o al saltarla. Si hay otra abierta, espera su turno
export function decir(lineas) { cola = cola.then(() => hablar(lineas)).catch(e => console.error('Campaña:', e)); return cola; }
// Cuando nadie esté hablando (los ANJ esperan a que termines de leer)
export async function silencio() { let c; do { c = cola; await c; } while (c !== cola); }
function hablar(lineas) {
  return new Promise(listo => {
    const D = T.campana.dialogo, caja = document.createElement('div');
    caja.id = 'voxdlg'; caja.className = 'vx'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true');
    let n = 0, desde = 0;
    const cerrar = () => { removeEventListener('keydown', tecla, true); caja.remove(); listo(); };
    const pintar = () => {
      const [q, t] = lineas[n], p = quien(q);
      desde = performance.now();
      caja.setAttribute('aria-label', p.nombre);
      caja.innerHTML = `<section class="vx-caja vx-de-${q}">${cara(q)}<div class="vx-cuerpo"><h3>${p.nombre}<small>${p.cargo}</small></h3><p aria-live="polite">${t}</p>` +
        `<div class="vx-pie"><span class="vx-puntos" aria-hidden="true">${lineas.map((_, i) => `<i class="${i === n ? 'ahora' : i < n ? 'hecho' : ''}"></i>`).join('')}</span>` +
        `${n < lineas.length - 1 ? `<button type="button" class="vx-saltar">${D.saltar}</button>` : ''}<button type="button" class="vx-seguir">${n < lineas.length - 1 ? D.seguir : D.cerrar}</button></div></div></section>`;
      logLine(`<b>${p.nombre}:</b> ${t}`);
      sonar(q === 'terror' ? 'susurro' : 'boton', { vol: 0.6 });
    };
    const seguir = () => { if (performance.now() - desde < 250) return; if (++n < lineas.length) pintar(); else cerrar(); };
    const tecla = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopImmediatePropagation(); seguir(); } else if (ev.key === 'Escape') { ev.stopImmediatePropagation(); cerrar(); } };
    caja.addEventListener('click', ev => { ev.stopPropagation(); if (ev.target.closest('.vx-saltar')) cerrar(); else seguir(); });
    addEventListener('keydown', tecla, true);
    document.body.appendChild(caja); pintar();
  });
}
// Una frase suelta por radio, que se va sola: [quién, texto]
export function voz([q, t]) {
  const p = quien(q);
  aviso(`<span class="vx-voz">${cara(q)}<span><b>${p.nombre}</b>${t}</span></span>`, false, { clase: 'vox', clave: 'vox', ms: 5200 });
  logLine(`<b>${p.nombre}:</b> ${t}`);
}
// Un número grande y lo que significa: la carta de los ANJ o el dado del escáner
export async function enseñarCarta(n, texto, peligro = false, titulo = T.campana.carta.titulo) {
  document.getElementById('cartaanj')?.remove();
  const c = document.createElement('div');
  c.id = 'cartaanj'; c.className = 'pve-carta' + (peligro ? ' peligro' : ''); c.setAttribute('role', 'status');
  c.innerHTML = `<small>${titulo}</small><b>${n}</b><span>${texto}</span>`;
  // en tu turno, nada se toca hasta que se lea (si no, se podía pulsar Fin a mitad de la acción)
  const tapa = control.jugando ? null : document.createElement('div');
  if (tapa) { tapa.className = 'pve-tapa'; document.body.appendChild(tapa); }
  document.body.appendChild(c); sonar('ardid', { vol: 0.5 });
  if (control.jugando) await esperar(1500); else await new Promise(r => setTimeout(r, 1500));
  if (tapa) tapa.remove();
  c.classList.add('sale'); setTimeout(() => c.remove(), 260);
}
export const finalHooks = { repetir: () => {}, campana: () => {}, menu: () => {}, mision: () => {} };
// filas: [[se cumplió, texto]] · tras: la frase del final · sig: la misión siguiente, o null
export function mostrarFinal(r, filas, tras, dificultad, sig) {
  const F = T.campana.final, e = document.createElement('div'), boton = (f, t, oro) => `<button type="button"${oro ? ' class="pve-oro"' : ''} data-f="${f}">${t}</button>`;
  document.getElementById('pvefinal')?.remove();
  e.id = 'pvefinal'; e.className = 'pve-final ' + r; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true');
  const gana = r === 'gana';
  e.innerHTML = `<section><i class="pve-emblema" aria-hidden="true"></i><h2>${F[r]}</h2><ul>${filas.map(([ok, t]) => `<li class="${ok ? 'si' : 'no'}">${t}</li>`).join('')}</ul><p class="pve-dif">${F.dificultad(dificultad)}</p>` +
    `<p>${tras}</p>${gana && sig ? boton('mision', F.siguiente(T.campana.misiones[sig].nombre), true) : gana ? boton('campana', F.campana, true) : boton('repetir', F.repetir, true)}` +
    `<div>${gana ? boton('repetir', F.repetir) : ''}${gana && !sig ? '' : boton('campana', F.campana)}${boton('menu', F.menu)}</div></section>`;
  e.addEventListener('click', ev => { const b = ev.target.closest('[data-f]'); if (!b) return; e.remove(); finalHooks[b.dataset.f](sig); });
  document.body.appendChild(e);
}

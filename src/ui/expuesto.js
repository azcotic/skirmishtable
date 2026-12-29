/**
 * «¿Me pueden disparar ahí?»: mientras se elige dónde terminar un movimiento, la barra dice cuántos enemigos tendrían a tiro al agente en
 * ese punto, ahora y si se mueven (src/game/exposicion.js). Tocar el aviso dibuja las líneas y explica por qué.
 * El cálculo va por trozos para no parar la pantalla: el movimiento se puede confirmar sin esperarlo.
 */
import { state } from '../state.js';
import { OPS } from '../engine/world.js';
import { exposicion } from '../game/exposicion.js';
import { T } from '../i18n/es.js';
import { aviso } from './dom.js';
import { renderAcciones } from './acciones.js';
import { renderOverlay } from './board.js';

const ESPERA = 180, TROZO = 10;     // ms: pausa antes de empezar (puede estar probando sitios) y lo que dura cada trozo
let calc = null, reloj = 0;         // { clave, r: resultado | null }
let dedo = false;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', ev => { dedo = !!(ev.target.closest && ev.target.closest('#acciones')); }, true);
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => setTimeout(() => { dedo = false; }, 80), true);
}
let ver = false, verDe = null, dicho = '';   // líneas a la vista, de qué agente, y el último sitio explicado

const claveDe = d => `${d.op.id}|${d.goal[0].toFixed(2)},${d.goal[1].toFixed(2)},${d.goalZ || 0}|` + OPS.map(o => `${o.id}${o.alive ? o.ready ? 'r' : 'u' : 'x'}${o.order}${o.x.toFixed(1)},${o.y.toFixed(1)}`).join(';');
const sirve = d => !!(d && (!state.leccion || state.leccionExpuesta || state.leccionLibre) && d.toque && d.active && d.valid && d.path && d.goal);

// El resultado para el movimiento a la vista: { ahora, luego }, null si aún se calcula, o undefined si no hay nada que calcular
export function exposicionDe(d) {
  if (!sirve(d)) { clearTimeout(reloj); calc = calc && calc.r ? calc : null; return undefined; }
  const clave = claveDe(d);
  if (!calc || calc.clave !== clave) {
    clearTimeout(reloj);
    calc = { clave, r: null };
    const mio = calc, it = exposicion({ ...d.op, x: d.goal[0], y: d.goal[1], z: d.goalZ || 0 });
    const sigue = () => {
      if (calc !== mio || !sirve(state.drag) || claveDe(state.drag) !== clave) return;
      const t = performance.now();
      let p;
      try { do p = it.next(); while (!p.done && performance.now() - t < TROZO); } catch (e) { console.warn('SkirmishTable exposicion', e); return; }
      if (!p.done) { reloj = setTimeout(sigue, 0); return; }
      mio.r = p.value;
      // con el dedo sobre la barra no se redibuja: cambiar el botón a mitad del toque lo perdería
      const listo = () => { if (dedo) { setTimeout(listo, 120); return; } renderAcciones(); if (ver) renderOverlay(); };
      listo();
    };
    reloj = setTimeout(sigue, ESPERA);
  }
  return calc.r;
}

// La línea de la barra: { txt, tono: 'espera' | 'bien' | 'ojo' | 'mal' } | null
export function avisoExposicion(d) {
  const r = exposicionDe(d), E = T.expuesto;
  if (r === undefined) return null;
  if (!r) return { txt: E.mirando, corto: E.mirandoCorto, tono: 'espera' };
  const a = r.ahora.length, l = r.luego.length;
  return a || l ? { txt: E.cuenta(a, l), corto: E.corto(a, l), tono: a ? 'mal' : 'ojo' } : { txt: E.nadie, corto: E.nadieCorto, tono: 'bien' };
}

// Las líneas de tiro, si se pidieron: [{ de: [x, y, z], a: [x, y, z], ahora, r: peana, desde: [x, y] }]
export function lineasExposicion() {
  const d = state.drag;
  if (!ver || !sirve(d) || verDe !== d.op.id || !calc || !calc.r || calc.clave !== claveDe(d)) return [];
  const a = [d.goal[0], d.goal[1], d.goalZ || 0];
  return ['luego', 'ahora'].flatMap(k => calc.r[k].map(t => ({ de: [t.x, t.y, t.z], a, ahora: k === 'ahora', e: t.e })));
}

export function tocarExposicion() {
  const d = state.drag, r = exposicionDe(d), E = T.expuesto;
  if (!r) return;
  if (!r.ahora.length && !r.luego.length) { aviso(E.explicaNadie, false, { siempre: true, clave: 'expuesto' }); return; }
  ver = !(ver && verDe === d.op.id && dicho === calc.clave); verDe = d.op.id; dicho = calc.clave;   // en otro sitio, el primer toque explica
  renderAcciones(); renderOverlay();
  if (!ver) return;
  // el motivo que más se repite, y qué es cada línea: el aviso solo tiene sitio para tres renglones
  const n = {};
  for (const t of [...r.ahora, ...r.luego]) n[t.por] = (n[t.por] || 0) + 1;
  aviso(`${E.por[Object.keys(n).sort((a, b) => n[b] - n[a])[0]]}<br>${E.lineas(r.ahora.length, r.luego.length)}`, false, { siempre: true, clave: 'expuesto', ms: 9000 });
}

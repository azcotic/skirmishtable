/**
 * La pantalla de la campaña del Red Terror (menú de misiones) y lo que recuerda este navegador: qué misiones jugaste, cómo quedaron
 * y la dificultad elegida.
 * Solo marcado y memoria: las acciones (data-a="mision:<n>" y "dificultad:<n>") las resuelve src/ui/inicio.js.
 */
import { T } from '../i18n/es.js';
import { DIFICULTAD_INICIAL, MISIONES_PVE } from './datos.js';

const CLAVE = 'skirmishtable.campana.terror';
const leer = () => { try { const s = JSON.parse(localStorage.getItem(CLAVE)); return s && typeof s === 'object' && s.misiones ? s : { misiones: {} }; } catch (e) { return { misiones: {} }; } };
const guardar = s => { try { localStorage.setItem(CLAVE, JSON.stringify(s)); } catch (e) { /* ventana privada: no se recuerda */ } };
export const dificultadElegida = () => { const d = leer().dificultad; return d === 0 || d === 1 || d === 2 ? d : DIFICULTAD_INICIAL; };
export const elegirDificultad = d => guardar({ ...leer(), dificultad: +d });
export const quedoMision = n => { const m = leer().misiones[n]; return !m || m.ganadas > 0; };      // sin jugarla, la historia sigue como si se hubiera ganado
export function apuntarMision(n, gana, dif = 0) {
  const s = leer(), m = s.misiones[n] || { jugadas: 0, ganadas: 0 };
  m.jugadas++; if (gana) { m.ganadas++; m.mejor = Math.max(m.mejor ?? 0, dif); }
  s.misiones[n] = m;
  guardar(s);
}
export function pantallaCampana() {
  const C = T.campana, s = leer();
  const toca = (MISIONES_PVE.find(m => !(s.misiones[m.n] || {}).ganadas) || {}).n;      // la que sigue: la única en oro
  const fila = ({ n, episodio }) => {
    const m = C.misiones[n], q = s.misiones[n];
    return `<li><button class="ca-mis${n === toca ? ' toca' : ''}" data-a="mision:${n}"><span class="ca-num">${episodio}</span><span class="ca-t"><b>${m.nombre}</b><span>${m.desc}</span>${q ? `<small${q.ganadas ? ' class="si"' : ''}>${C.marca(q.ganadas, q.jugadas, q.ganadas ? C.dificultad.niveles[q.mejor || 0].nombre : "")}</small>` : ''}</span><em>${C.jugar}</em></button></li>`;
  };
  const d = dificultadElegida(), D = C.dificultad;
  const nivel = (x, i) => `<button data-a="dificultad:${i}" aria-pressed="${i === d}" class="ca-niv${i === d ? ' sel' : ''}">${x.nombre}</button>`;
  return { titulo: C.titulo, pie: '', cuerpo: `<div class="ca"><section class="ca-cab"><i aria-hidden="true"></i><p>${C.lema}</p></section><section class="ca-dif" role="group" aria-label="${D.titulo}"><h3>${D.titulo}</h3><div>${D.niveles.map(nivel).join('')}</div><p>${D.niveles[d].desc}</p></section><ol class="ca-lista">${MISIONES_PVE.map(fila).join('')}<li class="ca-mis pronto"><span class="ca-num">…</span><span class="ca-t"><b>${C.sinNombre}</b></span><em>${C.pronto}</em></li></ol><p class="ca-nota">${C.nota}</p></div>` };
}

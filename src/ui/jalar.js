/**
 * Jalar hacia abajo para recargar la app, en los menús donde no hay nada a medias que perder (portada, campaña y lecciones). Se hace a mano porque
 * el gesto del navegador está apagado (moverse por el mapa lo dispararía) y a pantalla completa Android no lo ofrece. Recargar trae la versión
 * nueva si la hay; una partida guardada sigue ahí con «Reanudar».
 */
import { T } from '../i18n/es.js';
import { vibrar } from './tacto.js';

const MENUS = ['tportada', 'tcampana', 'taprender'], UMBRAL = 84, TOPE = 130;
const pasoDe = el => { const t = el.querySelector('[data-paso]'); return t && t.dataset.paso; };
// ¿Está arriba del todo lo que se desplaza bajo el dedo?
const arriba = (e, raiz) => { for (let n = e; n && n !== raiz.parentNode; n = n.parentElement) if (n.scrollTop > 0) return false; return true; };

export function wireJalar(raiz = document.getElementById('inicio')) {
  if (!raiz) return;
  let y0 = 0, x0 = 0, tiro = 0, listo = false, aviso = null, recarga = false;
  const poner = () => {
    if (!aviso) {
      aviso = document.createElement('div'); aviso.className = 'jalar'; aviso.setAttribute('role', 'status');
      aviso.innerHTML = '<i aria-hidden="true"></i><span></span>'; document.body.appendChild(aviso);
    }
    aviso.classList.toggle('listo', listo); aviso.lastChild.textContent = listo ? T.jalar.suelta : T.jalar.jala;
    aviso.style.transform = `translate(-50%, ${Math.round(tiro * .62) - 64}px)`; aviso.style.opacity = Math.min(1, tiro / 40);
    aviso.firstChild.style.transform = `rotate(${Math.round(tiro / UMBRAL * 360)}deg)`;
  };
  const fuera = () => { raiz.removeEventListener('touchmove', mueve); raiz.removeEventListener('touchend', suelta); raiz.removeEventListener('touchcancel', cancela); };
  const esconder = () => { const a = aviso; aviso = null; if (!a) return; a.classList.add('vuelve'); a.style.transform = 'translate(-50%, -64px)'; a.style.opacity = 0; setTimeout(() => a.remove(), 220); };
  function mueve(ev) {
    if (ev.touches.length !== 1) return cancela();
    const dy = ev.touches[0].clientY - y0, dx = Math.abs(ev.touches[0].clientX - x0);
    if (!tiro && (dy < -4 || dx > 12)) return cancela();      // es un desplazamiento normal
    if (!tiro && dy < 10) return;
    if (ev.cancelable) ev.preventDefault(); else if (!tiro) return cancela();
    tiro = Math.max(.1, Math.min(TOPE, dy - 10));
    const ya = tiro >= UMBRAL;
    if (ya && !listo) vibrar(15);
    listo = ya; poner();
  }
  function suelta() {
    fuera();
    if (!listo) { tiro = 0; return esconder(); }
    recarga = true; aviso.classList.add('gira'); aviso.lastChild.textContent = T.jalar.recargando; aviso.style.transform = 'translate(-50%, 8px)';
    setTimeout(() => location.reload(), 180);
  }
  function cancela() { fuera(); tiro = 0; listo = false; esconder(); }
  raiz.addEventListener('touchstart', ev => {
    if (recarga) return;
    fuera(); tiro = 0; listo = false;
    if (ev.touches.length !== 1 || raiz.hidden || !MENUS.includes(pasoDe(raiz)) || !arriba(ev.target, raiz)) return;
    y0 = ev.touches[0].clientY; x0 = ev.touches[0].clientX;
    raiz.addEventListener('touchmove', mueve, { passive: false }); raiz.addEventListener('touchend', suelta); raiz.addEventListener('touchcancel', cancela);
  }, { passive: true });
}

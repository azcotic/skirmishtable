/**
 * Las escenas de la campaña: planos fijos en pixel art (dibujo propio, public/fx/cine-*.webp, 256 × 256) con un movimiento lento de cámara,
 * algo de vida encima (polvo, brasas, luces que fallan) y el texto que se escribe solo. Tocar completa el texto; tocar otra vez, sigue.
 * Aquí solo se proyectan: qué planos salen en cada episodio está en PLANOS y sus textos, en T.campana.cine.
 */
import { T } from '../i18n/es.js';
import { logLine } from '../ui/dom.js';
import { sonar } from '../ui/sonido.js';

const V = 1, LADO = 256, VISTA = 224, PASO = 1000 / 12;      // doce cuadros por segundo, como los juegos de entonces
/* cámara: [x, y] de salida y de llegada dentro del margen de 32 píxeles · luces: rectángulos que fallan [x, y, ancho, alto, cada cuántos ms]
   vida: polvo (de lado), brasas (suben), chispas (caen con fuego), estrellas · rayo: relámpagos · tiembla: la cámara · son: al entrar */
const IMAGEN = {
  planeta: { cam: [0, 16, 32, 16], vida: 'estrellas' },
  torre: { cam: [16, 32, 16, 0], vida: 'polvo', luces: [[127, 87, 10, 11, 2600]] },
  sala: { cam: [0, 24, 32, 12], luces: [[18, 157, 22, 22, 900], [46, 153, 26, 24, 1500], [80, 146, 24, 20, 2100]] },
  boca: { cam: [16, 0, 16, 32], vida: 'polvo', luces: [[140, 160, 20, 26, 1700]] },
  ojos: { cam: [16, 8, 16, 30], luces: [[124, 102, 20, 12, 3100]], son: 'susurro' },
  nave: { cam: [16, 0, 16, 32], vida: 'brasas', tiembla: 1, son: 'explosion' },
  capsula: { cam: [16, 0, 16, 32], vida: 'brasas', tiembla: 1, son: 'explosion' },
  tuneles: { cam: [16, 0, 16, 32] },
  laboratorio: { cam: [32, 20, 0, 12], luces: [[131, 125, 22, 14, 1100]] },
  cascos: { cam: [16, 32, 16, 8], luces: [[121, 134, 12, 6, 800]] },
  entrada: { cam: [16, 0, 16, 32], vida: 'polvo' },
  incendio: { cam: [0, 16, 32, 16], vida: 'brasas', tiembla: 1, son: 'explosion' },
  huida: { cam: [32, 16, 0, 16], vida: 'polvo', son: 'rugido' },
  niebla: { cam: [0, 16, 32, 16], vida: 'polvo', luces: [[28, 78, 24, 13, 2300], [112, 111, 12, 12, 3400], [227, 87, 8, 6, 2900]] },
  vencida: { cam: [16, 0, 16, 32], vida: 'polvo' },
  apagon: { cam: [16, 32, 16, 4], vida: 'polvo', rayo: true, son: 'explosion' },
  foso: { cam: [0, 24, 32, 8], vida: 'brasas' },
  herida: { cam: [16, 0, 16, 32], son: 'susurro' },
  silencio: { cam: [32, 16, 0, 16], vida: 'polvo' },
  despegue: { cam: [16, 32, 16, 0], vida: 'polvo' },
  cohetes: { cam: [0, 24, 32, 8], vida: 'brasas', tiembla: 1, son: 'explosion' },
  baliza: { cam: [16, 0, 16, 30], vida: 'polvo' },
  flota: { cam: [32, 16, 0, 16], vida: 'estrellas' },
  multitud: { cam: [0, 24, 32, 8], vida: 'polvo' },
  cerco: { cam: [16, 0, 16, 32], vida: 'brasas' },
  radio: { cam: [16, 32, 16, 6], vida: 'polvo' },
  partida: { cam: [16, 32, 16, 0], vida: 'brasas' },
};
// Quién llega y cómo: los Marines Espaciales, en cápsula; los demás, a su manera
const LLEGADA = { '2272196183': ['capsula'], '3604255424': ['capsula'], '2591533422': ['capsula'], 'legion.condenados': ['incendio'], 'xv26.sigilo': ['silencio'], '3592724257': ['tuneles'], '3352896702': ['apagon'], '3499872484': ['ojos'] };
export const PLANOS = {
  1: { abre: ['planeta', 'sala', 'torre'], llega: true, gana: ['niebla'], pierde: ['apagon'] },
  2: { abre: ['boca', 'entrada'], gana: ['incendio', 'ojos'], pierde: ['boca'] },
  6: { abre: ['incendio', 'huida', 'niebla'], gana: ['torre'], pierde: ['niebla'] },
  3: { abre: ['ojos', 'laboratorio', 'sala'], gana: ['partida'], pierde: ['apagon'] },
  4: { abre: ['laboratorio', 'tuneles', 'cascos', 'entrada'], gana: ['incendio'], pierde: ['cascos'] },
  5: { abre: ['huida', 'niebla', 'ojos'], gana: ['vencida'], pierde: ['apagon'] },
  7: { abre: ['foso', 'herida', 'tuneles', 'sala'], gana: ['silencio', 'despegue', 'partida', 'radio', 'radio'], pierde: ['apagon'] },
  8: { abre: ['radio', 'ojos', 'cohetes', 'baliza'], gana: ['cohetes', 'foso', 'torre'], pierde: ['apagon'] },
  9: { abre: ['flota', 'multitud', 'ojos', 'cerco'], gana: ['cerco', 'partida', 'radio'], pierde: ['multitud'] },
};
const imagenes = new Map();
function cargar(n) {
  if (!imagenes.has(n)) imagenes.set(n, new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { imagenes.delete(n); ok(null); }; i.src = `./fx/cine-${n}.webp?v=${V}`; }));
  return imagenes.get(n);
}
const llegada = comando => LLEGADA[comando] || ['nave'];
// Las que hacen falta para abrir un episodio, en un rato libre
export function prepararCine(mision, comando) {
  if (!document.getElementById('cineletra')) {      // la letra de terminal; si no llega, la del registro
    const l = document.createElement('link'); l.id = 'cineletra'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=VT323&display=swap'; document.head.appendChild(l);
  }
  for (const n of [...PLANOS[mision].abre, ...(PLANOS[mision].llega && comando ? llegada(comando) : [])]) cargar(n);
}
// momento: 'abre', 'gana' o 'pierde'
export function verCine(mision, momento, comando) {
  const textos = T.campana.cine[mision][momento], nombres = [...PLANOS[mision][momento]];
  let planos = nombres.map((n, i) => ({ n, texto: textos[i] }));
  if (momento === 'abre' && PLANOS[mision].llega) { const L = T.campana.cine.llegada, suyos = L[comando] || L.otros; planos.push(...llegada(comando).map((n, i) => ({ n, texto: suyos[i] }))); }
  planos = planos.filter(p => p.texto);
  return planos.length ? proyectar(planos) : Promise.resolve();
}

const suelto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function vida(tipo) {
  if (!tipo) return null;
  const azar = n => Math.random() * n, estrellas = tipo === 'estrellas';
  const p = Array.from({ length: estrellas ? 26 : 34 }, () => ({ x: azar(VISTA), y: azar(VISTA), v: .4 + azar(1.3), f: azar(6) }));
  return (g, k) => {
    for (const m of p) {
      if (tipo === 'polvo') { m.x -= m.v * 1.6; m.y += Math.sin(k / 9 + m.f) * .3; }
      if (tipo === 'brasas') { m.y -= m.v; m.x += Math.sin(k / 6 + m.f) * .7; }
      m.x = (m.x + VISTA) % VISTA; m.y = (m.y + VISTA) % VISTA;
      if (estrellas) { if ((k + (m.f * 9 | 0)) % 22 > 2) continue; g.fillStyle = '#d9fff0'; } else g.fillStyle = tipo === 'polvo' ? 'rgba(190, 160, 120, .5)' : m.v > 1.1 ? '#ffb35c' : '#c9562a';
      g.fillRect(m.x | 0, m.y | 0, tipo === 'polvo' && m.v > 1.2 ? 2 : 1, 1);
    }
  };
}
function proyectar(planos) {
  return new Promise(listo => {
    const C = T.campana.cine, caja = document.createElement('div');
    caja.id = 'cine'; caja.className = 'cine'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-label', C.titulo);
    caja.innerHTML = `<button type="button" class="cine-saltar">${C.saltar}</button><div class="cine-marco"><canvas width="${VISTA}" height="${VISTA}" aria-hidden="true"></canvas></div><div class="cine-texto"><p aria-live="polite"></p><i aria-hidden="true">▼</i></div>`;
    const lienzo = caja.querySelector('canvas'), g = lienzo.getContext('2d'), p = caja.querySelector('p'), quieto = suelto();
    let n = -1, reloj = 0, tecleo = 0, acabado = false, vuelta = 0, desde = 0;
    const cerrar = () => { if (acabado) return; acabado = true; clearInterval(reloj); clearInterval(tecleo); removeEventListener('keydown', tecla, true); caja.classList.add('sale'); setTimeout(() => { caja.remove(); listo(); }, 260); };
    const completo = () => { clearInterval(tecleo); tecleo = 0; p.textContent = planos[n].texto; caja.classList.add('leido'); };
    const escribir = t => {
      caja.classList.remove('leido'); clearInterval(tecleo);
      // el texto entero ocupa ya su sitio (invisible), para que las líneas no salten mientras se escribe
      p.innerHTML = '<span></span><span class="cine-falta"></span>';
      const [a, b] = p.children; let k = 0; b.textContent = t;
      if (quieto) return completo();
      tecleo = setInterval(() => { k++; a.textContent = t.slice(0, k); b.textContent = t.slice(k); if (k % 2 && /\S/.test(t[k - 1])) sonar('tecla', { vol: .5 }); if (k >= t.length) completo(); }, 30);
    };
    async function plano() {
      const esta = ++vuelta, { n: nombre, texto } = planos[n], E = IMAGEN[nombre];
      clearInterval(reloj); clearInterval(tecleo); caja.classList.remove('leido'); caja.classList.add('negro'); p.textContent = '';
      const [im] = await Promise.all([Promise.race([cargar(nombre), new Promise(r => setTimeout(() => r(null), 4000))]), new Promise(r => setTimeout(r, n ? 240 : 60))]);
      if (acabado || esta !== vuelta) return;
      const mueve = vida(quieto ? null : E.vida), t0 = performance.now(); let k = 0;
      const cuadro = () => {
        const t = performance.now() - t0, u = quieto ? .5 : Math.min(1, t / 9000), s = u * u * (3 - 2 * u), [x0, y0, x1, y1] = E.cam;
        const sacude = E.tiembla && !quieto && t < 1500 ? (k % 2 ? 1 : -1) * E.tiembla : 0;
        const x = Math.round(x0 + (x1 - x0) * s), y = Math.max(0, Math.min(LADO - VISTA, Math.round(y0 + (y1 - y0) * s) + sacude));
        g.fillStyle = '#05090b'; g.fillRect(0, 0, VISTA, VISTA);
        if (im) g.drawImage(im, x, y, VISTA, VISTA, 0, 0, VISTA, VISTA);
        if (!quieto) {
          for (const [a, b, w, h, cada] of E.luces || []) { const f = (t + a * 37) % cada; if (f < 90 || (f > 170 && f < 230)) { g.fillStyle = 'rgba(4, 12, 14, .72)'; g.fillRect(a - x, b - y, w, h); } }
          if (mueve) mueve(g, k);
          if (E.rayo) { const f = (t + 1200) % 4300; if (f < 80 || (f > 160 && f < 210)) { g.fillStyle = 'rgba(190, 235, 225, .3)'; g.fillRect(0, 0, VISTA, VISTA); } }
        }
        k++;
      };
      cuadro(); reloj = setInterval(cuadro, PASO);
      caja.classList.remove('negro'); desde = performance.now();
      if (E.son) sonar(E.son, { vol: .55 });
      logLine(`<i>${texto}</i>`); escribir(texto);
      if (planos[n + 1]) cargar(planos[n + 1].n);
    }
    const seguir = () => { if (caja.classList.contains('negro') || performance.now() - desde < 200) return; if (tecleo) return completo(); if (++n < planos.length) plano(); else cerrar(); };
    const tecla = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopImmediatePropagation(); seguir(); } else if (ev.key === 'Escape') { ev.stopImmediatePropagation(); cerrar(); } };
    caja.addEventListener('click', ev => { ev.stopPropagation(); if (ev.target.closest('.cine-saltar')) cerrar(); else seguir(); });
    addEventListener('keydown', tecla, true);
    document.body.appendChild(caja); n = 0; plano();
  });
}

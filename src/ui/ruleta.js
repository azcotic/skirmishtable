/**
 * La rueda de retratos bajo el carrusel de comandos (facciones.js): da la vuelta sin fin, sigue al dedo con impulso y se para siempre
 * con uno en el centro, que es el elegido y el más grande. El elemento se conserva entre pintados (inicio.js rehace la pantalla
 * al cambiar de comando), así que la rueda gira desde donde estaba y las imágenes no parpadean.
 */
const VISIBLES = 3.6;           // cuántos se ven a cada lado antes de desvanecerse
let rueda = null;               // { el, n, pos, meta, cuadro, elegir }
const quieta = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const vuelta = (d, n) => ((d + n / 2) % n + n) % n - n / 2;      // la distancia más corta dando la vuelta
export const pasoCorto = (de, a, n) => vuelta(a - de, n);

function colocar(r) {
  const lado = r.el.firstElementChild ? r.el.firstElementChild.offsetWidth : 40, hueco = Math.min(lado * 1.08, (r.el.clientWidth / 2 - lado * .45) / (VISIBLES - .4));
  [...r.el.children].forEach((b, k) => {
    const d = vuelta(k - r.pos, r.n), a = Math.abs(d), ver = a < VISIBLES;
    b.style.visibility = ver ? '' : 'hidden';
    if (!ver) return;
    b.style.transform = `translate(-50%, -50%) translateX(${(d * hueco + Math.sign(d) * Math.min(1, a) * lado * .16).toFixed(1)}px) scale(${(1.18 - Math.min(a, 1) * .28 - Math.max(0, a - 1) * .1).toFixed(3)})`;
    b.style.opacity = Math.max(0, Math.min(1, (VISIBLES - a) / 1.1)).toFixed(2);
    b.style.zIndex = String(20 - Math.round(a * 2));
    b.classList.toggle('ahora', a < .5);
  });
}
function girar(r) {              // hacia r.meta, frenando
  cancelAnimationFrame(r.cuadro);
  if (quieta()) { r.pos = r.meta; return colocar(r); }
  let antes = performance.now();
  const paso = t => {
    const dt = Math.min(48, t - antes); antes = t;
    r.pos += (r.meta - r.pos) * (1 - Math.exp(-dt / 85));
    if (Math.abs(r.meta - r.pos) < .004) { r.pos = r.meta = ((r.meta % r.n) + r.n) % r.n; return colocar(r); }
    colocar(r); r.cuadro = requestAnimationFrame(paso);
  };
  r.cuadro = requestAnimationFrame(paso);
}
function escuchar(r) {
  let a = null;
  const { el } = r;
  el.addEventListener('pointerdown', ev => {
    if (!ev.isPrimary) return;
    cancelAnimationFrame(r.cuadro);
    a = { id: ev.pointerId, x0: ev.clientX, pos0: r.pos, x: ev.clientX, t: ev.timeStamp, v: 0, movio: false };
  });
  el.addEventListener('pointermove', ev => {
    if (!a || ev.pointerId !== a.id) return;
    if (!a.movio) { if (Math.abs(ev.clientX - a.x0) < 6) return; a.movio = true; try { el.setPointerCapture(ev.pointerId); } catch { /* ya soltó */ } }
    const paso = el.firstElementChild.offsetWidth * 1.08, dt = Math.max(1, ev.timeStamp - a.t);
    a.v = a.v * .6 + (a.x - ev.clientX) / paso / dt * .4; a.x = ev.clientX; a.t = ev.timeStamp;
    r.pos = a.pos0 + (a.x0 - ev.clientX) / paso; colocar(r);
  });
  const soltar = ev => {
    if (!a || ev.pointerId !== a.id) return;
    const { movio, v, t } = a; a = null;
    if (!movio) { if (r.pos !== r.meta) girar(r); return; }
    r.freno = performance.now();
    r.meta = Math.round(r.pos + (ev.timeStamp - t < 80 ? v * 190 : 0));
    const k = ((r.meta % r.n) + r.n) % r.n;
    girar(r); r.elegir(k);
  };
  el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
  el.addEventListener('click', ev => { if (performance.now() - (r.freno || 0) < 120) { ev.stopPropagation(); ev.preventDefault(); } }, true);   // soltar tras girar no es un toque
}
// Pone la rueda en el sitio de `hueco` (el .fc-minis recién pintado) con `idx` en el centro; elegir(k): la soltaron en otro comando
export function montarRuleta(hueco, idx, elegir) {
  if (!hueco) return;
  const n = hueco.children.length;
  if (rueda && rueda.n === n) hueco.replaceWith(rueda.el);
  else { rueda = { el: hueco, n, pos: idx, meta: idx, cuadro: 0 }; escuchar(rueda); if (typeof ResizeObserver === 'function') new ResizeObserver(() => colocar(rueda)).observe(hueco); }
  rueda.elegir = elegir;
  rueda.meta = rueda.pos + vuelta(idx - rueda.pos, n);
  colocar(rueda);
  if (Math.abs(rueda.meta - rueda.pos) > .004) girar(rueda);
}
// Mientras se arrastra la tarjeta grande, la rueda la acompaña (fraccion: -1 a 1 comandos)
export function acompanar(idx, fraccion) { if (!rueda) return; cancelAnimationFrame(rueda.cuadro); rueda.pos = idx + fraccion; colocar(rueda); }

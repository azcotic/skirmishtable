/**
 * Lleva una lección (src/tutorial/lecciones.js): monta la escena, señala con flecha y aro lo que hay que tocar (y apaga los demás botones), pone el mensaje, deja tocar solo lo del
 * paso, avanza cuando se cumple y, al salir, devuelve la partida que hubiera.
 *
 * Los toques se atrapan antes que nadie (fase de captura en window). El botón permitido se pulsa al levantar el dedo; en el mapa, tocar cerca de
 * lo marcado llama directamente a la acción del juego con el punto exacto, así que un dedo impreciso no estropea la lección.
 * Mientras state.leccion existe no se guarda la partida ni se graba, y no se comprueba el fin de la batalla.
 */
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { KINDS, OPS, rosterInit } from '../engine/world.js';
import { opR, px } from '../engine/geometry.js';
import { dadosPreparados } from '../engine/dice.js';
import { modelosPara, plantillaDefs } from '../data/teams/index.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { repartirGranadas } from '../game/granadas.js';
import { bajar } from '../game/mantifex.js';
import { cancelarToque } from '../ui/canoptico.js';
import { prepararMX } from '../ui/mantifex.js';
import { tocarColocacion } from '../ui/colocar.js';
import { lienzo, svg } from '../ui/dom.js';
import { loadMap } from '../ui/controls.js';
import { montando, montarMesa } from '../ui/montaje.js';
import { renderAll } from '../ui/board.js';
import { renderMinis } from '../ui/minis.js';
import { control } from '../ui/control.js';
import { doShoot, pasarTurno, refreshSight, tray, undoStack } from '../ui/panels.js';
import { clickOp, moverA, svgPoint, tocarDestino } from '../ui/input.js';
import { alcanceActual } from '../ui/alcance.js';
import { vista as vista3D } from '../ui/vista.js';
import { aVistaMesa, aplicarVista, vista } from '../ui/vista2d.js';
import { emblemaDe } from '../ui/facciones.js';
import { sonar } from '../ui/sonido.js';
import { vibrar } from '../ui/tacto.js';
import { cerrarHoja } from '../ui/sidepanel.js';
import { cerrarMenu } from '../ui/menuunico.js';
import { marcarHecha, siguienteLeccion } from '../ui/aprender.js';
import { abrirAprender, abrirArdidesLeccion, abrirFaseEstrategia, cerrar, hayPartidaIniciada } from '../ui/inicio.js';
import { guardarAhora, restaurarPartida } from '../ui/guardado.js';
import { cambiado, decidirCritica, opsState, puntuarFinDePI, reiniciarPuntos } from '../ui/ops.js';
import { nearestFree } from '../engine/movement.js';
import { online } from '../net/sync.js';
import { pausarRetratos2D, setPick, setTeam, teamOf } from '../view3d/units.js';
import { COMANDOS, leccion } from './lecciones.js';

const QUIETO = 4500, MARGEN = 7;       // ms sin tocar hasta que sale el dedo; aire alrededor de lo iluminado
let L = null, n = 0, desde = 0, cumplido = 0, reloj = 0, raiz = null, habia = false, cerrada = false, pintado = '';
const q = s => raiz.querySelector(s);

/* ---------- la escena ---------- */
// hecho: el mundo del mapa, ya calculado (montaje.js)
function montar(hecho) {
  zona = null; tray.pve = null;
  const clave = t => t.tipo, COM = L.comandos || COMANDOS;
  control.ia = null;
  Object.assign(tray, { tacticas: [null, null], flex: [null, null], equipoFaccion: [[], []], equipoUniversal: [[], []] });
  COM.forEach((id, s) => setTeam(s, id));
  rosterInit([0, 1].flatMap(s => {
    const suyos = L.agentes.filter(a => (a.id[0] === 'A' ? 0 : 1) === s);
    return plantillaDefs(s, COM[s], suyos.map(clave)).map((d, i) => [suyos[i].id, ...d.slice(1)]);
  }));
  loadMap(L.mapa, { desplegar: false, hecho });
  for (const a of L.agentes) {
    const o = OPS.find(k => k.id === a.id), { id, tipo, bajo, ...datos } = a;
    delete o.deployed;
    Object.assign(o, { z: 0, alive: true, ready: true, order: 'engage', used: [], ap: o.apl }, structuredClone(datos));
    if (bajo) { o.order = 'conceal'; bajar(o); }
  }
  for (const s of [0, 1]) for (const [id, i] of Object.entries(modelosPara(OPS.filter(o => o.team === s), teamOf(s)))) setPick(s, id, i);
  // sin PM no se ofrece ningún ardid ni Repetición de mando: solo salen en las lecciones que los enseñan
  Object.assign(tray, { tp: L.tp || 1, ini: 0, cp: [...(L.pm || [0, 0])], vp: [0, 0], ardides: [[], []], ardidesT: [[], []], doctrina: [null, null], guerra: [[], []], guerraPI: [null, null], silencio: null });
  const eq = L.equipo || {};
  tray.equipoUniversal[0] = eq.universal || []; tray.equipoFaccion[0] = eq.faccion || [];
  repartirGranadas(OPS, tray.equipoUniversal, [eq.granadas, null], tray.equipoFaccion);
  tray.depositoTP = [null, null]; tray.kachivache = [{}, {}];
  prepararMX();
  for (const k of ['cambiafases', 'nodosMovidos', 'manipulador', 'manipuladorUsado', 'reanimarTP', 'escabullirseTP', 'nodosDespiertos']) delete tray[k];
  tray.tunelTP = [L.tunelHecho ? 1 : null, null];
  tray.marcadores = (L.tunel || []).map(([x, y], k) => nuevoMarcador('tunel', x, y, { equipo: 0, datos: { n: k } }, []));
  (L.objetos || []).forEach(([tipo, x, y, rot = 0]) => tray.marcadores.push(nuevoMarcador(tipo, x, y, { equipo: 0, rot }, tray.marcadores)));
  // la misión de la partida guardada no pinta nada aquí
  reiniciarPuntos('preliminar', !!(L.mision && L.mision.sencillo));
  control.ia = 1;      // el rival decide solo cuando combate
  dadosPreparados.length = 0; dadosPreparados.push(...(L.dados || []));
  state.mode = null; state.target = null; state.drag = null; state.lastShot = null;
  state.sel = null;
  pasarTurno(1);       // el último en activar fue el rival: te toca
  vista3D.aMapa2D();
  renderMinis(); renderAll();
  if (L.mision) {
    const { op, modo = 'aprobadas', tac, prim } = L.mision, m = opsState.mision;
    Object.assign(m, { modo, op: null }, tac ? { tac: [...tac] } : {}, prim ? { prim: [...prim] } : {});
    decidirCritica(0, () => 1);      // para que cada objetivo tenga su papel
    m.op = op; undoStack.length = 0; cambiado();
    renderAll();
  }
}
function encuadrar() {
  const c = aVistaMesa(L.vista.x, L.vista.y), alto = innerHeight > innerWidth;
  vista.s = alto ? L.vista.s : Math.max(1, L.vista.s * .8); vista.cx = c.x; vista.cy = c.y;
  aplicarVista();
  caberTodo();
}
// En un teléfono angosto el encuadre de la lección podía dejar agentes cortados: se aleja y se corre lo justo para que quepan todos, y los puntos que se tocan
function caberTodo() {
  const m = svg.getScreenCTM(), r = svg.closest('.stage').getBoundingClientRect();
  if (!m || !r.width) return;
  const nombrados = new Set(L.pasos.flatMap(p => [p.foco, ...(p.luz || [])].map(f => f && f.op).concat(p.mueve ? p.mueve[0] : [], p.rival || [])));      // los de relleno, lejos, no cuentan
  const sitios = [...L.agentes.filter(a => !a.bajo && (a.id[0] === 'A' || nombrados.has(a.id))).map(a => [a.x, a.y]), ...L.pasos.flatMap(p => [p.foco, ...(p.luz || [])].filter(f => f && f.punto).map(f => f.punto).concat(p.mueve ? [p.mueve.slice(1)] : []))];
  const v = sitios.map(([x, y]) => aVistaMesa(x, y)), R = px(1.1);
  const lado = (c, tam) => {      // en un eje: extremos, y cuánto habría que encoger para que quepan
    const a = Math.min(...v.map(p => p[c])) - R, b = Math.max(...v.map(p => p[c])) + R;
    return { a, b, f: tam / ((b - a) * m.a) };
  };
  const X = lado('x', r.width), Y = lado('y', r.height), f = Math.min(1, X.f, Y.f);
  vista.s = Math.max(1, vista.s * f);
  const k = m.a * f, mx = r.width / 2 / k, my = r.height / 2 / k;
  vista.cx = Math.min(X.a + mx, Math.max(X.b - mx, vista.cx)); vista.cy = Math.min(Y.a + my, Math.max(Y.b - my, vista.cy));
  aplicarVista();
}

/* ---------- dónde está cada cosa en la pantalla: { x, y, w, h, redondo } | null ---------- */
function enPantalla(x, y, r) {
  const m = svg.getScreenCTM(), v = aVistaMesa(x, y);
  if (!m) return null;
  const c = new DOMPoint(v.x, v.y).matrixTransform(m), R = Math.max(20, px(r) * m.a);
  return { x: c.x - R, y: c.y - R, w: 2 * R, h: 2 * R, redondo: true };
}
// un botón que quedó escondido en la barra (se desliza): se trae a la vista
function destapar(e) {
  const c = e && e.closest('.ac-carril');
  if (!c) {      // en una tarjeta más alta que la pantalla
    const r = e && e.getBoundingClientRect();
    if (r && r.height && (r.bottom > innerHeight - 2 || r.top < 0)) e.scrollIntoView({ block: 'end' });
    return;
  }
  const a = c.getBoundingClientRect(), b = e.getBoundingClientRect();
  if (b.right > a.right + 1) c.scrollLeft += b.right - a.right + 8; else if (b.left < a.left - 1) c.scrollLeft -= a.left - b.left + 8;
  if (b.bottom > a.bottom + 1) c.scrollTop += b.bottom - a.bottom + 8; else if (b.top < a.top - 1) c.scrollTop -= a.top - b.top + 8;
}
const tirando = f => !!f.sel && f.sel.includes('.ec-seguir') && (!escenaDesde || performance.now() - escenaDesde < 1200);
function lugar(f) {
  if (!f || f.zona || tirando(f)) return null;
  if (f.op) { const o = OPS.find(k => k.id === f.op); return o && o.alive ? enPantalla(o.x, o.y, opR(o) + .25) : null; }
  if (f.punto) return enPantalla(f.punto[0], f.punto[1], .75);
  const e = document.querySelector(f.sel);
  destapar(e);
  const r = e && e.getBoundingClientRect();
  return r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

/* ---------- la flecha, el aro, los botones apagados, el dedo y el mensaje ---------- */
const contorno = r => {
  const m = r.redondo ? 2 : MARGEN - 3, x = r.x - m, y = r.y - m, w = r.w + 2 * m, h = r.h + 2 * m, e = r.redondo ? w / 2 : Math.min(10, w / 2, h / 2);
  return `M${x + e} ${y}h${w - 2 * e}a${e} ${e} 0 0 1 ${e} ${e}v${h - 2 * e}a${e} ${e} 0 0 1 ${-e} ${e}h${2 * e - w}a${e} ${e} 0 0 1 ${-e} ${-e}v${2 * e - h}a${e} ${e} 0 0 1 ${e} ${-e}z`;
};
// hasta dónde llega el agente elegido, en trazos del mapa. El juego deja de pintarlo al trazar la ruta: aquí se queda mientras dure el paso
let zona = null;
const matriz = () => { const m = (lienzo.g || svg).getScreenCTM(); return m ? `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map(v => +v.toFixed(3)).join(' ')})` : ''; };
function pintarZonas(p) {
  if (!p.zonas) { zona = null; return ''; }
  if (!zona && state.sel) { const a = alcanceActual(); if (a) zona = { uno: a.uno, dos: a.dos }; }
  if (!zona) return '';
  const m = matriz();
  return ['dos', 'uno'].filter(k => zona[k] && (k === 'uno' || p.zonas === 'ambas')).map(k => `<path class="z-${k}" d="${zona[k]}" transform="${m}"/>`).join('');
}
function pintar() {
  const p = L.pasos[n], zs = pintarZonas(p), f = cumplido || p.mira ? null : lugar(p.foco), luces = (p.luz || []).map(lugar).filter(Boolean), W = innerWidth, H = innerHeight;
  const firma = JSON.stringify([n, f, luces, W, H, !!cumplido, zs.length, zs && matriz()]);
  if (firma !== pintado) {
    pintado = firma;
    // en un paso que solo se mira, un contorno fino en lo que cuenta el mensaje; si hay que tocar algo, solo se señala eso
    q('.tu-luces').innerHTML = p.mira ? luces.map(r => `<path d="${contorno(r)}"/>`).join('') : '';
    q('.tu-zonas').innerHTML = zs;
    q('.tu-etqs').innerHTML = cumplido ? '' : (p.etiquetas || []).map(([[x, y], k]) => { const r = enPantalla(x, y, .1); return r ? `<b class="e-${k}" style="left:${r.x + r.w / 2}px;top:${r.y + r.h / 2}px">${T.tutorial.etiquetas[k]}</b>` : ''; }).join('');
    q('.tu-velo').setAttribute('viewBox', `0 0 ${W} ${H}`);
    const aro = q('.tu-aro');
    aro.hidden = q('.tu-flecha').hidden = !f;
    delete raiz.dataset.toca;
    if (f) {
      const m = f.redondo ? 5 : MARGEN, x0 = Math.max(1, f.x - m), y0 = Math.max(1, f.y - m);      // sin salirse de la pantalla
      Object.assign(aro.style, { left: x0 + 'px', top: y0 + 'px', width: Math.min(W - 1, f.x + f.w + m) - x0 + 'px', height: Math.min(H - 1, f.y + f.h + m) - y0 + 'px' });
      aro.classList.toggle('redondo', !!f.redondo);
      colocarMensaje(f, luces); colocarFlecha(f, luces);
    } else if (p.mira) {
      raiz.dataset.toca = `${Math.round(W / 2)},${Math.round(H * .55)}`;
      colocarMensaje(luces[0] || { x: W / 2, y: H / 2, w: 0, h: 0 }, luces);
    } else if (p.foco.zona && !cumplido && state.sel) {      // el dedo enseña un sitio cualquiera de la zona
      const e = enPantalla(state.sel.x - 1, state.sel.y - 3.4, .5);
      raiz.dataset.toca = `${Math.round(e.x + e.w / 2)},${Math.round(e.y + e.h / 2)}`;
      Object.assign(q('.tu-dedo').style, { left: e.x + e.w / 2 + 'px', top: e.y + e.h / 2 + 'px' });
      colocarMensaje(e, luces);
    }
  }
  q('.tu-dedo').hidden = !(p.foco && p.foco.zona && !cumplido) || performance.now() - desde < QUIETO;
}
// La flecha apunta a lo que hay que tocar desde el lado donde menos estorba: ni fuera de la pantalla ni sobre el mensaje
const FLECHA = 46;
function colocarFlecha(f, luces) {
  const cx = f.x + f.w / 2, cy = f.y + f.h / 2, S = FLECHA, d = 12, c = q('.tu-caja'), W = innerWidth, H = innerHeight;
  const caja = { x: c.offsetLeft, y: parseFloat(c.style.top) || 0, w: c.offsetWidth, h: c.offsetHeight };
  const lados = [['arriba', cx - S / 2, f.y - d - S], ['izquierda', f.x - d - S, cy - S / 2], ['derecha', f.x + f.w + d, cy - S / 2], ['abajo', cx - S / 2, f.y + f.h + d]];
  const pisa = (r, x, y) => Math.max(0, Math.min(x + S, r.x + r.w) - Math.max(x, r.x)) * Math.max(0, Math.min(y + S, r.y + r.h) - Math.max(y, r.y));
  const coste = ([, x, y], i) => i * 60 + (S * S - pisa({ x: 0, y: 0, w: W, h: H }, x, y)) * 20 + pisa(caja, x, y) * 10 + luces.filter(r => r.redondo).reduce((s, r) => s + pisa(r, x, y), 0);
  const [lado, x, y] = lados.reduce((a, b) => coste(b, lados.indexOf(b)) < coste(a, lados.indexOf(a)) ? b : a);
  const e = q('.tu-flecha'); e.dataset.lado = lado; Object.assign(e.style, { left: x + 'px', top: y + 'px' });
}
// Los botones que no se usan en este paso quedan en gris. Va como regla de estilo y no como clase: el juego redibuja la barra a cada rato
const CAJAS = ['.pelea', 'dialog#tirada[open]', '#escenacombate', '#ficha', '#sidepanel'];      // recuadros enteros: sus botones sí se apagan
function apagarBotones(p) {
  const vivos = p && !p.mira ? ['.tuto', '#agentesel', '.elegida', '.tdado', '.pl-dado', p.foco && p.foco.sel, p.tambien && p.tambien.sel, ...(p.luz || []).map(l => l.sel)].filter(s => s && !CAJAS.includes(s)) : null;
  q('.tu-apaga').textContent = vivos ? `.en-leccion button:not(${vivos.map(s => `${s}, ${s.split(',').map(k => k + ' *').join(', ')}`).join(', ')}) { filter: grayscale(1) brightness(.7) !important; opacity: .65 !important; }` : '';
}
// El mensaje va arriba o abajo, donde no tape lo que hay que tocar ni lo iluminado
function colocarMensaje(f, luces) {
  const c = q('.tu-caja'), h = c.offsetHeight, H = innerHeight, barra = document.querySelector('.mando'), ancha = innerWidth > innerHeight;
  const banda = document.querySelector('.pelea .pl-banda');      // en el duelo, sobre la banda del centro: las vidas quedan a la vista
  if (banda && !ancha) { const r = banda.getBoundingClientRect(); c.style.top = r.top + r.height / 2 - h / 2 + 'px'; return; }
  const piso = !ancha && barra && !document.body.classList.contains('en-pelea') ? barra.getBoundingClientRect().top : H - 8;
  // acostado, a un lado: el del mapa que no se está usando
  const w = c.offsetWidth, x = !ancha || banda ? null : f.x + f.w / 2 > innerWidth / 2 ? 8 : innerWidth - w - 8;
  c.style.left = x === null ? '' : x + 'px'; c.style.marginLeft = x === null ? '' : 0;
  const conAro = { ...f, y: f.y - 12, h: f.h + 24 };
  const pisa = y => [conAro, ...luces].filter(r => x === null || (r.x < x + w && r.x + r.w > x)).reduce((s, r, i) => s + Math.max(0, Math.min(y + h, r.y + r.h) - Math.max(y, r.y)) * (i ? 1 : 200), 0);
  const sitios = [8, piso - h - 10, H * .5 - h / 2, f.y + f.h + 16, f.y - h - 16].filter(y => y >= 0 && y + h <= H);
  c.style.top = sitios.reduce((a, b) => pisa(b) < pisa(a) - 4 ? b : a) + 'px';
}
function mensaje() {
  const t = T.tutorial.lecciones[L.id];
  q('.tu-txt').innerHTML = t.pasos[n];
  q('.tu-puntos').innerHTML = L.pasos.map((_, i) => `<i class="${i < n ? 'hecho' : i === n ? 'ahora' : ''}"></i>`).join('');
  const s = q('.tu-sigue'); s.hidden = !L.pasos[n].mira; q('.tu-preparados')?.toggleAttribute('hidden', !s.hidden);
  const c = q('.tu-caja'); c.classList.remove('entra'); void c.offsetWidth; c.classList.add('entra');
  apagarBotones(L.pasos[n]);
  pintado = '';
}

/* ---------- avanzar ---------- */
const contexto = () => ({ op: id => OPS.find(o => o.id === id), sel: state.sel, blanco: state.target, drag: state.drag, tipoMov: state.moveType, modo: state.mode, propuesta: state.propuesta, vioEscena,
  dadosDuelo: b => [...document.querySelectorAll(`.pelea .pl-mitad.${b} .pl-dado`)].filter(d => !d.dataset.ido && d.dataset.tipo !== 'miss').length, hay: s => !!document.querySelector(s),
  vidaDuelo: b => { const e = document.querySelector(`.pelea .pl-mitad.${b} header strong`); return e ? +e.textContent : 99; } });
function latido() {
  if (!L || cerrada) return;
  const p = L.pasos[n];
  if (!document.body.classList.contains('en-combate')) escenaDesde = 0;
  else { vioEscena = true; escenaDesde = escenaDesde || performance.now(); }
  if (!cumplido) {
    let ya = false;
    try { ya = p.mira ? tocado : p.hecho(contexto()); } catch (e) { /* la escena se está redibujando */ }
    if (ya) { cumplido = performance.now(); sonar('boton'); }
  }
  if (cumplido && performance.now() - cumplido >= (p.pausa || 120)) {
    cumplido = 0; desde = performance.now();
    if (n + 1 >= L.pasos.length) return terminar();
    n++; entrar();
  }
  pintar();
}
// Lo que pasa solo al empezar un paso, y su mensaje
function entrar() {
  const p = L.pasos[n];
  vioEscena = tocado = false;
  if (p.turno) otroTurno();
  if (p.mueve) { const [id, x, y] = p.mueve; state.target = null; moverA(OPS.find(o => o.id === id), x, y, 'reposition', 0); if (state.sel && state.sel.id === id) state.sel = null;
    if (p.acaba) { const o = OPS.find(k => k.id === id); Object.assign(o, { ready: false, used: [], ap: o.apl }); pasarTurno(1); }
    renderAll();
  }
  if (p.puntua) { puntuarFinDePI(tray.tp); renderAll(); }
  if (p.abre === 'ardides') abrirArdidesLeccion();
  if (p.rival) {
    const [de, a] = p.rival.map(id => OPS.find(o => o.id === id));
    state.sel = de; state.target = a; refreshSight(); renderAll();
    doShoot().then(() => { if (!L) return; Object.assign(de, { ready: false, used: [], ap: de.apl }); pasarTurno(1); state.sel = state.target = null; renderAll(); });      // y termina su activación: te toca
  }
  mensaje();
}
// Otro turno: los tuyos vuelven a estar apostados, con todos sus PA
function otroTurno() {
  tray.tp++;
  for (const o of OPS) if (o.team === 0) { o.ready = true; o.ap = o.apl; o.used = []; }
  pasarTurno(1);
  state.sel = state.target = state.drag = null; state.mode = null;
  renderAll();
}
// La tarjeta del final: solo ella lleva un velo detrás (.fin)
function soloTarjeta() {
  raiz.classList.add('fin'); apagarBotones(null);
  for (const s of ['.tu-aro', '.tu-dedo', '.tu-flecha']) q(s).hidden = true;
  for (const s of ['.tu-luces', '.tu-zonas', '.tu-etqs']) q(s).innerHTML = '';
}
/* ---------- la batalla final: sin pasos, contra la computadora ---------- */
function tarjeta(html) {
  raiz.hidden = false; soloTarjeta();
  q('.tu-cierre').innerHTML = html; q('.tu-cierre').hidden = false;
}
function presentarBatalla() {
  const A = T.tutorial, B = A.batalla;
  cerrada = true;
  for (const o of OPS) { const p = nearestFree(o.x, o.y, o.id, 0, 4); if (p) { o.x = p[0]; o.y = p[1]; } }
  renderAll();
  tarjeta(`<span class="tu-alas" aria-hidden="true"></span><h2>${A.lecciones[L.id].nombre}</h2><p>${B.intro}</p><ul class="tu-reglas">${B.reglas.map(r => `<li>${r}</li>`).join('')}</ul>` +
    `<button class="tu-oro" data-tu="empieza">${B.empieza}</button><div class="tu-dos"><button data-tu="menu">${A.menu}</button></div>`);
}
function empezarBatalla() {
  cerrada = false;      // desde aquí los toques son del juego (filtrar)
  raiz.hidden = true; raiz.classList.remove('fin'); q('.tu-cierre').hidden = true;
  document.body.classList.remove('en-leccion');
  pasarTurno(null);
  abrirFaseEstrategia();
}
function finDeBatalla() {
  if (!L || !L.libre) return;
  cerrada = true;
  marcarHecha(L.id); cerrar();
  const A = T.tutorial, B = A.batalla, [a, b] = tray.vp, r = a > b ? 'gana' : a < b ? 'pierde' : 'empate';
  sonar(r === 'pierde' ? 'derrota' : 'victoria'); vibrar([30, 40, 60]);
  document.body.classList.add('en-leccion');
  tarjeta(`<span class="tu-alas" aria-hidden="true"></span><i class="tu-sello" aria-hidden="true"></i><h2>${B[r]}</h2><b class="tu-marca">${a} – ${b}</b><p>${B.tras[r]}</p>` +
    `<button class="tu-oro" data-tu="jugar">${B.jugar}</button><div class="tu-dos"><button data-tu="otra">${A.repetir}</button><button data-tu="menu">${A.menu}</button></div>`);
}
function terminar() {
  cerrada = true; marcarHecha(L.id); sonar('victoria'); vibrar([30, 40, 60]);
  const A = T.tutorial, sig = siguienteLeccion(L.id), t = A.lecciones[L.id];
  soloTarjeta();
  q('.tu-cierre').innerHTML = `<span class="tu-alas" aria-hidden="true"></span><i class="tu-sello" aria-hidden="true"></i><h2>${A.superada}</h2><b>${t.nombre}</b><p>${t.cierre}</p>` +
    `<button class="tu-oro" data-tu="${sig ? 'sig' : 'menu'}">${sig ? A.siguiente(A.lecciones[sig.id].nombre) : A.todas}</button>` +
    `<div class="tu-dos"><button data-tu="otra">${A.repetir}</button>${sig ? `<button data-tu="menu">${A.menu}</button>` : ''}</div>`;
  q('.tu-cierre').hidden = false;
}

/* ---------- los toques ---------- */
const dentro = (r, x, y, m = 0) => r && x >= r.x - m && x <= r.x + r.w + m && y >= r.y - m && y <= r.y + r.h + m;
let escenaDesde = 0;        // desde cuándo está abierta: «Continuar» no se ofrece hasta que caen los dados
let tocado = false;         // el toque de un paso que solo se mira
let vioEscena = false;      // ¿salió ya una escena de disparo en este paso?
let pulsado = -1, ultimo = 0;      // ultimo: cuándo se aceptó un toque; el segundo de un doble toque no cuenta
function filtrar(ev) {
  if (!L || !ev.isTrusted || montando() || (L.libre && !cerrada)) return;          // los toques que hace el propio juego (un botón pulsa a otro) pasan
  if (ev.target.closest && ev.target.closest('.tu-toca')) return;
  // frenar touchstart hace que el navegador no mande el clic: en el mapa se actúa al levantar el dedo (pointerup)
  const corta = () => { ev.stopImmediatePropagation(); if (ev.cancelable) ev.preventDefault(); };
  if (ev.type === 'keydown') { if (!['Enter', ' ', 'Tab'].includes(ev.key)) corta(); else if (ev.key !== 'Tab') { const e = foco(); if (!e || document.activeElement !== e) corta(); } return; }
  if (cerrada || cumplido) return corta();
  if (L.pasos[n].mira) { corta(); if (ev.type === 'pointerup' && performance.now() - desde > 300) { tocado = true; latido(); } return; }
  const f = L.pasos[n].foco, x = ev.clientX, y = ev.clientY;
  if (ev.type === 'pointerdown') pulsado = n;
  if (ev.type === 'pointerup' && (pulsado !== n || performance.now() - ultimo < 450)) return corta();      // el dedo bajó en el paso anterior
  // un botón se pulsa desde aquí al levantar el dedo: si el juego lo redibuja a mitad del toque (llega un retrato), el toque no se pierde
  if (f.sel) {
    const e = foco();
    if (e && !e.disabled) {
      if (ev.type === 'click' && ev.detail === 0 && e.contains(ev.target)) return;      // con el teclado
      if (ev.type === 'pointerup' && dentro(lugar(f), x, y, 4)) { corta(); ultimo = performance.now(); if (e.closest('#ficha')) e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); e.click(); latido(); return; }      // se mira ya si se cumplió: un doble toque no deshace lo hecho
    }
  }
  if (f.zona || (L.pasos[n].tambien || {}).zona) {      // cualquier sitio del mapa al que llegue caminando
    const m = svg.contains(ev.target) || ev.target.closest('.stage');
    if (m) { corta(); if (ev.type === 'pointerup') tocarZona(ev); return; }
  } else if (!f.sel) {
    const r = lugar(f);
    if (dentro(r, x, y, 16)) {
      corta();
      if (ev.type === 'pointerup') { ultimo = performance.now(); if (f.op) clickOp(f.op); else { if (!tocarColocacion(...f.punto)) tocarDestino(f.punto[0], f.punto[1], 0); renderAll(); } latido(); }
      return;
    }
  }
  corta();
  if (ev.type === 'pointerup') fallo();
}
function tocarZona(ev) {
  const antes = state.drag, [x, y] = svgPoint(ev);
  state.drag = null;
  tocarDestino(x, y, 0);
  const d = state.drag;
  if (!d || !d.valid || !d.path || d.partial || d.clamped || d.total > d.primAllow + 1e-9) { state.drag = antes; fallo(); }
  renderAll();
}
const foco = () => { const f = L && L.pasos[n].foco; return f && f.sel && !tirando(f) ? document.querySelector(f.sel) : null; };
function fallo() {      // tocó otra cosa: la flecha y el aro dan un salto (y en una zona sale el dedo)
  for (const s of ['.tu-aro', '.tu-flecha']) { const a = q(s); a.classList.remove('salta'); void a.offsetWidth; a.classList.add('salta'); }
  vibrar(20); desde = performance.now() - QUIETO;
}
const EVENTOS = ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel', 'keydown'];
const alCambiarTamano = () => { if (L) setTimeout(() => { if (L && (!L.libre || cerrada)) { encuadrar(); pintado = ''; } }, 60); };

/* ---------- empezar y salir ---------- */
export function empezarLeccion(id) {
  const l = leccion(id);
  if (!l || online()) return false;
  montarMesa(l.mapa, hecho => preparar(l, hecho), { luego: () => presentar(l) });
  return true;
}
// Con el mundo listo, y de una vez: la partida que hubiera se guarda y la mesa pasa a ser la de la lección
function preparar(l, hecho) {
  clearInterval(reloj);
  control.leccion = a => { if (a === 'fin') finDeBatalla(); else if (a === 'otra') empezarLeccion(L.id); else salir(); };
  document.getElementById('ficha')?.close();
  if (!state.leccion) {
    habia = hayPartidaIniciada();
    if (habia) guardarAhora();
    for (const e of EVENTOS) window.addEventListener(e, filtrar, { capture: true, passive: false });
    window.addEventListener('resize', alCambiarTamano);
  }
  L = l; n = 0; cumplido = 0; cerrada = false; desde = performance.now(); pintado = '';
  state.leccionLibre = !!l.libre; document.body.classList.toggle('ve-marcador', l.muestra === 'marcador'); document.body.classList.toggle('ve-menu', l.muestra === 'menu');
  state.leccion = l.id; state.leccionExpuesta = !!l.expuesto;
  document.body.classList.add('en-leccion');
  document.getElementById('pelea')?.remove(); document.body.classList.remove('en-pelea');
  pausarRetratos2D(false); cerrarHoja(); cerrarMenu(); cerrar({ conMesa: false });
  if (raiz) raiz.remove();
  const jefe = KINDS[l.guia === undefined ? 'am.sargentoAsalto' : l.guia], A = T.tutorial, e = emblemaDe((l.comandos || COMANDOS)[0]);
  raiz = document.createElement('div'); raiz.id = 'tutorial'; raiz.className = 'tuto';
  raiz.innerHTML = `<svg class="tu-velo" aria-hidden="true"><g class="tu-zonas"></g><g class="tu-luces"></g></svg><style class="tu-apaga"></style><div class="tu-etqs" aria-hidden="true"></div>` +
    `<div class="tu-aro" hidden></div><i class="tu-flecha" hidden aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 1.5h6V11h5l-8 11.5L4 11h5z"/></svg></i><div class="tu-dedo" hidden aria-hidden="true"><svg viewBox="0 0 40 52"><path d="M14 24V7a4.5 4.5 0 0 1 9 0v13l9.500 2.400A6 6 0 0 1 37 28.500L34.500 42a7 7 0 0 1-7 6H18a8 8 0 0 1-6.500-3.300L4 34a4.200 4.200 0 0 1 6.500-5.300z"/></svg></div>` +
    `<section class="tu-caja" role="status" aria-live="polite"><span class="tu-cara${e ? ` emb-${e}` : ''}">${jefe && jefe.imagen ? `<img src="${jefe.imagen}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>` +
    `<div class="tu-cuerpo"><p class="tu-txt"></p><div class="tu-abajo"><span class="tu-puntos" aria-hidden="true"></span><small class="tu-sigue" hidden>${A.sigue}</small>${l.dados ? `<small class="tu-preparados">${A.dadosPreparados}</small>` : ''}</div></div>` +
    `<span class="tu-botones tu-toca"><button data-tu="salir" aria-label="${A.salir}">✕</button><button data-tu="otra" aria-label="${A.repetir}">↺</button></span></section>` +
    `<section class="tu-cierre tu-toca" role="dialog" aria-label="${A.superada}" hidden></section>`;
  document.body.appendChild(raiz);
  raiz.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tu]');
    if (!b) return;
    const a = b.dataset.tu, sig = siguienteLeccion(L.id);
    if (a === 'empieza') empezarBatalla(); else if (a === 'jugar') salir(true); else if (a === 'otra') empezarLeccion(L.id); else if (a === 'sig' && sig) empezarLeccion(sig.id); else salir();
  });
  montar(hecho);
}
// Con la mesa ya dibujada: encuadrar y dar el primer paso
function presentar(l) {
  if (l.sel) clickOp(l.sel);
  encuadrar();
  desde = performance.now();
  if (l.libre) return presentarBatalla();
  entrar(); reloj = setInterval(latido, 90); latido();
}
function salir(aPortada = false) {
  clearInterval(reloj);
  for (const e of EVENTOS) window.removeEventListener(e, filtrar, { capture: true });
  window.removeEventListener('resize', alCambiarTamano);
  L = null; raiz.remove(); raiz = null; dadosPreparados.length = 0;
  document.getElementById('pelea')?.remove(); document.body.classList.remove('en-pelea', 'en-leccion');
  cancelarToque();
  document.querySelector('dialog#tirada[open]')?.close();
  state.leccion = null; state.leccionExpuesta = state.leccionLibre = false; document.body.classList.remove('ve-marcador', 've-menu'); cerrarHoja(); cerrarMenu(); document.getElementById('ficha')?.close(); state.sel = state.target = state.drag = null; state.mode = null; control.ia = null;
  abrirAprender(habia && restaurarPartida(), aPortada === true);
}

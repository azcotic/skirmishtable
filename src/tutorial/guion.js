/**
 * Lleva una lección (src/tutorial/lecciones.js): monta la escena, pone el velo con el hueco iluminado y el mensaje, deja tocar solo lo del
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
import { renderAll } from '../ui/board.js';
import { renderMinis } from '../ui/minis.js';
import { control } from '../ui/control.js';
import { doShoot, pasarTurno, refreshSight, tray } from '../ui/panels.js';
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
import { abrirAprender, abrirArdidesLeccion, cerrar, hayPartidaIniciada } from '../ui/inicio.js';
import { guardarAhora, restaurarPartida } from '../ui/guardado.js';
import { opsState } from '../ui/ops.js';
import { online } from '../net/sync.js';
import { pausarRetratos2D, setPick, setTeam, teamOf } from '../view3d/units.js';
import { COMANDOS, leccion } from './lecciones.js';

const QUIETO = 4500, MARGEN = 7;       // ms sin tocar hasta que sale el dedo; aire alrededor de lo iluminado
let L = null, n = 0, desde = 0, cumplido = 0, reloj = 0, raiz = null, habia = false, cerrada = false, pintado = '';
const q = s => raiz.querySelector(s);

/* ---------- la escena ---------- */
function montar() {
  zona = null;
  const clave = t => t.tipo, COM = L.comandos || COMANDOS;
  control.ia = null;
  Object.assign(tray, { tacticas: [null, null], flex: [null, null], equipoFaccion: [[], []], equipoUniversal: [[], []] });
  COM.forEach((id, s) => setTeam(s, id));
  rosterInit([0, 1].flatMap(s => {
    const suyos = L.agentes.filter(a => (a.id[0] === 'A' ? 0 : 1) === s);
    return plantillaDefs(s, COM[s], suyos.map(clave)).map((d, i) => [suyos[i].id, ...d.slice(1)]);
  }));
  loadMap(L.mapa, { desplegar: false });
  for (const a of L.agentes) {
    const o = OPS.find(k => k.id === a.id), { id, tipo, bajo, ...datos } = a;
    delete o.deployed;
    Object.assign(o, { z: 0, alive: true, ready: true, order: 'engage', used: [], ap: o.apl }, structuredClone(datos));
    if (bajo) { o.order = 'conceal'; bajar(o); }
  }
  for (const s of [0, 1]) for (const [id, i] of Object.entries(modelosPara(OPS.filter(o => o.team === s), teamOf(s)))) setPick(s, id, i);
  // sin PM no se ofrece ningún ardid ni Repetición de mando: solo salen en las lecciones que los enseñan
  Object.assign(tray, { tp: 1, ini: 0, cp: [...(L.pm || [0, 0])], vp: [0, 0], ardides: [[], []], ardidesT: [[], []], doctrina: [null, null], guerra: [[], []], guerraPI: [null, null], silencio: null });
  const eq = L.equipo || {};
  tray.equipoUniversal[0] = eq.universal || []; tray.equipoFaccion[0] = eq.faccion || [];
  repartirGranadas(OPS, tray.equipoUniversal, [eq.granadas, null], tray.equipoFaccion);
  tray.depositoTP = [null, null]; tray.kachivache = [{}, {}];
  prepararMX();
  for (const k of ['cambiafases', 'nodosMovidos', 'manipulador', 'manipuladorUsado', 'reanimarTP', 'escabullirseTP', 'nodosDespiertos']) delete tray[k];
  tray.tunelTP = [L.tunelHecho ? 1 : null, null];
  tray.marcadores = (L.tunel || []).map(([x, y], k) => nuevoMarcador('tunel', x, y, { equipo: 0, datos: { n: k } }, []));
  (L.objetos || []).forEach(([tipo, x, y, rot = 0]) => tray.marcadores.push(nuevoMarcador(tipo, x, y, { equipo: 0, rot }, tray.marcadores)));
  opsState.mision = null;      // la misión de la partida guardada no pinta nada aquí
  control.ia = 1;      // el rival decide solo cuando combate
  dadosPreparados.length = 0; dadosPreparados.push(...(L.dados || []));
  state.mode = null; state.target = null; state.drag = null; state.lastShot = null;
  state.sel = null;
  pasarTurno(1);       // el último en activar fue el rival: te toca
  vista3D.aMapa2D();
  renderMinis(); renderAll();
  if (L.sel) clickOp(L.sel);
  encuadrar();
}
function encuadrar() {
  const c = aVistaMesa(L.vista.x, L.vista.y), alto = innerHeight > innerWidth;
  vista.s = alto ? L.vista.s : Math.max(1, L.vista.s * .8); vista.cx = c.x; vista.cy = c.y;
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

/* ---------- el velo, el aro, el dedo y el mensaje ---------- */
const hueco = r => {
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
  const p = L.pasos[n], zs = pintarZonas(p), f = cumplido ? null : lugar(p.foco), luces = (p.luz || []).map(lugar).filter(Boolean), W = innerWidth, H = innerHeight;
  const firma = JSON.stringify([n, f, luces, W, H, !!cumplido, zs.length, zs && matriz()]);
  if (firma !== pintado) {
    pintado = firma;
    // cada luz recorta su propio agujero: van en una máscara, para que dos que se pisan no se tapen entre sí
    q('.tu-mascara').innerHTML = `<rect width="${W}" height="${H}" fill="#fff"/>` + [f, ...luces].filter(Boolean).map(r => `<path d="${hueco(r)}" fill="#000"/>`).join('');
    // las zonas también se recortan del velo, y van pintadas encima
    q('.tu-mascara').innerHTML += zs.replace(/class="z-\w+"/g, 'fill="#000"'); q('.tu-zonas').innerHTML = zs;
    q('.tu-etqs').innerHTML = cumplido ? '' : (p.etiquetas || []).map(([[x, y], k]) => { const r = enPantalla(x, y, .1); return r ? `<b class="e-${k}" style="left:${r.x + r.w / 2}px;top:${r.y + r.h / 2}px">${T.tutorial.etiquetas[k]}</b>` : ''; }).join('');
    q('.tu-velo').setAttribute('viewBox', `0 0 ${W} ${H}`);
    const aro = q('.tu-aro');
    aro.hidden = !f;
    if (f) {
      const m = f.redondo ? 5 : MARGEN, x0 = Math.max(1, f.x - m), y0 = Math.max(1, f.y - m);      // sin salirse de la pantalla
      Object.assign(aro.style, { left: x0 + 'px', top: y0 + 'px', width: Math.min(W - 1, f.x + f.w + m) - x0 + 'px', height: Math.min(H - 1, f.y + f.h + m) - y0 + 'px' });
      aro.classList.toggle('redondo', !!f.redondo);
      Object.assign(q('.tu-dedo').style, { left: f.x + f.w / 2 + 'px', top: f.y + f.h / 2 + 'px' });
      colocarMensaje(f, luces);
    } else if (p.foco.zona && !cumplido && state.sel) {      // el dedo enseña un sitio cualquiera de la zona
      const e = enPantalla(state.sel.x - 1, state.sel.y - 3.4, .5);
      raiz.dataset.toca = `${Math.round(e.x + e.w / 2)},${Math.round(e.y + e.h / 2)}`;
      Object.assign(q('.tu-dedo').style, { left: e.x + e.w / 2 + 'px', top: e.y + e.h / 2 + 'px' });
      colocarMensaje(e, luces);
    }
  }
  q('.tu-dedo').hidden = !(f || (p.foco.zona && !cumplido)) || performance.now() - desde < QUIETO;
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
  const pisa = y => [f, ...luces].filter(r => x === null || (r.x < x + w && r.x + r.w > x)).reduce((s, r, i) => s + Math.max(0, Math.min(y + h, r.y + r.h) - Math.max(y, r.y)) * (i ? 1 : 20), 0);
  const sitios = [8, piso - h - 10, H * .5 - h / 2].filter(y => y >= 0);
  c.style.top = sitios.reduce((a, b) => pisa(b) < pisa(a) - 4 ? b : a) + 'px';
}
function mensaje() {
  const t = T.tutorial.lecciones[L.id];
  q('.tu-txt').innerHTML = t.pasos[n];
  q('.tu-puntos').innerHTML = L.pasos.map((_, i) => `<i class="${i < n ? 'hecho' : i === n ? 'ahora' : ''}"></i>`).join('');
  const c = q('.tu-caja'); c.classList.remove('entra'); void c.offsetWidth; c.classList.add('entra');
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
    try { ya = p.hecho(contexto()); } catch (e) { /* la escena se está redibujando */ }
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
  vioEscena = false;
  if (p.turno) otroTurno();
  if (p.mueve) { const [id, x, y] = p.mueve; state.target = null; moverA(OPS.find(o => o.id === id), x, y, 'reposition', 0); if (state.sel && state.sel.id === id) state.sel = null; renderAll(); }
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
function terminar() {
  cerrada = true; marcarHecha(L.id); sonar('victoria'); vibrar([30, 40, 60]);
  const A = T.tutorial, sig = siguienteLeccion(), t = A.lecciones[L.id];
  raiz.classList.add('fin');
  q('.tu-mascara').innerHTML = `<rect width="${innerWidth}" height="${innerHeight}" fill="#fff"/>`;
  q('.tu-aro').hidden = q('.tu-dedo').hidden = true;
  q('.tu-cierre').innerHTML = `<span class="tu-alas" aria-hidden="true"></span><i class="tu-sello" aria-hidden="true"></i><h2>${A.superada}</h2><b>${t.nombre}</b><p>${t.cierre}</p>` +
    `<button class="tu-oro" data-tu="${sig ? 'sig' : 'menu'}">${sig ? A.siguiente(A.lecciones[sig.id].nombre) : A.todas}</button>` +
    `<div class="tu-dos"><button data-tu="otra">${A.repetir}</button>${sig ? `<button data-tu="menu">${A.menu}</button>` : ''}</div>`;
  q('.tu-cierre').hidden = false;
}

/* ---------- los toques ---------- */
const dentro = (r, x, y, m = 0) => r && x >= r.x - m && x <= r.x + r.w + m && y >= r.y - m && y <= r.y + r.h + m;
let escenaDesde = 0;        // desde cuándo está abierta: «Continuar» no se ofrece hasta que caen los dados
let vioEscena = false;      // ¿salió ya una escena de disparo en este paso?
let pulsado = -1, ultimo = 0;      // ultimo: cuándo se aceptó un toque; el segundo de un doble toque no cuenta
function filtrar(ev) {
  if (!L || !ev.isTrusted) return;          // los toques que hace el propio juego (un botón pulsa a otro) pasan
  if (ev.target.closest && ev.target.closest('.tu-toca')) return;
  // frenar touchstart hace que el navegador no mande el clic: en el mapa se actúa al levantar el dedo (pointerup)
  const corta = () => { ev.stopImmediatePropagation(); if (ev.cancelable) ev.preventDefault(); };
  if (ev.type === 'keydown') { if (!['Enter', ' ', 'Tab'].includes(ev.key)) corta(); else if (ev.key !== 'Tab') { const e = foco(); if (!e || document.activeElement !== e) corta(); } return; }
  if (cerrada || cumplido) return corta();
  const f = L.pasos[n].foco, x = ev.clientX, y = ev.clientY;
  if (ev.type === 'pointerdown') pulsado = n;
  if (ev.type === 'pointerup' && (pulsado !== n || performance.now() - ultimo < 450)) return corta();      // el dedo bajó en el paso anterior
  // un botón se pulsa desde aquí al levantar el dedo: si el juego lo redibuja a mitad del toque (llega un retrato), el toque no se pierde
  if (f.sel) {
    const e = foco();
    if (e && !e.disabled) {
      if (ev.type === 'click' && ev.detail === 0 && e.contains(ev.target)) return;      // con el teclado
      if (ev.type === 'pointerup' && dentro(lugar(f), x, y, 4)) { corta(); ultimo = performance.now(); e.click(); latido(); return; }      // se mira ya si se cumplió: un doble toque no deshace lo hecho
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
function fallo() {      // tocó otra cosa: el aro da un salto y sale el dedo
  const a = q('.tu-aro'); a.classList.remove('salta'); void a.offsetWidth; a.classList.add('salta');
  vibrar(20); desde = performance.now() - QUIETO;
}
const EVENTOS = ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel', 'keydown'];
const alCambiarTamano = () => { if (L) setTimeout(() => { if (L) { encuadrar(); pintado = ''; } }, 60); };

/* ---------- empezar y salir ---------- */
export function empezarLeccion(id) {
  const l = leccion(id);
  if (!l || online()) return false;
  if (!state.leccion) {
    habia = hayPartidaIniciada();
    if (habia) guardarAhora();
    for (const e of EVENTOS) window.addEventListener(e, filtrar, { capture: true, passive: false });
    window.addEventListener('resize', alCambiarTamano);
  }
  L = l; n = 0; cumplido = 0; cerrada = false; desde = performance.now(); pintado = '';
  state.leccion = l.id; state.leccionExpuesta = !!l.expuesto;
  document.body.classList.add('en-leccion');
  document.getElementById('pelea')?.remove(); document.body.classList.remove('en-pelea');
  pausarRetratos2D(false); cerrarHoja(); cerrarMenu(); cerrar();
  if (raiz) raiz.remove();
  const jefe = KINDS[l.guia === undefined ? 'am.sargentoAsalto' : l.guia], A = T.tutorial, e = emblemaDe((l.comandos || COMANDOS)[0]);
  raiz = document.createElement('div'); raiz.id = 'tutorial'; raiz.className = 'tuto';
  raiz.innerHTML = `<svg class="tu-velo" aria-hidden="true"><defs><mask id="tumascara" maskUnits="userSpaceOnUse"><g class="tu-mascara"></g></mask></defs><rect width="100%" height="100%" mask="url(#tumascara)"/><g class="tu-zonas"></g></svg><div class="tu-etqs" aria-hidden="true"></div>` +
    `<div class="tu-aro" hidden></div><div class="tu-dedo" hidden aria-hidden="true"><svg viewBox="0 0 40 52"><path d="M14 24V7a4.5 4.5 0 0 1 9 0v13l9.500 2.400A6 6 0 0 1 37 28.500L34.500 42a7 7 0 0 1-7 6H18a8 8 0 0 1-6.500-3.300L4 34a4.200 4.200 0 0 1 6.500-5.300z"/></svg></div>` +
    `<section class="tu-caja" role="status" aria-live="polite"><span class="tu-cara${e ? ` emb-${e}` : ''}">${jefe && jefe.imagen ? `<img src="${jefe.imagen}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>` +
    `<div class="tu-cuerpo"><p class="tu-txt"></p><div class="tu-abajo"><span class="tu-puntos" aria-hidden="true"></span>${l.dados ? `<small>${A.dadosPreparados}</small>` : ''}</div></div>` +
    `<span class="tu-botones tu-toca"><button data-tu="salir" aria-label="${A.salir}">✕</button><button data-tu="otra" aria-label="${A.repetir}">↺</button></span></section>` +
    `<section class="tu-cierre tu-toca" role="dialog" aria-label="${A.superada}" hidden></section>`;
  document.body.appendChild(raiz);
  raiz.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tu]');
    if (!b) return;
    const a = b.dataset.tu, sig = siguienteLeccion();
    if (a === 'otra') empezarLeccion(L.id); else if (a === 'sig' && sig) empezarLeccion(sig.id); else salir();
  });
  montar(); entrar();
  clearInterval(reloj); reloj = setInterval(latido, 90); latido();
  return true;
}
function salir() {
  clearInterval(reloj);
  for (const e of EVENTOS) window.removeEventListener(e, filtrar, { capture: true });
  window.removeEventListener('resize', alCambiarTamano);
  L = null; raiz.remove(); raiz = null; dadosPreparados.length = 0;
  document.getElementById('pelea')?.remove(); document.body.classList.remove('en-pelea', 'en-leccion');
  cancelarToque();
  document.querySelector('dialog#tirada[open]')?.close();
  state.leccion = null; state.leccionExpuesta = false; state.sel = state.target = state.drag = null; state.mode = null; control.ia = null;
  abrirAprender(habia && restaurarPartida());
}

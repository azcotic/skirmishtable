/**
 * La campaña del Red Terror en la mesa: monta la misión, juega el turno de los ANJ carta a carta (src/pve/anj.js pone las reglas),
 * las dos acciones propias (Escanear y Escapar), la misión a la vista y el final. Los diálogos están en dialogo.js y los textos en
 * T.campana (src/i18n/es.js). Se conecta desde main.js con wirePVE().
 */
import { T } from '../i18n/es.js';
import { WPN } from '../config.js';
import { BH, KINDS, MAP, OPS } from '../engine/world.js';
import { px } from '../engine/geometry.js';
import { judgeShot } from '../engine/shots.js';
import { d6 } from '../engine/dice.js';
import { enDespliegue } from '../engine/deploy.js';
import { blancoValidoCon, enZonaDeControl, puedeReaccionar } from '../game/acciones.js';
import { modelosPara } from '../data/teams/index.js';
import { planesDe } from '../ai/facil.js';
import { state } from '../state.js';
import { doFight, doShoot, endActivation, pasarTurno, snapshot, tray } from '../ui/panels.js';
import { antesDePintar, capasMapa, renderAll } from '../ui/board.js';
import { accionesHooks } from '../ui/acciones.js';
import { asentado } from '../ui/animar.js';
import { esperar } from '../ui/ritmo.js';
import { moverA } from '../ui/input.js';
import { control } from '../ui/control.js';
import { marcadorPropio } from '../ui/hud.js';
import { puedeActuar, turnoPropio } from '../ui/turno.js';
import { aviso, hint, logLine } from '../ui/dom.js';
import { sonar } from '../ui/sonido.js';
import { vibrar } from '../ui/tacto.js';
import { seguir } from '../ui/vista2d.js';
import { decisionAbierta } from '../ui/tirada.js';
import { setPick, syncBases, teamOf } from '../view3d/units.js';
import * as A from './anj.js';
import { decir, enseñarCarta, mostrarFinal, voz } from './dialogo.js';
import { apuntarMision } from './campana.js';

const C = () => T.campana;
const P = () => tray.pve || null;
const azar = lista => lista[Math.floor(Math.random() * lista.length)];

/* ---------- empezar ---------- */
export function prepararPVE(mision) {
  tray.pve = { mision, tp: 1, mazo: A.barajar(), fuera: [], total: OPS.filter(o => o.team === 0).length, escaneos: [], salvos: [], madriguera: null, vistos: {}, fin: null };
  const t = A.terror();
  Object.assign(t, { alive: true, ready: true, ap: t.apl, used: [], order: 'conceal', base: 100, regenera: 0 });
  delete t.deployed;
  A.ponerComportamiento(t, false); A.enterrar(t);
}
export const abrirMision = comando => decir([...(C().llegan[comando] || C().llegan.otros), ...C().intro]);

/* ---------- los turnos ---------- */
// Los ANJ roban una carta cada vez que les toca, tengan o no a alguien apostado. El punto de inflexión acaba cuando no queda nadie apostado
turnoPropio.f = (ini, ultimo) => {
  const pve = P();
  if (!pve || state.leccion) return undefined;
  if (pve.fin) return null;
  const listos = s => OPS.some(o => o.alive && o.ready && o.team === s && o.deployed !== false);
  if (!listos(0) && !listos(1)) return null;
  const quiere = ultimo === null ? (ini === 1 ? 1 : 0) : 1 - ultimo;
  if (quiere === 1) return 1;
  return listos(0) || OPS.some(o => o.team === 0 && puedeReaccionar(o)) ? 0 : 1;
};

const nombre = op => `${op.id} ${(KINDS[op.kind] || {}).nombre || op.name}`;
// El turno de los ANJ: una carta. h: lo que presta ia.js { mostrar, atacarCon, sigo }
export async function jugarPVE(h) {
  const pve = P();
  if (!pve || pve.fin) return;
  await asentado();
  if (!h.sigo()) return;
  snapshot();
  const c = A.sacar(pve);
  const vivos = OPS.filter(o => A.esTermagante(o) && o.alive), hace = c.hace === 'termagante' && !vivos.length ? 'llega' : c.hace;
  const nada = hace === 'termagante' && !vivos.some(o => o.ready);
  logLine(C().log.carta(c.n, nada ? C().carta.nada : C().carta[hace]));
  await enseñarCarta(c.n, nada ? C().carta.nada : C().carta[hace], hace === 'terror');
  if (!h.sigo()) return;
  let activado = null;
  if (hace === 'llega') await llega(pve);
  else if (hace === 'terror') activado = await activarTerror(pve, h, c);
  else if (!nada) activado = await activarTermagante(vivos.filter(o => o.ready), h);
  if (P() !== pve || pve.fin) return;
  await asentado();
  if (activado && activado.alive && activado.ready) return endActivation(activado);
  if (activado) Object.assign(activado, { ready: false, used: [], ap: activado.apl });
  pasarTurno(1); renderAll();
  control.alTerminarActivacion();
}
async function llega(pve) {
  const r = A.llegaTermagante();
  if (!r) return;
  syncBases();
  const i = modelosPara(OPS.filter(o => o.team === 1 && !A.esTerror(o)), teamOf(1))[r.op.id];
  if (i !== undefined) setPick(1, r.op.id, i);
  renderAll(); seguir(r.op); sonar('chillido', { vol: 0.5 });
  logLine(C().log.llega(nombre(r.op), r.zona), true);
  if (primera(pve, 'termagante')) await decir(C().escena.termagante); else voz(azar(C().radio.llega));
  await esperar(600);
}
// ¿es la primera vez que pasa esto en la misión?
function primera(pve, que) { if (pve.vistos[que]) return false; pve.vistos[que] = 1; return true; }

/* ---------- Termagantes: disparar si puede, y si no buscar un sitio a cubierto desde el que pueda ---------- */
const MUEVEN = ['reposition', 'dash', 'fallBack', 'charge'];
async function activarTermagante(listos, h) {
  const deUno = op => {
    const planes = planesDe(op, Math.random, {}).filter(p => ['disparar', 'moverYDisparar', 'cubrirse'].includes(p.tipo));
    const c = A.cercano(op), fin = p => p.pasos.filter(s => s.x !== undefined).pop();
    for (const p of planes) { const f = fin(p); if (p.tipo === 'cubrirse' && f && c) p.puntos -= 0.25 * Math.hypot(f.x - c.op.x, f.y - c.op.y); if (p.tipo === 'disparar') p.puntos += 100; if (p.tipo === 'moverYDisparar') p.puntos += 50; }
    return planes.sort((a, b) => b.puntos - a.puntos);
  };
  const mejores = listos.map(op => ({ op, trabado: enZonaDeControl(op, OPS).length > 0, planes: deUno(op) }))
    .sort((a, b) => (b.trabado ? 30 : 0) + (b.planes[0] ? b.planes[0].puntos : -99) - (a.trabado ? 30 : 0) - (a.planes[0] ? a.planes[0].puntos : -99));
  const { op, trabado, planes } = mejores[0];
  h.mostrar(op); renderAll();
  hint(C().activa(nombre(op)));
  await esperar(control.pausa);
  if (trabado) {      // Retroceder a cubierto: gasta sus 2 PA
    const c = A.cercano(op);
    const a0 = Math.atan2(op.y - c.op.y, op.x - c.op.x);
    for (const g of [5.5, 4, 2.5]) for (const k of [0, 1, -1, 2, -2, 3, -3]) { const a = a0 + k * Math.PI / 8;
      if (op.ap === op.apl && moverA(op, op.x + Math.cos(a) * g, op.y + Math.sin(a) * g, 'fallBack')) { await asentado(); return op; } }
    return op;
  }
  const plan = planes[0];
  if (!plan) return op;
  op.order = plan.pasos.some(p => p.accion === 'shoot') ? 'engage' : 'conceal';
  for (const p of plan.pasos) {
    if (!op.alive || !op.ready) break;
    if (p.x !== undefined) { if (!moverA(op, p.x, p.y, p.accion, p.capa || 0)) break; await asentado(); await esperar(control.pausa / 3); }
    else if (p.blanco.alive) { op.weapon = p.arma || 'td.perforacarnes'; await atacar(op, p.blanco, doShoot, h); }
  }
  // disparó sin moverse: con lo que le queda se pone a cubierto
  if (op.alive && op.ready && op.ap > 0 && !op.used.some(u => MUEVEN.includes(u))) {
    const p = deUno(op).find(x => x.tipo === 'cubrirse'), m = p && p.pasos[0];
    if (m && moverA(op, m.x, m.y, m.accion, m.capa || 0)) await asentado();
  }
  return op;
}
async function atacar(op, blanco, accion, h) {
  const pve = P(), antes = new Set(A.tuyos().map(o => o.id));
  op.order = 'engage';
  h.mostrar(op, blanco); renderAll();
  await esperar(control.pausa / 2);
  await h.atacarCon(op, blanco, accion);
  await esperar(control.pausa / 3);
  const caidos = OPS.filter(o => o.team === 0 && !o.alive && antes.has(o.id));
  if (caidos.length && !A.resultado(pve)) { if (primera(pve, 'baja')) await decir(C().escena.baja(caidos[0].name)); else voz(azar(C().radio.baja)); }
  return caidos.length > 0;
}

/* ---------- el Red Terror ---------- */
async function activarTerror(pve, h, carta) {
  const op = A.terror();
  Object.assign(op, { ready: true, ap: op.apl, used: [], order: 'conceal' });
  if (carta.vuelve && !op.bajoTierra && !op.acecho) { A.ponerComportamiento(op, true); logLine(C().log.acecha, true); voz(azar(C().radio.acecha)); }
  if (op.bajoTierra && op.acecho) {
    if (op.regenera > 0) { op.regenera--; logLine(C().log.regenera, true); voz(azar(C().radio.regenera)); sonar('susurro'); await esperar(900); return op; }
    A.ponerComportamiento(op, false);
  }
  if (!op.bajoTierra) { h.mostrar(op); renderAll(); hint(C().activa(op.name)); await esperar(control.pausa); }
  let lento = 0;
  for (let k = 0; k < 6 && op.alive && op.ready && op.ap > 0 && !pve.fin; k++) {
    const hizo = u => op.used.includes(u), cerca = op.bajoTierra ? [] : enZonaDeControl(op, OPS), movido = hizo('reposition') || hizo('charge') || hizo('fallBack');
    if (op.acecho) {
      if (!cerca.length && A.puedeHundirse(op)) { await hundirse(op, pve); break; }
      const huida = cerca.length ? op.ap >= 2 && !movido && ['fallBack', op.move, 2] : !movido ? ['reposition', op.move, 1] : !hizo('dash') && !hizo('charge') && ['dash', 3, 1];
      const p = huida && A.sitioHuida(op, huida[1]);
      if (!p || Math.hypot(p.x - op.x, p.y - op.y) < 0.4) break;
      await excavar(op, huida[0], p, huida[2]);
      continue;
    }
    if (op.bajoTierra) {
      const p = A.sitioEmerger(op, pve.madriguera);
      if (!p) break;
      await excavar(op, 'emerger', p, 1); pve.madriguera = null; lento = 2;
      logLine(C().log.emerge, true); sonar('rugido'); vibrar([80, 40, 120]);
      if (primera(pve, 'terror')) await decir(C().escena.terror); else voz(azar(C().radio.emerge));
      continue;
    }
    if (cerca.length && !hizo('fight')) {
      const b = [...cerca].sort((x, y) => x.wounds - y.wounds || (y.ready ? 1 : 0) - (x.ready ? 1 : 0))[0];
      if (await atacar(op, b, doFight, h)) caprichoso(op);
      continue;
    }
    if (!cerca.length && !movido && !hizo('dash')) {
      const p = A.sitioCarga(op, op.move - lento + 2);
      if (p) { op.order = 'engage'; await excavar(op, 'charge', p, 1); continue; }
    }
    if (!cerca.length && !movido) {
      const p = A.sitioAcercarse(op, op.move - lento);
      if (p) { await excavar(op, 'reposition', p, 1); continue; }
    }
    if (!cerca.length && !hizo('shoot')) {
      const w = WPN['td.cola'], b = A.tuyos().map(o => ({ o, s: judgeShot({ x: op.x, y: op.y, z: 0, team: 1, op }, o) })).filter(x => blancoValidoCon(w, x.s)).sort((x, y) => x.o.wounds - y.o.wounds)[0];
      if (b) { op.weapon = 'td.cola'; const cae = await atacar(op, b.o, doShoot, h); if (!op.acecho) op.weapon = 'td.fauces'; if (cae) caprichoso(op); if (hizo('shoot')) continue; }
    }
    if (!cerca.length && !hizo('dash') && !hizo('charge')) {
      const p = A.sitioAcercarse(op, 3);
      if (p) { await excavar(op, 'dash', p, 1); continue; }
    }
    break;
  }
  if (op.weapon === 'td.cola') op.weapon = op.weapons[0];
  return op;
}
// Depredador caprichoso: cuando hace caer a uno de los tuyos, se retira a acechar
function caprichoso(op) {
  if (op.acecho || !op.alive) return;
  A.ponerComportamiento(op, true); logLine(C().log.caprichoso, true);
}
// Se mueve excavando: desaparece y sale en otro sitio, apartando a quien estorbe
async function excavar(op, accion, p, coste) {
  snapshot();
  op.used.push(accion); op.ap -= coste;
  if (!op.bajoTierra) { op.bajoTierra = true; renderAll(); sonar('impacto'); vibrar(40); await esperar(420); }
  A.colocar(op, p);
  const movidos = A.empujar(op);
  renderAll(); seguir(op); sonar('golpe'); vibrar(60);
  if (accion !== 'emerger') logLine(C().log.excava(C().accion[accion]));
  if (movidos.length) logLine(C().log.empuja(movidos.map(nombre).join(', ')), true);
  await asentado(); await esperar(control.pausa / 2);
}
async function hundirse(op, pve) {
  snapshot();
  pve.madriguera = { x: op.x, y: op.y };
  op.used.push('hundirse'); op.ap = 0; op.regenera = (op.regenera || 0) + 1;
  A.enterrar(op);
  renderAll(); sonar('impacto'); vibrar([30, 30, 60]);
  logLine(C().log.hunde, true);
  if (primera(pve, 'hunde')) await decir(C().escena.hunde); else voz(azar(C().radio.hunde));
}
A.avisoAguanta.push(op => {
  const pve = P();
  if (!pve) return null;
  setTimeout(async () => { await asentado(); sonar('rugido'); if (primera(pve, 'aguanta')) decir(C().escena.aguanta); else voz(azar(C().radio.aguanta)); }, 500);
  return ' ' + (op.regenera ? C().log.aguantaMas : C().log.aguanta);
});

/* ---------- Escanear y Escapar ---------- */
const puedeTocar = op => op.alive && op.ready && op.team === 0 && !op.anj && puedeActuar(op);
function botones(op) {
  const pve = P();
  if (!pve || pve.fin || op.team !== 0 || enDespliegue(OPS)) return [];
  const lista = [], porque = porQueNoEscanea(op), max = A.maximoEscaneo(op);
  if (!pve.escaneos.includes(op.id)) lista.push({ id: 'pveescaner', ico: 'mision', corto: C().escanear, pa: 1, activo: !porque, primero: !porque, title: porque || C().escanearTitulo(max), hacer: () => escanear(op) });
  if (A.juntoASalida(op)) lista.push({ id: 'pvesalir', ico: 'mover', corto: C().escapar, activo: true, primero: true, title: C().escaparTitulo, hacer: () => escapar(op) });
  return lista;
}
function porQueNoEscanea(op) {
  const pve = P(), m = C().motivo;
  if (!puedeTocar(op)) return m.turno;
  if (op.ap < 1) return m.sinPA;
  if ((op.used || []).includes('escaner')) return m.yaHecha;
  if (enZonaDeControl(op, OPS).length) return m.trabado;
  const x = A.motivoEscaneo(op, pve);
  return x ? m[x] : null;
}
async function escanear(op) {
  const no = porQueNoEscanea(op), pve = P();
  if (no) { hint(no); aviso(no, false, { siempre: true, clave: 'pve' }); return; }
  snapshot();
  const max = A.maximoEscaneo(op), v = d6(), ok = v <= max;
  op.ap -= 1; op.used.push('escaner');
  if (ok) pve.escaneos.push(op.id);
  sonar('dados');
  logLine(C().log.escaneo(op.name, v, max, ok), ok);
  renderAll();
  await enseñarCarta(v, ok ? C().escaneoOk : C().escaneoNo(max), !ok, C().escaner);
  if (ok) { sonar('ardid'); if (primera(pve, 'escaneo')) await decir(C().escena.escaneo); else voz(azar(C().radio.escaneo)); } else voz(azar(C().radio.falla));
  renderAll();
}
function escapar(op) {
  const pve = P();
  if (!puedeTocar(op) || !A.juntoASalida(op)) { hint(C().motivo.turno); return; }
  snapshot();
  pve.salvos.push(op.id);
  Object.assign(op, { alive: false, escapo: true, finalOfrecido: true, ready: false, used: [], x: op.x });
  logLine(C().log.escapa(op.name, pve.escaneos.includes(op.id)), true);
  state.sel = state.target = null; sonar('paso');
  pasarTurno(0); renderAll();
  if (A.resultado(pve)) return;
  if (pve.escaneos.includes(op.id) ? primera(pve, 'salvoDatos') : primera(pve, 'salvo')) voz(pve.escaneos.includes(op.id) ? C().radio.salvoDatos : C().radio.salvo);
  control.alTerminarActivacion();
}

/* ---------- lo que se revisa antes de pintar ---------- */
let acabando = false;
function vigilar() {
  const pve = P();
  if (!pve || state.leccion) return;
  if (pve.tp !== tray.tp) { pve.tp = tray.tp; pve.mazo = A.barajar(); pve.fuera = []; }      // cada fase de estrategia se baraja todo
  tray.cp[1] = 0; tray.vp = [0, 0];
  const t = A.terror();
  if (t) { t.apl = 2; if (t.ap > 2) t.ap = 2; }      // su LPA no cambia
  if (!pve.fin && !acabando && A.resultado(pve)) { acabando = true; acabar(pve); }
}
async function acabar(pve) {
  try {
    await new Promise(r => setTimeout(r, 400)); await asentado();
    while (decisionAbierta() || document.body.classList.contains('en-pelea') || document.body.classList.contains('en-combate')) await new Promise(r => setTimeout(r, 200));
    const r = A.resultado(pve);
    if (!r || P() !== pve || pve.fin) return;
    pve.fin = r; apuntarMision(pve.mision, r === 'gana');
    renderAll(); sonar(r === 'gana' ? 'victoria' : 'derrota');
    const datos = pve.salvos.some(id => pve.escaneos.includes(id));
    await decir(r === 'gana' ? C().escena.gana : !pve.salvos.length ? C().escena.nadie : !datos ? C().escena.sinDatos : C().escena.pocos);
    mostrarFinal(pve, r, A.hacenFalta(pve), datos);
  } finally { acabando = false; }
}

/* ---------- la misión a la vista: en el marcador de arriba ---------- */
marcadorPropio.f = () => {
  const pve = P(), h = C().hud;
  if (!pve || state.leccion) return null;
  const fuera = pve.salvos.some(id => pve.escaneos.includes(id)), lleva = pve.escaneos.some(id => OPS.some(o => o.id === id && o.alive)), f = A.hacenFalta(pve), n = pve.salvos.length;
  return { titulo: h.titulo, html: `<span class="mp-dato ${fuera ? 'ok' : lleva ? 'va' : ''}"><small>${h.escaneo}</small><b>${fuera ? h.fuera : lleva ? h.mesa : h.no}</b></span><span class="mp-dato ${n >= f ? 'ok' : ''}"><small>${h.salvo}</small><b>${n}/${f}</b></span>` };
};
export function verMision() {
  const pve = P(), M = C().hoja, t = A.terror();
  if (!pve) return;
  document.getElementById('pvehoja')?.remove();
  const d = document.createElement('dialog'); d.id = 'pvehoja'; d.className = 'pve-hoja';
  const linea = (a, b) => `<li><b>${a}</b><span>${b}</span></li>`;
  const estado = !t ? '' : t.bajoTierra ? (t.acecho ? M.estado.regenera(t.regenera || 0) : M.estado.abajo) : t.acecho ? M.estado.acecha : M.estado.caza(t.wounds);
  d.innerHTML = `<header><h2>${C().misiones[pve.mision].nombre}</h2><button type="button" class="pve-x" aria-label="${M.cerrar}">✕</button></header><div class="pve-cuerpo">` +
    `<p>${M.objetivo(A.hacenFalta(pve), pve.total)}</p><h3>${M.terror}</h3><p>${estado}</p><ul>${M.reglas.map(([a, b]) => linea(a, b)).join('')}</ul>` +
    `<h3>${M.mazo}</h3><ul class="pve-mazo">${[['termagante', M.cartas.termagante], ['llega', M.cartas.llega], ['terror', M.cartas.terror]].map(([k, n]) => linea(A.quedanCartas(pve, k), n)).join('')}</ul></div>`;
  d.addEventListener('click', ev => { if (ev.target === d || ev.target.closest('.pve-x')) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); d.showModal();
}

/* ---------- el mapa: la salida y la madriguera ---------- */
function capas() {
  const pve = P();
  if (!pve || !MAP || !MAP.bordeSalida) return [];
  const x = MAP.bordeSalida, out = [{ d: `M${px(x - 0.9)} 0h${px(0.9)}v${px(BH)}h${-px(0.9)}z`, fill: '#3fe07a', opacidad: 0.55, nombre: 'salida' }];
  if (pve.madriguera) { const { x: a, y: b } = pve.madriguera, r = px(1.1); out.push({ d: `M${px(a) - r} ${px(b)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, fill: '#5a1220', opacidad: 0.75, borde: '#ff7a5c', nombre: 'madriguera' }); }
  return out;
}

export function wirePVE() {
  antesDePintar.push(vigilar); capasMapa.push(capas); accionesHooks.extra.push(botones);
  // «Misión» del menú: en la campaña enseña la suya
  document.addEventListener('click', ev => {
    if (!P() || state.leccion || !ev.target.closest || !ev.target.closest('[data-tab="mision"], #misionhud, #hudbug')) return;
    ev.stopPropagation(); ev.preventDefault();
    if (document.getElementById('menubtn')?.getAttribute('aria-expanded') === 'true') document.getElementById('menubtn').click();
    verMision();
  }, true);
}

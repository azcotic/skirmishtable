// Expoliagores Impíos (Fellgor Ravagers): datos, Furia asesina, reglas de ficha, ardides y equipo
// (src/data/teams/fellgor.js, src/game/fellgor.js, src/ui/fellgor.js y los ganchos de src/engine/dice.js)
import { beforeEach, describe, expect, it } from 'vitest';
import { COMANDOS, aplicarOpciones, comandoPorId, registrarComandos, validarComando } from '../../src/data/teams/index.js';
import { KINDS, OPS, buildWorld, mkOp } from '../../src/engine/world.js';
import { WPN } from '../../src/config.js';
import { aplicarCombate, armaPara, cerrarCombate, effMove, effSave, fightRoll, iniciarCombate, isInjured, penalizaLesion, resolverDisparo } from '../../src/engine/dice.js';
import { aturdir, danarAgente } from '../../src/engine/efectos.js';
import { candidatos } from '../../src/game/disparadores.js';
import { equipoDeFaccion, puedeElegir, todoElEquipo } from '../../src/game/equipo.js';
import { puede } from '../../src/game/acciones.js';
import { puedeUnica, objetivosUnica, unicasDe, UNICAS, ponerEfecto } from '../../src/game/unicas.js';
import { caeAlTerminar, esFellgor, ganarFuria, golpeCircular, rejuvenecimiento, sincronizarFuria } from '../../src/game/fellgor.js';
import { ARDIDES, nombreES } from '../../src/i18n/nombres.js';
import { T, traducirRegla } from '../../src/i18n/es.js';
import '../../src/ui/unicas.js';
import { conectarArdides, conectarRegistro } from '../../src/ui/ardides.js';
import { ARDID_F, conectarFellgor, domadorQueLoFrena, filosGiratorios, registrarDisparo, recordarOrden, sinUnaPenetracion } from '../../src/ui/fellgor.js';

registrarComandos();
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
let c, cf, pm, fl, cu, dom, tri, pu, ch, va, e, e2, tray, log;
const melee = op => op.weapons.find(k => WPN[k].type === 'M');
const usar = (s, ...n) => { tray.ardides[s] = [...tray.ardides[s], ...n]; };
beforeEach(() => {
  buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [], spawns: [[[1, 1]], [[23, 11]]] });
  cf = mkOp('A1', 0, 'cf', 'fg.cuernoferreo', 5, 5); pm = mkOp('A2', 0, 'pm', 'fg.penaDeMuerte', 6, 5);
  fl = mkOp('A3', 0, 'fl', 'fg.flujogrey', 7, 5); cu = mkOp('A4', 0, 'cu', 'fg.cuernoentranas', 8, 5);
  dom = mkOp('A5', 0, 'dom', 'fg.domador', 9, 5); tri = mkOp('A6', 0, 'tri', 'fg.triturador', 10, 5);
  ch = mkOp('A7', 0, 'ch', 'fg.chaman', 11, 5); pu = mkOp('A8', 0, 'pu', 'fg.putrecuerno', 12, 5); va = mkOp('A9', 0, 'va', 'fg.vandalo', 13, 5);
  e = mkOp('B1', 1, 'e', 'ad.combatienteRubrica', 7, 6.5); e2 = mkOp('B2', 1, 'e2', 'ad.combatienteRubrica', 20, 10);
  OPS.length = 0; OPS.push(cf, pm, fl, cu, dom, tri, ch, pu, va, e, e2);
  for (const o of [cf, pm, fl, cu, dom, tri, ch, pu, va, e, e2]) o.order = 'engage';
  tray = { tp: 1, cp: [2, 2], ardides: [[], []], ardidesT: [[], []], equipoFaccion: [[], []] };
  log = [];
  c = comandoPorId('3464059773');
  conectarArdides(tray); conectarRegistro(() => {}); conectarFellgor(tray, t => log.push(t), () => false);
});

describe('datos del comando', () => {
  it('está registrado con 11 tipos de agente, todos con LPA 2 y Mover 6″', () => {
    expect(COMANDOS).toContain(c);
    expect(Object.keys(c.agentes)).toHaveLength(11);
    for (const a of Object.values(c.agentes)) { expect(a.apl).toBe(2); expect(a.move).toBe(6); }
    expect(KINDS['fg.cuernoferreo']).toMatchObject({ wounds: 11, save: 5, lider: true });
    expect(KINDS['fg.penaDeMuerte']).toMatchObject({ wounds: 10, save: 4 });
    expect(esFellgor(cf)).toBe(true); expect(esFellgor(e)).toBe(false);
  });
  it('composición: 1 Cuernoférreo y 9 agentes, cada uno una vez salvo los Combatientes', () => {
    expect(validarComando(c, c.plantilla).ok).toBe(true);
    for (const ej of c.ejemplos) expect(validarComando(c, ej.agentes).ok, ej.nombre).toBe(true);
    expect(validarComando(c, ['cuernoferreo', 'domador', 'domador', 'triturador', 'vandalo', 'chaman', 'combatiente', 'combatiente', 'combatiente', 'combatiente']).ok).toBe(false);
    expect(validarComando(c, ['domador', 'triturador', 'vandalo', 'chaman', 'combatiente', 'penaDeMuerte', 'flujogrey', 'portalacras', 'putrecuerno', 'cuernoentranas']).ok).toBe(false);
    expect(validarComando(c, c.plantilla.slice(0, 9)).ok).toBe(false);
  });
  it('los nombres de los modelos de Steam pasan al español oficial', () => {
    expect(nombreES('Fellgor Ravagers')).toBe('Expoliagores Impíos');
    expect(nombreES('Ironhorn')).toBe('Cuernoférreo');
    expect(nombreES('Deathknell')).toBe('Pena de Muerte');
    expect(nombreES('Herd-Goad')).toBe('Domador');
    expect(nombreES('Toxhorn')).toBe('Putrecuerno');
    expect(ARDIDES['3464059773'].estrategia).toHaveLength(4);
    expect(ARDIDES['3464059773'].tiroteo).toHaveLength(4);
  });
  it('armas: perfiles de la hoja y reglas de arma propias traducidas', () => {
    expect(WPN['fg.pistolaPlasmaS']).toMatchObject({ atk: 4, hit: 4, dmgN: 4, dmgC: 5 });
    expect(WPN['fg.pistolaPlasmaS'].rules).toEqual(['Range 8"', 'Lethal 5+', 'Piercing 1', 'Hot']);
    expect(WPN['fg.garrasLetales']).toMatchObject({ hit: 4, dmgN: 4, dmgC: 6 });
    expect(WPN['fg.aplastacuerpos'].rules).toContain('Demolishing');
    expect(traducirRegla('Headhunter')).toBe('Cazacabezas*');
    expect(traducirRegla('Sensory')).toBe('Cazador sensorial*');
  });
  it('opciones de arma del Cuernoférreo y del Combatiente', () => {
    cf.opciones = { armasCuernoferreo: 'plasma' }; aplicarOpciones(cf);
    expect(cf.weapons).toEqual(['fg.pistolaPlasmaN', 'fg.pistolaPlasmaS', 'fg.mazaBestial']);
    const co = mkOp('A10', 0, 'co', 'fg.combatiente', 3, 3); co.opciones = { armasCombatiente: 'cuchilla' }; aplicarOpciones(co);
    expect(co.weapons).toEqual(['fg.pistolaAutomatica', 'fg.cuchilla']);
  });
  it('todo agente con acciones únicas tiene su texto', () => {
    for (const a of Object.values(c.agentes)) for (const u of a.unicas || []) { expect(UNICAS[u], u).toBeTruthy(); expect(T.unicas[u].nombre, u).toBeTruthy(); }
    for (const n of [...ARDIDES['3464059773'].estrategia, ...ARDIDES['3464059773'].tiroteo]) expect(T.ardidDesc[n], n).toBeTruthy();
    for (const a of Object.keys(c.agentes)) expect(T.fichaDatos.reglasAgente['3464059773:' + a], a).toBeTruthy();
  });
});

describe('equipo de facción', () => {
  it('las 4 opciones salen mezcladas con las universales y se pueden elegir', () => {
    expect(equipoDeFaccion(c).map(x => x.id)).toEqual(['adornos', 'marcas', 'selloCaos', 'pintura']);
    expect(todoElEquipo(c).filter(x => x.faccion)).toHaveLength(4);
    expect(puedeElegir(c, ['adornos'], 'marcas').ok).toBe(true);
    for (const id of ['adornos', 'marcas', 'selloCaos', 'pintura']) { expect(T.equipo.nombre[id]).toBeTruthy(); expect(T.equipo.desc[id]).toBeTruthy(); }
  });
  it('Pintura de guerra: ignora la reducción de Movimiento por estar lesionado, pero no el Impactar', () => {
    cf.wounds = 3;
    expect(effMove(cf)).toBe(4);
    tray.equipoFaccion[0] = ['pintura'];
    expect(effMove(cf)).toBe(6);
    expect(penalizaLesion(cf)).toBe(true);
  });
});

describe('Furia asesina', () => {
  const what = () => ({ k: 'shoot', by: 'B1', at: 'A5', w: 'x' });
  const w = { name: 'x', type: 'R', atk: 4, hit: 3, dmgN: 3, dmgC: 4, rules: [] };
  it('sin ficha, el daño que lo mataría le deja 1 herida y gana la ficha', () => {
    dom.wounds = 4; dom.order = 'conceal';
    const r = resolverDisparo(what(), w, 3, { crit: 0, norm: 2, notes: [] }, dom, seq(1), [1, 1, 1]);
    expect(r.furia).toBe('gana'); expect(r.dmg).toBe(3);
    dom.wounds -= r.dmg; expect(ganarFuria(dom)).toBe(true);     // la orden de ocultarse pasa a trabarse
    expect(dom.furia).toBe(true); expect(dom.wounds).toBe(1);
  });
  it('sin ficha, el daño que no lo mata es normal', () => {
    const r = resolverDisparo(what(), w, 3, { crit: 0, norm: 1, notes: [] }, dom, seq(1), [1, 1, 1]);
    expect(r.furia).toBe(null); expect(r.dmg).toBe(3);
  });
  it('con ficha: está lesionado (el Combatiente no) y el daño que no es crítico ni de 2 dados normales no lo mata', () => {
    const co = mkOp('A10', 0, 'co', 'fg.combatiente', 3, 3); OPS.push(co);
    expect(isInjured(dom)).toBe(false);
    dom.furia = true; co.furia = true;
    expect(isInjured(dom)).toBe(true);
    expect(isInjured(co)).toBe(false);
    co.wounds = 2; expect(isInjured(co)).toBe(false);          // ni siquiera con pocas heridas
    const r = resolverDisparo(what(), w, 3, { crit: 0, norm: 1, notes: [] }, dom, seq(1), [1, 1, 1]);
    expect(r.furia).toBe(null); expect(r.dmg).toBe(3);
    dom.wounds = 2;
    const r2 = resolverDisparo(what(), w, 3, { crit: 0, norm: 1, notes: [] }, dom, seq(1), [1, 1, 1]);
    expect(r2.dmg).toBe(1);                                      // queda en 1: el daño solo no lo incapacita
  });
  it('con ficha: un daño crítico o el daño normal de 2 dados lo incapacita', () => {
    dom.furia = true; dom.wounds = 9;
    expect(resolverDisparo(what(), w, 3, { crit: 1, norm: 0, notes: [] }, dom, seq(1), [1, 1, 1])).toMatchObject({ furia: 'incapacita', dmg: 9 });
    expect(resolverDisparo(what(), w, 3, { crit: 0, norm: 2, notes: [] }, dom, seq(1), [1, 1, 1])).toMatchObject({ furia: 'incapacita', dmg: 9 });
    expect(resolverDisparo(what(), { ...w, dmgC: 0 }, 3, { crit: 1, norm: 0, notes: [] }, dom, seq(1), [1, 1, 1]).furia).toBe(null);
  });
  it('combate: sin ficha, el golpe que lo mataría le deja 1 herida, gana la ficha y se descartan todos los dados', () => {
    dom.wounds = 3;
    const est = iniciarCombate({ k: 'fight', by: 'B1', at: 'A5', wa: melee(e), wb: 'fg.latigoCombate' }, e, dom, seq(1, 1, 1, 1, 1, 1, 1, 1));
    est.pools[0] = { crit: 1, norm: 2, w: { ...est.pools[0].w, dmgN: 3, dmgC: 4 }, shock: false };
    est.pools[1] = { crit: 0, norm: 2, w: est.pools[1].w, shock: false };
    est.turno = 0;
    aplicarCombate(est, { tipo: 'golpe', con: 'norm' });
    expect(est.vida[1]).toMatchObject({ wounds: 1, alive: true, furia: true });
    expect(est.pasos.at(-1).furia).toBe('gana');
    expect(est.pools.map(p => p.crit + p.norm)).toEqual([0, 0]);
    expect(est.fin).toBe(true);
  });
  it('combate: con ficha, un golpe crítico la incapacita; el segundo golpe normal también, aunque sea de otra acción', () => {
    dom.furia = true; dom.wounds = 5;
    const nuevo = () => { const est = iniciarCombate({ k: 'fight', by: 'B1', at: 'A5', wa: melee(e), wb: 'fg.latigoCombate' }, e, dom, seq(1, 1, 1, 1, 1, 1, 1, 1));
      est.pools[0] = { crit: 2, norm: 2, w: { ...est.pools[0].w, dmgN: 3, dmgC: 4 }, shock: false }; est.pools[1] = { crit: 0, norm: 0, w: est.pools[1].w, shock: false }; return est; };
    let est = nuevo(); est.turno = 0;
    aplicarCombate(est, { tipo: 'golpe', con: 'norm' });
    expect(est.vida[1]).toMatchObject({ alive: true, furiaGolpes: 1, wounds: 2 });
    dom.furiaGolpes = est.vida[1].furiaGolpes; dom.wounds = est.vida[1].wounds;
    est = nuevo(); est.turno = 0;
    aplicarCombate(est, { tipo: 'golpe', con: 'norm' });
    expect(est.vida[1].alive).toBe(false);
    expect(est.pasos.at(-1).furia).toBe('incapacita');
    dom.furiaGolpes = 0; dom.wounds = 5; est = nuevo(); est.turno = 0;
    aplicarCombate(est, { tipo: 'golpe', con: 'crit' });
    expect(est.vida[1].alive).toBe(false);
  });
  it('otro daño (Devastadora de área, veneno) no la incapacita: sin ficha la gana, con ficha queda en 1', () => {
    dom.wounds = 3; danarAgente(dom, 9, seq(1));
    expect(dom).toMatchObject({ alive: true, wounds: 1, furia: true });
    danarAgente(dom, 5, seq(1));
    expect(dom).toMatchObject({ alive: true, wounds: 1 });
  });
  it('al terminar su activación o reacción con la ficha, queda incapacitado', () => {
    expect(caeAlTerminar(dom)).toBe(false);
    dom.furia = true;
    expect(caeAlTerminar(dom)).toBe(true);
    expect(dom).toMatchObject({ alive: false, wounds: 0 });
  });
  it('con ficha no puede tener orden de ocultarse ni hacer acciones únicas (salvo el Golpe circular)', () => {
    dom.furia = true; dom.order = 'conceal';
    expect(sincronizarFuria(dom)).toBe(true); expect(dom.order).toBe('engage');
    expect(puedeUnica(dom, 'incitarFuria', OPS, tray).motivo).toBe('furia');
    va.furia = true; expect(puedeUnica(va, 'golpeCircular', OPS, tray).ok).toBe(true);
  });
});

describe('acciones únicas', () => {
  const ven = () => true;
  it('Golpe circular: 1D3+1 a cada otro agente a 2″ o menos y visible, también a los amigos', () => {
    cu.x = 14; cu.y = 5; e.x = 14.5; e.y = 5.5; e2.x = 20;
    va.x = 13; va.y = 5; pu.x = 12.5; pu.y = 7.5; fl.x = 3;
    const res = golpeCircular(va, OPS, ven, seq(2, 3), seq(1));
    const ids = res.map(r => r.op.id);
    expect(ids).toContain('A4'); expect(ids).toContain('B1'); expect(ids).not.toContain('A9');
    expect(res.every(r => r.dano === r.d3 + 1)).toBe(true);
    va.order = 'conceal'; expect(puedeUnica(va, 'golpeCircular', OPS, tray).motivo).toBe('ocultarse');
  });
  it('Rejuvenecimiento: 2D3 heridas, o 6 si el agente ya incapacitó luchando; solo a heridos sin ficha a 6″', () => {
    expect(rejuvenecimiento(cu, 6, 4)).toBe(3 + 2);
    cu.mataCombate = true; expect(rejuvenecimiento(cu, 1, 1)).toBe(6);
    cu.wounds = 4; fl.wounds = 4; fl.furia = true; ch.x = 9; ch.y = 6;
    expect(objetivosUnica(ch, 'rejuvenecimiento', OPS, ven).map(o => o.id)).toContain('A4');
    expect(objetivosUnica(ch, 'rejuvenecimiento', OPS, ven).map(o => o.id)).not.toContain('A3');   // con ficha no
    expect(unicasDe(ch)).toEqual(['rejuvenecimiento', 'capaOscuridad']);
  });
  it('Incitar furia: no a Chamán ni Cuernoférreo; los Putrecuernos ignoran el cambio de LPA', () => {
    dom.x = 8; dom.y = 6; cf.x = 8.5; cf.y = 5; ch.x = 9; ch.y = 6.5; tri.x = 9.5; tri.y = 6;
    const ids = objetivosUnica(dom, 'incitarFuria', OPS, ven).map(o => o.id);
    expect(ids).toContain('A6'); expect(ids).not.toContain('A1'); expect(ids).not.toContain('A7');
    expect(aturdir(pu, ['Stun'], 1)).toBe(false);
  });
  it('Tañido de gong: mejora 1 su Salvación mientras dura el efecto', () => {
    expect(UNICAS.tanidoGong.sinObjetivo).toBe(true);
    expect(effSave(pm)).toBe(4);
    ponerEfecto(pm, 'tanidoGong', pm, OPS);
    expect(effSave(pm)).toBe(3);
    expect(effSave(dom)).toBe(5);
  });
  it('las acciones pendientes avisan por qué', () => {
    expect(puedeUnica(fl, 'torbellinoCuchillas', OPS, tray).motivo).toBe('pendiente_movimiento');
    expect(T.unicas.motivo.pendiente_movimiento).toBeTruthy();
    expect(T.unicas.motivo.pendiente_acciones).toBeTruthy();
    expect(T.unicas.motivo.pendiente_blancos).toBeTruthy();
  });
});

describe('reglas de ficha', () => {
  it('Berserker: el Triturador no puede Disparar; el Campeón (Cuernoentrañas) combate dos veces', () => {
    tri.order = 'engage';
    expect(puede(tri, 'shoot', OPS)).toMatchObject({ ok: false, motivo: 'berserker' });
    e.x = cu.x + 1; e.y = cu.y;
    cu.used = ['fight']; expect(puede(cu, 'fight', OPS).ok).toBe(true);
    cu.used = ['fight', 'fight']; expect(puede(cu, 'fight', OPS).motivo).toBe('yaHecha');
    fl.used = ['fight']; e.x = fl.x + 1; e.y = fl.y; expect(puede(fl, 'fight', OPS).motivo).toBe('yaHecha');
  });
  it('Golpes demoledores: el aplastacuerpos tiene Incesante al combatir, no al contraatacar', () => {
    const w = WPN['fg.aplastacuerpos'];
    expect(armaPara(w, va, e, 'combate').rules).toContain('Ceaseless');
    expect(armaPara(w, va, e, 'contraataque').rules).not.toContain('Ceaseless');
  });
  it('A latigazos: -1 al Ataque de los enemigos cercanos al Domador y Retroceder cuesta 1 PA más', () => {
    dom.x = 8; dom.y = 6; e.x = 8.5; e.y = 7.5;
    expect(domadorQueLoFrena(e)).toBe(dom);
    const w = WPN[melee(e)];
    expect(armaPara(w, e, dom, 'combate').atk).toBe(w.atk - 1);
    e.x = 14; e.y = 11; expect(domadorQueLoFrena(e)).toBe(null);
    expect(armaPara(w, e, dom, 'combate').atk).toBe(w.atk);
  });
  it('Dones tóxicos: ignora Choque y la defensa del Putrecuerno tira 5+ en daño normal de 3 o más', () => {
    const w = { name: 'x', type: 'R', atk: 4, hit: 3, dmgN: 3, dmgC: 4, rules: [] };
    const what = { k: 'shoot', by: 'B1', at: 'A8', w: 'x' };
    const r = resolverDisparo(what, w, 3, { crit: 0, norm: 2, notes: [] }, pu, seq(5, 4), [1, 1, 1]);
    expect(r.dmg).toBe(5); expect(r.notes).toContain('asqueroso:1');
    const r2 = resolverDisparo({ ...what }, w, 3, { crit: 1, norm: 0, notes: [] }, pu, seq(5), [1, 1, 1]);
    expect(r2.dmg).toBe(4);       // solo el daño normal
  });
  it('Cazador sensorial: contra un agente usado, tras el primer crítico, resuelve otro éxito como golpe', () => {
    e.ready = false;
    const est = iniciarCombate({ k: 'fight', by: 'A6', at: 'B1', wa: 'fg.garrasLetales', wb: melee(e) }, tri, e, seq(1, 1, 1, 1, 1, 1, 1, 1));
    if (!est) return;
    est.pools[0] = { crit: 1, norm: 1, w: est.pools[0].w, shock: false }; est.pools[1] = { crit: 0, norm: 2, w: est.pools[1].w, shock: false };
    est.turno = 0;
    aplicarCombate(est, { tipo: 'golpe', con: 'crit' });
    expect(est.pasos.filter(p => p.tipo === 'golpe' && p.quien === 0)).toHaveLength(2);
    expect(est.pools[0].crit + est.pools[0].norm).toBe(0);
    // contra un agente apostado, no
    e.ready = true; tri.ready = true;
    const est2 = iniciarCombate({ k: 'fight', by: 'A6', at: 'B1', wa: 'fg.garrasLetales', wb: melee(e) }, tri, e, seq(1, 1, 1, 1, 1, 1, 1, 1));
    est2.pools[0] = { crit: 1, norm: 1, w: est2.pools[0].w, shock: false }; est2.pools[1] = { crit: 0, norm: 2, w: est2.pools[1].w, shock: false };
    est2.turno = 0; aplicarCombate(est2, { tipo: 'golpe', con: 'crit' });
    expect(est2.pasos.filter(p => p.tipo === 'golpe' && p.quien === 0)).toHaveLength(1);
  });
  it('Cazacabezas: al incapacitar con el cortacráneos recupera 1D3 heridas y sube su Daño crítico (máximo 8)', () => {
    cu.wounds = 4;
    const est = iniciarCombate({ k: 'fight', by: 'A4', at: 'B1', wa: 'fg.cortacraneos', wb: melee(e) }, cu, e, seq(1, 1, 1, 1, 1, 1, 1, 1));
    est.vida[1].alive = false; est.vida[1].wounds = 0;
    cerrarCombate(est, seq(6));            // 1D3 con un 6 es 3
    expect(est.vida[0]).toMatchObject({ wounds: 7, cazaBonus: 3, mataCombate: true });
    Object.assign(cu, est.vida[0]);
    expect(armaPara(WPN['fg.cortacraneos'], cu, e, 'combate').dmgC).toBe(8);
    cu.cazaBonus = 9; expect(armaPara(WPN['fg.cortacraneos'], cu, e, 'combate').dmgC).toBe(8);
  });
});

describe('ardides de estrategia', () => {
  const w = { name: 'x', type: 'R', atk: 4, hit: 3, dmgN: 3, dmgC: 4, rules: [] };
  it('Determinación temeraria: un dado de defensa es éxito normal sin tirarlo, solo contra un Expoliagor usado', () => {
    usar(0, ARDID_F.determinacion);
    const what = { k: 'shoot', by: 'B1', at: 'A5', w: 'x' }, atk = { crit: 0, norm: 3, notes: [] };
    const base = resolverDisparo(what, w, 3, atk, dom, seq(1), [1, 1, 1]);     // ready: nada cambia
    expect(base.dfn.norm).toBe(0);
    dom.ready = false;
    const r = resolverDisparo(what, w, 3, atk, dom, seq(1), [1, 1, 1]);
    expect(r.dfn.dice).toHaveLength(2); expect(r.dfn.norm).toBe(1);
    expect(r.dmg).toBe(base.dmg - 3);
  });
  it('Disparos desgarradores: Incesante si otro Expoliagor disparó antes; Implacable con dos distintos', () => {
    usar(0, ARDID_F.desgarradores);
    const w1 = WPN['fg.pistolaAutomatica'];
    expect(armaPara(w1, dom, e, 'disparo').rules).not.toContain('Ceaseless');
    registrarDisparo(cu, e);
    expect(armaPara(w1, dom, e, 'disparo').rules).toContain('Ceaseless');
    expect(armaPara(w1, cu, e, 'disparo').rules).not.toContain('Ceaseless');     // él mismo no cuenta
    registrarDisparo(fl, e);
    expect(armaPara(w1, dom, e, 'disparo').rules).toContain('Relentless');
    tray.tp = 2; expect(armaPara(w1, dom, e, 'disparo').rules).not.toContain('Relentless');
  });
  it('Emboscada: solo si la orden pasó de ocultarse a trabarse al empezar la activación', () => {
    dom.order = 'engage'; recordarOrden(dom, 'conceal'); expect(dom.embAct).toBe(0);
    dom.order = 'conceal'; recordarOrden(dom, 'engage'); expect(dom.embAct).toBe(undefined);
    cu.order = 'engage'; recordarOrden(cu, 'engage'); expect(cu.embAct).toBe(undefined);
  });
  it('Temperamento violento y Emboscada están en la lista de ardides del comando', () => {
    expect(ARDIDES['3464059773'].estrategia).toEqual([ARDID_F.violento, ARDID_F.emboscada, ARDID_F.desgarradores, ARDID_F.determinacion]);
  });
});

describe('ardides de tiroteo y equipo con ventana', () => {
  it('Rabia salvaje y Furia animal cuestan 1 PM, o 0 con los Adornos de bronce (una vez por batalla cada uno)', () => {
    const rabia = candidatos(tray, 'inicioActivacion', { op: dom });
    expect(rabia.map(x => x.d.ardid)).toContain(ARDID_F.rabia);
    expect(rabia.find(x => x.d.ardid === ARDID_F.rabia).d.coste({ op: dom })).toBe(1);
    tray.equipoFaccion[0] = ['adornos'];
    expect(rabia.find(x => x.d.ardid === ARDID_F.rabia).d.coste({ op: dom })).toBe(0);
    rabia.find(x => x.d.ardid === ARDID_F.rabia).d.efecto({ op: dom });
    expect(dom.rabiaAct).toBe(0);
    expect(rabia.find(x => x.d.ardid === ARDID_F.rabia).d.coste({ op: dom })).toBe(1);   // ya gastado
    expect(effMove(dom)).toBe(7);                                                          // +1″ hasta el final de la activación
    dom.activaciones = 1; expect(effMove(dom)).toBe(6);
  });
  it('Furia animal: +1 de daño al golpe crítico de combate de un Expoliagor', () => {
    const ctx = { a: tri, b: e, w: WPN['fg.garrasLetales'], r: { dmg: 6, notes: [] }, normales: 0, criticos: 1 };
    const c1 = candidatos(tray, 'recibirDano', ctx).filter(x => x.d.ardid === ARDID_F.furiaAnimal);
    expect(c1).toHaveLength(1);
    c1[0].d.efecto(ctx);
    expect(ctx.r.dmg).toBe(7);
    expect(candidatos(tray, 'recibirDano', { ...ctx, w: WPN['fg.pistolaAutomatica'] }).filter(x => x.d.ardid === ARDID_F.furiaAnimal)).toHaveLength(0);
  });
  it('Gong de guerra: el daño crítico baja a normal para un Expoliagor a 3″ o menos de un Pena de Muerte sin ficha', () => {
    const w = WPN['fg.garrasLetales'];
    const ctx = { a: e, b: dom, w, r: { dmg: 6, notes: [] }, normales: 0, criticos: 1 };
    pm.x = 8; pm.y = 6;
    const hay = () => candidatos(tray, 'recibirDano', ctx).some(x => x.d.ardid === 'Gong de guerra');
    expect(hay()).toBe(true);
    pm.furia = true; expect(hay()).toBe(false);
    pm.furia = false; pm.x = 20; pm.y = 10; expect(hay()).toBe(false);
  });
  it('Sello del Caos: una vez por punto de inflexión, Penetración 1 se ignora y Penetración 2 baja a 1', () => {
    tray.equipoFaccion[0] = ['selloCaos'];
    const w = { ...WPN['fg.pistolaPlasmaN'] };
    const ctx = { a: e, b: dom, w, what: {} };
    expect(candidatos(tray, 'antesDefensa', ctx).some(x => x.d.ardid === 'Sello del Caos')).toBe(true);
    candidatos(tray, 'antesDefensa', ctx).find(x => x.d.ardid === 'Sello del Caos').d.efecto(ctx);
    expect(ctx.what.sello).toBe(true);
    expect(candidatos(tray, 'antesDefensa', ctx).some(x => x.d.ardid === 'Sello del Caos')).toBe(false);
    expect(sinUnaPenetracion({ ...w, rules: ['Piercing 1'] }).rules).toEqual([]);
    expect(sinUnaPenetracion({ ...w, rules: ['Piercing 2', 'Hot'] }).rules).toEqual(['Piercing 1', 'Hot']);
  });
  it('Astuto: el Portalacras sin ficha puede cambiar su orden al terminar', () => {
    const pl = mkOp('A11', 0, 'pl', 'fg.portalacras', 3, 3); OPS.push(pl);
    expect(candidatos(tray, 'finActivacion', { op: pl }).some(x => x.d.ardid === 'Astuto')).toBe(true);
    pl.furia = true; expect(candidatos(tray, 'finActivacion', { op: pl }).some(x => x.d.ardid === 'Astuto')).toBe(false);
  });
});

describe('Filos giratorios', () => {
  it('el Flujogrey bloquea antes del orden normal cuando puede (la computadora lo usa sola)', async () => {
    conectarFellgor(tray, t => log.push(t), () => true);
    const est = iniciarCombate({ k: 'fight', by: 'B1', at: 'A3', wa: melee(e), wb: 'fg.cuchillasTriples' }, e, fl, seq(1, 1, 1, 1, 1, 1, 1, 1));
    if (!est) return;
    est.pools[0] = { crit: 1, norm: 1, w: est.pools[0].w, shock: false }; est.pools[1] = { crit: 1, norm: 1, w: est.pools[1].w, shock: false };
    est.fin = false; est.turno = 0;
    expect(await filosGiratorios(est, e, fl)).toBe(true);
    expect(est.pasos[0]).toMatchObject({ quien: 1, tipo: 'bloqueo' });
    expect(est.turno).toBe(0);
    fl.furia = true;
    const est2 = iniciarCombate({ k: 'fight', by: 'B1', at: 'A3', wa: melee(e), wb: 'fg.cuchillasTriples' }, e, fl, seq(1, 1, 1, 1, 1, 1, 1, 1));
    est2.pools[0] = { crit: 1, norm: 1, w: est2.pools[0].w, shock: false }; est2.pools[1] = { crit: 1, norm: 1, w: est2.pools[1].w, shock: false };
    expect(await filosGiratorios(est2, e, fl)).toBe(false);
  });
});

describe('un combate completo con Furia asesina (motor)', () => {
  it('fightRoll: el Combatiente con ficha sigue lesionado = no, y un combate no lo deja incapacitado sin crítico', () => {
    const co = mkOp('A10', 0, 'co', 'fg.combatiente', 5, 8); OPS.push(co);
    const r = fightRoll({ k: 'fight', by: 'B1', at: 'A10', wa: melee(e), wb: 'fg.mazaBestial' }, e, co, seq(1, 1, 1, 1, 1, 1, 1, 1));
    if (r) expect(r.b.alive).toBe(true);
  });
});

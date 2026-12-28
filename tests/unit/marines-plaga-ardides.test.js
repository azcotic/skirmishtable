// Ardides y equipo de facción de los Marines de Plaga (src/ui/plaga.js, src/game/granadas.js, src/game/equipo.js)
import { beforeEach, describe, expect, it } from 'vitest';
import { clasificarAtaque, iniciarCombate } from '../../src/engine/dice.js';
import { comandoPorId, registrarComandos } from '../../src/data/teams/index.js';
import { DROPZONES, OPS, buildWorld, mkOp } from '../../src/engine/world.js';
import { WPN } from '../../src/config.js';
import { armaPara, effHit, effMove, penalizaLesion } from '../../src/engine/dice.js';
import { ofuscado } from '../../src/engine/shots.js';
import { aturdir, quitarAturdido } from '../../src/engine/efectos.js';
import { candidatos, DISPARADORES } from '../../src/game/disparadores.js';
import { equipoDeFaccion, puedeElegir, todoElEquipo } from '../../src/game/equipo.js';
import { esGranadaArma, quedan, repartirGranadas } from '../../src/game/granadas.js';
import { alActivarVeneno, tieneVeneno } from '../../src/game/plaga.js';
import { ARDIDES } from '../../src/i18n/nombres.js';
import { T } from '../../src/i18n/es.js';
import '../../src/ui/unicas.js';
import { nuevoMarcador } from '../../src/game/marcadores.js';
import { conectarArdides, conectarRegistro } from '../../src/ui/ardides.js';
import { ARDID_P, COSTE_ARDID_PLAGA, conectarPlaga, contagiado, costeEstrategia, objetivosNurgletes, ventilacionDe } from '../../src/ui/plaga.js';

registrarComandos();
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
let ch, bo, co, pi, e, e2, tray, log;
const usar = (s, ...n) => { tray.ardides[s] = [...tray.ardides[s], ...n]; };
beforeEach(() => {
  buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [], spawns: [[[1, 1]], [[23, 11]]] });
  ch = mkOp('A1', 0, 'ch', 'mp.campeon', 5, 5); bo = mkOp('A2', 0, 'bo', 'mp.bombardero', 6, 5);
  co = mkOp('A3', 0, 'co', 'mp.combatiente', 8, 5); pi = mkOp('A4', 0, 'pi', 'mp.portaicono', 12, 5);
  e = mkOp('B1', 1, 'e', 'ad.combatienteRubrica', 7, 6.5); e2 = mkOp('B2', 1, 'e2', 'ad.combatienteRubrica', 20, 10);
  OPS.length = 0; OPS.push(ch, bo, co, pi, e, e2);
  tray = { tp: 1, cp: [2, 2], ardides: [[], []], ardidesT: [[], []], equipoFaccion: [[], []] };
  log = [];
  conectarPlaga(tray, t => log.push(t));
  conectarArdides(tray); conectarRegistro(() => {});
});

describe('equipo de facción', () => {
  it('las 4 opciones salen mezcladas con las universales y se pueden elegir', () => {
    const c = comandoPorId('3466172522');
    expect(equipoDeFaccion(c).map(x => x.id)).toEqual(['campanas', 'granadasPlaga', 'municionPlaga', 'ventilacion']);
    const todo = todoElEquipo(c);
    expect(todo.filter(x => x.faccion)).toHaveLength(4);
    expect(todo.some(x => x.id === 'granadasEspeciales')).toBe(true);
    expect(puedeElegir(c, ['campanas'], 'ventilacion').ok).toBe(true);
    for (const x of todo.filter(y => y.faccion)) {
      expect(T.equipo.nombre[x.id]).toBeTruthy(); expect(T.equipo.desc[x.id]).toBeTruthy(); expect(x.pendiente).toBeUndefined();
    }
  });
  it('Campanas de la plaga: ignoran los cambios por estar lesionados', () => {
    ch.wounds = 3;
    expect(penalizaLesion(ch)).toBe(true);
    tray.equipoFaccion[0] = ['campanas'];
    expect(penalizaLesion(ch)).toBe(false);
    e.wounds = 3; expect(penalizaLesion(e)).toBe(true);
  });
  it('Munición de plaga: Severa y Veneno a bólteres y pistolas bólter, no a la plasma', () => {
    expect(armaPara(WPN['mp.bolter'], bo, e, 'disparo').rules).not.toContain('Severe');
    tray.equipoFaccion[0] = ['municionPlaga'];
    const r = armaPara(WPN['mp.pistolaBolter'], ch, e, 'disparo').rules;
    expect(r).toEqual(expect.arrayContaining(['Severe', 'Poison']));
    expect(armaPara(WPN['mp.bolter'], bo, e, 'disparo').rules).toEqual(expect.arrayContaining(['Severe', 'Poison']));
    expect(armaPara(WPN['mp.pistolaPlasmaN'], ch, e, 'disparo').rules).not.toContain('Poison');
  });
  it('Granadas de plaga: 2 usos para el comando, el Bombardero sin gastarlos, con +1 a Impactar y Tóxica', () => {
    tray.equipoFaccion[0] = ['granadasPlaga'];
    repartirGranadas(OPS, [[], []], [null, null], tray.equipoFaccion);
    expect(esGranadaArma('granada.plaga')).toBe(true);
    expect(co.weapons).toContain('granada.plaga');
    expect(e.weapons).not.toContain('granada.plaga');
    expect(bo.weapons).toEqual(expect.arrayContaining(['granada.perf', 'granada.plaga']));
    expect(quedan(OPS, 0, 'granada.plaga')).toBe(2);
    co.usos = { 'granada.plaga': 2 };
    expect(quedan(OPS, 0, 'granada.plaga')).toBe(0);
    const w = armaPara(WPN['granada.plaga'], bo, e, 'disparo');
    expect(w.hit).toBe(3);
    expect(w.rules).toContain('Toxic');
    expect([WPN['granada.plaga'].atk, WPN['granada.plaga'].dmgN, WPN['granada.plaga'].dmgC]).toEqual([4, 2, 4]);
    expect(armaPara(WPN['granada.plaga'], co, e, 'disparo').hit).toBe(4);
  });
  it('Ventilación de veneno: sin ficha, 1D3 y con 3 la recibe; con ficha, 1D3 de daño', () => {
    expect(ventilacionDe(e)).toBeNull();
    tray.equipoFaccion[0] = ['ventilacion'];
    expect(ventilacionDe(e)).toBe(0);
    expect(ventilacionDe(e2)).toBeNull();
    expect(alActivarVeneno(e, true, 0, seq(2)).tipo).toBe('nada');
    expect(alActivarVeneno(e, true, 0, seq(6)).tipo).toBe('ficha');
    expect(tieneVeneno(e)).toBe(true);
    const antes = e.wounds;
    expect(alActivarVeneno(e, true, 0, seq(4)).valor).toBe(2);
    expect(e.wounds).toBe(antes - 2);
    expect(alActivarVeneno(e, false, 0, seq(6)).valor).toBe(1);
  });
});

describe('ardides de estrategia', () => {
  it('están en el catálogo de nombres con sus descripciones', () => {
    expect(ARDIDES['3466172522'].estrategia).toHaveLength(4);
    expect(ARDIDES['3466172522'].tiroteo).toHaveLength(4);
    for (const n of [...ARDIDES['3466172522'].estrategia, ...ARDIDES['3466172522'].tiroteo]) expect(T.ardidDesc[n], n).toBeTruthy();
    expect(COSTE_ARDID_PLAGA).toBe(1);
  });
  it('Contagio: un enemigo con ficha cerca de un Marine de Plaga baja 2″ y empeora Impactar', () => {
    const w = WPN['ad.pistolaBolterInfierno'] || { hit: 3 };
    const mov = effMove(e), hit = effHit(e, w);
    expect(contagiado(e)).toBe(false);
    usar(0, ARDID_P.contagio);
    expect(contagiado(e)).toBe(false);          // sin ficha ni Portaicono cerca
    e.venenoPlaga = 0;
    expect(contagiado(e)).toBe(true);
    expect(effMove(e)).toBe(Math.max(4, mov - 2));
    expect(effHit(e, w)).toBe(hit + 1);
    e.wounds = 3;                                // lesionado: no se acumula
    expect(effHit(e, w)).toBe(Math.min(6, w.hit + 1));
    e.wounds = e.maxW; e.venenoPlaga = undefined; pi.x = 9; pi.y = 6.5;
    expect(contagiado(e)).toBe(true);            // Portaicono a 3″ o menos
    expect(contagiado(e2)).toBe(false);
  });
  it('Contagio cuesta 0 PM con un Portaicono en el territorio rival; el resto 1 PM', () => {
    DROPZONES.length = 0;
    DROPZONES.push({ team: 0, x: 0, y: 0, w: 6, h: 12 }, { team: 1, x: 18, y: 0, w: 6, h: 12 });
    pi.x = 8;
    expect(costeEstrategia(0, ARDID_P.contagio)).toBe(1);
    pi.x = 15;
    expect(costeEstrategia(0, ARDID_P.contagio)).toBe(0);
    expect(costeEstrategia(0, ARDID_P.lentos)).toBe(1);
    expect(costeEstrategia(0, 'Doctrina de combate', 1)).toBe(1);
  });
  it('Lentos y mortíferos: Incesante si no se movió más de 3″, o al contraatacar', () => {
    const w = WPN['mp.bolter'];
    expect(armaPara(w, co, e, 'disparo').rules).not.toContain('Ceaseless');
    usar(0, ARDID_P.lentos);
    expect(armaPara(w, co, e, 'disparo').rules).toContain('Ceaseless');
    co.used = ['reposition']; co.movido = 3;       // hasta 3″ vale
    expect(armaPara(w, co, e, 'disparo').rules).toContain('Ceaseless');
    co.movido = 3.5;
    expect(armaPara(w, co, e, 'disparo').rules).not.toContain('Ceaseless');
    expect(armaPara(WPN['mp.cuchilloPlaga4'], co, e, 'contraataque').rules).toContain('Ceaseless');
  });
  it('Nube de moscas: ofusca a un Marine de Plaga entero dentro frente a tiradores a más de 3″', () => {
    const ver = (tirador, blanco, gap) => ofuscado.some(f => f(tirador, blanco, gap));
    expect(ver(e2, co, 12)).toBe(false);
    tray.marcadores = [nuevoMarcador('nube', 8.2, 5, { id: 1, equipo: 0 })];
    expect(ver(e2, co, 12)).toBe(true);
    expect(ver(e2, co, 2)).toBe(false);           // tirador a 3″ o menos
    expect(ver(e2, e, 12)).toBe(false);           // no es Marine de Plaga
    tray.marcadores = [nuevoMarcador('nube', 10, 5, { id: 1, equipo: 0 })];
    expect(ver(e2, co, 12)).toBe(false);          // no está entero dentro
  });
  it('Nurgletes: enemigos a 3″ (7″ con ficha) de un Marine de Plaga; resta 1 LPA hasta el final de su siguiente activación', () => {
    e2.x = 14; e2.y = 9;
    expect(objetivosNurgletes(0).map(o => o.id)).toEqual(['B1']);
    e2.venenoPlaga = 0; e2.x = 12; e2.y = 11;
    expect(objetivosNurgletes(0).map(o => o.id)).toContain('B2');
    expect(objetivosNurgletes(1)).toEqual([]);
    expect(e.apl).toBe(3);
    // la mecánica de Aturdidora que reutiliza
    aturdir(e, ['Stun'], 1); expect(e.apl).toBe(2); quitarAturdido(e); expect(e.apl).toBe(3);
  });
});

describe('ardides de tiroteo', () => {
  const mom = (m, ctx) => candidatos(tray, m, ctx).map(({ d }) => d.ardid);
  it('Veneno virulento: durante la activación de un Marine de Plaga con un enemigo cerca', () => {
    expect(mom('inicioActivacion', { op: co })).toContain(ARDID_P.virulento);
    expect(mom('finActivacion', { op: co })).toContain(ARDID_P.virulento);
    expect(mom('inicioActivacion', { op: e })).not.toContain(ARDID_P.virulento);
    e.venenoPlaga = 0;
    expect(mom('inicioActivacion', { op: co })).not.toContain(ARDID_P.virulento);   // no queda quien no tenga ficha a su alcance
  });
  it('Final ponzoñoso: ficha a los enemigos cercanos y visibles; 1 de daño a quien ya la tenía', () => {
    co.alive = false; co.wounds = 0;
    expect(mom('incapacitado', { op: co })).toContain(ARDID_P.final);
    const d = DISPARADORES.find(x => x.id === 'final');
    e.x = 9.5; e.y = 5;
    e2.x = 9.8; e2.y = 5.5; e2.venenoPlaga = 0;
    const antes = e2.wounds;
    d.efecto({ op: co });
    expect(e.venenoPlaga).toBe(0);
    expect(e2.wounds).toBe(antes - 1);
  });
  it('Robustez enfermiza: resta 1 por dado de 3 o más sin tirar y activa el efecto hasta el final de la activación', () => {
    const w = { name: 'x', type: 'R', atk: 4, hit: 3, dmgN: 3, dmgC: 4, rules: [] };
    const ctx = { a: e, b: co, w, r: { dmg: 6, notes: [] }, normales: 2, criticos: 0 };
    expect(mom('recibirDano', ctx)).toContain(ARDID_P.robustez);
    DISPARADORES.find(x => x.id === 'robustez').efecto(ctx);
    expect(ctx.r.dmg).toBe(4);
    expect(co.fx[0].id).toBe('robustez');
    expect(mom('recibirDano', ctx)).not.toContain(ARDID_P.robustez);
    expect(mom('recibirDano', { ...ctx, b: e })).not.toContain(ARDID_P.robustez);
  });
  it('Maldición de la podredumbre: cada 3 de defensa hace 1 de daño y deja de ser éxito; solo a 3″ o a 7″ con ficha', () => {
    const w = WPN['mp.bolter'], r = { dfn: { dice: [3, 5, 3] }, notes: [] };
    const ctx = { a: co, b: e, w, r };
    expect(mom('trasDefensa', ctx)).toContain(ARDID_P.maldicion);
    const antes = e.wounds;
    DISPARADORES.find(x => x.id === 'maldicion').efecto(ctx);
    expect(e.wounds).toBe(antes - 2);
    expect(r.dfn.dice).toEqual([1, 5, 1]);
    e2.x = 14; e2.y = 5;                         // a más de 3″
    expect(mom('trasDefensa', { a: co, b: e2, w, r: { dfn: { dice: [3] }, notes: [] } })).not.toContain(ARDID_P.maldicion);
    e2.venenoPlaga = 0;                          // con ficha: hasta 7″
    expect(mom('trasDefensa', { a: co, b: e2, w, r: { dfn: { dice: [3] }, notes: [] } })).toContain(ARDID_P.maldicion);
  });
  it('Maldición de la podredumbre al combatir: los 3 del rival le hacen 1 de daño, no son éxito y no se repiten', () => {
    const est = iniciarCombate({ wa: 'mp.cuchilloPlaga4', wb: 'ad.punos' }, co, e, seq(3, 3, 5, 2, 3));
    const lados = [[0, co, est.ra, est.hitA, est.wa], [1, e, est.rb, est.hitB, est.wb]];
    const fijos = [new Set(), new Set()];
    const reclasificar = (k, roll, hit, w) => { Object.assign(roll, clasificarAtaque(roll.dice, hit, w.rules)); est.pools[k].crit = roll.crit; est.pools[k].norm = roll.norm + (est.acc[k] || 0); };
    est.rb.dice.splice(0, est.rb.dice.length, 3, 6, 3, 4, 2);   // los dados del rival
    reclasificar(1, est.rb, est.hitB, est.wb);
    const antes = est.vida[1].wounds, normAntes = est.pools[1].norm + est.pools[1].crit;
    const ctx = { angel: co, k: 0, a: co, b: e, est, lados, fijos, reclasificar };
    expect(mom('trasAtaqueCombate', ctx)).toContain(ARDID_P.maldicion);
    DISPARADORES.find(x => x.id === 'maldicion-combate').efecto(ctx);
    expect(est.vida[1].wounds).toBe(antes - 2);
    expect(est.rb.dice).toEqual([1, 6, 1, 4, 2]);
    expect([...fijos[1]]).toEqual([0, 2]);
    expect(est.pools[1].norm + est.pools[1].crit).toBeLessThan(normAntes);
    expect(mom('trasAtaqueCombate', { ...ctx, angel: e, k: 1 })).not.toContain(ARDID_P.maldicion);   // el rival no es Marine de Plaga
  });
});

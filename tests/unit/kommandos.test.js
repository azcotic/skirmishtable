// Orkomandos: datos, composición, reglas de ficha, equipo de facción y ardides
// (src/data/teams/kommandos.js, src/game/kommandos.js, src/ui/kommandos.js)
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { COMANDOS, comandoPorId, aplicarOpciones, puedeAnadir, registrarComandos, validarComando } from '../../src/data/teams/index.js';
import { KINDS, OPS, buildWorld, mkOp } from '../../src/engine/world.js';
import { WPN } from '../../src/config.js';
import { ajustesDefensa, armaPara, cerrarCombate } from '../../src/engine/dice.js';
import { aturdir } from '../../src/engine/efectos.js';
import { judgeShot } from '../../src/engine/shots.js';
import { setRuleset } from '../../src/rules/index.js';
import { accionesVetadas, agotada, cargarOculto, ordenesVetadas, puede } from '../../src/game/acciones.js';
import { buscadoraAplica } from '../../src/game/acciones.js';
import { candidatos } from '../../src/game/disparadores.js';
import { equipoDeFaccion, puedeElegir, todoElEquipo } from '../../src/game/equipo.js';
import { objetivosUnica, puedeUnica, unicasDe } from '../../src/game/unicas.js';
import { ARMA_ARPON, ARMA_DINAMITA, darApoyo, esGarrapato, prescindible, quitarApoyo, rajadorTrasCombate,
  reiniciarArpon, repartirEquipo } from '../../src/game/kommandos.js';
import { ARDIDES, nombreES } from '../../src/i18n/nombres.js';
import { T, traducirRegla } from '../../src/i18n/es.js';
import '../../src/ui/unicas.js';
import { conectarArdides, conectarRegistro } from '../../src/ui/ardides.js';
import { ARDID_K, COSTE_ARDID_KOMMANDOS, PENDIENTES_K, conectarKommandos, noParezActivo, textoPasosK } from '../../src/ui/kommandos.js';

registrarComandos();
afterAll(() => setRuleset('killteam'));
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
const ID = '3348911404';
let c, noble, orko, orko2, bomba, grot, raj, tele, e, tray, log;
const usar = (s, ...n) => { tray.ardides[s] = [...tray.ardides[s], ...n]; };
beforeEach(() => {
  setRuleset('killteam');
  buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [], spawns: [[[1, 1]], [[23, 11]]] });
  noble = mkOp('A1', 0, 'noble', 'ok.noble', 5, 5); orko = mkOp('A2', 0, 'orko', 'ok.orkorraso', 6, 5);
  orko2 = mkOp('A3', 0, 'orko2', 'ok.orkorraso', 8, 5); bomba = mkOp('A4', 0, 'bomba', 'ok.garrapatoBomba', 7, 5.5);
  grot = mkOp('A5', 0, 'grot', 'ok.kanijo', 16, 5); raj = mkOp('A6', 0, 'raj', 'ok.rajador', 5, 8);
  tele = mkOp('A7', 0, 'tele', 'ok.teleko', 4, 5);
  e = mkOp('B1', 1, 'e', 'ad.combatienteRubrica', 7, 7);
  OPS.length = 0; OPS.push(noble, orko, orko2, bomba, grot, raj, tele, e);
  tray = { tp: 2, cp: [3, 3], ardides: [[], []], ardidesT: [[], []], equipoFaccion: [[], []] };
  log = [];
  conectarKommandos(tray, t => log.push(t));
  conectarArdides(tray); conectarRegistro(() => {});
  c = comandoPorId(ID);
});

describe('datos del comando', () => {
  it('está registrado con 11 tipos de agente y las fichas de la tarjeta', () => {
    expect(COMANDOS).toContain(c);
    expect(Object.keys(c.agentes)).toHaveLength(11);
    for (const a of Object.values(c.agentes)) { expect(a.move).toBe(6); expect(a.save).toBe(5); }
    expect([KINDS['ok.noble'].apl, KINDS['ok.noble'].wounds]).toEqual([3, 14]);
    expect([KINDS['ok.garrapatoBomba'].apl, KINDS['ok.garrapatoBomba'].wounds]).toEqual([2, 5]);
    expect([KINDS['ok.kanijo'].apl, KINDS['ok.kanijo'].wounds]).toEqual([2, 5]);
    for (const k of ['orkorraso', 'orkoriete', 'achicharrador', 'teleko', 'zueltadakka', 'chikoKobete', 'rajador', 'francotiradork'])
      expect([KINDS['ok.' + k].apl, KINDS['ok.' + k].wounds]).toEqual([2, 10]);
  });
  it('armas con sus números y reglas', () => {
    expect([WPN['ok.granRebanadora'].atk, WPN['ok.granRebanadora'].hit, WPN['ok.granRebanadora'].dmgN, WPN['ok.granRebanadora'].dmgC]).toEqual([5, 3, 5, 6]);
    expect(WPN['ok.garraEnergia'].rules).toEqual(['Brutal', 'Shock']);
    expect(WPN['ok.piztolaKalambrazo'].rules).toEqual(expect.arrayContaining(['Stun', 'Devastating 2', 'Severe']));
    expect([WPN['ok.piztolaKalambrazo'].dmgN, WPN['ok.piztolaKalambrazo'].dmgC]).toEqual([1, 0]);
    expect(WPN['ok.dakkaCorto'].rules).toEqual(['Range 9"', 'Ceaseless']);
    expect(WPN['ok.rebanadorazGemelaz'].rules).toEqual(['Ceaseless', 'Lethal 5+']);
    expect(WPN['ok.explozivoz'].rules).toContain('Limited 1');
    expect(WPN['ok.lanzakobetezApuntado'].rules).toContain('Heavy (Dash only)');
    expect(traducirRegla('Hidden*')).toBe('Posición oculta*');
    expect(traducirRegla('Explosive*')).toBe('Explosiva*');
  });
  it('composición: 1 Noble y 9 selecciones; solo el Orkorraso se repite; Garrapato Bomba y Kanijo cuentan media', () => {
    expect(validarComando(c, c.plantilla).ok).toBe(true);
    for (const ej of c.ejemplos) expect(validarComando(c, ej.agentes).ok, ej.nombre).toBe(true);
    expect(validarComando(c, c.plantilla.filter(k => k !== 'noble')).ok).toBe(false);
    expect(validarComando(c, [...c.plantilla.slice(0, 9), 'teleko']).ok).toBe(false);   // Teleko repetido
    expect(puedeAnadir(c, ['noble', 'orkorraso'], 'orkorraso').ok).toBe(true);
    expect(puedeAnadir(c, ['noble', 'teleko'], 'teleko').motivo).toBe('unico');
    expect(puedeAnadir(c, ['noble'], 'noble').motivo).toBe('maximo');
    expect(validarComando(c, ['noble', 'garrapatoBomba', 'kanijo', ...c.plantilla.slice(1, 9)]).usadas).toBe(10);
  });
  it('los nombres de los modelos de Steam pasan al español oficial', () => {
    expect(nombreES('Ork Kommandos')).toBe('Orkomandos');
    const esperado = { 'Kommando Boss Nob': 'Noble Orkomando', 'Bomb Squig': 'Garrapato Bomba', 'Kommando Boy': 'Orkorraso',
      'Breacha Boy': 'Orkoriete', 'Da Burna Boy': 'Achicharrador', 'Comms Boy': 'Teleko', 'Dakka Boy': 'Zueltadakka',
      'Sneeky Grot': 'Kanijo Komando', 'Rokkit Boy': 'Chiko Kobete', 'Slasha Snikrot': 'Rajador', 'Snipa Boy': 'Francotiradork' };
    for (const [en, es] of Object.entries(esperado)) expect(nombreES(en)).toBe(es);
    expect(Object.values(esperado).sort()).toEqual(Object.values(c.agentes).map(a => a.nombre).sort());
  });
  it('el Noble elige entre gran rebanadora y garra d\'energía', () => {
    expect(noble.weapons).toEqual(['ok.piztola', 'ok.granRebanadora']);
    noble.opciones = { armasNoble: 'garraEnergia' };
    aplicarOpciones(noble);
    expect(noble.weapons).toEqual(['ok.piztola', 'ok.garraEnergia']);
  });
});

describe('reglas de facción y de ficha', () => {
  it('Degolladorez: los Orkomandos cargan con orden de ocultarse, salvo el Garrapato Bomba', () => {
    orko.order = 'conceal'; bomba.order = 'conceal';
    expect(cargarOculto.some(f => f(orko))).toBe(true);
    expect(puede(orko, 'charge', OPS).ok).toBe(true);
    expect(puede(bomba, 'charge', OPS)).toEqual({ ok: false, motivo: 'ocultarse' });
  });
  it('La hora de laz tortaz: el Noble combate dos veces; el resto, una', () => {
    noble.x = 7; noble.y = 6.3; noble.order = 'engage';   // en la zona de control del enemigo
    orko.x = 7.4; orko.y = 6.3; orko.order = 'engage';
    expect(puede(noble, 'fight', OPS).ok).toBe(true);
    noble.used = ['fight'];
    expect(puede(noble, 'fight', OPS).ok).toBe(true);
    noble.used = ['fight', 'fight'];
    expect(puede(noble, 'fight', OPS).motivo).toBe('yaHecha');
    orko.used = ['fight'];
    expect(puede(orko, 'fight', OPS).motivo).toBe('yaHecha');
  });
  it('Eztúpido: el Garrapato Bomba no puede retroceder ni ocultarse', () => {
    expect(esGarrapato(bomba)).toBe(true);
    expect(accionesVetadas.some(f => f(bomba, 'fallBack'))).toBe(true);
    expect(accionesVetadas.some(f => f(bomba, 'dash'))).toBe(false);
    expect(ordenesVetadas.some(f => f(bomba, 'conceal'))).toBe(true);
    expect(ordenesVetadas.some(f => f(grot, 'engage'))).toBe(true);
    expect(ordenesVetadas.some(f => f(orko, 'engage'))).toBe(false);
  });
  it('Prescindible: solo el Garrapato Bomba', () => {
    expect(prescindible(bomba)).toBe(true);
    expect(prescindible(orko)).toBe(false);
  });
  it('Ezkurridizo: tras cobertura el Kanijo no es blanco válido a más de 2″, y Buscadora no lo cambia', () => {
    buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [{ id: 'l', kind: 'light', x: 11, y: 5, w: 0.3, h: 2, z: 3 }], spawns: [[[1, 1]], [[23, 11]]] });
    const k = mkOp('A5', 0, 'k', 'ok.kanijo', 12, 6), tir = mkOp('B1', 1, 't', 'ad.combatienteRubrica', 3, 6);
    OPS.length = 0; OPS.push(k, tir);
    k.order = 'engage';
    const j = judgeShot({ x: tir.x, y: tir.y, team: 1, op: tir }, k);
    expect(j.inCover).toBe(true);
    expect(j.escurridizo).toBe(true);
    expect(j.kind).toBe('concealed');
    expect(buscadoraAplica({ rules: ['Seek'] }, j)).toBe(false);
    const orkoCub = mkOp('A2', 0, 'o', 'ok.orkorraso', 12, 6); orkoCub.order = 'engage'; OPS.push(orkoCub);
    expect(judgeShot({ x: tir.x, y: tir.y, team: 1, op: tir }, orkoCub).kind).toBe('cover');
  });
  it('Ez lo mejor ke zabez hazer?: tras combatir o contraatacar, 1D3 al enemigo si el Rajador sigue en pie', () => {
    const est = { ops: [raj, e], vida: [{ alive: true, wounds: 10 }, { alive: true, wounds: 10 }], pasos: [] };
    const pasos = rajadorTrasCombate(est, seq(6));
    expect(pasos).toHaveLength(1);
    expect(pasos[0]).toMatchObject({ quien: 0, tipo: 'rajador', dmg: 3 });
    expect(est.vida[1].wounds).toBe(7);
    const est2 = { ops: [e, raj], vida: [{ alive: true, wounds: 10 }, { alive: true, wounds: 10 }], pasos: [] };   // contraataque
    expect(rajadorTrasCombate(est2, seq(2))[0]).toMatchObject({ quien: 1, dmg: 1 });
    expect(est2.vida[0].wounds).toBe(9);
    const caido = { ops: [raj, e], vida: [{ alive: false, wounds: 0 }, { alive: true, wounds: 10 }], pasos: [] };
    expect(rajadorTrasCombate(caido, seq(6))).toEqual([]);
    const est3 = { ops: [raj, e], vida: [{ alive: true, wounds: 10 }, { alive: true, wounds: 10 }], pasos: [], die: seq(4) };
    cerrarCombate(est3);                              // el gancho del motor lo aplica
    expect(est3.pasos.map(p => p.tipo)).toEqual(['rajador']);
    expect(textoPasosK(est3.pasos, raj, e)).toContain('Ez lo mejor ke zabez hazer?');
  });
  it('Posición oculta: el arma "oculto" del Francotiradork solo vale en su primer Disparar de la batalla', () => {
    const f = mkOp('A8', 0, 'f', 'ok.francotiradork', 3, 3);
    expect(agotada(f, 'ok.akribilladorOculto')).toBe(false);
    f.disparosBatalla = 1;
    expect(agotada(f, 'ok.akribilladorOculto')).toBe(true);
    expect(agotada(f, 'ok.akribilladorInmovil')).toBe(false);
  });
});

describe('acciones únicas', () => {
  it('Apoyo: +1 LPA a otro Orkomando (no Garrapato Bomba) a 6″ o menos, hasta el final de su siguiente activación', () => {
    const ven = () => true;
    const ids = objetivosUnica(noble, 'manozALaObra', OPS, ven).map(o => o.id);
    expect(ids).toEqual(expect.arrayContaining(['A2', 'A3', 'A7']));
    expect(ids).not.toContain('A4');      // Garrapato Bomba
    expect(ids).not.toContain('A5');      // a más de 6″
    expect(ids).not.toContain('B1');
    expect(unicasDe(noble)).toContain('manozALaObra');
    expect(unicasDe(tele)).toContain('ezkuchadme');
    expect(puedeUnica(noble, 'manozALaObra', OPS, tray).ok).toBe(true);
    noble.reaccion = true;
    expect(puedeUnica(noble, 'manozALaObra', OPS, tray).motivo).toBe('reaccion');
    noble.reaccion = false;
    expect(orko.apl).toBe(2); expect(orko.ap).toBe(2);
    expect(darApoyo(orko)).toBe(true);
    expect([orko.apl, orko.ap]).toEqual([3, 3]);
    expect(darApoyo(orko)).toBe(false);   // no se acumula
    expect(quitarApoyo(orko)).toBe(true);
    expect(orko.apl).toBe(2);
    expect(darApoyo(orko2, true)).toBe(false);   // No te parez
  });
  it('¡Dakka a toda mecha!: con orden de trabarse y fuera de zona de control', () => {
    const z = mkOp('A9', 0, 'z', 'ok.zueltadakka', 3, 3);
    OPS.push(z); z.order = 'engage';
    expect(unicasDe(z)).toContain('dakkaATodaMecha');
    expect(puedeUnica(z, 'dakkaATodaMecha', OPS, tray).ok).toBe(true);
    z.order = 'conceal';
    expect(puedeUnica(z, 'dakkaATodaMecha', OPS, tray).motivo).toBe('ocultarse');
  });
  it('Abrir brecha y Gancho pa\' trepar quedan marcadas como pendientes', () => {
    const r = mkOp('A9', 0, 'r', 'ok.orkoriete', 3, 3); OPS.push(r);
    expect(puedeUnica(r, 'abrirBrecha', OPS, tray).motivo).toBe('pendiente');
    expect(puedeUnica(grot, 'ganchoPaTrepar', OPS, tray).motivo).toBe('pendiente');
  });
  it('Dakka a toda mecha da un Disparar libre aunque no queden PA', () => {
    const z = mkOp('A9', 0, 'z', 'ok.zueltadakka', 3, 3), foe = mkOp('B2', 1, 'f', 'ad.combatienteRubrica', 8, 3);
    foe.order = 'engage'; OPS.length = 0; OPS.push(z, foe); z.order = 'engage'; z.weapon = 'ok.dakkaLargo'; z.ap = 0;
    expect(puede(z, 'shoot', OPS).ok).toBe(false);
    z.gratisDisparar = true;
    expect(puede(z, 'shoot', OPS)).toEqual({ ok: true });
  });
});

describe('equipo de facción', () => {
  it('las 4 opciones salen mezcladas con las universales y se pueden elegir', () => {
    expect(equipoDeFaccion(c).map(x => x.id)).toEqual(['rebanadoraz', 'dinamita', 'arpon', 'culata']);
    expect(todoElEquipo(c).filter(x => x.faccion)).toHaveLength(4);
    expect(puedeElegir(c, [], 'arpon').ok).toBe(true);
    for (const id of ['rebanadoraz', 'dinamita', 'arpon', 'culata']) {
      expect(T.equipo.nombre[id], id).toBeTruthy();
      expect(T.equipo.desc[id], id).toBeTruthy();
    }
  });
  it('Rebanadoraz, Dinamita y Arpón van a los Orkomandos salvo Garrapato Bomba y Kanijo; el Orkorraso conserva su Rebanadora', () => {
    tray.equipoFaccion[0] = ['rebanadoraz', 'dinamita', 'arpon'];
    repartirEquipo(OPS, tray.equipoFaccion);
    expect(noble.weapons).toEqual(expect.arrayContaining(['ok.rebanadoraEquipo', ARMA_DINAMITA, ARMA_ARPON]));
    expect(orko.weapons).not.toContain('ok.rebanadoraEquipo');
    expect(orko.weapons).toEqual(expect.arrayContaining([ARMA_DINAMITA, ARMA_ARPON]));
    expect(bomba.weapons).toEqual(['ok.explozivoz', 'ok.mordizquitoz']);
    expect(grot.weapons).toEqual(['ok.rebanadoraGrot']);
    expect(e.weapons).not.toContain(ARMA_ARPON);
    expect([WPN[ARMA_DINAMITA].atk, WPN[ARMA_DINAMITA].dmgN, WPN[ARMA_DINAMITA].dmgC]).toEqual([5, 4, 5]);
    expect(WPN[ARMA_ARPON].rules).toEqual(['Range 8"', 'Stun', 'Lethal 5+']);
    expect(bomba.order).toBe('engage');
  });
  it('Dinamita: una vez por batalla para el comando; Arpón: una vez por punto de inflexión', () => {
    tray.equipoFaccion[0] = ['dinamita', 'arpon'];
    repartirEquipo(OPS, tray.equipoFaccion);
    expect(agotada(orko, ARMA_DINAMITA)).toBe(false);
    noble.usos = { [ARMA_DINAMITA]: 1, [ARMA_ARPON]: 1 };
    expect(agotada(orko, ARMA_DINAMITA)).toBe(true);
    expect(agotada(orko, ARMA_ARPON)).toBe(true);
    expect(agotada(e, ARMA_ARPON)).toBe(false);
    reiniciarArpon(OPS);
    expect(agotada(orko, ARMA_ARPON)).toBe(false);
    expect(agotada(orko, ARMA_DINAMITA)).toBe(true);
  });
  it('Culata plegable: la Piztola y la Piztola kalambrazo pierden Alcance', () => {
    tray.equipoFaccion[0] = ['culata'];
    repartirEquipo(OPS, tray.equipoFaccion);
    expect(noble.weapons[0]).toBe('ok.piztolaCulata');
    expect(noble.weapon).toBe('ok.piztolaCulata');
    expect(WPN[noble.weapon].rules.some(r => r.startsWith('Range'))).toBe(false);
    expect(tele.weapons[0]).toBe('ok.piztolaKalambrazoCulata');
    expect(WPN['ok.piztolaKalambrazoCulata'].rules).toEqual(expect.arrayContaining(['Stun', 'Devastating 2']));
    expect(WPN['ok.piztola'].rules).toContain('Range 8"');
    expect(WPN['ok.dakkaCorto'].rules).toContain('Range 9"');
  });
});

describe('ardides', () => {
  it('están en el catálogo de nombres con sus descripciones y costo', () => {
    expect(ARDIDES[ID].estrategia).toHaveLength(4);
    expect(ARDIDES[ID].tiroteo).toHaveLength(4);
    for (const n of [...ARDIDES[ID].estrategia, ...ARDIDES[ID].tiroteo]) expect(T.ardidDesc[n], n).toBeTruthy();
    expect(Object.values(ARDID_K).sort()).toEqual([...ARDIDES[ID].estrategia, ...ARDIDES[ID].tiroteo].sort());
    expect(COSTE_ARDID_KOMMANDOS).toBe(1);
    expect(PENDIENTES_K).toHaveLength(2);
    for (const n of PENDIENTES_K) expect(T.ardidDesc[n]).toMatch(/Aún sin efecto/);
  });
  it('¡Dakka!: armas a distancia con Castigadora; ¡Waaagh!: armas de combate con Equilibrada', () => {
    expect(armaPara(WPN['ok.piztola'], orko, e, 'disparo').rules).not.toContain('Punishing');
    usar(0, ARDID_K.dakka, ARDID_K.waaagh);
    expect(armaPara(WPN['ok.piztola'], orko, e, 'disparo').rules).toContain('Punishing');
    expect(armaPara(WPN['ok.piztola'], orko, e, 'disparo').rules).not.toContain('Balanced');
    expect(armaPara(WPN['ok.rebanadora'], orko, e, 'combate').rules).toContain('Balanced');
    expect(armaPara(WPN['ok.rebanadora'], orko, e, 'contraataque').rules).toContain('Balanced');
    expect(armaPara(WPN['ad.pistolaBolterInfierno'] || WPN['ok.piztola'], e, orko, 'disparo').rules).not.toContain('Balanced');
  });
  it('Ezkondidoz: con orden de ocultarse, un dado de defensa se guarda como normal sin tirarlo', () => {
    const aplicar = (dfn, b) => ajustesDefensa.reduce((d, f) => ({ ...d, ...(f(d, b, WPN['ok.piztola'], {}) || {}) }), dfn);
    const dfn = { dice: [1, 3, 6], crit: 1, norm: 0, cover: false };
    orko.order = 'conceal';
    expect(aplicar(dfn, orko)).toMatchObject({ crit: 1, norm: 0 });   // sin el ardid no cambia
    usar(0, ARDID_K.ezkondidoz);
    expect(aplicar(dfn, orko)).toMatchObject({ crit: 1, norm: 1 });
    expect(aplicar({ dice: [2, 3], crit: 0, norm: 0, cover: true }, orko).norm).toBe(2);   // cobertura + guardado
    orko.order = 'engage';
    expect(aplicar({ dice: [1, 3, 6], crit: 1, norm: 0 }, orko).norm).toBe(0);
    orko.order = 'conceal';
    expect(aplicar({ dice: [5, 6, 5], crit: 1, norm: 2 }, orko)).toMatchObject({ crit: 1, norm: 2 });   // quita un 5 y guarda uno normal
  });
  it('Zolo ez un razguño: ignora el daño de un dado normal (no Garrapato Bomba ni Grot)', () => {
    usar(1, 'x');
    const ctx = () => ({ a: e, b: orko, w: { dmgN: 3, dmgC: 4 }, r: { dmg: 6, notes: [] }, normales: 2, criticos: 0 });
    const pide = k => candidatos(tray, 'recibirDano', ctx()).find(({ d }) => d.id === 'razguno');
    expect(pide()).toBeTruthy();
    const x = ctx(), cand = candidatos(tray, 'recibirDano', x).find(({ d }) => d.id === 'razguno');
    cand.d.efecto(x);
    expect(x.r.dmg).toBe(3);
    const gr = ctx(); gr.b = grot;
    expect(candidatos(tray, 'recibirDano', gr).find(({ d }) => d.id === 'razguno')).toBeFalsy();
    const gb = ctx(); gb.b = bomba;
    expect(candidatos(tray, 'recibirDano', gb).find(({ d }) => d.id === 'razguno')).toBeFalsy();
    const sin = ctx(); sin.normales = 0;
    expect(candidatos(tray, 'recibirDano', sin).find(({ d }) => d.id === 'razguno')).toBeFalsy();
    tray.cp[0] = 0;
    expect(candidatos(tray, 'recibirDano', ctx()).find(({ d }) => d.id === 'razguno')).toBeFalsy();   // sin PM
  });
  it('Aztutoz pero brutoz: con orden de ocultarse y tras Cargar, el primer normal pasa a crítico', () => {
    orko.order = 'conceal'; orko.used = ['charge'];
    const est = () => ({ pools: [{ norm: 2, crit: 0 }, { norm: 0, crit: 0 }] });
    const x = { a: orko, b: e, est: est() };
    const cand = candidatos(tray, 'combatir', x).find(({ d }) => d.id === 'aztutoz');
    expect(cand).toBeTruthy();
    cand.d.efecto(x);
    expect(x.est.pools[0]).toMatchObject({ norm: 1, crit: 1 });
    orko.order = 'engage';
    expect(candidatos(tray, 'combatir', { a: orko, b: e, est: est() }).find(({ d }) => d.id === 'aztutoz')).toBeFalsy();
    orko.order = 'conceal'; orko.used = ['dash'];
    expect(candidatos(tray, 'combatir', { a: orko, b: e, est: est() }).find(({ d }) => d.id === 'aztutoz')).toBeFalsy();
  });
  it('No te parez: ignora cambios a su LPA (Aturdidora, Apoyo) hasta el siguiente punto de inflexión', () => {
    const x = { op: orko };
    const cand = candidatos(tray, 'inicioActivacion', x).find(({ d }) => d.id === 'noParez');
    expect(cand).toBeTruthy();
    expect(noParezActivo(orko)).toBe(false);
    cand.d.efecto(x);
    expect(noParezActivo(orko)).toBe(true);
    expect(aturdir(orko, ['Stun'], 1)).toBe(false);
    expect(orko.apl).toBe(2);
    tray.tp = 3;
    expect(noParezActivo(orko)).toBe(false);
    expect(aturdir(orko, ['Stun'], 1)).toBe(true);
    expect(candidatos(tray, 'inicioActivacion', { op: e }).find(({ d }) => d.id === 'noParez')).toBeFalsy();
  });
});

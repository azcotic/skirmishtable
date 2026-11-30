// Granadas del equipo universal (src/game/granadas.js)
import { beforeEach, describe, expect, it } from 'vitest';
import { registrarComandos } from '../../src/data/teams/index.js';
import { OPS, buildWorld, mkOp } from '../../src/engine/world.js';
import { WPN } from '../../src/config.js';
import { armaPara, shootRoll } from '../../src/engine/dice.js';
import { judgeShot } from '../../src/engine/shots.js';
import { agotada } from '../../src/game/acciones.js';
import { ARMAS, alcanzaHumo, chequeoAturdimiento, dentroDeHumo, humosAlNuevoPI, humosTrasActivacion, nuevoHumo, quedan, repartirGranadas } from '../../src/game/granadas.js';
import { UNIVERSAL } from '../../src/game/equipo.js';
import { objetivosUnica, puedeUnica, unicasDe } from '../../src/game/unicas.js';
import { T } from '../../src/i18n/es.js';
import { conectarHumo } from '../../src/ui/unicas.js';

registrarComandos();
let a, b, e, e2, tray, humos;
const ven = () => true;
const reparto = (esp, exp) => repartirGranadas(OPS, [['granadasEspeciales', 'granadasExplosivas'], []], [{ esp, exp }, null]);
beforeEach(() => {
  buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [], spawns: [[[1, 1]], [[23, 11]]] });
  a = mkOp('A1', 0, 'a', 'ad.hechiceroDestino', 5, 5); b = mkOp('A2', 0, 'b', 'ad.combatienteRubrica', 6, 5);
  e = mkOp('B1', 1, 'e', 'ad.combatienteRubrica', 9, 5); e2 = mkOp('B2', 1, 'e2', 'ad.combatienteRubrica', 9.8, 5);
  OPS.length = 0; OPS.push(a, b, e, e2);
  tray = { tp: 1, cp: [2, 2] };
  humos = []; conectarHumo(() => humos);
  reparto(1, 1);
});

describe('reparto al armar el comando', () => {
  it('ya no están pendientes', () => {
    for (const id of ['granadasEspeciales', 'granadasExplosivas']) expect(UNIVERSAL.find(u => u.id === id).pendiente).toBeUndefined();
  });
  it('cada tipo tiene los usos elegidos y solo el bando que las eligió las recibe', () => {
    reparto(2, 0);
    expect(quedan(OPS, 0, 'granadaHumo')).toBe(2);
    expect(quedan(OPS, 0, 'granadaAturdidora')).toBe(0);
    expect(unicasDe(a)).toEqual(expect.arrayContaining(['granadaHumo']));
    expect(unicasDe(a)).not.toContain('granadaAturdidora');
    expect(a.weapons).not.toContain(ARMAS.frag);
    expect(a.weapons).toContain(ARMAS.perf);
    expect(unicasDe(e)).not.toContain('granadaHumo');
    expect(e.weapons).not.toContain(ARMAS.perf);
  });
  it('los usos se cuentan por tipo y entre todos los agentes del comando', () => {
    a.usos = { granadaHumo: 1 };
    expect(puedeUnica(b, 'granadaHumo', OPS, tray)).toEqual({ ok: false, motivo: 'sinGranadas' });
    expect(puedeUnica(b, 'granadaAturdidora', OPS, tray).ok).toBe(true);
    expect(T.unicas.motivo.sinGranadas).toBeTruthy();
    a.usos = { [ARMAS.frag]: 1 };
    expect(agotada(b, ARMAS.frag)).toBe(true);
    expect(agotada(b, ARMAS.perf)).toBe(false);
  });
});

describe('aturdidora', () => {
  it('objetivo: enemigo visible a 6″ o menos', () => {
    expect(objetivosUnica(a, 'granadaAturdidora', OPS, ven).map(o => o.id)).toEqual(['B1', 'B2']);
    e.x = 20; e2.x = 20;
    expect(objetivosUnica(a, 'granadaAturdidora', OPS, ven)).toEqual([]);
  });
  it('el blanco y los que están a 1″ o menos tiran D6; con 3+ pierden 1 LPA', () => {
    const apl = e.apl, aplB = b.apl;
    const dados = [2, 3];                                  // e resiste, e2 queda aturdido
    const r = chequeoAturdimiento(e, OPS, () => dados.shift());
    expect(r.map(x => x.op.id)).toEqual(['B1', 'B2']);
    expect(r.map(x => x.aturdido)).toEqual([false, true]);
    expect(e.apl).toBe(apl);
    expect(e2.apl).toBe(apl - 1);
    expect(b.apl).toBe(aplB);                              // lejos: no tira
  });
  it('quien ya está aturdido no se acumula', () => {
    chequeoAturdimiento(e, OPS, () => 6);
    chequeoAturdimiento(e, OPS, () => 6);
    expect(e.apl).toBe(e2.apl);
    expect(e.aturdido).toBe(true);
  });
});

describe('humo', () => {
  it('alcance del marcador y área de 1″', () => {
    expect(alcanzaHumo(a, 10, 5)).toBe(true);
    expect(alcanzaHumo(a, 20, 5)).toBe(false);
    humos.push(nuevoHumo(a, 9, 5, 1, 1));
    expect(dentroDeHumo({ ...e, base: 80 }, humos)).toBe(false);   // una peana grande no cabe entera en 1″ de radio
    expect(dentroDeHumo(e, humos)).toBe(true);             // una peana normal sí
    const chico = { x: 9, y: 5, base: 25 };                // peana pequeña: radio < 1″
    expect(dentroDeHumo(chico, humos)).toBe(true);
    expect(dentroDeHumo({ x: 11, y: 5, base: 25 }, humos)).toBe(false);
  });
  it('ofusca los disparos desde más de 2″ si el blanco está entero dentro', () => {
    e.base = 25; e.x = 9; humos.push(nuevoHumo(a, 9, 5, 1, 1));
    const j = judgeShot({ x: a.x, y: a.y, z: 0, team: 0, op: a }, e);
    expect(j.obscured).toBe(true);
    expect(j.kind).toBe('obscured');
    humos.length = 0;
    expect(judgeShot({ x: a.x, y: a.y, z: 0, team: 0, op: a }, e).obscured).toBe(false);
  });
  it('contra quien está dentro, Penetración 2 baja a 1 y Críticos de penetración 2 baja a 1', () => {
    e.base = 25; e.x = 9; humos.push(nuevoHumo(a, 9, 5, 1, 1));
    WPN.__t = { name: 't', type: 'R', atk: 4, hit: 3, dmgN: 3, dmgC: 4, rules: ['Piercing 2', 'Piercing Crits 2', 'Piercing 3'] };
    expect(armaPara(WPN.__t, a, e, 'disparo').rules).toEqual(['Piercing 1', 'Piercing Crits 1', 'Piercing 3']);
    expect(armaPara(WPN.__t, a, e2, 'disparo').rules).toEqual(WPN.__t.rules);
    delete WPN.__t;
  });
  it('nuevoHumo crea un marcador de tipo humo con el equipo y el punto de inflexión', () => {
    const h = nuevoHumo(a, 9.456, 5, 2, 4);
    expect(h).toMatchObject({ id: 4, tipo: 'humo', x: 9.46, y: 5, r: 1, equipo: a.team, dur: null, hechas: 0, datos: { tp: 2 } });
  });
  it('duración: 1D3 activaciones desde el siguiente punto de inflexión, o el final de ese punto de inflexión', () => {
    let h = [nuevoHumo(a, 9, 5, 1, 1)];
    h = humosTrasActivacion(h);                            // antes del 1D3 no cuenta
    expect(h.length).toBe(1);
    h = humosAlNuevoPI(h, () => 2);
    expect(h[0].dur).toBe(2);
    h = humosTrasActivacion(h); expect(h.length).toBe(1);
    h = humosTrasActivacion(h); expect(h.length).toBe(0);  // 2 activaciones completadas
    h = humosAlNuevoPI([nuevoHumo(a, 9, 5, 1, 1)], () => 3);
    expect(humosAlNuevoPI(h, () => 1)).toEqual([]);        // acabó el punto de inflexión
  });
});

describe('explosivas', () => {
  it('perfiles: frag y perforante con Alcance, Área/Penetración y Saturación', () => {
    expect(WPN[ARMAS.frag]).toMatchObject({ type: 'R', atk: 4, hit: 4, dmgN: 2, dmgC: 4, rules: ['Range 6"', 'Blast 2"', 'Saturate'] });
    expect(WPN[ARMAS.perf]).toMatchObject({ type: 'R', atk: 4, hit: 4, dmgN: 4, dmgC: 5, rules: ['Range 6"', 'Piercing 1', 'Saturate'] });
  });
  it('se pueden tirar como un disparo normal', () => {
    const r = shootRoll({ by: a.id, at: e.id, w: ARMAS.perf, acc: 0, obsc: false, cover: true }, a, e, () => 6);
    expect(r).toBeTruthy();
    expect(r.notes).toContain('saturate');
  });
});

describe('Granadero Intercesor de Asalto', () => {
  it('tiene las dos granadas sin límite, sin gastar los usos del comando y con +1 a Impactar', () => {
    const g = mkOp('A9', 0, 'g', 'am.granaderoAsalto', 7, 5);
    OPS.push(g);
    reparto(0, 0);                                          // el comando no tiene frag ni más usos
    expect(g.weapons).toEqual(expect.arrayContaining([ARMAS.frag, ARMAS.perf]));
    g.usos = { [ARMAS.frag]: 5 };
    expect(agotada(g, ARMAS.frag)).toBe(false);
    expect(quedan(OPS, 0, ARMAS.frag)).toBe(0);             // los suyos no cuentan, y el comando no tiene
    expect(agotada(b, ARMAS.frag)).toBe(true);
    expect(armaPara(WPN[ARMAS.frag], g, e, 'disparo').hit).toBe(3);
    expect(armaPara(WPN[ARMAS.frag], b, e, 'disparo').hit).toBe(4);
  });
  it('no usa los usos del comando aunque el comando los tenga', () => {
    const g = mkOp('A9', 0, 'g', 'am.granaderoAsalto', 7, 5);
    OPS.push(g); reparto(2, 2);
    g.usos = { [ARMAS.frag]: 9 };
    expect(quedan(OPS, 0, ARMAS.frag)).toBe(2);
  });
});

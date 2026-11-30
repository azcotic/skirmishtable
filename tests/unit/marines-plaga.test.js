// Marines de Plaga: datos, ficha de Veneno y reglas de ficha (src/data/teams/marines-plaga.js, src/game/plaga.js, src/ui/plaga.js)
import { beforeEach, describe, expect, it } from 'vitest';
import { COMANDOS, comandoPorId, registrarComandos, validarComando } from '../../src/data/teams/index.js';
import { KINDS, OPS, buildWorld, mkOp } from '../../src/engine/world.js';
import { WPN } from '../../src/config.js';
import { armaPara, resolverDisparo } from '../../src/engine/dice.js';
import { puedeUnica, objetivosUnica, unicasDe } from '../../src/game/unicas.js';
import { bendicion, danoCombate, mayalGiratorio, tieneVeneno, venenoDeArma, vitalidad } from '../../src/game/plaga.js';
import { nombreES } from '../../src/i18n/nombres.js';
import '../../src/ui/unicas.js';
import '../../src/ui/plaga.js';

registrarComandos();
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
let c, ch, lu, co, e, e2, tray;
beforeEach(() => {
  buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [], spawns: [[[1, 1]], [[23, 11]]] });
  ch = mkOp('A1', 0, 'ch', 'mp.campeon', 5, 5); lu = mkOp('A2', 0, 'lu', 'mp.luchador', 6, 5);
  co = mkOp('A3', 0, 'co', 'mp.combatiente', 8, 5);
  e = mkOp('B1', 1, 'e', 'mp.combatiente', 9, 9); e2 = mkOp('B2', 1, 'e2', 'ad.combatienteRubrica', 6, 6.5);
  OPS.length = 0; OPS.push(ch, lu, co, e, e2);
  tray = { tp: 1, cp: [2, 2] };
  c = comandoPorId('3466172522');
});

describe('datos del comando', () => {
  it('está registrado con 6 tipos de agente, todos con LPA 3, Mover 5″ y Salvación 3+', () => {
    expect(COMANDOS).toContain(c);
    expect(Object.keys(c.agentes)).toHaveLength(7);
    for (const a of Object.values(c.agentes)) { expect(a.apl).toBe(3); expect(a.save).toBe(3); expect(a.move).toBe(5); }
    expect(KINDS['mp.campeon'].wounds).toBe(15);
    expect(KINDS['mp.bombardero'].wounds).toBe(14);
  });
  it('composición: 1 Campeón y 5 distintos', () => {
    expect(validarComando(c, c.plantilla).ok).toBe(true);
    expect(validarComando(c, ['campeon', 'luchador', 'luchador', 'combatiente', 'bombardero', 'portaicono']).ok).toBe(false);
    expect(validarComando(c, ['luchador', 'combatiente', 'bombardero', 'portaicono', 'tiradorPesado', 'conjuraplagas']).ok).toBe(false);
  });
  it('los nombres de los modelos de Steam pasan al español oficial', () => {
    expect(nombreES('Plague Marines')).toBe('Marines de Plaga');
    expect(nombreES('Plague Marine Champion')).toBe('Campeón Marine de Plaga');
    expect(nombreES('Malignant Plaguecaster')).toBe('Conjuraplagas maligno');
    expect(nombreES('Plague Marine Heavy Gunner')).toBe('Tirador pesado');
  });
  it('la pistola de plasma es una sola arma con dos modos', () => {
    expect(KINDS['mp.campeon'].weapons.slice(0, 2)).toEqual(['mp.pistolaPlasmaN', 'mp.pistolaPlasmaS']);
    expect(WPN['mp.pistolaPlasmaS'].rules).toContain('Hot');
  });
});

describe('Veneno y Tóxica', () => {
  it('el arma con Veneno que hace daño pone una ficha, solo una, y no a los amigos', () => {
    const r = WPN['mp.espadaPlaga'].rules;
    expect(venenoDeArma(ch, e2, r, false)).toBe(false);
    expect(venenoDeArma(ch, e2, r, true)).toBe(true);
    expect(e2.venenoPlaga).toBe(0);
    expect(venenoDeArma(ch, e2, r, true)).toBe(false);
    expect(venenoDeArma(ch, lu, r, true)).toBe(false);
    expect(tieneVeneno(lu)).toBe(false);
  });
  it('Tóxica suma 1 a ambos Daños solo si el blanco ya tenía la ficha', () => {
    const w = WPN['mp.bolterToxico'];
    expect(armaPara(w, co, e2, 'disparo').dmgN).toBe(3);
    e2.venenoPlaga = 0;
    const x = armaPara(w, co, e2, 'disparo');
    expect([x.dmgN, x.dmgC]).toEqual([4, 5]);
    e2.venenoPlaga = 1;
    expect(armaPara(w, co, e2, 'disparo').dmgN).toBe(3);
  });
  it('Bendición del Abuelo: cura al Campeón, máximo 3 por punto de inflexión, y no si está lejos o incapacitado', () => {
    e2.venenoPlaga = 0; ch.wounds = 5;
    expect(bendicion(OPS, e2, 2, 1)[0].curadas).toBe(2);
    expect(bendicion(OPS, e2, 4, 1)[0].curadas).toBe(1);
    expect(bendicion(OPS, e2, 4, 1)).toEqual([]);
    expect(ch.wounds).toBe(8);
    expect(bendicion(OPS, e2, 2, 2)[0].curadas).toBe(2);
    ch.x = 20; expect(bendicion(OPS, e2, 2, 3)).toEqual([]);
    ch.x = 5; ch.alive = false; expect(bendicion(OPS, e2, 2, 4)).toEqual([]);
  });
  it('un combate cuenta el daño del bando que golpeó', () => {
    expect(danoCombate([{ quien: 0, tipo: 'golpe', dmg: 3 }], 0)).toBe(true);
    expect(danoCombate([{ quien: 0, tipo: 'golpe', dmg: 3 }], 1)).toBe(false);
  });
});

describe('Asquerosamente resistentes y Fortaleza repugnante', () => {
  const what = () => ({ k: 'shoot', by: 'B2', at: 'A1', w: 'x' });
  const w = { name: 'x', type: 'R', atk: 4, hit: 3, dmgN: 3, dmgC: 4, rules: [] };
  const atk = { crit: 0, norm: 2, notes: [] };
  it('cada dado de 3 o más tira 1D6 y con 4+ baja 1', () => {
    const r = resolverDisparo(what(), w, 3, atk, ch, seq(4, 3), [1, 1, 1]);
    expect(r.dmg).toBe(5);
    expect(r.notes).toContain('asqueroso:1');
  });
  it('no afecta a quien no es Marine de Plaga ni a daños menores de 3', () => {
    expect(resolverDisparo(what(), w, 3, atk, e2, seq(4, 4), [1, 1, 1]).dmg).toBe(6);
    expect(resolverDisparo(what(), { ...w, dmgN: 2 }, 3, atk, ch, seq(4, 4), [1, 1, 1]).dmg).toBe(4);
  });
  it('Fortaleza repugnante: los 5+ de defensa del Combatiente son críticos', () => {
    const a3 = { crit: 0, norm: 3, notes: [] };
    const r = resolverDisparo(what(), w, 3, a3, co, seq(1), [5, 6, 3]);
    expect(r.dfn.crit).toBe(2);
    expect(r.dfn.norm).toBe(1);
    const r2 = resolverDisparo(what(), w, 3, a3, lu, seq(1), [5, 6, 3]);
    expect(r2.dfn.crit).toBe(1);
  });
});

describe('acciones únicas', () => {
  const ven = () => true;
  it('Mayal giratorio: 1D3+2 a cada agente a 2″ o menos y visible; con 3 en el D3, ficha a un enemigo', () => {
    e2.x = 7.5; e2.y = 5; lu.x = 6; lu.y = 5; ch.x = 6; ch.y = 6; co.x = 15;
    // orden de OPS: A1 (amigo, D3 3: sin ficha), B2 (enemigo, D3 3: ficha)
    const res = mayalGiratorio(lu, OPS, ven, seq(3, 3), seq(1));
    expect(res.map(r => r.op.id)).toEqual(['A1', 'B2']);
    expect(res.map(r => r.dano)).toEqual([5, 5]);
    expect(tieneVeneno(ch)).toBe(false);
    expect(e2.venenoPlaga).toBe(0);
  });
  it('Mayal: cuenta como Combatir y no con orden de ocultarse', () => {
    expect(unicasDe(lu)).toEqual(['mayalGiratorio']);
    lu.order = 'conceal'; expect(puedeUnica(lu, 'mayalGiratorio', OPS, tray).motivo).toBe('ocultarse');
    lu.order = 'engage'; expect(puedeUnica(lu, 'mayalGiratorio', OPS, tray).ok).toBe(true);
    lu.used = ['fight', 'fight']; expect(puedeUnica(lu, 'mayalGiratorio', OPS, tray).motivo).toBe('yaCombatio');
  });
  it('Vitalidad pútrida: suma 7 cura 7, si no el dado más alto', () => {
    expect([vitalidad(3, 4), vitalidad(2, 5), vitalidad(6, 2), vitalidad(1, 1)]).toEqual([7, 7, 6, 1]);
  });
  it('Conjuraplagas: Miasma a 7″ y Vitalidad solo a heridos a 3″, una vez por punto de inflexión y agente', () => {
    const cp = mkOp('A4', 0, 'cp', 'mp.conjuraplagas', 5, 8); OPS.push(cp);
    expect(unicasDe(cp)).toEqual(['miasmaVenenoso', 'vitalidadPutrida']);
    e2.x = 5; e2.y = 12;
    expect(objetivosUnica(cp, 'miasmaVenenoso', OPS, ven).map(o => o.id)).toContain('B2');
    ch.x = 5; ch.y = 10.5; expect(objetivosUnica(cp, 'vitalidadPutrida', OPS, ven)).toEqual([]);
    ch.wounds = 10; expect(objetivosUnica(cp, 'vitalidadPutrida', OPS, ven).map(o => o.id)).toEqual(['A1']);
    cp.vitalidadTP = 1;
    expect(puedeUnica(cp, 'vitalidadPutrida', OPS, tray).motivo).toBe('yaEsePI');
    const cp2 = mkOp('A5', 0, 'cp2', 'mp.conjuraplagas', 6, 8); OPS.push(cp2);   // el límite es por agente
    expect(puedeUnica(cp2, 'vitalidadPutrida', OPS, tray).ok).toBe(true);
    tray.tp = 2; expect(puedeUnica(cp, 'vitalidadPutrida', OPS, tray).ok).toBe(true);
  });
});

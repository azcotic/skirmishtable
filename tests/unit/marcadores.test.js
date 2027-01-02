// Marcadores de la mesa (src/game/marcadores.js)
import { beforeEach, describe, expect, it } from 'vitest';
import { registrarComandos } from '../../src/data/teams/index.js';
import { opR } from '../../src/engine/geometry.js';
import { OPS, buildWorld, mkOp } from '../../src/engine/world.js';
import { dentroDeHumo, humosAlNuevoPI, humosTrasActivacion } from '../../src/game/granadas.js';
import { cleanMission, cleanTray } from '../../src/net/protocol.js';
import { MAX_MARCADORES, NOMBRES_TIPO, TIPOS, alNuevoPI, controlMarcador, enZona, limpiar, marcadoresDe, migrar, nuevoMarcador, objetivosDeMapa, quitar, serializar, trasActivacion } from '../../src/game/marcadores.js';

registrarComandos();
let a, b, c;
beforeEach(() => {
  buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [], spawns: [[[1, 1]], [[23, 11]]] });
  a = mkOp('A1', 0, 'a', 'gn.combatiente', 10, 6); b = mkOp('B1', 1, 'b', 'gn.combatiente', 20, 6); c = mkOp('B2', 1, 'c', 'gn.combatiente', 10.5, 6);
  OPS.length = 0; OPS.push(a, b, c);
});
const obj = (x = 10, y = 6) => nuevoMarcador('objetivo', x, y);

describe('catalogo y creacion', () => {
  it('declara todos los tipos con su clave i18n', () => {
    expect(NOMBRES_TIPO).toHaveLength(32);   // + guerreroSK (Marea Skaven), tronoDE (Caballeros del Delirio), vayrRE, ataqueRE, defensaRE y escaneoRE (Sucesores Recuperadores), pechra (Bandaestirpe Acechante), quemar (Peña de Noblez), manifestacion (Legión de los Condenados), tunel (Mántifex), lluvia (Aguijones Alados Véspid), portalSombrio y tinieblas (Mandrágoras), brecha (Orkomandos), tormenta y minaDisrupcion (Exploradores Lobo), nodo (Círculo Canóptico), flujo (Aquelarre)
    for (const k of NOMBRES_TIPO) expect(TIPOS[k].i18n).toBe('marcadores.' + k);
  });
  it('crea, redondea y rechaza tipos o coordenadas invalidos', () => {
    const m = nuevoMarcador('humo', 3.14159, 2, { equipo: 1 }, []);
    expect(m).toMatchObject({ id: 1, tipo: 'humo', x: 3.14, y: 2, r: 1, equipo: 1, dur: null, hechas: 0 });
    expect(nuevoMarcador('cosa', 1, 1)).toBeNull();
    expect(nuevoMarcador('humo', NaN, 1)).toBeNull();
  });
  it('id unico y sin mutar la lista', () => {
    const l = [nuevoMarcador('humo', 1, 1)];
    expect(nuevoMarcador('humo', 2, 2, { id: 1 }, l)).toBeNull();
    expect(nuevoMarcador('humo', 2, 2, {}, l).id).toBe(2);
    expect(l).toHaveLength(1);
    expect(quitar(l, 1)).toEqual([]);
    expect(marcadoresDe('humo', l)).toHaveLength(1);
  });
  it('maximo por comando: 2 barricadas ligeras y 2 escaleras por equipo', () => {
    let l = [];
    for (let i = 0; i < 2; i++) l.push(nuevoMarcador('barricadaLigera', i, 0, { equipo: 0 }, l));
    expect(nuevoMarcador('barricadaLigera', 5, 0, { equipo: 0 }, l)).toBeNull();
    expect(nuevoMarcador('barricadaLigera', 5, 0, { equipo: 1 }, l)).not.toBeNull();
    l = [];
    for (let i = 0; i < 2; i++) l.push(nuevoMarcador('escalera', i, 0, { equipo: 0 }, l));
    expect(nuevoMarcador('escalera', 5, 0, { equipo: 0 }, l)).toBeNull();
    for (let i = 0; i < 5; i++) l.push(nuevoMarcador('mina', i, 1, { equipo: 0 }, l));
    expect(l.filter(m => m.tipo === 'mina')).toHaveLength(5);
  });
  it('no pasa de MAX_MARCADORES', () => {
    const l = Array.from({ length: MAX_MARCADORES }, (_, i) => ({ id: i + 1, tipo: 'ficha', x: 0, y: 0, r: 0.4, equipo: null, dueno: null }));
    expect(nuevoMarcador('ficha', 1, 1, {}, l)).toBeNull();
  });
});

describe('control', () => {
  it('suma LPA y gana el mayor', () => {
    const m = obj();
    expect(controlMarcador(m, OPS).controla).toBeNull();       // a (0) y c (1), misma LPA
    c.alive = false;
    expect(controlMarcador(m, OPS)).toMatchObject({ controla: 0, apl: [a.apl, 0] });
    c.alive = true; c.apl = 3; a.apl = 2;
    expect(controlMarcador(m, OPS).controla).toBe(1);
  });
  it('vacio o empate = nadie; muerto o sin desplegar no cuenta', () => {
    expect(controlMarcador(obj(0, 0), OPS).controla).toBeNull();
    a.apl = c.apl = 2; expect(controlMarcador(obj(), OPS).controla).toBeNull();
    c.deployed = false; expect(controlMarcador(obj(), OPS).controla).toBe(0);
    a.alive = false; expect(controlMarcador(obj(), OPS)).toMatchObject({ controla: null, apl: [0, 0] });
  });
  it('borde del radio: justo a la distancia de control cuenta, un poco mas no', () => {
    const m = { ...obj(), r: 1 };
    a.x = m.x + m.r + 1 + opR(a); c.alive = false;
    expect(controlMarcador(m, OPS, 1).controla).toBe(0);
    a.x += 0.01; expect(controlMarcador(m, OPS, 1).controla).toBeNull();
  });
  it('bonoLPA suma por agente y puede dar la victoria', () => {
    const m = obj(); a.apl = 2; c.apl = 2;
    expect(controlMarcador(m, OPS, undefined, (o) => (o.id === 'A1' ? 1 : 0))).toMatchObject({ controla: 0, apl: [3, 2] });
  });
});

describe('temporales', () => {
  it('alNuevoPI asigna 1D3 y a la siguiente retira; los fijos no cambian', () => {
    const h = nuevoMarcador('humo', 1, 1), o = obj();
    const l1 = alNuevoPI([h, o], () => 2);
    expect(l1).toHaveLength(2);
    expect(l1[0]).toMatchObject({ dur: 2, hechas: 0 });
    expect(l1[1]).toEqual(o);
    expect(alNuevoPI(l1, () => 3).map(m => m.tipo)).toEqual(['objetivo']);
  });
  it('trasActivacion cuenta y retira al llegar a dur', () => {
    let l = alNuevoPI([nuevoMarcador('humo', 1, 1), obj()], () => 2);
    l = trasActivacion(l); expect(l[0].hechas).toBe(1);
    l = trasActivacion(l); expect(l.map(m => m.tipo)).toEqual(['objetivo']);
    const sin = [nuevoMarcador('humo', 1, 1)];          // sin dur: no cuenta
    expect(trasActivacion(sin)).toEqual(sin);
  });
  it('los alias humosAlNuevoPI / humosTrasActivacion delegan en él', () => {
    const hv = [{ id: 1, x: 1, y: 1, dur: null, hechas: 0 }, { id: 2, x: 2, y: 2, dur: 2, hechas: 1 }];
    const ml = hv.map(h => nuevoMarcador('humo', h.x, h.y, { id: h.id, dur: h.dur }, [])).map((m, i) => ({ ...m, hechas: hv[i].hechas }));
    const f = (l) => l.map(m => [m.id, m.dur, m.hechas]);
    expect(f(alNuevoPI(ml, () => 3))).toEqual([[1, 3, 0]]);   // el que ya tenía duración se retira (resultado histórico de humosAlNuevoPI)
    expect(f(humosAlNuevoPI(ml, () => 3))).toEqual(f(alNuevoPI(ml, () => 3)));
    const hv2 = [{ id: 1, x: 0, y: 0, dur: 2, hechas: 1 }, { id: 2, x: 0, y: 0, dur: 1, hechas: 0 }, { id: 3, x: 0, y: 0, dur: null, hechas: 0 }];
    const ml2 = hv2.map(h => ({ ...nuevoMarcador('humo', 0, 0, { id: h.id, dur: h.dur }, []), hechas: h.hechas }));
    expect(f(trasActivacion(ml2))).toEqual([[3, null, 0]]);
    expect(f(humosTrasActivacion(ml2))).toEqual(f(trasActivacion(ml2)));
  });
});

describe('enZona', () => {
  it('equivale a dentroDeHumo en casos de borde', () => {
    const h = nuevoMarcador('humo', 10, 6), r = opR(a);
    for (const dx of [0, 0.3, 1 - r - 1e-6, 1 - r, 1 - r + 1e-6, 1 - r + 0.2, 1.5]) {
      a.x = 10 + dx;
      expect(enZona(a, h)).toBe(dentroDeHumo(a, [{ x: 10, y: 6 }]));
    }
  });
  it('modo toca y segmentos', () => {
    const h = nuevoMarcador('humo', 10, 6); a.x = 10.9;
    expect(enZona(a, h)).toBe(false);
    expect(enZona(a, h, 'toca')).toBe(true);
    const bar = nuevoMarcador('barricadaPesada', 10, 6, { rot: 0 });   // largo 4: de x 8 a 12
    a.x = 11.9; a.y = 6.05;
    expect(enZona(a, bar, 'toca')).toBe(true);
    a.x = 13; expect(enZona(a, bar, 'toca')).toBe(false);
  });
});

describe('nube de moscas', () => {
  it('no usa el 1D3: no es temporal y se retira al empezar el siguiente punto de inflexión', () => {
    const n = nuevoMarcador('nube', 1, 1, { equipo: 0, dur: 2 });
    expect(n.dur).toBeUndefined();
    const h = nuevoMarcador('humo', 5, 5, { id: 2 });
    expect(trasActivacion([n, h])).toHaveLength(2);
    expect(trasActivacion(trasActivacion([n, h]))).toHaveLength(2);   // las activaciones no la tocan
    const l = alNuevoPI([n, h], () => 2);
    expect(l.map(m => m.tipo)).toEqual(['humo']);                        // la nube se va, el humo recibe su 1D3
    expect(l[0].dur).toBe(2);
  });
});

describe('migrar', () => {
  it('convierte tray.humos viejos, es idempotente y conserva tray.humos', () => {
    const tray = { humos: [{ id: 7, x: 3, y: 4, dur: 2, hechas: 1 }, { id: 8, x: 5, y: 6, dur: null, hechas: 0 }] };
    migrar(tray);
    expect(tray.marcadores).toHaveLength(2);
    expect(tray.marcadores[0]).toMatchObject({ tipo: 'humo', x: 3, y: 4, r: 1, dur: 2, hechas: 1 });
    expect(tray.humos).toHaveLength(2);
    expect(migrar({ humos: [{ id: 1, x: 1, y: 1, tp: 3, dur: null, hechas: 0 }] }).marcadores[0].datos.tp).toBe(3);
    migrar(tray); migrar(tray);
    expect(tray.marcadores).toHaveLength(2);
    expect(new Set(tray.marcadores.map(m => m.id)).size).toBe(2);
  });
  it('convierte tray.nubes viejas a marcadores nube, sin repetir', () => {
    const tray = { nubes: [{ id: 1, x: 3, y: 4, team: 1 }] };
    migrar(tray); migrar(tray);
    expect(tray.marcadores).toHaveLength(1);
    expect(tray.marcadores[0]).toMatchObject({ tipo: 'nube', x: 3, y: 4, r: 1, equipo: 1 });
  });
  it('tray sin humos ni marcadores no revienta', () => {
    expect(migrar({}).marcadores).toEqual([]);
    expect(migrar(null)).toBeNull();
  });
});

describe('limpiar / serializar', () => {
  it('descarta entrada hostil y acota', () => {
    const sucio = [
      null, 5, 'x', [], { id: 1, tipo: '__proto__', x: 1, y: 1 }, { id: 2, tipo: 'toString', x: 1, y: 1 },
      { id: 3, tipo: 'humo', x: NaN, y: 1 }, { id: 4, tipo: 'humo', x: 1, y: Infinity },
      { id: 5, tipo: 'humo', x: 1.23456, y: 2, r: 9999, dur: 99, hechas: -4, equipo: 7, dueno: { a: 1 } },
      { id: 5, tipo: 'mina', x: 1, y: 1 },
      { id: 6, tipo: 'alambre', x: 1, y: 1, largo: 1e9, rot: 'a', datos: { ok: 1, malo: { a: 1 }, largo: 'x'.repeat(99) } },
    ];
    const l = limpiar(sucio);
    expect(l.map(m => m.id)).toEqual([5, 6]);
    expect(l[0]).toMatchObject({ x: 1.23, r: 12, dur: 9, hechas: 0, equipo: null, dueno: null });
    expect(l[1]).toMatchObject({ largo: 24, rot: 0, datos: { ok: 1 } });
    expect(limpiar('nada')).toEqual([]);
  });
  it('maximo 60 y serializar es idempotente', () => {
    const muchos = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, tipo: 'ficha', x: i, y: 0 }));
    const l = limpiar(muchos);
    expect(l).toHaveLength(60);
    expect(serializar(l)).toEqual(l);
    expect(JSON.parse(JSON.stringify(serializar(l)))).toEqual(l);
  });
});


describe('fichas, objetivos colocables y red', () => {
  it('migra las fichas antiguas de mission.markers a tipo ficha, sin repetirlas', () => {
    const tray = { marcadores: [] };
    const viejas = [{ id: 3, k: 2, x: 5, y: 6 }, { id: 4, k: -1, x: 1, y: 1 }, { id: 5, k: 0, x: NaN, y: 1 }];
    migrar(tray, viejas); migrar(tray, viejas);
    expect(tray.marcadores).toHaveLength(1);
    expect(tray.marcadores[0]).toMatchObject({ tipo: 'ficha', x: 5, y: 6, datos: { k: 2, fichaId: 3 } });
  });
  it('objetivosDeMapa suma los objetivos colocados a los del mapa sin mutarlos', () => {
    const base = [{ id: 'OBJ-A', x: 1, y: 2 }];
    const r = objetivosDeMapa(base, [obj(4, 5), nuevoMarcador('humo', 1, 1, { id: 9 })]);
    expect(r).toEqual([{ id: 'OBJ-A', x: 1, y: 2 }, { id: 'M1', x: 4, y: 5 }]);
    expect(base).toHaveLength(1);
  });
  it('cleanTray conserva y limpia tray.marcadores; deshacer lo restaura (JSON)', () => {
    const m = nuevoMarcador('ficha', 3, 4, { id: 1, datos: { k: 2 } });
    const sucio = [m, { id: 2, tipo: 'raro', x: 1, y: 1 }, { ...m, id: 3, x: 'a' }];
    const t = cleanTray({ tp: 2, cp: [1, 1], vp: [0, 0], marcadores: sucio }, { tp: 1, cp: [2, 2], vp: [0, 0] });
    expect(t.marcadores).toEqual([m]);
    expect(JSON.parse(JSON.stringify({ tray: t })).tray.marcadores).toEqual([m]);
    expect(cleanTray({ tp: 1, cp: [1, 1], vp: [0, 0] }, { tp: 1, cp: [2, 2], vp: [0, 0] }).marcadores).toBeUndefined();
  });
  it('cleanMission ya no exige fichas y solo devuelve las antiguas si llegan', () => {
    const cat = { sets: [{ crit: [], tac: [] }], tokens: [{}, {}, {}] };
    expect(cleanMission({}, cat).markers).toBeUndefined();
    expect(cleanMission({ markers: [{ id: 1, k: 1, x: 2, y: 3 }, { id: 2, k: 9, x: 2, y: 3 }] }, cat).markers).toEqual([{ id: 1, k: 1, x: 2, y: 3 }]);
  });
});

// Puertas del usuario: formato de exportación/importación, marcos de pieza y aplicación al construir el mundo.
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import * as world from '../../src/engine/world.js';
import * as grid from '../../src/engine/grid.js';
import * as pu from '../../src/data/puertas-usuario.js';

beforeAll(() => world.initMaps());
afterEach(() => pu.fijarPuertasUsuario({}));
const K = 'CBEB9D46D0A30182';

describe('exportar e importar puertas', () => {
  const datos = { [K]: [[1, 2, 3.5, 4], [-1.25, 0, 0, 0.5]], '329CEBBDF7CA55AE': [[0, 0, 1, 1]] };

  it('el JSON vuelve igual (ida y vuelta)', () => {
    const r = pu.importarPuertas(pu.exportarJSON(datos));
    expect(r.ok).toBe(true);
    expect(r.piezas).toEqual(datos);
  });
  it('el código listo para pegar también se lee de vuelta, con claves sin comillas y comas finales', () => {
    const codigo = pu.exportarCodigo(datos);
    expect(codigo).toContain('export const PUERTAS_PIEZA = {');
    expect(codigo).toContain(`"${K}": [[1, 2, 3.5, 4], [-1.25, 0, 0, 0.5]]`);
    expect(pu.importarPuertas(codigo).piezas).toEqual(datos);
    expect(pu.importarPuertas(`PUERTAS_PIEZA = { ${K}: [[1,2,3,4],], }`).piezas).toEqual({ [K]: [[1, 2, 3, 4]] });
  });
  it('rechaza texto vacío, ilegible o sin puertas válidas, y descarta rectángulos mal formados', () => {
    expect(pu.importarPuertas('').error).toBe('vacio');
    expect(pu.importarPuertas('hola').error).toBe('ilegible');
    expect(pu.importarPuertas('{"a": 1').error).toBe('ilegible');
    expect(pu.importarPuertas(`{"piezas": {"${K}": [[3, 0, 1, 1], [1, 2], "x"]}}`).error).toBe('sinPuertas');
    expect(pu.importarPuertas(`{"piezas": {"${K}": [[0, 0, 1, 1], [3, 0, 1, 1]]}}`).piezas).toEqual({ [K]: [[0, 0, 1, 1]] });
  });
  it('se guardan en el navegador y se leen de vuelta', () => {
    const mem = {};
    globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
    try {
      pu.fijarPuertasUsuario(datos);
      expect(JSON.parse(mem[pu.CLAVE_PUERTAS])).toEqual(datos);
    } finally { delete globalThis.localStorage; }
  });
});

describe('puertas por pieza sobre Volkus 1', () => {
  const celdaDe = nombre => {
    const f = grid.FEATS.findIndex(x => x && x.id === nombre);
    for (let k = 0; k < grid.G.n; k++) if (grid.G.fid[k] === f && grid.G.cls[k] === grid.C_WALL && grid.G.zq[k] >= 4) return k;
    return -1;
  };
  it('el marco de la pieza y el de la mesa se corresponden (ida y vuelta)', () => {
    world.buildWorld(world.MAPS.v1);
    const p = world.MAP.place.find(q => grid.FINE_CACHE[q.k] || q.k === K) || world.MAP.place[0];
    const r = grid.rectaAPieza(p, [10, 6, 11, 7]);
    const b = grid.rectaATablero(p, r);
    for (let i = 0; i < 4; i++) expect(Math.abs(b[i] - [10, 6, 11, 7][i])).toBeLessThan(0.01);
  });
  it('un rectángulo de puerta de una pieza marca sus celdas y los agentes de esa pieza, y se puede quitar', () => {
    world.buildWorld(world.MAPS.v1);
    const base = world.TERRAIN.filter(t => t.acc).length;   // las puertas fijas de volkus-puertas.js
    const k = celdaDe('Stronghold 1');
    expect(k).toBeGreaterThan(0);
    const f = grid.FEATS[grid.G.fid[k]], p = world.MAP.place[f.pi];
    const x = (k % grid.G.nx + 0.5) * grid.GRES, y = (Math.floor(k / grid.G.nx) + 0.5) * grid.GRES;
    expect(grid.G.acc[k]).toBe(0);
    pu.fijarPuertasUsuario({ [f.piece]: [grid.rectaAPieza(p, [x - 0.3, y - 0.3, x + 0.3, y + 0.3])] });
    world.refrescarPuertas();
    expect(grid.G.acc[k]).toBe(1);
    expect(world.TERRAIN.filter(t => t.acc).length).toBeGreaterThan(base);
    pu.fijarPuertasUsuario({});
    world.refrescarPuertas();
    expect(grid.G.acc[k]).toBe(0);
    expect(world.TERRAIN.filter(t => t.acc).length).toBe(base);
  });
  it('las puertas guardadas se aplican al construir el mundo', () => {
    world.buildWorld(world.MAPS.v1);
    const k = celdaDe('Stronghold 1'), f = grid.FEATS[grid.G.fid[k]], p = world.MAP.place[f.pi];
    const x = (k % grid.G.nx + 0.5) * grid.GRES, y = (Math.floor(k / grid.G.nx) + 0.5) * grid.GRES;
    pu.fijarPuertasUsuario({ [f.piece]: [grid.rectaAPieza(p, [x - 0.3, y - 0.3, x + 0.3, y + 0.3])] });
    world.buildWorld(world.MAPS.v1);
    expect(grid.G.acc[k]).toBe(1);
  });
});

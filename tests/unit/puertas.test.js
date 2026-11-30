// Terreno accesible (puertas de Volkus, futuro marcador de Brecha): se atraviesa directo por +1″,
// sigue bloqueando la visión y la peana no cabe en él; un muro normal solo se trepa.
import { describe, it, expect, beforeAll } from 'vitest';
import * as world from '../../src/engine/world.js';
import * as grid from '../../src/engine/grid.js';
import * as mv from '../../src/engine/movement.js';
import * as sight from '../../src/engine/sight.js';

beforeAll(() => world.initMaps());

// muro alto de lado a lado de la mesa en x = 12 (0,5″ de grosor), con o sin puerta de 2″ en y 7..9
const muro = acc => [
  { id: 'M1', kind: 'wall', x: 11.75, y: 0, w: 0.5, h: 7, z: 6 },
  ...(acc ? [{ id: 'P', kind: 'wall', x: 11.75, y: 7, w: 0.5, h: 2, z: 6, acc: true }] : [{ id: 'P', kind: 'wall', x: 11.75, y: 7, w: 0.5, h: 2, z: 6 }]),
  { id: 'M2', kind: 'wall', x: 11.75, y: 9, w: 0.5, h: 7, z: 6 },
];
const mapa = (terrain, extra = {}) => ({ name: 't', w: 24, h: 16, objectives: [], terrain, spawns: [[[1, 1]], [[23, 15]]], ...extra });
const total = p => mv.pathTotalInches(p);
const puertas = p => p.filter(q => q[2] === mv.Z_PUERTA).length;

describe('terreno accesible: movimiento', () => {
  it('cruzar la puerta cuesta el cruce + 1″ (y sin puerta el mismo trayecto no tendría ese 1″)', () => {
    world.buildWorld(mapa(muro(true)), []);
    const p = mv.findPath(10, 8, 14, 8, 0, -1);            // Correr: no puede trepar
    expect(p.partial).toBeUndefined();
    expect(puertas(p)).toBe(1);
    expect(total(p)).toBe(5);          // 4″ de cruce + 1″ de puerta
    world.buildWorld(mapa([]), []);
    expect(total(mv.findPath(10, 8, 14, 8, 0, -1))).toBe(4);
  });

  it('la ruta dibujada trae un tramo de puerta con su coste y suma lo mismo que la ruta', () => {
    world.buildWorld(mapa(muro(true)), []);
    const p = mv.findPath(10, 8, 14, 8, 0, -1);
    const pasos = mv.chopIncrements(p);
    const d = pasos.filter(s => s.door);
    expect(d.length).toBe(1);
    expect(d[0].extra).toBe(1);
    expect(pasos.reduce((a, s) => a + s.cost, 0)).toBe(total(p));
  });

  it('sirve en cualquier movimiento (Reposicionarse o Correr) y no usa la ventana de trepar', () => {
    world.buildWorld(mapa(muro(true)), []);
    expect(puertas(mv.findPath(10, 8, 14, 8, 0, 6))).toBe(1);
    expect(puertas(mv.findPath(10, 8, 14, 8, 0, -1))).toBe(1);
  });

  it('por una pared normal no se pasa: sin trepar la ruta se queda corta; con trepar se trepa, no es puerta', () => {
    world.buildWorld(mapa(muro(false)), []);
    const corre = mv.findPath(10, 3, 14, 3, 0, -1);
    expect(puertas(corre)).toBe(0);
    expect(corre.partial).toBe(true);
    const trepa = mv.findPath(10, 3, 14, 3, 0, 30);
    expect(puertas(trepa)).toBe(0);
    expect(trepa.some(q => q[2] > 0)).toBe(true);
  });

  it('pegado al muro cerca de la puerta, un agente solo atraviesa la puerta, no el muro de al lado', () => {
    world.buildWorld(mapa(muro(true)), []);
    const p = mv.findPath(10, 3, 14, 3, 0, -1);            // lejos de la puerta (y 7..9) y sin trepar
    expect(puertas(p)).toBe(1);
    const q = p.find(s => s[2] === mv.Z_PUERTA);
    expect(q[1]).toBeGreaterThan(6.5);
    expect(q[1]).toBeLessThan(9.5);
  });

  it('la peana no cabe en la puerta (no se puede terminar un movimiento encima)', () => {
    world.buildWorld(mapa(muro(true)), []);
    expect(mv.placeBlocked(12, 8, null)).not.toBeNull();
  });
});

describe('terreno accesible: línea de visión', () => {
  it('la puerta bloquea la visión igual que un muro (cuenta como pesado)', () => {
    world.buildWorld(mapa(muro(true)), []);
    expect(sight.lineBlocked(10, 8, 14, 8)).toBe(true);
    expect(sight.lineBlocked(10, 3, 14, 3)).toBe(true);
    expect(grid.G.cls[Math.floor(8 / grid.GRES) * grid.G.nx + Math.floor(12 / grid.GRES)]).toBe(grid.C_WALL);
  });
});

describe('marcarAccesible (para Brecha)', () => {
  it('convierte en accesible una parte de un muro y las rutas lo aprovechan tras buildNav()', () => {
    world.buildWorld(mapa(muro(false)), []);
    expect(puertas(mv.findPath(10, 12, 14, 12, 0, -1))).toBe(0);
    expect(grid.marcarAccesible(11, 11.5, 13, 13.5)).toBeGreaterThan(0);
    mv.buildNav();
    const p = mv.findPath(10, 12, 14, 12, 0, -1);
    expect(puertas(p)).toBe(1);
    expect(total(p)).toBe(5);
    expect(grid.marcarAccesible(11, 11.5, 13, 13.5, 0)).toBeGreaterThan(0);   // se puede quitar
    mv.buildNav();
    expect(puertas(mv.findPath(10, 12, 14, 12, 0, -1))).toBe(0);
  });

  it('un mapa puede traer sus puertas por posición (MAP.puertas)', () => {
    world.buildWorld(mapa(muro(false), { puertas: [[11.5, 7, 12.5, 9]] }), []);
    expect(puertas(mv.findPath(10, 8, 14, 8, 0, -1))).toBe(1);
  });
});

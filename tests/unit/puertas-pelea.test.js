// Pelea en la puerta: contacto de peana con una puerta y un enemigo a 2″ o menos al otro lado.
import { describe, it, expect, beforeAll } from 'vitest';
import * as world from '../../src/engine/world.js';
import { puede } from '../../src/game/acciones.js';
import { peleaEnPuerta, puertaEnContacto } from '../../src/game/puertas.js';
import { WPN } from '../../src/config.js';

beforeAll(() => world.initMaps());
const muro = acc => [
  { id: 'M1', kind: 'wall', x: 11.75, y: 0, w: 0.5, h: 7, z: 6 },
  { id: 'P', kind: 'wall', x: 11.75, y: 7, w: 0.5, h: 2, z: 6, acc },
  { id: 'M2', kind: 'wall', x: 11.75, y: 9, w: 0.5, h: 7, z: 6 },
];
const build = acc => world.buildWorld({ name: 't', w: 24, h: 16, objectives: [], terrain: muro(acc), spawns: [[[1, 1]], [[23, 15]]] }, []);
const melee = Object.keys(WPN).find(k => WPN[k].type === 'M');
const op = (id, team, x, y, extra = {}) => ({ id, team, x, y, z: 0, alive: true, ready: true, ap: 2, apl: 2, used: [], weapons: [melee], weapon: melee, order: 'engage', ...extra });

describe('Pelea en la puerta', () => {
  it('con un movimiento hecho, pegado a la puerta y un enemigo a 2″ o menos al otro lado: puede combatir', () => {
    build(true);
    const a = op('a', 0, 11.25 - 0.55 + 0.55, 8, { used: ['reposition'] });   // peana (r 0,55) tocando la cara de la puerta
    a.x = 11.75 - 0.551;
    const e = op('e', 1, 12.25 + 0.551 + 1.2, 8);                               // a 1,2″ de peana al otro lado
    const r = peleaEnPuerta(a, [a, e]);
    expect(puertaEnContacto(a)).not.toBeNull();
    expect(r.ok).toBe(true);
    expect(r.objetivos.map(o => o.id)).toEqual(['e']);
    expect(puede(a, 'fight', [a, e]).ok).toBe(true);
  });

  it('no si el enemigo está a más de 2″, si no se ha movido o si no toca la puerta', () => {
    build(true);
    const lejos = op('e', 1, 12.25 + 0.551 + 2.6, 8);
    const a = op('a', 0, 11.75 - 0.551, 8, { used: ['reposition'] });
    expect(peleaEnPuerta(a, [a, lejos]).motivo).toBe('puertaSinEnemigo');
    const cerca = op('e', 1, 12.25 + 0.551 + 1.2, 8);
    expect(peleaEnPuerta({ ...a, used: [] }, [a, cerca]).motivo).toBe('puertaSinMovimiento');
    expect(peleaEnPuerta({ ...a, x: 8 }, [a, cerca]).motivo).toBe('sinPuerta');
    expect(puede({ ...a, x: 8 }, 'fight', [a, cerca]).ok).toBe(false);
  });

  it('un muro normal (sin puerta) no da Pelea en la puerta, ni un enemigo a través de otra parte del muro', () => {
    build(false);
    const a = op('a', 0, 11.75 - 0.551, 8, { used: ['reposition'] });
    const e = op('e', 1, 12.25 + 0.551 + 1.2, 8);
    expect(peleaEnPuerta(a, [a, e]).ok).toBe(false);
    build(true);
    const b = op('b', 0, 11.75 - 0.551, 8.6, { used: ['reposition'] });
    const f = op('f', 1, 12.25 + 0.551 + 1.2, 12, {});   // al otro lado, pero la recta pasa por el muro de al lado
    expect(peleaEnPuerta(b, [b, f]).ok).toBe(false);
  });
});

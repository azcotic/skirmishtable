// Granadas del equipo universal (src/game/granadas.js)
import { beforeEach, describe, expect, it } from 'vitest';
import { registrarComandos } from '../../src/data/teams/index.js';
import { OPS, buildWorld, mkOp } from '../../src/engine/world.js';
import { WPN } from '../../src/config.js';
import { aturdir } from '../../src/engine/efectos.js';
import { SHOT_KINDS, shotsFrom } from '../../src/engine/shots.js';
import { agotada } from '../../src/game/acciones.js';
import { ARMAS, CANT, quedan, repartirGranadas } from '../../src/game/granadas.js';
import { UNIVERSAL } from '../../src/game/equipo.js';
import { objetivosUnica, ponerEfecto, puedeUnica, unicasDe } from '../../src/game/unicas.js';
import { T } from '../../src/i18n/es.js';
import '../../src/ui/unicas.js';

registrarComandos();
let a, b, e, tray;
beforeEach(() => {
  buildWorld({ name: 'test', w: 24, h: 12, objectives: [], terrain: [], spawns: [[[1, 1]], [[23, 11]]] });
  a = mkOp('A1', 0, 'a', 'ad.hechiceroDestino', 5, 5); b = mkOp('A2', 0, 'b', 'ad.combatienteRubrica', 6, 5);
  e = mkOp('B1', 1, 'e', 'ad.combatienteRubrica', 9, 5);
  OPS.length = 0; OPS.push(a, b, e);
  tray = { tp: 1, cp: [2, 2], equipoUniversal: [['granadasEspeciales', 'granadasExplosivas'], []] };
  repartirGranadas(OPS, tray.equipoUniversal);
});
const ven = () => true;

describe('granadas del equipo universal', () => {
  it('ya no están pendientes', () => {
    for (const id of ['granadasEspeciales', 'granadasExplosivas']) expect(UNIVERSAL.find(u => u.id === id).pendiente).toBeUndefined();
  });
  it('solo el bando que las eligió las recibe', () => {
    expect(unicasDe(a)).toContain('granadaHumo');
    expect(unicasDe(e)).not.toContain('granadaHumo');
    expect(a.weapons).toContain(ARMAS.frag);
    expect(e.weapons).not.toContain(ARMAS.perf);
  });
  it('especiales: el comando tiene tantos usos como los elegidos, sumando todos sus agentes', () => {
    expect(puedeUnica(a, 'granadaHumo', OPS, tray).ok).toBe(true);
    a.usos = { granadaHumo: 1 }; b.usos = { granadaAturdidora: 1 };
    expect(quedan(OPS, 0, 'esp')).toBe(CANT - 2);
    expect(puedeUnica(b, 'granadaHumo', OPS, tray)).toEqual({ ok: false, motivo: 'sinGranadas' });
    expect(T.unicas.motivo.sinGranadas).toBeTruthy();
  });
  it('aturdidora: enemigo visible a 6″ o menos; aturde con la regla de Aturdidora', () => {
    expect(objetivosUnica(a, 'granadaAturdidora', OPS, ven).map(o => o.id)).toEqual(['B1']);
    e.x = 20;
    expect(objetivosUnica(a, 'granadaAturdidora', OPS, ven)).toEqual([]);
  });
  it('humo: cubre al lanzador frente a disparos desde más de 2″', () => {
    ponerEfecto(a, 'granadaHumo', a, OPS);
    const tiros = shotsFrom({ x: e.x, y: e.y, z: 0, team: 1, op: e }).filter(s => s.target && s.target.id === a.id);
    expect(tiros.length === 0 || tiros.every(s => s.kind !== 'clear')).toBe(true);
  });
  it('explosivas: armas a distancia con límite compartido de CANT usos', () => {
    expect(WPN[ARMAS.frag].type).toBe('R');
    expect(WPN[ARMAS.frag].rules).toContain('Blast 2"');
    expect(agotada(a, ARMAS.frag)).toBe(false);
    a.usos = { [ARMAS.frag]: 1 }; b.usos = { [ARMAS.perf]: 1 };
    expect(agotada(a, ARMAS.perf)).toBe(true);
    expect(agotada(b, ARMAS.frag)).toBe(true);
    expect(quedan(OPS, 1, 'exp')).toBe(CANT);   // el límite del rival no se toca
  });
  it('aturdir deja al blanco con 1 LPA menos', () => {
    const apl = e.apl;
    expect(aturdir(e, ['Stun'], 1)).toBe(true);
    expect(e.apl).toBe(apl - 1);
  });
});

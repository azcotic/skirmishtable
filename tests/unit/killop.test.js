// Operación de asesinato: nota según los agentes enemigos al empezar (src/game/killop.js), y la puntuación de las
// operaciones críticas automáticas (src/game/misiones.js)
import { describe, expect, it, test } from 'vitest';
import { bonoFinal, faltanParaGrado, gradoDeBajas } from '../../src/game/killop.js';
import { misionNueva, motivoAccion, puntuarFinPI, sumarCrit } from '../../src/game/misiones.js';

describe('grado de bajas', () => {
  it('con 8 enemigos: 2 bajas grado 1, 3 bajas grado 2', () => {
    expect(gradoDeBajas(8, 1)).toBe(0);
    expect(gradoDeBajas(8, 2)).toBe(1);
    expect(gradoDeBajas(8, 3)).toBe(2);
    expect(gradoDeBajas(8, 8)).toBe(5);
    expect(faltanParaGrado(8, 3)).toBe(2);
    expect(faltanParaGrado(8, 8)).toBe(null);
  });
  it('5 y 14 enemigos, y fuera de la tabla', () => {
    expect(gradoDeBajas(5, 3)).toBe(3);
    expect(gradoDeBajas(14, 11)).toBe(4);
    expect(gradoDeBajas(3, 3)).toBe(3);     // se usa la fila de 5
  });
  it('el punto extra del final', () => {
    expect(bonoFinal([3, 2])).toEqual([1, 0]);
    expect(bonoFinal([2, 2])).toEqual([0, 0]);
  });
});

// Operaciones críticas: [operación, marcas, PI, control de los objetivos, PV esperados al final del PI]
const ctl = (...c) => c.map((controla, i) => ({ id: 'ABC'[i], controla }));
test.each([
  ['asegurar', { asegurado: { A: 0, B: 0, C: 1 } }, 2, ctl(null, 1, 1), [2, 1]],   // asegurado sigue aunque no lo controle
  ['asegurar', { asegurado: { A: 0, C: 1 } }, 3, ctl(0, null, 1), [1, 1]],
  ['asegurar', { asegurado: { A: 0 } }, 1, ctl(0, null, null), [0, 0]],              // el 1.er PI no puntúa
  ['transmision', { transmite: ['A', 'B'] }, 2, ctl(1, null, 0), [0, 2]],            // cuenta quién controla al final
  ['transmision', { transmite: ['A', 'C'] }, 4, ctl(0, null, 0), [2, 0]],
  ['saquear', { saqueado: ['A'] }, 2, ctl(0, 0, 0), [0, 0]],                         // Saquear puntúa al momento
  ['orbe', { orbe: 'B' }, 2, ctl(0, 0, 1), [1, 1]],                                  // 1 por objetivo controlado sin el orbe
  ['reiniciar', { inerte: ['A'] }, 3, ctl(0, 0, 1), [1, 1]],                         // los inertes no cuentan
  ['descargar', { descargado: ['C'] }, 3, ctl(0, null, 1), [1, 0]],                  // ni los descargados
  ['datos', { compilados: [2, 1] }, 2, ctl(null, null, null), [1, 0]],               // más compilaciones en el PI 2 o 3
  ['datos', { compilados: [2, 1] }, 4, ctl(null, null, null), [0, 0]],
  ['reclamar', { reclamo: [{ obj: 'A', tipo: 'controlar' }, { obj: 'C', tipo: 'sinRival' }] }, 2, ctl(0, 0, null), [2, 1]],
])('%s al final del PI: %j, PI %i', (op, marcas, tp, control, pv) => {
  expect(puntuarFinPI({ ...misionNueva(), op, ...marcas }, tp, control).pv).toEqual(pv);
});
describe('topes y acciones de misión', () => {
  const hoja = () => [0, 1].map(() => [0, 1, 2, 3].map(() => [0, 0, 0]));
  it('Saquear: máximo 2 PV por PI y 6 en la batalla (contando lo apuntado a mano)', () => {
    const m = { ...misionNueva(), op: 'saquear' }, s = hoja();
    expect([sumarCrit(m, s, 0, 2, 1), sumarCrit(m, s, 0, 2, 1), sumarCrit(m, s, 0, 2, 1)]).toEqual([1, 1, 0]);
    s[0][2][0] = 3;   // 3 a mano en el PI 3: total 5
    expect(sumarCrit(m, s, 0, 4, 2)).toBe(1);
    expect(motivoAccion(m, 'misionSaquear', { tp: 4, team: 0, enRango: ['B'], score: s })).toBe('misionTope');
  });
  it('vetos: PI 1, sin objetivo, ya asegurado, ya saqueado', () => {
    const a = { ...misionNueva(), op: 'asegurar', asegurado: { A: 0 } }, q = { ...misionNueva(), op: 'saquear', saqueado: ['A'] };
    expect(motivoAccion(a, 'misionAsegurar', { tp: 1, team: 0, enRango: ['B'] })).toBe('misionPI1');
    expect(motivoAccion(a, 'misionAsegurar', { tp: 2, team: 0, enRango: [] })).toBe('misionSinObjetivo');
    expect(motivoAccion(a, 'misionAsegurar', { tp: 2, team: 0, enRango: ['A'] })).toBe('misionYaAsegurado');
    expect(motivoAccion(a, 'misionAsegurar', { tp: 2, team: 1, enRango: ['A'] })).toBeNull();
    expect(motivoAccion(q, 'misionSaquear', { tp: 2, team: 1, enRango: ['A'], score: hoja() })).toBe('misionSaqueado');
    expect(motivoAccion(q, 'misionTransmitir', { tp: 2, team: 1, enRango: ['A'] })).toBe('misionOtra');
  });
});
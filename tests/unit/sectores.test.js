// Cada archivo de tests/unit está en exactamente un sector de scripts/sectores.mjs.
import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { SECTORES, NOMBRES, archivoDe, sectorDe, elegir } from '../../scripts/sectores.mjs';

const enDisco = readdirSync(new URL('.', import.meta.url)).filter(f => f.endsWith('.test.js')).sort();

describe('sectores de pruebas', () => {
  it('todo archivo de tests/unit está en exactamente un sector', () => {
    const listados = NOMBRES.flatMap(s => SECTORES[s].archivos.map(n => `${n}.test.js`));
    expect(listados.filter((f, i) => listados.indexOf(f) !== i), 'repetidos').toEqual([]);
    expect(enDisco.filter(f => !listados.includes(f)), 'sin sector').toEqual([]);
    expect(listados.filter(f => !enDisco.includes(f)), 'no existen').toEqual([]);
  });

  it('elige los sectores según lo que cambió', () => {
    expect(sectorDe(archivoDe('link'))).toBe('red');
    expect(elegir(['src/net/link.js']).sectores).toEqual(['red']);
    expect(elegir(['docs/PLAN.md']).sectores).toEqual([]);
    expect(elegir(['src/engine/world.js']).todos).toBe(true);
    expect(elegir(['src/algo-nuevo/x.js']).todos).toBe(true);
  });
});

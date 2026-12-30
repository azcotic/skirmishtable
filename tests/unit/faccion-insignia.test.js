// Modelo insignia de cada comando (retrato de facción): solo nombres, que deben existir en el catálogo.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { COMANDOS } from '../../src/data/teams/index.js';
import { FACCION_INSIGNIA } from '../../src/data/faccion-insignia.js';
import { TTS_TEAMS } from '../../src/data/tts-teams.js';
import { modeloInsignia, conexionLenta, retratoDeFaccion, TAM_CUERPO } from '../../src/view3d/retratos.js';

describe('faccion-insignia', () => {
  it('cada comando tiene un modelo insignia que existe en su equipo del catálogo', () => {
    for (const c of COMANDOS.filter(x => TTS_TEAMS.some(t => t.id === x.id))) {   // los que aún no tienen miniaturas (src/data/sin-modelo.js), no
      expect(typeof FACCION_INSIGNIA[c.id], c.nombre).toBe('string');
      const m = modeloInsignia(c.id);
      expect(m, c.nombre).not.toBeNull();
      expect(m.modelo.name).toBe(FACCION_INSIGNIA[c.id]);
    }
    for (const id of Object.keys(FACCION_INSIGNIA)) expect(TTS_TEAMS.some(t => t.id === id), id).toBe(true);
  });

  it('el archivo solo guarda nombres (nada de enlaces)', () => {
    for (const v of Object.values(FACCION_INSIGNIA)) expect(v).not.toMatch(/https?:|\.(png|jpe?g|obj)/i);
  });

  it('un comando sin insignia no da retrato', async () => {
    expect(modeloInsignia('nada')).toBeNull();
    expect(await retratoDeFaccion('nada')).toBeNull();
    expect(TAM_CUERPO.h).toBeGreaterThan(TAM_CUERPO.w);
  });
});

describe('conexionLenta', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('detecta ahorro de datos y conexiones 2g/3g', () => {
    vi.stubGlobal('navigator', {});
    expect(conexionLenta()).toBe(false);
    vi.stubGlobal('navigator', { connection: { saveData: true, effectiveType: '4g' } });
    expect(conexionLenta()).toBe(true);
    for (const t of ['slow-2g', '2g', '3g']) { vi.stubGlobal('navigator', { connection: { saveData: false, effectiveType: t } }); expect(conexionLenta(), t).toBe(true); }
    vi.stubGlobal('navigator', { connection: { saveData: false, effectiveType: '4g' } });
    expect(conexionLenta()).toBe(false);
  });
});

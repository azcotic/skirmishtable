// Equipos guardados (localStorage, sin DOM) y equipos recomendados de cada comando.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { COMANDOS, comandoPorId, recomendadosDe } from '../../src/data/teams/index.js';
import { todoElEquipo, topeEquipo } from '../../src/game/equipo.js';
import { ASTERISMOS, FORMACIONES } from '../../src/ui/saurios-plan.js';
import {
  CLAVE, MAX_EQUIPOS, validarEquipo, leerEquipos, guardarEquipo, borrarEquipo, renombrarEquipo, equipoPorId, nuevoId,
} from '../../src/game/equiposGuardados.js';

const ctx = { saurios: { asterismos: ASTERISMOS, formaciones: FORMACIONES } };
const memoria = (inicial = {}) => {
  const d = { ...inicial };
  return { d, getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; } };
};
const base = () => {
  const r = recomendadosDe('3352828814')[0];
  const { id, base: b, creado, ...datos } = r;
  return { ...datos, nombre: 'Mi equipo' };
};

describe('recomendados', () => {
  it('hay exactamente 3 por comando (más los de capítulo, de los Ángeles de la Muerte), con id único y textos', () => {
    const ids = new Set();
    for (const c of COMANDOS) {
      const rs = recomendadosDe(c.id);
      expect(rs.filter(r => !r.capitulo).length, c.nombre).toBe(3);
      for (const r of rs) {
        expect(r.id, c.nombre).toMatch(/^recomendado:/);
        expect(ids.has(r.id), r.id).toBe(false); ids.add(r.id);
        expect(r.nombre, r.id).toMatch(/\S/); expect(r.desc, r.id).toMatch(/\S/);
        expect(r.comando).toBe(c.id); expect(r.base).toBe(r.id);
      }
      // distintos en agentes, en sus armas o en su equipo (los de élite llevan siempre a todos sus especialistas)
      expect(new Set(rs.map(r => r.agentes.join() + JSON.stringify([r.faccion, r.equipo]))).size, `${c.nombre}: equipos distintos`).toBe(rs.length);
    }
  });

  it('todos los recomendados de todos los comandos cumplen las reglas de selección', () => {
    for (const c of COMANDOS) for (const r of recomendadosDe(c.id)) {
      const v = validarEquipo(r, ctx);
      expect(v.errores, r.id).toEqual([]);
      expect(v.ok, r.id).toBe(true);
    }
  });

  it('no usan opciones pendientes ni más equipo del permitido', () => {
    for (const c of COMANDOS) for (const r of recomendadosDe(c.id)) {
      expect(r.equipo.length, r.id).toBeLessThanOrEqual(topeEquipo(c, r.agentes));
      const cat = todoElEquipo(c);
      for (const id of r.equipo) expect(cat.find(e => e.id === id).pendiente, `${r.id} ${id}`).toBeFalsy();
      for (const [i, el] of Object.entries(r.faccion)) for (const [eid, oid] of Object.entries(el)) {
        const op = c.elecciones.find(e => e.id === eid).opciones.find(o => o.id === oid);
        expect(op.pendiente, `${r.id} ${i} ${oid}`).toBeFalsy();
      }
    }
  });

  it('Aquelarre Disforme siempre sale con la versión clásica (y también por el id de la versión SM2)', () => {
    expect(recomendadosDe('3348897103')[0].comando).toBe('3348897103');
    expect(recomendadosDe('3352921015')[0].comando).toBe('3348897103');
  });

  it('devuelve copias: tocarlas no cambia los datos', () => {
    const a = recomendadosDe('3348897103')[0];
    a.agentes.push('x'); a.faccion[0].dones = 'zzz'; a.equipo.length = 0;
    const b = recomendadosDe('3348897103')[0];
    expect(b.agentes).not.toContain('x'); expect(b.faccion[0].dones).not.toBe('zzz'); expect(b.equipo.length).toBeGreaterThan(0);
    expect(recomendadosDe('nada')).toEqual([]);
  });
});

describe('validarEquipo', () => {
  it('rechaza lo que no cumple las reglas', () => {
    const ok = base();
    expect(validarEquipo(ok).ok).toBe(true);
    expect(validarEquipo(null).ok).toBe(false);
    expect(validarEquipo({ ...ok, comando: 'zzz' }).errores).toEqual([['comando']]);
    expect(validarEquipo({ ...ok, nombre: '  ' }).errores).toEqual([['nombre']]);
    expect(validarEquipo({ ...ok, agentes: ok.agentes.slice(0, 5) }).errores[0]).toEqual(['faltan', 1]);
    expect(validarEquipo({ ...ok, agentes: [...ok.agentes.slice(0, 5), 'inventado'] }).errores).toEqual([['agente', 'inventado']]);
    expect(validarEquipo({ ...ok, agentes: ['siembramiedos', ...ok.agentes.slice(1)] }).errores.some(e => e[0] === 'requiere')).toBe(true);
    expect(validarEquipo({ ...ok, equipo: ['nada'] }).errores).toEqual([['equipo', 'nada']]);
    expect(validarEquipo({ ...ok, equipo: ['granadasExplosivas', 'granadasExplosivas'] }).ok).toBe(false);
    expect(validarEquipo({ ...ok, granadas: { esp: 3, exp: 0 } }).errores).toEqual([['granadas']]);
    expect(validarEquipo({ ...ok, tacticas: ['a', 'b'] }).errores).toEqual([['tacticas']]);
    expect(validarEquipo({ ...ok, saurios: ['itzl', 'eterna'] }).errores).toEqual([['saurios']]);
  });

  it('revisa las elecciones de facción, las únicas, las tácticas y el plan de los Saurios', () => {
    const ad = recomendadosDe('3348897103')[0];
    const cambia = f => validarEquipo({ ...ad, faccion: f }, ctx);
    expect(cambia({ ...ad.faccion, 0: { dones: 'giro' }, 1: { dones: 'giro' } }).errores).toEqual([['opcionRepetida', 'dones', 'giro']]);
    expect(cambia({ ...ad.faccion, 0: { dones: 'nada' } }).errores).toEqual([['opcion', 'dones', 0]]);
    const sin = { ...ad.faccion }; delete sin[2];
    expect(cambia(sin).errores).toEqual([['falta', 'armasTirador', 2]]);
    const am = recomendadosDe('2272196183')[0];
    expect(validarEquipo({ ...am, tacticas: ['agresivos', 'agresivos'] }, ctx).errores).toEqual([['tacticas']]);
    const sl = recomendadosDe('3272457903')[0];
    expect(validarEquipo({ ...sl, saurios: ['nada', 'eterna'] }, ctx).errores).toEqual([['saurios']]);
    expect(validarEquipo({ ...sl, saurios: [null, null] }, ctx).errores).toEqual([['saurios']]);
  });

  it('cada comando tiene al menos una combinación distinta de la recomendada que falla', () => {
    for (const c of COMANDOS) {
      const r = recomendadosDe(c.id)[0];
      expect(validarEquipo({ ...r, agentes: r.agentes.slice(1) }, ctx).ok, c.nombre).toBe(false);
    }
  });
});

describe('equipos guardados en localStorage', () => {
  let mem;
  beforeEach(() => { mem = memoria(); vi.stubGlobal('localStorage', mem); });
  afterEach(() => vi.unstubAllGlobals());

  it('guarda, lee, renombra y borra', () => {
    expect(leerEquipos()).toEqual([]);
    const r = guardarEquipo({ ...base(), nombre: '  Mi   equipo  ' });
    expect(r.ok).toBe(true);
    expect(r.equipo.id).toMatch(/^e_[a-z0-9]{6}$/);
    expect(r.equipo.nombre).toBe('Mi equipo');
    expect(JSON.parse(mem.d[CLAVE]).v).toBe(1);
    expect(leerEquipos()).toHaveLength(1);
    expect(equipoPorId(r.equipo.id).agentes).toEqual(base().agentes);
    expect(validarEquipo(leerEquipos()[0]).ok).toBe(true);
    expect(renombrarEquipo(r.equipo.id, 'Otro').ok).toBe(true);
    expect(leerEquipos()[0].nombre).toBe('Otro');
    expect(renombrarEquipo(r.equipo.id, '   ').ok).toBe(false);
    expect(renombrarEquipo('e_nada', 'x').motivo).toBe('noExiste');
    expect(borrarEquipo('e_nada').ok).toBe(false);
    expect(borrarEquipo(r.equipo.id).ok).toBe(true);
    expect(leerEquipos()).toEqual([]);
  });

  it('no guarda un equipo inválido', () => {
    const r = guardarEquipo({ ...base(), agentes: ['visionario'] });
    expect(r.ok).toBe(false); expect(r.motivo).toBe('invalido'); expect(r.errores.length).toBeGreaterThan(0);
    expect(mem.d[CLAVE]).toBeUndefined();
  });

  it('respeta el límite de equipos', () => {
    for (let i = 0; i < MAX_EQUIPOS; i++) expect(guardarEquipo({ ...base(), nombre: 'E' + i }).ok).toBe(true);
    expect(new Set(leerEquipos().map(e => e.id)).size).toBe(MAX_EQUIPOS);
    expect(guardarEquipo(base())).toMatchObject({ ok: false, motivo: 'lleno' });
    const id = leerEquipos()[0].id;
    expect(borrarEquipo(id).ok).toBe(true);
    expect(guardarEquipo(base()).ok).toBe(true);
  });

  it('nuevoId evita los usados', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValueOnce(0.5).mockReturnValue(0.25);
    const a = nuevoId([]); const b = nuevoId([a]);
    expect(b).not.toBe(a); spy.mockRestore();
  });

  it('un JSON roto o de otra versión se ignora sin borrarlo ni pisarlo', () => {
    for (const crudo of ['{no es json', JSON.stringify({ v: 2, equipos: [{ id: 'x' }] }), JSON.stringify([1, 2]), JSON.stringify({ v: 1 })]) {
      mem.d[CLAVE] = crudo;
      expect(leerEquipos()).toEqual([]);
      expect(guardarEquipo(base())).toMatchObject({ ok: false, motivo: 'version' });
      expect(borrarEquipo('x').ok).toBe(false);
      expect(mem.d[CLAVE]).toBe(crudo);
    }
  });

  it('ignora entradas sin la forma básica', () => {
    mem.d[CLAVE] = JSON.stringify({ v: 1, equipos: [null, 5, { id: 'a' }, { id: 'e_1', nombre: 'Bien', comando: '3352828814', agentes: [] }] });
    expect(leerEquipos().map(e => e.id)).toEqual(['e_1']);
  });

  it('un equipo guardado que deja de ser válido se detecta al validar', () => {
    const r = guardarEquipo(base());
    const lista = JSON.parse(mem.d[CLAVE]); lista.equipos[0].agentes[1] = 'ya_no_existe'; mem.d[CLAVE] = JSON.stringify(lista);
    expect(validarEquipo(leerEquipos().find(e => e.id === r.equipo.id)).ok).toBe(false);
  });
});

describe('cuando localStorage falla', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin localStorage la app sigue funcionando', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(leerEquipos()).toEqual([]);
    expect(guardarEquipo(base())).toMatchObject({ ok: false, motivo: 'almacenamiento' });
    expect(borrarEquipo('x').ok).toBe(false); expect(renombrarEquipo('x', 'y').ok).toBe(false);
  });

  it('acceder a localStorage lanza (almacenamiento bloqueado)', () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
    try {
      expect(leerEquipos()).toEqual([]);
      expect(guardarEquipo(base())).toMatchObject({ ok: false, motivo: 'almacenamiento' });
    } finally { delete globalThis.localStorage; }
  });

  it('getItem lanza', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('x'); }, setItem() {} });
    expect(leerEquipos()).toEqual([]);
    expect(guardarEquipo(base()).ok).toBe(false);
  });

  it('setItem lanza (almacenamiento lleno): nada se pierde y se avisa', () => {
    const m = memoria();
    vi.stubGlobal('localStorage', { getItem: m.getItem, setItem() { throw new Error('QuotaExceededError'); } });
    expect(guardarEquipo(base())).toMatchObject({ ok: false, motivo: 'almacenamiento' });
    m.d[CLAVE] = JSON.stringify({ v: 1, equipos: [{ id: 'e_1', nombre: 'A', comando: '3352828814', agentes: [] }] });
    expect(borrarEquipo('e_1')).toMatchObject({ ok: false, motivo: 'almacenamiento' });
    expect(renombrarEquipo('e_1', 'B')).toMatchObject({ ok: false, motivo: 'almacenamiento' });
    expect(leerEquipos()).toHaveLength(1);
  });
});

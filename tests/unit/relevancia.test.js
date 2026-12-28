import { describe, it, expect } from 'vitest';
import { relevancia } from '../../src/ui/relevancia.js';

const ok = { ok: true };
const no = motivo => ({ ok: false, motivo });
// agente apostado, libre, con arma de distancia, sin blanco y con todo legal
const base = (o = {}) => ({
  listo: true, oculto: false, trabado: false, armaDistancia: true, apuntando: false, conBlanco: false, nArmas: 1, habilidades: 0, objetos: 0,
  orden: { fija: false },
  legal: { reposition: ok, dash: ok, fallBack: no('sinEnemigoEnZona'), charge: ok, shoot: ok, fight: no('sinEnemigo') },
  ...o,
});
const ids = r => r.botones.map(b => b.id);
const estado = (r, id) => (r.botones.find(b => b.id === id) || {}).estado;

describe('relevancia de los botones del abanico', () => {
  it('libre y sin blanco: Apuntar es el principal; Mover, Cargar y Orden acompañan; Fin siempre', () => {
    const r = relevancia(base());
    expect(r.principal).toBe('apuntar');
    expect(ids(r)).toEqual(['apuntar', 'mover', 'cargar', 'orden']);
    expect(r.fin).toBe(true);
    expect(ids(r)).not.toContain('disparar');   // Disparar solo con Apuntar elegido
    expect(ids(r)).not.toContain('combatir');
  });

  it('oculto: sin Apuntar, Disparar, Combatir ni Cargar; sí Mover y Orden', () => {
    const r = relevancia(base({ oculto: true, conBlanco: true }));
    expect(ids(r)).toEqual(['mover', 'orden']);
    expect(r.principal).toBe('mover');
  });

  it('con blanco elegido sale Disparar y pasa a ser el principal', () => {
    const r = relevancia(base({ apuntando: true, conBlanco: true }));
    expect(r.principal).toBe('disparar');
    expect(ids(r)).not.toContain('apuntar');   // un solo botón: Disparar ocupa el sitio de Apuntar
  });

  it('apuntado pero oculto: Disparar no sale', () => {
    expect(ids(relevancia(base({ oculto: true, conBlanco: true })))).not.toContain('disparar');
  });

  it('trabado: Combatir es el principal; no hay Apuntar, Disparar ni Cargar; Mover ofrece Retroceder', () => {
    const r = relevancia(base({ trabado: true, legal: { reposition: no('enZonaDeControl'), dash: no('enZonaDeControl'), fallBack: ok, charge: no('yaEnZona'), shoot: no('enZonaDeControl'), fight: ok } }));
    expect(r.principal).toBe('combatir');
    expect(ids(r)).toEqual(['combatir', 'mover', 'orden']);
    expect(r.mover.map(m => m.id)).toEqual(['fallBack']);
  });

  it('trabado y oculto: puede Combatir (ocultarse solo impide Disparar y Cargar)', () => {
    const r = relevancia(base({ trabado: true, oculto: true, legal: { fallBack: ok, fight: ok, shoot: no('enZonaDeControl'), reposition: no('enZonaDeControl'), dash: no('enZonaDeControl') } }));
    expect(ids(r)).toContain('combatir');
  });

  it('Mover y Correr son un solo botón con dos opciones', () => {
    const r = relevancia(base());
    expect(ids(r).filter(i => i === 'mover')).toHaveLength(1);
    expect(r.mover).toEqual([{ id: 'reposition', estado: 'ok' }, { id: 'dash', estado: 'ok' }]);
  });

  it('una opción ya hecha desaparece; si no hay opciones, no hay botón Mover', () => {
    const r = relevancia(base({ legal: { reposition: no('yaHecha'), dash: ok, charge: no('yaSeMovio'), shoot: ok } }));
    expect(r.mover.map(m => m.id)).toEqual(['dash']);
    expect(ids(r)).not.toContain('cargar');
    expect(ids(relevancia(base({ legal: { reposition: no('yaHecha'), dash: no('yaHecha'), shoot: ok } })))).not.toContain('mover');
  });

  it('PA insuficientes: lo que aplica queda atenuado, no desaparece', () => {
    const sinPA = no('sinPA');
    const r = relevancia(base({ legal: { reposition: sinPA, dash: sinPA, charge: sinPA, shoot: sinPA, fight: sinPA } }));
    expect(estado(r, 'mover')).toBe('atenuado');
    expect(estado(r, 'cargar')).toBe('atenuado');
    expect(estado(r, 'apuntar')).toBe('atenuado');
    expect(r.mover.every(m => m.estado === 'atenuado')).toBe(true);
    expect(r.fin).toBe(true);
  });

  it('sin arma de distancia no hay Apuntar', () => {
    expect(ids(relevancia(base({ armaDistancia: false })))).not.toContain('apuntar');
  });

  it('el botón Arma solo con más de un arma', () => {
    expect(ids(relevancia(base({ nArmas: 1 })))).not.toContain('arma');
    expect(ids(relevancia(base({ nArmas: 3 })))).toContain('arma');
  });

  it('el botón Habilidad solo si hay algo activable; Objetos solo con equipo usable', () => {
    const sin = ids(relevancia(base()));
    expect(sin).not.toContain('habilidad'); expect(sin).not.toContain('objetos');
    const con = ids(relevancia(base({ habilidades: 2, objetos: 1 })));
    expect(con).toContain('habilidad'); expect(con).toContain('objetos');
  });

  it('sin reglas de órdenes no hay botón Orden; con la orden fija sale atenuado', () => {
    expect(ids(relevancia(base({ orden: null })))).not.toContain('orden');
    expect(estado(relevancia(base({ orden: { fija: true } })), 'orden')).toBe('atenuado');
  });

  it('Cargar solo si las reglas de la partida lo tienen', () => {
    const legal = base().legal; delete legal.charge;
    expect(ids(relevancia(base({ legal })))).not.toContain('cargar');
  });

  it('agente ya usado o sin datos: nada, ni Fin', () => {
    expect(relevancia(base({ listo: false }))).toEqual({ botones: [], principal: null, mover: [], fin: false });
    expect(relevancia(null).botones).toEqual([]);
  });

  it('el principal va primero y es siempre una acción posible si la hay', () => {
    const r = relevancia(base({ legal: { reposition: no('sinPA'), dash: no('sinPA'), shoot: ok } }));
    expect(r.principal).toBe('apuntar');
    expect(r.botones[0].id).toBe('apuntar');
  });
});

import { controlaAtacante } from '../../src/ui/relevancia.js';
describe('quién ve el abanico y el botón de confirmar del duelo', () => {
  // puedeControlar = mayControl (en línea: solo el agente de tu asiento y conectado); esIA; motivoNoActua = reglas de turno
  const caso = (nombre, e, espera) => it(nombre, () => expect(controlaAtacante(e)).toBe(espera));
  caso('en línea, mi agente en mi activación: sí', { puedeControlar: true, esIA: false, motivoNoActua: null }, true);
  caso('en línea, el agente del oponente dispara: el que defiende no lo ve', { puedeControlar: false, esIA: false, motivoNoActua: null }, false);
  caso('en línea, mi agente pero no es mi turno: no', { puedeControlar: true, esIA: false, motivoNoActua: 'No es el turno de tu bando' }, false);
  caso('en línea, sin conexión (no controla): no', { puedeControlar: false, esIA: false, motivoNoActua: null }, false);
  caso('contra la computadora, mi agente: sí', { puedeControlar: true, esIA: false, motivoNoActua: null }, true);
  caso('contra la computadora, ataca la computadora: nunca', { puedeControlar: true, esIA: true, motivoNoActua: 'Es de la computadora' }, false);
  caso('contra la computadora, aunque esté jugando (sin motivo de turno): nunca', { puedeControlar: true, esIA: true, motivoNoActua: null }, false);
  caso('dos jugadores en un dispositivo, bando que activa: sí', { puedeControlar: true, esIA: false, motivoNoActua: null }, true);
  caso('dos jugadores en un dispositivo, el bando que no activa: no', { puedeControlar: true, esIA: false, motivoNoActua: 'Termina primero otro agente' }, false);
  caso('sin datos: no', undefined, false);
});

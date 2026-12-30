/**
 * La campaña del Red Terror: los ANJ (agentes no jugador), sus armas y la misión, como números. Fuente: el pack oficial de GW
 * «Joint Ops: Terror on Devlan» (mayo de 2026, en inglés: la versión en español aún no tiene archivo). Los términos en español
 * (ANJ, comportamiento, criterio de amenaza) salen de los demás packs de GW contra el entorno. Las reglas, en src/pve/anj.js y juego.js.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: 'R', atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: 'M', atk, hit, dmgN, dmgC, rules });

export const ID_TERROR = 'pve.terror';
export const comandoTerror = {
  id: ID_TERROR, nombre: 'Red Terror', prefijo: 'td', anj: true, arquetipos: [], reglasFaccion: [], ardides: { estrategia: [], tiroteo: [] },
  armas: {
    cola:       R('Pinza de cola', 4, 3, 4, 5, ['Range 3"', 'Seek']),
    fauces:     M('Espolones afilados y fauces', 6, 3, 4, 6, ['Swallow Whole*']),
    espolones:  M('Espolones afilados', 6, 4, 4, 6),                              // al acecho: solo contraataca
    perforacarnes: R('Perforacarnes', 4, 4, 3, 4),
    colmillos:  M('Garras y colmillos', 3, 4, 2, 3),
    enjambre:   M('Garras y colmillos', 5, 4, 1, 2),
  },
  agentes: {
    terror:     { nombre: 'Red Terror', apl: 2, move: 6, save: 4, wounds: 30, peana: 100, armas: ['fauces', 'cola'], palabras: ['terror'] },
    termagante: { nombre: 'Termagante', apl: 2, move: 6, save: 5, wounds: 7, peana: 28, armas: ['perforacarnes', 'colmillos'], palabras: ['termagante'] },
    devoradores: { nombre: 'Enjambre de Devoradores', apl: 2, move: 6, save: 5, wounds: 10, peana: 40, armas: ['enjambre'], palabras: ['devoradores'] },
  },
  composicion: { selecciones: 1 }, plantilla: ['terror'], ejemplos: [], recomendados: [],
};
export const ARMAS_TERROR = { caza: ['td.fauces', 'td.cola'], acecho: ['td.espolones'] };

// Las misiones de la campaña. cartas: qué hace cada carta del mazo de activación (1 a 13)
//   termagante: activa uno apostado (si no hay ninguno en la mesa, `si no`) · llega: despliega uno · terror: activa al Red Terror
//   (vuelve: si ya está en la mesa, primero pasa a acechar)
export const MISIONES_PVE = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ n, lista: n === 3 }));
export const MISION = {
  3: { mapa: 'devlan3', cartas: [
    { de: 1, a: 4, hace: 'termagante' }, { de: 5, a: 6, hace: 'llega' }, { de: 7, a: 11, hace: 'terror' }, { de: 12, a: 13, hace: 'terror', vuelve: true }] },
};
export const cartaDe = (mision, c) => MISION[mision].cartas.find(k => c >= k.de && c <= k.a);
export const MAX_TERMAGANTES = 10;

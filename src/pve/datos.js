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
    perforavoraz: R('Perforacarnes', 4, 4, 3, 4, ['Balanced']),                  // en Pesadilla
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
//   termagante: activa uno apostado (o al Enjambre) · dos: activa dos termagantes · llega: despliega uno · terror: activa al Red Terror
//   (llegaSiNo: si no hay ninguno en la mesa, llega uno · vuelve: si el Red Terror ya está en la mesa, primero pasa a acechar)
//   · tunel: llega uno junto a una boca de túnel sin sellar (fino: dispara con un arma Equilibrada)
//   (furia: con 1 PA más y puede Combatir dos veces)
// llegan: las zonas por donde entran los termagantes, si no son todas
// aparte: cartas que empiezan en otro mazo (Búsqueda o Emboscada) · caprichoso: el Red Terror se retira cuando hace caer a uno de los tuyos
// En la app salen como episodios seguidos (de la 7 se pasa a la 8, se gane o se pierda); n es el número de la misión oficial.
export const MISIONES_PVE = [1, 2, 3, 4, 6, 5, 7, 8, 9].map((n, i) => ({ n, episodio: i + 1 }));
export const siguienteMision = n => (MISIONES_PVE[MISIONES_PVE.findIndex(m => m.n === n) + 1] || {}).n || null;
export const misionAnterior = n => (MISIONES_PVE[MISIONES_PVE.findIndex(m => m.n === n) - 1] || {}).n || null;
export const MISION = {
  1: { mapa: 'devlan1', aparte: [], cartas: [
    { de: 1, a: 7, hace: 'termagante', fino: true }, { de: 8, a: 10, hace: 'dos' }, { de: 11, a: 13, hace: 'llega' }] },
  2: { mapa: 'devlan2', caprichoso: true, aparte: [11, 12, 13], cartas: [
    { de: 1, a: 5, hace: 'termagante' }, { de: 6, a: 7, hace: 'dos' }, { de: 8, a: 10, hace: 'tunel' }, { de: 11, a: 13, hace: 'terror' }] },
  6: { mapa: 'devlan6', aparte: [8, 9, 10, 11, 12, 13], cartas: [
    { de: 1, a: 4, hace: 'termagante' }, { de: 5, a: 7, hace: 'dos' }, { de: 8, a: 13, hace: 'terror' }] },
  3: { mapa: 'devlan3', caprichoso: true, aparte: [], cartas: [
    { de: 1, a: 4, hace: 'termagante', llegaSiNo: true }, { de: 5, a: 6, hace: 'llega' }, { de: 7, a: 11, hace: 'terror' }, { de: 12, a: 13, hace: 'terror', vuelve: true }] },
  4: { mapa: 'devlan4', aparte: [8, 9, 10, 11, 12, 13], cartas: [
    { de: 1, a: 3, hace: 'termagante' }, { de: 4, a: 5, hace: 'dos' }, { de: 6, a: 7, hace: 'llega' }, { de: 8, a: 13, hace: 'terror' }] },
  5: { mapa: 'devlan5', aparte: [10, 11, 12, 13], cartas: [
    { de: 1, a: 4, hace: 'termagante' }, { de: 5, a: 6, hace: 'dos' }, { de: 7, a: 13, hace: 'terror' }] },
  7: { mapa: 'devlan7', aparte: [], llegan: [1, 2, 3], cartas: [
    { de: 1, a: 2, hace: 'termagante' }, { de: 3, a: 4, hace: 'dos' }, { de: 5, a: 6, hace: 'llega' }, { de: 7, a: 12, hace: 'terror' }, { de: 13, a: 13, hace: 'terror', furia: true }] },
  8: { mapa: 'devlan8', aparte: [], cartas: [
    { de: 1, a: 4, hace: 'termagante' }, { de: 5, a: 6, hace: 'dos' }, { de: 7, a: 13, hace: 'terror' }] },
  9: { mapa: 'devlan9', aparte: [], cartas: [
    { de: 1, a: 4, hace: 'termagante' }, { de: 5, a: 6, hace: 'dos' }, { de: 7, a: 13, hace: 'terror' }] },
};
// Misión 1: cuántos salen de golpe con la carta 1. Misión 6: cuánta LPA más que los ANJ hace falta en la zona donde se juntan los tuyos
export const OLEADA = 10, VENTAJA = 4;
// Misión 9: los puntos de inflexión que hay que aguantar y las opciones de equipo que se llevan
export const AGUANTAR = 4, EQUIPO_EXTRA = 2;
// Misión 8: el daño de bombardeo que hace falta, el de un solo golpe que deja al Red Terror más torpe y a cuánto se coloca la baliza
export const DANO_BOMBAS = 35, GOLPE_FUERTE = 8, ALCANCE_BALIZA = 3;
// Misión 7: el foso donde se esconde (zona de los ANJ), lo que pierde para siempre con cada ficha (1D6 más esto) y las cartas que nunca se quitan
export const FOSO = 4, PIERDE_MAS = 4, CARTAS_FIJAS = [1, 13];
export const cartaDe = (mision, c) => MISION[mision].cartas.find(k => c >= k.de && c <= k.a);
export const MAX_TERMAGANTES = 10;
// Misión 4: las cartas de Búsqueda que descubren una guarida
export const CARTAS_GUARIDA = [9, 11, 13];
/**
 * Dificultad: 0 las reglas oficiales · 1 y 2 con las dos palancas que da el pack (más ANJ cada vez que llegan y más heridas del Red
 * Terror, de 5 en 5) y algo propio: en la misión 3 ya hay termagantes esperando en cada zona; en Pesadilla, además, sus armas son
 * Equilibradas y el Red Terror no se retira al hacer caer a uno de los tuyos.
 */
export const DIFICULTADES = [{ mas: 0, heridas: 30 }, { mas: 1, heridas: 35 }, { mas: 2, heridas: 40, voraz: true }];
export const DIFICULTAD_INICIAL = 1;

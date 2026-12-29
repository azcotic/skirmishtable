/**
 * Las lecciones de «Aprender a jugar» (docs/PLAN-TUTORIAL.md): solo datos. Los textos están en T.tutorial.lecciones[id] (src/i18n/es.js), un
 * mensaje por paso y en el mismo orden. Las monta y las hace avanzar src/tutorial/guion.js.
 *
 *   mapa, vista: { x, y, s }       el mapa y el trozo que se ve (centro en pulgadas y zoom)
 *   agentes: [{ id, tipo, x, y, … }]   id A… = tuyos, B… = rivales; lo demás se copia encima del agente
 *   sel: id elegido al empezar · dados: los D6 que saldrán, en orden (primero los de quien ataca)
 *   pasos: { foco, luz, hecho, pausa }
 *     foco   lo único que se puede tocar: { op } un agente, { punto: [x, y] } un sitio del mapa, { sel } un botón (selector CSS)
 *     luz    más cosas sin velo, que no se tocan (mismo formato)
 *     hecho  (c) => true cuando el paso está cumplido. c: { op(id), sel, drag, hay(selector) }
 *     pausa  ms antes de pasar al siguiente, para ver lo que ocurrió
 */
const MARINE = '2272196183', ORKO = '3348911404';
export const COMANDOS = [MARINE, ORKO];
const uso = (id, a) => c => c.op(id).used.includes(a);
const elegido = id => c => !!c.sel && c.sel.id === id;
const ruta = c => !!(c.drag && c.drag.valid && c.drag.path);
const SI = '#acciones [data-esp="si"]', MOVER = '#acciones [data-sub="mover"]', CARGAR = '#acciones [data-press="mv-charge"]', COMBATIR = '#acciones [data-press="fightbtn"]';
// un claro junto al borde del mapa, sin nada en medio
const X = 27, VISTA = { x: 25.5, y: 9, s: 1.65 };
const lejos = { id: 'B1', tipo: 'orkorraso', x: 3, y: 19 };      // hace falta un rival en la mesa, aunque no se vea

export const LECCIONES = [
  { id: 'paso', bloque: 0, mapa: 'v1', vista: VISTA,
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 6 }, lejos],
    pasos: [
      { foco: { op: 'A1' }, hecho: elegido('A1') },
      { foco: { sel: MOVER }, luz: [{ op: 'A1' }], hecho: c => c.hay('#acciones [data-press="mv-reposition"]') },
      { foco: { sel: '#acciones [data-press="mv-reposition"]' }, luz: [{ op: 'A1' }], hecho: c => !c.hay('#acciones [data-press="mv-reposition"]') },
      { foco: { punto: [X, 11] }, luz: [{ op: 'A1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { punto: [X, 11] }], hecho: uso('A1', 'reposition'), pausa: 1500 },
    ] },
  { id: 'pa', bloque: 0, mapa: 'v1', vista: VISTA, sel: 'A1',
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 4.5 }, lejos],
    pasos: [
      { foco: { punto: [X, 13] }, luz: [{ op: 'A1' }, { sel: '#agentesel' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ sel: '#acciones .de-info' }, { op: 'A1' }, { punto: [X, 13] }], hecho: uso('A1', 'dash'), pausa: 1700 },
      { foco: { sel: '#acciones [data-revertir]' }, luz: [{ sel: '#agentesel' }, { op: 'A1' }], hecho: c => !c.op('A1').used.length, pausa: 900 },
    ] },
  { id: 'carga', bloque: 0, mapa: 'v1', vista: VISTA,
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 5 }, { id: 'B1', tipo: 'orkorraso', x: X, y: 13.4 }],
    pasos: [
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }], hecho: elegido('A1') },
      { foco: { sel: CARGAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.tipoMov === 'charge' },
      { foco: { punto: [X, 11.9] }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { op: 'B1' }, { punto: [X, 11.9] }], hecho: uso('A1', 'charge'), pausa: 1500 },
    ] },
  { id: 'espada', bloque: 0, mapa: 'v1', vista: { ...VISTA, s: 2 }, sel: 'A1',
    // el marine: dos críticos y un normal; el orko: un solo golpe
    dados: [6, 6, 4, 2, 1, 4, 2, 1, 1],
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 8, ap: 2, used: ['charge'] }, { id: 'B1', tipo: 'orkorraso', x: X, y: 9.5 }],
    pasos: [
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: c => !!c.blanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay('.pelea') },
      { foco: { sel: '.pelea.tu-turno .pl-b[data-b="golpe"]' }, luz: [{ sel: '.pelea .pl-mitad.ali .pl-dados' }, { sel: '.pelea .pl-mitad.ene' }], hecho: c => c.vidaDuelo('ene') < 10 && !c.hay('.pelea.tu-turno') },
      { foco: { sel: '.pelea.tu-turno .pl-b[data-b="golpe"]' }, luz: [{ sel: '.pelea' }], hecho: c => c.hay('.pelea.terminada') },
      { foco: { sel: '.pelea.terminada .pl-b' }, luz: [{ sel: '.pelea' }], hecho: c => !c.hay('.pelea'), pausa: 700 },
    ] },
];
export const leccion = id => LECCIONES.find(l => l.id === id) || null;

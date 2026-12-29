/**
 * Las lecciones de «Aprender a jugar» (docs/PLAN-TUTORIAL.md): solo datos. Los textos están en T.tutorial.lecciones[id] (src/i18n/es.js), un
 * mensaje por paso y en el mismo orden. Las monta y las hace avanzar src/tutorial/guion.js.
 *
 *   mapa, vista: { x, y, s }       el mapa y el trozo que se ve (centro en pulgadas y zoom)
 *   agentes: [{ id, tipo, x, y, … }]   id A… = tuyos, B… = rivales; lo demás se copia encima del agente
 *   pm: [tuyos, suyos] puntos de mando (sin ellos no se ofrece ningún ardid) · expuesto: true enseña el aviso «Te disparan…» al mover
 *   sel: id elegido al empezar · dados: los D6 que saldrán, en orden (primero los de quien ataca)
 *   pasos: { foco, luz, tambien, zonas, etiquetas, turno, hecho, pausa }
 *     foco   lo único que se puede tocar: { op } un agente, { punto: [x, y] } un sitio del mapa, { sel } un botón (selector CSS),
 *            { zona: true } cualquier sitio al que llegue con una acción
 *     tambien  otro foco que también se puede tocar, sin aro
 *     luz    más cosas sin velo, que no se tocan (mismo formato)
 *     zonas  'uno' | 'ambas': hasta dónde llega caminando (azul) y corriendo (morado), pintado mientras dure el paso
 *     etiquetas  [[[x, y], clave]]: letreros sobre el mapa (T.tutorial.etiquetas)
 *     turno  empieza otro turno: tus agentes vuelven a tener todos sus PA
 *     rival  [de, a]: al empezar el paso, ese rival dispara a ese agente tuyo
 *     abre   'ardides': al empezar el paso se abre la pantalla de ardides de la fase de estrategia
 *     hecho  (c) => true cuando el paso está cumplido. c: { op(id), sel, drag, hay(selector) }
 *     pausa  ms antes de pasar al siguiente, para ver lo que ocurrió
 */
const MARINE = '2272196183', ORKO = '3348911404';
export const COMANDOS = [MARINE, ORKO];
const uso = (id, a) => c => c.op(id).used.includes(a);
const elegido = id => c => !!c.sel && c.sel.id === id;
const ruta = c => !!(c.drag && c.drag.valid && c.drag.path);
const SI = '#acciones [data-esp="si"]', MOVER = '#acciones [data-sub="mover"]', CARGAR = '#acciones [data-press="mv-charge"]', COMBATIR = '#acciones [data-press="fightbtn"]', FIN = '#acciones [data-press="endact"]';
const APUNTAR = '#acciones [data-press="tgtbtn"]', DISPARAR = '#acciones [data-press="shootbtn"]', ORDEN = '#acciones [data-press="ordbtn"]', AVISO = '#acciones [data-esp="expuesto"]', SIGUE = '#escenacombate .ec-seguir';
// el duelo: golpear o bloquear con el dado que ya viene elegido, y cerrarlo
const GOLPE = '.pelea.tu-turno .pl-b[data-b="golpe"]', BLOQUEO = '.pelea.tu-turno .pl-b[data-b="bloqueo"]', DUELO = [{ sel: '.pelea .pl-mitad.ali .pl-dados' }, { sel: '.pelea .pl-mitad.ene' }];
const golpea = vida => ({ foco: { sel: GOLPE }, luz: DUELO, hecho: c => c.vidaDuelo('ene') <= vida });
const remata = { foco: { sel: GOLPE }, luz: [{ sel: '.pelea' }], hecho: c => c.hay('.pelea.terminada') };
const cierraDuelo = { foco: { sel: '.pelea.terminada .pl-b' }, luz: [{ sel: '.pelea' }], hecho: c => !c.hay('.pelea'), pausa: 700 };
// la escena de un disparo: se ve entera y se cierra con «Continuar»
const cierraTiro = { foco: { sel: SIGUE }, luz: [{ sel: '#escenacombate' }], hecho: c => !c.hay('body.en-combate'), pausa: 900 };
const conEscena = c => c.hay('body.en-combate ' + SIGUE);
// un claro junto al borde del mapa, sin nada en medio
const X = 27, P1 = [25.8, 10], P2 = [28, 13.2], VISTA = { x: 25.5, y: 9, s: 1.65 };
// junto a la barricada del centro: de lado te ven, detrás no; y el sitio desde el que se ve a quien se esconde detrás
const DE_LADO = [20.3, 13.1], DETRAS = [19.1, 15.3], ANGULO = [20.4, 12.4];
const lejos = { id: 'B1', tipo: 'orkorraso', x: 3, y: 19 };      // hace falta un rival en la mesa, aunque no se vea

export const LECCIONES = [
  { id: 'paso', bloque: 0, mapa: 'v1', vista: VISTA,
    // el rival ya se activó: así los tres turnos son tuyos
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 5 }, { ...lejos, ready: false }],
    pasos: [
      { foco: { op: 'A1' }, hecho: elegido('A1') },
      { foco: { sel: MOVER }, luz: [{ op: 'A1' }], hecho: c => c.hay('#acciones [data-press="mv-reposition"]') },
      { foco: { sel: '#acciones [data-press="mv-reposition"]' }, luz: [{ op: 'A1' }], hecho: c => !c.hay('#acciones [data-press="mv-reposition"]') },
      { foco: { punto: P1 }, luz: [{ op: 'A1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { punto: P1 }], hecho: uso('A1', 'reposition'), pausa: 1500 },
      { foco: { sel: FIN }, luz: [{ op: 'A1' }], hecho: c => !c.op('A1').ready, pausa: 700 },
      { turno: true, foco: { op: 'A1' }, hecho: elegido('A1') },
      { foco: { punto: P2 }, luz: [{ op: 'A1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { punto: P2 }], hecho: uso('A1', 'reposition'), pausa: 1500 },
      { foco: { sel: FIN }, luz: [{ op: 'A1' }], hecho: c => !c.op('A1').ready, pausa: 700 },
      { turno: true, foco: { op: 'A1' }, hecho: elegido('A1') },
      { foco: { zona: true }, zonas: 'uno', luz: [{ op: 'A1' }], hecho: ruta },
      { foco: { sel: SI }, tambien: { zona: true }, zonas: 'uno', luz: [{ op: 'A1' }], hecho: uso('A1', 'reposition'), pausa: 1500 },
    ] },
  { id: 'pa', bloque: 0, mapa: 'v1', vista: VISTA, sel: 'A1',
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 4.5 }, lejos],
    pasos: [
      { foco: { punto: [X, 12.8] }, luz: [{ op: 'A1' }, { sel: '#agentesel' }], zonas: 'ambas', etiquetas: [[[24.5, 7], 'uno'], [[24.5, 11.9], 'dos']], hecho: ruta },
      { foco: { sel: SI }, luz: [{ sel: '#acciones .de-info' }, { op: 'A1' }, { punto: [X, 12.8] }], zonas: 'ambas', etiquetas: [[[24.5, 7.2], 'camina'], [[24.5, 11.9], 'corre']], hecho: uso('A1', 'dash'), pausa: 1700 },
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
  { id: 'bloquear', bloque: 0, mapa: 'v1', vista: { ...VISTA, s: 2 }, sel: 'A1',
    // el Noble saca un crítico que te mataría; tú, un crítico para pararlo y dos normales para rematarlo
    dados: [6, 5, 4, 2, 1, 6, 1, 2, 2, 1],
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 8, wounds: 6 }, { id: 'B1', tipo: 'noble', x: X, y: 9.5, wounds: 8 }],
    pasos: [
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }, { sel: '#agentesel' }], hecho: c => !!c.blanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay('.pelea') },
      { foco: { sel: BLOQUEO }, luz: DUELO, hecho: c => c.hay('.pelea.tu-turno') && c.dadosDuelo('ene') === 0 && c.dadosDuelo('ali') === 2 },
      golpea(4), remata, cierraDuelo,
    ] },
  { id: 'doctrina', bloque: 1, mapa: 'v1', vista: { ...VISTA, s: 2 }, pm: [1, 0],
    // dos fallos iguales: la doctrina repite uno, que sale crítico
    dados: [6, 4, 2, 2, 1, 5, 1, 1, 2, 6],
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 8 }, { id: 'B1', tipo: 'orkorraso', x: X, y: 9.5 }],
    pasos: [
      { abre: 'ardides', foco: { sel: '#inicio .ar-usar' }, luz: [{ sel: '#inicio .ar-det' }, { sel: '#inicio .ar-pm' }, { sel: '#inicio .ar-carta.elegida' }], hecho: c => c.hay('[data-v="doc:asalto"]') },
      { foco: { sel: '[data-v="doc:asalto"]' }, luz: [{ sel: '#inicio .ar-var' }], hecho: c => c.hay('[data-v="doc:asalto"].activa') },
      { foco: { sel: '#pantardidesok' }, luz: [{ sel: '#inicio .ar-det' }], hecho: c => !c.hay('#inicio:not([hidden])') },
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }], hecho: elegido('A1') },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: c => !!c.blanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay('dialog#tirada[open] .topc') },
      { foco: { sel: 'dialog#tirada[open] .topc' }, luz: [{ sel: 'dialog#tirada[open]' }], hecho: c => c.hay('.pelea') },
      golpea(5), remata, cierraDuelo,
    ] },
  { id: 'choque', bloque: 1, mapa: 'v1', vista: VISTA, sel: 'A1', pm: [1, 0],
    // todos aciertan (así no se ofrece Repetición de mando); el orko, un crítico y un normal, que el choque le quita
    dados: [6, 5, 4, 3, 3, 6, 5, 1, 2],
    agentes: [{ id: 'A1', tipo: 'combatienteAsalto', x: X, y: 5 }, { id: 'B1', tipo: 'orkorraso', x: X, y: 13.4 }],
    pasos: [
      { foco: { sel: CARGAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.tipoMov === 'charge' },
      { foco: { punto: [X, 11.9] }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { op: 'B1' }, { punto: [X, 11.9] }], hecho: uso('A1', 'charge'), pausa: 1300 },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: c => !!c.blanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay('dialog#tirada[open] .tar-si') },
      { foco: { sel: 'dialog#tirada[open] .tar-si' }, luz: [{ sel: 'dialog#tirada[open]' }], hecho: c => c.hay('.pelea') },
      golpea(4), remata, cierraDuelo,
    ] },
  { id: 'fuego', bloque: 2, mapa: 'v1', vista: VISTA,
    dados: [6, 5, 4, 2, 2, 5, 5, 4, 3, 1, 1, 3, 2],
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: X, y: 4.5 }, { id: 'B1', tipo: 'orkorraso', x: X, y: 13.4 }],
    pasos: [
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }], hecho: elegido('A1') },
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: c => !!c.blanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { sel: '#agentesel' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
    ] },
  { id: 'cubrirse', bloque: 2, mapa: 'v1', vista: { x: 22.5, y: 13.6, s: 1.75 }, sel: 'A1', expuesto: true,
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: 17.6, y: 12.6 }, { id: 'B1', tipo: 'zueltadakka', x: 27.2, y: 12 }, { id: 'B2', tipo: 'zueltadakka', x: 27.8, y: 15 }],
    pasos: [
      { foco: { sel: ORDEN }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.op('A1').order === 'conceal' },
      { foco: { punto: DE_LADO }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: c => ruta(c) && c.hay('.de-ex.mal') },
      { foco: { sel: AVISO }, luz: [{ punto: DE_LADO }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.hay(AVISO + '[aria-pressed="true"]'), pausa: 2600 },
      { foco: { punto: DETRAS }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: c => ruta(c) && c.hay('.de-ex.bien') },
      { foco: { sel: SI }, luz: [{ sel: '#acciones .de-ex' }, { punto: DETRAS }, { op: 'B1' }, { op: 'B2' }], hecho: uso('A1', 'reposition'), pausa: 1500 },
    ] },
  { id: 'angulo', bloque: 2, mapa: 'v1', vista: { x: 21.5, y: 13.8, s: 1.85 }, sel: 'A1',
    dados: [6, 6, 5, 4, 1, 2, 3],
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: 24.4, y: 13.8 }, { id: 'B1', tipo: 'orkorraso', x: DETRAS[0], y: DETRAS[1], order: 'conceal', ready: false }],
    pasos: [
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay('.aviso[data-clave="explica"]'), pausa: 700 },
      { foco: { punto: ANGULO }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { op: 'B1' }, { punto: ANGULO }], hecho: uso('A1', 'reposition'), pausa: 1300 },
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: c => !!c.blanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
    ] },
  { id: 'aguantar', bloque: 2, mapa: 'v1', vista: VISTA, pm: [2, 0],
    // el orko: dos críticos y un normal; el marine: un éxito y dos fallos, y al repetir uno saca otro éxito
    dados: [6, 6, 5, 2, 1, 4, 1, 2, 5],
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: X, y: 4.5 }, { id: 'B1', tipo: 'zueltadakka', x: X, y: 13.4 }],
    pasos: [
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }], hecho: elegido('A1') },
      { rival: ['B1', 'A1'], foco: { sel: 'dialog#tirada[open] .tdados button.tdado[data-v="1"]' }, luz: [{ sel: 'dialog#tirada[open]' }], hecho: c => c.hay('dialog#tirada[open] .tar-si') },
      { foco: { sel: 'dialog#tirada[open] .tar-si' }, luz: [{ sel: 'dialog#tirada[open]' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
    ] },
];
export const leccion = id => LECCIONES.find(l => l.id === id) || null;

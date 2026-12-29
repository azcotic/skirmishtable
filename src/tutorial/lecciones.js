/**
 * Las lecciones de «Aprender a jugar» (docs/PLAN-TUTORIAL.md): solo datos. Los textos están en T.tutorial.lecciones[id] (src/i18n/es.js), un
 * mensaje por paso y en el mismo orden. Las monta y las hace avanzar src/tutorial/guion.js.
 *
 *   mapa, vista: { x, y, s }       el mapa y el trozo que se ve (centro en pulgadas y zoom)
 *   comandos: [tuyo, rival] (por defecto, Ángeles de la Muerte contra Orkomandos) · guia: quién habla, un tipo de agente ('ok.noble') o nada
 *     para el emblema de tu comando (por defecto, el Sargento) · avanzada: no cuenta para dar por terminado el tutorial
 *   mision: { op, tac, prim } operaciones aprobadas en juego · tp: punto de inflexión · muestra: 'marcador' | 'menu' lo que se ve del HUD
 *   libre: true  sin pasos: una batalla de verdad contra la computadora, a dos puntos de inflexión
 *   equipo: { universal, faccion, granadas }: lo que lleva tu comando · objetos: [[tipo, x, y, rot]…] ya puestos en la mesa (tuyos)
 *   tunel: [[x, y]…] marcadores de Túnel ya puestos; y en un agente, bajo: true (empieza bajo tierra)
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
 *     mueve  [id, x, y]: al empezar el paso, ese rival se Reposiciona hasta ahí
 *     abre   'ardides': al empezar el paso se abre la pantalla de ardides de la fase de estrategia
 *     acaba  true: el rival que se movió termina su activación (te toca)
 *     mira   true: solo se mira; cualquier toque sigue
 *     puntua true: al empezar el paso termina el punto de inflexión y se cuentan los PV
 *     hecho  (c) => true cuando el paso está cumplido. c: { op(id), sel, drag, hay(selector) }
 *     pausa  ms antes de pasar al siguiente, para ver lo que ocurrió
 */
const MARINE = '2272196183', ORKO = '3348911404', MANTIFEX = '3499872484', NECRON = '3592724257';
export const COMANDOS = [MARINE, ORKO];
const uso = (id, a) => c => c.op(id).used.includes(a);
const elegido = id => c => !!c.sel && c.sel.id === id;
const ruta = c => !!(c.drag && c.drag.valid && c.drag.path);
const SI = '#acciones [data-esp="si"]', MOVER = '#acciones [data-sub="mover"]', CARGAR = '#acciones [data-press="mv-charge"]', COMBATIR = '#acciones [data-press="fightbtn"]', FIN = '#acciones [data-press="endact"]';
const APUNTAR = '#acciones [data-press="tgtbtn"]', DISPARAR = '#acciones [data-press="shootbtn"]', ORDEN = '#acciones [data-press="ordbtn"]', AVISO = '#acciones [data-esp="expuesto"]', SIGUE = '#escenacombate .ec-seguir';
// el duelo: golpear o bloquear con el dado que ya viene elegido, y cerrarlo
const GOLPE = '.pelea.tu-turno .pl-b[data-b="golpe"]', BLOQUEO = '.pelea.tu-turno .pl-b[data-b="bloqueo"]', DUELO = [{ sel: '.pelea .pl-mitad.ali .pl-dados' }, { sel: '.pelea .pl-mitad.ene' }];
const golpea = vida => ({ foco: { sel: GOLPE }, luz: DUELO, hecho: c => c.vidaDuelo('ene') <= vida });
// con varios blancos salen varias escenas seguidas: se espera a ver cada una
const cierraOtro = { foco: { sel: SIGUE }, luz: [{ sel: '#escenacombate' }], hecho: c => c.vioEscena && !c.hay('body.en-combate'), pausa: 300 };
const USAR = '#inicio .ar-usar', LISTO = '#pantardidesok', enMesa = c => !c.hay('#inicio:not([hidden])'), COLOCAR = '#acciones [data-esp="col:si"]', EXCAVAR = '#acciones [data-extra="excavar"]', ARDID = 'dialog#tirada[open] .tar-si', REPITE = 'dialog#tirada[open] .topc', OPCION = id => `dialog#tirada[open] [data-v='"${id}"']`;
const HABIL = '#acciones [data-habilidades]', HUSAR = '#hbusar', habil = id => `#habpanel [data-k="u:${id}"]`;
// abrir Habilidades, elegir una y usarla
const usaHabilidad = (id, luz, hecho) => [
  { foco: { sel: HABIL }, luz, hecho: c => c.hay(habil(id)) },
  { foco: { sel: habil(id) }, luz, hecho: c => c.hay(habil(id) + '.sel') },
  { foco: { sel: HUSAR }, luz: [{ sel: habil(id) }], hecho }];
const enAviso = { sel: 'dialog#tirada[open]' }, enDuelo = c => c.hay('.pelea'), conBlanco = c => !!c.blanco && c.blanco.alive, propuesto = c => !!c.propuesta;
const remata = { foco: { sel: GOLPE }, luz: [{ sel: '.pelea' }], hecho: c => c.hay('.pelea.terminada') };
const cierraDuelo = { foco: { sel: '.pelea.terminada .pl-b' }, luz: [{ sel: '.pelea' }], hecho: c => !c.hay('.pelea'), pausa: 700 };
// la escena de un disparo: se ve entera y se cierra con «Continuar»
const cierraTiro = { foco: { sel: SIGUE }, luz: [{ sel: '#escenacombate' }], hecho: c => !c.hay('body.en-combate'), pausa: 900 };
const conEscena = c => c.hay('body.en-combate ' + SIGUE);
// un claro junto al borde del mapa, sin nada en medio
const X = 27, P1 = [25.8, 10], P2 = [28, 13.2], VISTA = { x: 25.5, y: 9, s: 1.65 };
// junto a la barricada del centro: de lado te ven, detrás no; y el sitio desde el que se ve a quien se esconde detrás
const DE_LADO = [20.3, 13.1], DETRAS = [19.1, 15.3], ANGULO = [20.4, 12.4];
const JUNTO_MURO = { x: 22.5, y: 13.6, s: 1.75 }, SUBSUELO = { x: 6.6, y: 12.4, s: 1.9 }, T0 = [.394, 12.4], T1 = [5.2, 12.4];
const NODOS = [['nodo', 1.6, 12.5], ['nodo', 1.6, 17.5], ['nodo', 7.6, 12.5]];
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

  /* ---------- la partida: turnos, puntos y la batalla final ---------- */
  { id: 'turnos', bloque: 6, mapa: 'v1', vista: VISTA,
    dados: [6, 5, 4, 2, 2, 5, 6, 5, 3, 1, 1, 2],
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: 26, y: 4 }, { id: 'A2', tipo: 'combatienteIntercesor', x: 28, y: 4.6 },
      { id: 'B1', tipo: 'orkorraso', x: 25.6, y: 15 }, { id: 'B2', tipo: 'orkorraso', x: 28.4, y: 15 }, { id: 'B3', tipo: 'orkorraso', x: 27, y: 17 }],
    pasos: [
      { foco: { op: 'A1' }, luz: [{ op: 'A2' }, { op: 'B1' }, { op: 'B2' }], hecho: elegido('A1') },
      { foco: { punto: [26, 7.6] }, luz: [{ op: 'A1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { punto: [26, 7.6] }], hecho: uso('A1', 'reposition'), pausa: 1200 },
      { foco: { sel: FIN }, luz: [{ op: 'A1' }], hecho: c => !c.op('A1').ready, pausa: 700 },
      { mueve: ['B1', 25.8, 12.4], acaba: true, mira: true, luz: [{ op: 'B1' }] },
      { foco: { op: 'A2' }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: elegido('A2') },
      { foco: { sel: APUNTAR }, luz: [{ op: 'A2' }, { op: 'B1' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A2' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A2' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { foco: { sel: FIN }, luz: [{ op: 'A2' }], hecho: c => !c.op('A2').ready, pausa: 700 },
      { mueve: ['B2', 28.2, 12.6], acaba: true, mira: true, luz: [{ op: 'B2' }, { op: 'B3' }] },
      { foco: { sel: '#acciones [data-esp="r:A1"]' }, luz: [{ op: 'A1' }], hecho: c => c.hay('#acciones [data-esp="ok"]:not([disabled])') },
      { foco: { sel: '#acciones [data-esp="ok"]' }, luz: [{ op: 'A1' }], hecho: c => !!c.op('A1').reaccion },
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { sel: '#agentesel' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
    ] },
  { id: 'critica', bloque: 6, mapa: 'v1', vista: { x: 13, y: 14.6, s: 1.8 }, sel: 'A1', muestra: 'marcador', tp: 2, mision: { op: 'asegurar', tac: ['estandarte', 'dominar'], prim: [0, 0] },
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: 11.8, y: 13.1 }, { ...lejos, x: 27, y: 4 }],
    pasos: [
      { mira: true, luz: [{ sel: '#hudbug' }] },
      { foco: { punto: [13.2, 15.7] }, luz: [{ op: 'A1' }, { punto: [15, 16.1] }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { punto: [13.2, 15.7] }, { punto: [15, 16.1] }], hecho: uso('A1', 'reposition'), pausa: 1200 },
      { foco: { sel: '#acciones [data-press="misionbtn-misionAsegurar"]' }, luz: [{ op: 'A1' }, { punto: [15, 16.1] }], hecho: uso('A1', 'unica:misionAsegurar'), pausa: 900 },
      { mira: true, luz: [{ punto: [15, 16.1] }, { op: 'A1' }] },
      { puntua: true, mira: true, luz: [{ sel: '#hudbug' }, { punto: [15, 16.1] }] },
    ] },
  { id: 'tactica', bloque: 6, mapa: 'v1', vista: VISTA, muestra: 'marcador', mision: { op: 'asegurar', tac: [null, 'dominar'], prim: [0, 0] },
    dados: [6, 5, 4, 2, 1, 2],
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: X, y: 4.5 }, { id: 'B1', tipo: 'orkorraso', x: X, y: 13.4, wounds: 8 }],
    pasos: [
      { abre: 'ardides', foco: { sel: '#inicio [data-v="mis:tactica"]' }, luz: [], hecho: c => c.hay(OPCION('desbandada')) },
      { foco: { sel: OPCION('desbandada') }, luz: [], hecho: c => c.hay(LISTO + ':not([disabled])') },
      { foco: { sel: LISTO }, luz: [], hecho: enMesa },
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }], hecho: elegido('A1') },
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { mira: true, luz: [{ sel: '#hudbug' }] },
    ] },
  { id: 'asesinato', bloque: 6, mapa: 'v1', vista: VISTA, muestra: 'marcador', mision: { op: 'asegurar', tac: ['estandarte', 'dominar'], prim: [null, 0] },
    dados: [6, 5, 4, 2, 1, 2, 6, 5, 3, 1, 1, 2],
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: X, y: 4.5 }, { id: 'B1', tipo: 'orkorraso', x: 26, y: 13, wounds: 6 }, { id: 'B2', tipo: 'orkorraso', x: 28.2, y: 13.4, wounds: 6 },
      { ...lejos, id: 'B3' }, { ...lejos, id: 'B4', x: 1.6 }, { ...lejos, id: 'B5', x: 3, y: 17.4 }],
    pasos: [
      { abre: 'ardides', foco: { sel: '#inicio [data-v="mis:primaria"]' }, luz: [], hecho: c => c.hay('dialog#tirada[open] [data-v="2"]') },
      { foco: { sel: 'dialog#tirada[open] [data-v="2"]' }, luz: [enAviso], hecho: c => c.hay(LISTO + ':not([disabled])') },
      { foco: { sel: LISTO }, luz: [], hecho: enMesa },
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }, { op: 'B2' }], hecho: elegido('A1') },
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { foco: { sel: APUNTAR }, luz: [{ sel: '#hudbug' }, { op: 'A1' }, { op: 'B2' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B2' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B2' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { mira: true, luz: [{ sel: '#hudbug' }] },
    ] },
  { id: 'mirar', bloque: 6, mapa: 'v1', vista: VISTA, muestra: 'menu', mision: { op: 'asegurar', tac: ['estandarte', 'dominar'], prim: [0, 0] },
    agentes: [{ id: 'A1', tipo: 'combatienteIntercesor', x: X, y: 4.5 }, { id: 'B1', tipo: 'orkorraso', x: X, y: 13.4 }],
    pasos: [
      { foco: { sel: '#menubtn' }, luz: [], hecho: c => c.hay('#menupanel:not([hidden]) [data-tab="mision"]') },
      { foco: { sel: '#menupanel [data-tab="mision"]' }, luz: [], hecho: c => c.hay('#sidepanel[data-tab="mision"]'), pausa: 400 },
      { mira: true, luz: [{ sel: '#sidepanel' }] },
      { foco: { sel: '#hojacerrar' }, luz: [], hecho: c => !c.hay('#sidepanel[data-tab="mision"]') },
      { foco: { sel: '#menubtn' }, luz: [], hecho: c => c.hay('#menupanel:not([hidden]) [data-reglas]') },
      { foco: { sel: '#menupanel [data-reglas]' }, luz: [], hecho: c => c.hay('#ficha[open] .rg-tabs') },
      { foco: { sel: '#ficha .rg-tabs [aria-selected="false"]' }, luz: [{ sel: '#ficha' }], hecho: c => c.hay('#ficha .rg-tabs [aria-selected="true"][data-reglas="1"]') },
      { foco: { sel: '#ficha .fi-x' }, luz: [{ sel: '#ficha' }], hecho: c => !c.hay('#ficha[open]') },
    ] },
  { id: 'batalla', bloque: 6, libre: true, mapa: 'v2', vista: { x: 15, y: 11, s: 1 }, pm: [2, 2], mision: { op: 'asegurar', modo: 'preliminar', sencillo: true },
    agentes: [{ id: 'A1', tipo: 'sargentoIntercesor', x: 8, y: 11 }, { id: 'A2', tipo: 'combatienteIntercesor', x: 7.5, y: 17 }, { id: 'A3', tipo: 'combatienteAsalto', x: 9, y: 6 },
      ...[[22, 6], [23, 10], [22, 13], [21.5, 17.5]].map(([x, y], i) => ({ id: 'B' + (i + 1), tipo: 'orkorraso', x, y })), { id: 'B5', tipo: 'zueltadakka', x: 24, y: 3 }].map(a => ({ order: 'conceal', ...a })),
    pasos: [] },

  /* ---------- avanzadas: del lado de los orkos ---------- */
  { id: 'sombras', bloque: 3, avanzada: true, comandos: [ORKO, MARINE], guia: 'ok.noble', mapa: 'v1', vista: JUNTO_MURO, pm: [1, 0],
    // dos fallos iguales: ¡Waaagh! repite uno y sale crítico
    dados: [6, 5, 2, 2, 4, 1, 1, 2, 6],
    agentes: [{ id: 'A1', tipo: 'orkorraso', x: DETRAS[0], y: DETRAS[1], order: 'conceal' }, { id: 'B1', tipo: 'combatienteIntercesor', x: 24.4, y: 12.9, wounds: 10 }],
    pasos: [
      { abre: 'ardides', foco: { sel: '[data-ar="ardid:¡Waaagh!"]' }, luz: [{ sel: '#inicio .ar-pm' }], hecho: c => c.hay('[data-ar="ardid:¡Waaagh!"].elegida') },
      { foco: { sel: USAR }, luz: [{ sel: '#inicio .ar-det' }], hecho: c => c.hay('[data-ar="ardid:¡Waaagh!"].usada') },
      { foco: { sel: LISTO }, luz: [{ sel: '#inicio .ar-det' }], hecho: enMesa },
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }], hecho: elegido('A1') },
      { foco: { sel: CARGAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.tipoMov === 'charge' },
      { foco: { punto: [23, 12.7] }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { op: 'B1' }, { punto: [23, 12.7] }], hecho: uso('A1', 'charge'), pausa: 1500 },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }, { sel: '#agentesel' }], hecho: conBlanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay(REPITE) },
      { foco: { sel: REPITE }, luz: [enAviso], hecho: enDuelo },
      golpea(5), remata, cierraDuelo,
    ] },
  { id: 'kuchillos', bloque: 3, avanzada: true, comandos: [ORKO, MARINE], guia: 'ok.noble', mapa: 'v1', vista: JUNTO_MURO, sel: 'A1', expuesto: true,
    dados: [6, 6, 4, 2, 1, 2, 4],
    agentes: [{ id: 'A1', tipo: 'rajador', x: ANGULO[0], y: ANGULO[1] + .5, order: 'conceal' }, { id: 'B1', tipo: 'combatienteIntercesor', x: 25.4, y: 12.4, wounds: 10 }, { id: 'B2', tipo: 'combatienteIntercesor', x: 27.8, y: 15, ready: false }],
    pasos: [
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { sel: '#agentesel' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { foco: { punto: DETRAS }, luz: [{ op: 'A1' }, { op: 'B2' }], hecho: c => ruta(c) && c.hay('.de-ex.bien') },
      { foco: { sel: SI }, luz: [{ sel: '#acciones .de-ex' }, { punto: DETRAS }, { op: 'B2' }], hecho: uso('A1', 'reposition'), pausa: 1500 },
    ] },
  { id: 'bum', bloque: 3, avanzada: true, comandos: [ORKO, MARINE], guia: 'ok.noble', mapa: 'v1', vista: VISTA, sel: 'A1',
    // tres tiradas de ataque y defensa: el propio Garrapato, que es el centro, y cada marine
    dados: [6, 6, 5, 4, 4, 1, 1, 2, 3, 6, 6, 5, 4, 4, 1, 1, 2, 4, 6, 6, 5, 4, 4, 1, 1, 2, 5],
    agentes: [{ id: 'A1', tipo: 'garrapatoBomba', x: X, y: 6.5 }, { id: 'B1', tipo: 'combatienteIntercesor', x: 26.2, y: 13 }, { id: 'B2', tipo: 'combatienteIntercesor', x: 27.8, y: 13 }],
    pasos: [
      { foco: { sel: CARGAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.tipoMov === 'charge' },
      { foco: { punto: [X, 11.8] }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }, { punto: [X, 11.8] }], hecho: uso('A1', 'charge'), pausa: 1300 },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: conEscena, pausa: 1200 },
      cierraOtro, cierraOtro, { ...cierraOtro, pausa: 1500 },
    ] },
  { id: 'granada', bloque: 3, avanzada: true, comandos: [ORKO, MARINE], guia: 'ok.noble', mapa: 'v1', vista: VISTA, sel: 'A1',
    equipo: { universal: ['granadasExplosivas'], granadas: { esp: 1, exp: 2 } },
    dados: [6, 6, 5, 1, 1, 2, 4, 6, 6, 4, 2, 1, 2, 2],
    agentes: [{ id: 'A1', tipo: 'orkoriete', x: X, y: 6.5 }, { id: 'B1', tipo: 'combatienteIntercesor', x: 26.2, y: 12, wounds: 8 }, { id: 'B2', tipo: 'combatienteIntercesor', x: 27.8, y: 12.6, wounds: 8 }],
    pasos: [
      { foco: { sel: '#acciones [data-sub="arma"]' }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.hay('#acciones [data-arma="granada.frag"]') },
      { foco: { sel: '#acciones [data-arma="granada.frag"]' }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.op('A1').weapon === 'granada.frag' },
      { foco: { sel: APUNTAR }, luz: [{ sel: '#agentesel' }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }, { op: 'B2' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { op: 'B2' }], hecho: conEscena, pausa: 1200 },
      cierraOtro, { ...cierraOtro, pausa: 1500 },
    ] },
  { id: 'humo', bloque: 3, avanzada: true, comandos: [ORKO, MARINE], guia: 'ok.noble', mapa: 'v1', vista: VISTA, sel: 'A1',
    equipo: { universal: ['granadasEspeciales'], granadas: { esp: 2, exp: 1 } },
    // el marine: dos críticos y dos normales; el humo baja los críticos y le quita un éxito
    dados: [6, 6, 5, 4, 5, 6, 2],
    agentes: [{ id: 'A1', tipo: 'orkoriete', x: X, y: 5.5 }, { id: 'B1', tipo: 'combatienteIntercesor', x: X, y: 13.4 }],
    pasos: [
      ...usaHabilidad('granadaHumo', [{ op: 'A1' }, { op: 'B1' }], c => c.modo === 'humo'),
      { foco: { punto: [X, 5.6] }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: propuesto },
      { foco: { sel: COLOCAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: uso('A1', 'unica:granadaHumo'), pausa: 1500 },
      { rival: ['B1', 'A1'], ...cierraOtro, pausa: 1200 },
    ] },
  { id: 'trastos', bloque: 3, avanzada: true, comandos: [ORKO, MARINE], guia: 'ok.noble', mapa: 'v1', vista: VISTA, sel: 'A1',
    equipo: { universal: ['deposito', 'minas', 'barricadasLigeras'] }, objetos: [['deposito', 26, 5], ['mina', X, 9.6]],
    // la piztola: un fallo repetido gracias al depósito; después, la mina: 3 + 3
    dados: [6, 5, 2, 1, 5, 1, 2, 4, 6],
    agentes: [{ id: 'A1', tipo: 'zueltadakka', x: X, y: 5.3, weapons: ['ok.piztola', 'ok.punos'], weapon: 'ok.piztola' }, { id: 'B1', tipo: 'combatienteIntercesor', x: X, y: 12.6, order: 'engage' }],
    pasos: [
      ...usaHabilidad('reabastecer', [{ op: 'A1' }, { punto: [26, 5] }], uso('A1', 'unica:reabastecer')),
      { foco: { sel: APUNTAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay(REPITE) },
      { foco: { sel: REPITE }, luz: [enAviso], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { foco: { sel: FIN }, luz: [{ punto: [X, 9.6] }, { op: 'B1' }], hecho: c => !c.op('A1').ready, pausa: 900 },
      { mueve: ['B1', X, 8.4], foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: c => !!c.sel && c.sel.id === 'B1', pausa: 900 },
    ] },

  /* ---------- avanzadas: el Círculo Canóptico y su matriz de nodos ---------- */
  { id: 'matriz', bloque: 5, avanzada: true, comandos: [NECRON, ORKO], guia: null, mapa: 'v1', vista: SUBSUELO,
    objetos: [['nodo', 1.6, 12.5], ['nodo', 1.6, 17.5]],
    // cuatro dados: el quinto lo guarda Certera; sin críticos, Severa convierte un normal
    dados: [5, 4, 2, 1, 1, 2],
    agentes: [{ id: 'A1', tipo: 'trepatumbas', x: 4.6, y: 12.5 }, { id: 'B1', tipo: 'orkorraso', x: 11.3, y: 12.6 }],
    pasos: [
      { abre: 'ardides', foco: { sel: '#inicio [data-artab="gambitos"]' }, luz: [], hecho: c => c.hay('#inicio [data-v="nodos:gambito"]') },
      { foco: { sel: '#inicio [data-v="nodos:gambito"]' }, luz: [], hecho: c => c.modo === 'canoptico' },
      { foco: { punto: [7.6, 12.5] }, luz: [{ punto: [1.6, 12.5] }, { op: 'A1' }, { op: 'B1' }], hecho: propuesto },
      { foco: { sel: COLOCAR }, luz: [{ punto: [7.6, 12.5] }, { punto: [1.6, 12.5] }, { op: 'A1' }], hecho: c => c.hay('#inicio:not([hidden])'), pausa: 500 },
      { foco: { sel: LISTO }, luz: [], hecho: enMesa },
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }], hecho: elegido('A1') },
      { foco: { sel: APUNTAR }, luz: [{ sel: '#agentesel' }, { op: 'A1' }, { op: 'B1' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
    ] },
  { id: 'escudos', bloque: 5, avanzada: true, comandos: [NECRON, ORKO], guia: null, mapa: 'v1', vista: SUBSUELO, pm: [2, 0], objetos: NODOS,
    // cinco impactos normales; de tres salvaciones fallan dos iguales y Hiperescudos las repite; pasan dos impactos y se ignora uno
    dados: [5, 5, 4, 4, 4, 1, 1, 4, 5, 3],
    agentes: [{ id: 'A1', tipo: 'trepatumbas', x: 4.6, y: 12.5 }, { id: 'B1', tipo: 'zueltadakka', x: 11.3, y: 12.6 }],
    pasos: [
      { abre: 'ardides', foco: { sel: USAR }, luz: [{ sel: '#inicio .ar-det' }, { sel: '#inicio .ar-carta.elegida' }], hecho: c => c.hay('#inicio .ar-carta.elegida.usada') },
      { foco: { sel: LISTO }, luz: [{ sel: '#inicio .ar-det' }], hecho: enMesa },
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }, { punto: NODOS[0].slice(1) }, { punto: NODOS[2].slice(1) }], hecho: elegido('A1') },
      { rival: ['B1', 'A1'], foco: { sel: ARDID }, luz: [enAviso], hecho: conEscena, pausa: 1200 },
      cierraTiro,
    ] },
  { id: 'geomante', bloque: 5, avanzada: true, comandos: [NECRON, ORKO], guia: null, mapa: 'v1', vista: SUBSUELO, sel: 'A1',
    // el Trepatumbas y, después, el Geomante
    dados: [6, 5, 4, 2, 1, 1, 2, 6, 5, 3, 1, 1],
    agentes: [{ id: 'A1', tipo: 'geomante', x: 2.4, y: 13.6 }, { id: 'A2', tipo: 'trepatumbas', x: 4.8, y: 12.4 }, { id: 'B1', tipo: 'noble', x: 11.3, y: 12.6 }],
    pasos: [
      ...usaHabilidad('controlCanoptico', [{ op: 'A1' }, { op: 'A2' }], c => c.hay(OPCION('A2'))),
      { foco: { sel: OPCION('A2') }, luz: [enAviso], hecho: elegido('A2') },
      { foco: { sel: APUNTAR }, luz: [{ op: 'A2' }, { op: 'B1' }, { sel: '#agentesel' }], hecho: c => c.modo === 'target' },
      { foco: { op: 'B1' }, luz: [{ op: 'A2' }], hecho: conBlanco },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A2' }, { op: 'B1' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }, { op: 'A2' }], hecho: elegido('A1') },
      { foco: { sel: DISPARAR }, luz: [{ op: 'A1' }, { op: 'B1' }, { sel: '#agentesel' }], hecho: conEscena, pausa: 1200 },
      cierraTiro,
    ] },
  { id: 'reanimar', bloque: 5, avanzada: true, comandos: [NECRON, ORKO], guia: null, mapa: 'v1', vista: SUBSUELO, equipo: { faccion: ['ataud'] },
    // el disparo que lo derribaría · el Haz: 3 + 2 + 3 · el Ataúd: 2
    dados: [6, 6, 5, 4, 1, 1, 2, 3, 6, 4, 5, 4],
    agentes: [{ id: 'A1', tipo: 'combatiente', x: 6.6, y: 12.5 }, { id: 'A2', tipo: 'reanimador', x: 2.2, y: 13.9, wounds: 4 }, { id: 'A3', tipo: 'trepatumbas', x: 1.9, y: 16.2, wounds: 5 }, { id: 'B1', tipo: 'zueltadakka', x: 12.4, y: 12.7 }],
    pasos: [
      { foco: { op: 'A1' }, luz: [{ op: 'A2' }, { op: 'B1' }], hecho: elegido('A1') },
      { rival: ['B1', 'A1'], ...cierraOtro, pausa: 700 },
      { foco: { punto: [3.9, 13.5] }, luz: [{ op: 'A1' }, { op: 'A2' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { op: 'A2' }, { punto: [3.9, 13.5] }], hecho: c => c.op('A1').x < 5, pausa: 1300 },
      { foco: { op: 'A2' }, luz: [{ op: 'A3' }, { op: 'A1' }], hecho: elegido('A2') },
      ...usaHabilidad('hazNanoescarabajos', [{ op: 'A2' }, { op: 'A3' }], c => c.hay(OPCION('A3'))),
      { foco: { sel: OPCION('A3') }, luz: [enAviso], hecho: c => c.op('A3').wounds > 5, pausa: 2600 },
    ] },

  /* ---------- avanzadas: los Mántifex y su Túnel ---------- */
  { id: 'tunel', bloque: 4, avanzada: true, comandos: [MANTIFEX, ORKO], guia: null, mapa: 'v1', vista: SUBSUELO, pm: [1, 0], tunel: [T0],
    // Golpe cavador: 3 + 1 a cada uno; al estar heridos, los 5 también son críticos
    dados: [6, 5, 5, 5, 4, 2, 1, 4, 1, 1, 2],
    agentes: [{ id: 'A1', tipo: 'combatiente', x: 0, y: 0, bajo: true }, { id: 'B1', tipo: 'orkorraso', x: 7.5, y: 11.7 }, { id: 'B2', tipo: 'orkorraso', x: 7.5, y: 13.2 }],
    pasos: [
      { abre: 'ardides', foco: { sel: '#inicio [data-v="mx:tunel"]' }, luz: [], hecho: c => c.modo === 'tunelMX' },
      { foco: { punto: T1 }, luz: [{ punto: T0 }, { op: 'B1' }, { op: 'B2' }], hecho: propuesto },
      { foco: { sel: COLOCAR }, luz: [{ punto: T1 }], hecho: c => c.hay('#inicio:not([hidden])'), pausa: 500 },
      { foco: { sel: LISTO }, luz: [], hecho: enMesa },
      { foco: { sel: '#acciones [data-bajo="A1"]' }, luz: [{ punto: T0 }], hecho: elegido('A1') },
      { foco: { sel: EXCAVAR }, luz: [{ op: 'B1' }, { op: 'B2' }], hecho: c => c.modo === 'salidaMX' },
      { foco: { punto: [5.9, 12.4] }, luz: [{ op: 'B1' }, { op: 'B2' }], hecho: propuesto },
      { foco: { sel: COLOCAR }, luz: [{ punto: [5.9, 12.4] }, { op: 'B1' }, { op: 'B2' }], hecho: c => c.hay(ARDID) },
      { foco: { sel: ARDID }, luz: [enAviso], hecho: c => c.op('B1').wounds < 10, pausa: 2200 },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }, { op: 'B2' }], hecho: conBlanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: enDuelo },
      golpea(1), remata, cierraDuelo,
    ] },
  { id: 'desaparecer', bloque: 4, avanzada: true, comandos: [MANTIFEX, ORKO], guia: null, mapa: 'v1', vista: SUBSUELO, pm: [1, 0], tunel: [T0, T1], tunelHecho: true,
    // en el Túnel, Muerte desde abajo repite todos los dados iguales: los dos 2
    dados: [6, 3, 2, 2, 5, 5, 1, 1, 2, 6, 4],
    agentes: [{ id: 'A1', tipo: 'combatiente', x: 5.9, y: 12.4 }, { id: 'B1', tipo: 'orkorraso', x: 7.5, y: 12.4 }, { id: 'B2', tipo: 'zueltadakka', x: 11.5, y: 12.7 }],
    pasos: [
      { abre: 'ardides', foco: { sel: USAR }, luz: [{ sel: '#inicio .ar-det' }, { sel: '#inicio .ar-carta.elegida' }], hecho: c => c.hay('#inicio .ar-carta.elegida.usada') },
      { foco: { sel: LISTO }, luz: [{ sel: '#inicio .ar-det' }], hecho: enMesa },
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }, { op: 'B2' }], hecho: elegido('A1') },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: c => c.hay(REPITE) },
      { foco: { sel: REPITE }, luz: [enAviso], hecho: enDuelo },
      golpea(5), remata, cierraDuelo,
      { foco: { sel: EXCAVAR }, luz: [{ op: 'A1' }, { op: 'B2' }], hecho: c => !!c.op('A1').bajoTierra, pausa: 1800 },
    ] },
  { id: 'cepo', bloque: 4, avanzada: true, comandos: [MANTIFEX, ORKO], guia: null, mapa: 'v1', vista: SUBSUELO, tunel: [T0, T1], tunelHecho: true,
    dados: [6, 6, 5, 4, 1, 5, 1, 1, 2],
    agentes: [{ id: 'A1', tipo: 'tremula', x: 0, y: 0, bajo: true }, { id: 'B1', tipo: 'orkorraso', x: 11.5, y: 12.7 }],
    pasos: [
      { foco: { sel: '#acciones [data-bajo="A1"]' }, luz: [{ punto: T1 }, { op: 'B1' }], hecho: elegido('A1'), pausa: 900 },
      { mueve: ['B1', 6.6, 13.5], foco: { sel: ARDID }, luz: [enAviso, { op: 'B1' }, { punto: T1 }], hecho: c => c.modo === 'salidaMX' },
      { foco: { punto: [5.4, 12.4] }, luz: [{ op: 'B1' }], hecho: propuesto },
      { foco: { sel: COLOCAR }, luz: [{ punto: [5.4, 12.4] }, { op: 'B1' }], hecho: c => !c.op('A1').bajoTierra, pausa: 1300 },
      { foco: { op: 'B1' }, luz: [{ op: 'A1' }], hecho: conBlanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B1' }], hecho: enDuelo },
      golpea(5), remata, cierraDuelo,
    ] },
  { id: 'carne', bloque: 4, avanzada: true, comandos: [MANTIFEX, ORKO], guia: null, mapa: 'v1', vista: VISTA,
    equipo: { faccion: ['cromatoesporas', 'carneMetamorfica', 'sangreAcida'] }, objetos: [['barricadaLigera', X, 8.2, 0]],
    // el disparo y dos dados de defensa · Carne metamórfica: 3 · el combate · Sangre ácida: 5
    dados: [6, 5, 5, 2, 1, 1, 2, 6, 6, 5, 4, 2, 1, 4, 1, 1, 2, 2, 5],
    agentes: [{ id: 'A1', tipo: 'combatiente', x: X, y: 7, wounds: 14 }, { id: 'B1', tipo: 'zueltadakka', x: X, y: 14, ready: false }, { id: 'B2', tipo: 'noble', x: 23.6, y: 6.6 }],
    pasos: [
      { foco: { op: 'A1' }, luz: [{ op: 'B1' }, { op: 'B2' }], hecho: elegido('A1') },
      { rival: ['B1', 'A1'], ...cierraOtro, pausa: 900 },
      { foco: { op: 'A1' }, luz: [{ op: 'B2' }], hecho: elegido('A1') },
      { foco: { sel: CARGAR }, luz: [{ op: 'A1' }, { op: 'B2' }, { sel: '#agentesel' }], hecho: c => c.tipoMov === 'charge' },
      { foco: { punto: [25.2, 6.6] }, luz: [{ op: 'A1' }, { op: 'B2' }], hecho: ruta },
      { foco: { sel: SI }, luz: [{ op: 'A1' }, { op: 'B2' }, { sel: '#agentesel' }], hecho: uso('A1', 'charge'), pausa: 2200 },
      { foco: { op: 'B2' }, luz: [{ op: 'A1' }, { sel: '#agentesel' }], hecho: conBlanco },
      { foco: { sel: COMBATIR }, luz: [{ op: 'A1' }, { op: 'B2' }], hecho: enDuelo },
      { ...golpea(8), hecho: c => c.vidaDuelo('ene') <= 8 && c.hay('.pelea.tu-turno') },
      golpea(4), remata, cierraDuelo,
    ] },
];
export const leccion = id => LECCIONES.find(l => l.id === id) || null;

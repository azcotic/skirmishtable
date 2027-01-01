/**
 * Señores Dragoneros Exoditas (Exodite Dragon Masters, Aeldari): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (noviembre y diciembre de 2026), con sus erratas. Solo datos; nunca texto de reglas.
 *
 * El comando no se elige: son siempre los mismos cinco. Lo que se elige son dos mejoras distintas para cada jinete. Los nombres van sin el
 * «Señor Dragonero» con el que empiezan los tres en la hoja oficial: en un teléfono no aporta nada.
 *
 * SUPUESTOS:
 *  - Rifle largo: la hoja en español da al modo móvil la regla Apuntada y Devastadora 3; la inglesa (y Wahapedia) se las da al inmóvil, que
 *    es como tiene sentido. Manda la inglesa: móvil 3+ con Devastadora 1; inmóvil 2+ con Devastadora 3 y Apuntada.
 *  - Peana: los jinetes llevan una ovalada de 75 × 42 mm y el motor solo conoce peanas redondas. Usan una de 50 mm: más que los 42 de ancho,
 *    que son los que pasan entre los muros al correr en línea recta, y menos que los 56 de un círculo con la misma superficie.
 *
 * Reglas del comando (Esprintar, Girar, Velocidad, dos activaciones, mejoras): src/game/exoditas.js (sin DOM), src/ui/exoditas.js,
 * src/ui/exoditas-mapa.js y src/ui/exoditas-ia.js.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const JINETE = { apl: 4, move: 12, save: 3, wounds: 24, peana: 50 };
// Dos mejoras distintas de la misma lista: dos elecciones que no pueden repetir opción (distinta)
const mejoras = (id, agente, opciones) => ["a", "b"].map(n => ({ id: id + n, agentes: [agente], distinta: id, opciones }));

export const EXODITAS = 'exoditas.dragoneros';

export default {
  id: EXODITAS,
  nombre: "Señores Dragoneros Exoditas",
  arquetipos: ["Reconocimiento", "Buscar y destruir"],
  prefijo: "ex",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['agilidadEX', 'tacticasEX', 'velocesEX'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Precisión veloz', 'Furia de draco', 'Evasión sinuosa', 'Chocar y derribar'],
    tiroteo: ['Espíritu de supervivencia', 'Salto', 'Hambre feral', 'Jinetes expertos'],
  },
  armas: {
    carabina:     R("Carabina solar", 4, 3, 3, 3, ["Devastating 1"]),                                            // Filo del Clan y Cantarroca
    rifleMovil:   R("Rifle largo (móvil)", 4, 3, 3, 3, ["Devastating 1"]),                                       // Leyacechador
    rifleInmovil: R("Rifle largo (inmóvil)", 4, 2, 3, 3, ["Devastating 3", "Aimed*"]),
    escupitajo:   R("Escupitajo de draco de cresta venenosa", 4, 3, 3, 4, ['Range 8"', 'Torrent 2"', "Severe"]),  // Cantarroca
    iraRoca:      R("Ira de la roca", 4, 3, 4, 3, ["Devastating 2", "Saturate", "Earthen Wrath*"]),               // Cantarroca, con su mejora
    filos:        M("Filos lunares", 5, 3, 4, 6, ["Lethal 5+"]),                                                 // Filo del Clan
    filoCaza:     M("Filo de caza", 3, 3, 3, 5, ["Lethal 5+"]),                                                  // Leyacechador
    baculo:       M("Báculo pétreo", 4, 3, 3, 5, ["PSYCHIC", "Stun", "Shock", "Lethal 5+"]),                     // Cantarroca
    espolones:    M("Colmillos y espolones de dracocorcel", 6, 3, 3, 5, ["Brutal"]),
    colmillos:    M("Colmillos y espolones", 4, 3, 3, 4, ["Rending"]),                                           // Dracolita
  },
  elecciones: [
    ...mejoras("mejoraFC", "filoClan", [
      { id: "cantoLetal", nombre: "Canto letal" }, { id: "nimboEspectral", nombre: "Nimbo espectral" }, { id: "ataqueReflejado", nombre: "Ataque reflejado" },
      { id: "puntaLanza", nombre: "Punta de lanza del clan" }, { id: "esgrimista", nombre: "Esgrimista experto" },
    ]),
    ...mejoras("mejoraLA", "leyacechador", [
      { id: "verdugoNomada", nombre: "Verdugo nómada" }, { id: "fantasmaEsquivo", nombre: "Fantasma esquivo" }, { id: "predestinado", nombre: "Disparo predestinado" },
      { id: "centinelaNexo", nombre: "Centinela del Nexo" }, { id: "mantoCrepuscular", nombre: "Manto crepuscular" },
    ]),
    ...mejoras("mejoraCR", "cantarroca", [
      { id: "lamentosMundo", nombre: "Lamentos del mundo" }, { id: "purificacionLuna", nombre: "Purificación de la Luna Pálida" }, { id: "sembrarSemillas", nombre: "Sembrar las semillas" },
      { id: "vientoProtector", nombre: "Viento protector" }, { id: "iraRoca", nombre: "Ira de la roca", masArmas: ["iraRoca"] },
    ]),
  ],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  agentes: {
    filoClan:     { ...JINETE, nombre: "Filo del Clan", armas: ["carabina", "filos", "espolones"], palabras: ["montado", "filoClan"] },
    leyacechador: { ...JINETE, nombre: "Leyacechador", armas: ["rifleMovil", "rifleInmovil", "espolones", "filoCaza"], palabras: ["montado", "leyacechador"] },
    cantarroca:   { ...JINETE, nombre: "Cantarroca", armas: ["carabina", "escupitajo", "espolones", "baculo"], palabras: ["montado", "psiquico", "cantarroca"], unicas: ["cancionEX"] },
    dracolita:    { nombre: "Dracolita", peana: 32, apl: 2, move: 8, save: 5, wounds: 7, armas: ["colmillos"], palabras: ["dracolita"] },
  },
  // composición fija: un jinete de cada tipo y dos Dracolitas
  composicion: {
    selecciones: 5,
    requiere: [
      { claves: ["filoClan"], min: 1, max: 1, nombre: "Filo del Clan" }, { claves: ["leyacechador"], min: 1, max: 1, nombre: "Leyacechador" },
      { claves: ["cantarroca"], min: 1, max: 1, nombre: "Cantarroca" }, { claves: ["dracolita"], min: 2, max: 2, nombre: "Dracolita" },
    ],
    repetibles: ["dracolita"],
  },
  plantilla: ["filoClan", "leyacechador", "cantarroca", "dracolita", "dracolita"],
  ejemplos: [
    { nombre: "La tríada", desc: "Los tres jinetes y sus dos Dracolitas: el comando completo.", agentes: ["filoClan", "leyacechador", "cantarroca", "dracolita", "dracolita"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js. Los agentes son siempre los mismos: cambian las mejoras y el equipo
  recomendados: [
    { id: "recomendado:ex-triada", nombre: "La tríada", desc: "Equilibrado: el Leyacechador dispara a media carrera, el Filo del Clan encadena presas y el Cantarroca los hace más difíciles de acertar.",
      agentes: ["filoClan", "leyacechador", "cantarroca", "dracolita", "dracolita"],
      faccion: { 0: { mejoraFCa: "cantoLetal", mejoraFCb: "puntaLanza" }, 1: { mejoraLAa: "verdugoNomada", mejoraLAb: "mantoCrepuscular" }, 2: { mejoraCRa: "vientoProtector", mejoraCRb: "sembrarSemillas" } },
      equipo: ["armaduraEX", "talismanesEX", "matricesEX", "joyasEX"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:ex-estampida", nombre: "Estampida", desc: "De cerca: el Filo del Clan aguanta en la pelea y el Cantarroca frena y hiere a grupos enteros.",
      agentes: ["filoClan", "leyacechador", "cantarroca", "dracolita", "dracolita"],
      faccion: { 0: { mejoraFCa: "esgrimista", mejoraFCb: "puntaLanza" }, 1: { mejoraLAa: "verdugoNomada", mejoraLAb: "fantasmaEsquivo" }, 2: { mejoraCRa: "lamentosMundo", mejoraCRb: "vientoProtector" } },
      equipo: ["armaduraEX", "talismanesEX", "joyasEX", "comunicaciones"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:ex-lejos", nombre: "Línea de tiro", desc: "A distancia: nadie se esconde del Leyacechador, que además vigila, y el Cantarroca suma la Ira de la roca.",
      agentes: ["filoClan", "leyacechador", "cantarroca", "dracolita", "dracolita"],
      faccion: { 0: { mejoraFCa: "ataqueReflejado", mejoraFCb: "nimboEspectral" }, 1: { mejoraLAa: "predestinado", mejoraLAb: "centinelaNexo" }, 2: { mejoraCRa: "iraRoca", mejoraCRb: "vientoProtector" } },
      equipo: ["armaduraEX", "matricesEX", "talismanesEX", "comunicaciones"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};

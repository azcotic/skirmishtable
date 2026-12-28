/**
 * Mántifex (Raveners, Tiránidos): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (con la fe de erratas de octubre de 2026: Heridas 19 y 18). Solo datos; nunca texto de reglas.
 *
 * Reglas de arma propias (nombre canónico en inglés): "Ravener Poison*" (Veneno*, src/ui/mantifex.js) y "Crush*" (Machacar*,
 * src/engine/dice.js). Reglas del comando (Excavar, Túnel, Instintos de depredador, ardides y equipo): src/game/mantifex.js,
 * src/ui/mantifex.js, src/ui/mantifex-mapa.js y src/ui/mantifex-ia.js.
 *
 * proyectilAreaS y proyectilConcS son el proyectil venenoso con el Saco dorsal distendido: Letal 5+, 1 ataque más y sin Alcance
 * (el agente los lleva solo mientras dura: armasMX en src/game/mantifex.js).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const AG = { apl: 3, move: 7, save: 5, wounds: 18, peana: 40, unicas: ["excavar"] };

export default {
  id: "3499872484",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Mántifex",
  arquetipos: ["Infiltración", "Buscar y destruir"],
  prefijo: "mx",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['excavarMX', 'tunelMX', 'instintosMX'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc y ardidDescComando)
  ardides: {
    estrategia: ['Muerte desde abajo', 'Emergencia entrelazada', 'Desaparición sibilina', 'Acechadores desde el túnel'],
    tiroteo: ['Evasión serpenteante', 'Horror subterráneo', 'Golpe cavador', 'Frenesí de muerte'],
  },
  armas: {
    hojaCola:        R("Hoja de cola", 4, 3, 3, 4, ['Range 3"', "Rending", "Silent"]),                       // Primus
    pinzaCola:       R("Pinza de cola", 4, 3, 3, 4, ['Range 3"', "Silent"]),
    glandulas:       R("Glándulas tóxicas", 4, 3, 3, 4, ['Range 6"', "Silent", "Ravener Poison*"]),
    proyectilArea:   R("Proyectil venenoso (área)", 4, 3, 3, 5, ['Range 8"', 'Blast 2"', "Ravener Poison*"]),
    proyectilConc:   R("Proyectil venenoso (concentrado)", 4, 3, 4, 5, ['Range 8"', "Piercing 1", "Ravener Poison*"]),
    proyectilAreaS:  R("Proyectil venenoso (área)", 5, 3, 3, 5, ['Blast 2"', "Lethal 5+", "Ravener Poison*"]),
    proyectilConcS:  R("Proyectil venenoso (concentrado)", 5, 3, 4, 5, ["Piercing 1", "Lethal 5+", "Ravener Poison*"]),
    mazahueso:       R("Mazahueso", 4, 3, 3, 4, ['Range 3"', "Piercing 1", "Silent"]),
    espolonesAcer:   M("Espolones afilados y garras aceradas", 5, 3, 4, 5, ["Rending"]),                     // Primus y Guadaña trémula
    guadanas:        M("Guadañas tóxicas", 5, 3, 4, 5, ["Lethal 5+", "Shock", "Ravener Poison*"]),
    espolones:       M("Espolones afilados", 5, 3, 4, 5),
    espolonesAplas:  M("Espolones afilados y garras aplastadoras", 5, 3, 4, 5, ["Crush*"]),
  },
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  agentes: {
    primus:       { ...AG, nombre: "Primus", lider: true, wounds: 19, armas: ["espolonesAcer", "hojaCola"], palabras: ["lider", "primus"] },
    garravil:     { ...AG, nombre: "Garravil", armas: ["guadanas", "glandulas", "pinzaCola"], unicas: ["excavar", "embestidaToxica"], palabras: ["garravil"] },
    tremula:      { ...AG, nombre: "Guadaña trémula", armas: ["espolonesAcer", "pinzaCola"], palabras: ["tremula"] },
    escupeveneno: { ...AG, nombre: "Escupeveneno", armas: ["proyectilConc", "proyectilArea", "espolones", "pinzaCola"], unicas: ["excavar", "sacoDorsal"], palabras: ["escupeveneno"] },
    combatiente:  { ...AG, nombre: "Combatiente Mántifex", armas: ["espolones", "pinzaCola"], palabras: ["combatiente"] },
    demoledor:    { ...AG, nombre: "Demoledor", save: 4, armas: ["espolonesAplas", "mazahueso"], palabras: ["demoledor"] },
  },
  // composición: 1 Primus y 4 de la lista (cada uno una vez, salvo los Combatientes)
  composicion: {
    selecciones: 5,
    requiere: [{ claves: ["primus"], min: 1, max: 1, nombre: "Primus" }],
    repetibles: ["combatiente"],
  },
  plantilla: ["primus", "garravil", "tremula", "escupeveneno", "demoledor"],
  ejemplos: [
    { nombre: "Progenie completa", desc: "El Primus y un especialista de cada tipo.",
      agentes: ["primus", "garravil", "tremula", "escupeveneno", "demoledor"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js
  recomendados: [
    { id: "recomendado:mx-emboscada", nombre: "Emboscada desde abajo", desc: "Un especialista de cada tipo: sale del túnel, golpea dos veces y vuelve a desaparecer.",
      agentes: ["primus", "garravil", "tremula", "escupeveneno", "demoledor"], faccion: {},
      equipo: ["carneMetamorfica", "cromatoesporas", "sangreAcida", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:mx-cazadores", nombre: "Cazadores de heridos", desc: "Dos Combatientes que rematan a quien ya sangra, con la Guadaña trémula al acecho.",
      agentes: ["primus", "tremula", "combatiente", "combatiente", "demoledor"], faccion: {},
      equipo: ["sangreAcida", "carneMetamorfica", "cromatoesporas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:mx-toxina", nombre: "Nido de toxinas", desc: "Garravil y Escupeveneno envenenan de lejos mientras el Primus estorba los objetivos.",
      agentes: ["primus", "garravil", "escupeveneno", "tremula", "combatiente"], faccion: {},
      equipo: ["cromatoesporas", "carneMetamorfica", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
  ],
};

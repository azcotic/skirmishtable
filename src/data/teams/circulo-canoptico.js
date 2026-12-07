/**
 * Círculo Canóptico (Canoptek Circle, Necrones): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (con la fe de erratas de octubre de 2026). Solo datos; nunca texto de reglas.
 * Las reglas de arma van con su nombre canónico en inglés (ver garra-nemesis.js); "Banishment*" (Destierro dimensional*)
 * es propia de este comando (el * remite a la ficha).
 *
 * Reglas del comando (nodos de obeliscos, matriz, ardides, equipo, acciones únicas): src/game/canoptico.js (sin DOM) y
 * src/ui/canoptico.js. Pendiente: ver docs/PENDIENTE.md.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export default {
  id: "3592724257",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Círculo Canóptico",
  arquetipos: ["Reconocimiento", "Seguridad"],   // arquetipos de operación táctica: por confirmar en sus reglas de equipo
  prefijo: "cc",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['matrizNodos'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Hiperescudos', 'Amplificación transdinámica', 'Repulsión criptogravítica', 'Drenaalmas'],
    tiroteo: ['Estallido de escudos', 'Animar nodos de obeliscos', 'Respuesta nodal', 'Esclavo para el sacrificio'],
  },
  armas: {
    // Geomante
    partemateria:     R("Tembloarcha (partemateria)", 4, 3, 4, 5, ["Piercing 1", "Piercing Crits 2"]),
    seismo:           R("Tembloarcha (seísmo)", 5, 3, 1, 2, ['Blast 2"', "Seek Light", "Stun"]),
    barrido:          M("Tembloarcha (barrido)", 4, 4, 4, 5, ["Severe", "Shock", "Stun"]),
    // Trepatumbas
    aislador:         R("Aislador transdimensional", 5, 4, 5, 6, ["Banishment*"]),
    segadorC:         R("Segador gauss doble (concentrado)", 5, 4, 4, 5, ["Piercing 1", "Severe"]),
    segadorB:         R("Segador gauss doble (barrido)", 4, 4, 4, 5, ["Piercing 1", "Severe", 'Torrent 1"']),
    garras:           M("Garras", 4, 4, 4, 4),
    // Acelerador
    chispazo:         R("Chispazo", 4, 4, 2, 3, ['Range 4"', "Piercing 1"]),
    garrasChispazo:   M("Garras y chispazo", 3, 4, 3, 4, ["Lethal 5+", "Stun"]),
    // Reanimador
    rayoAtomizador:   R("Rayo atomizador", 4, 4, 3, 4, ['Range 6"', "Lethal 5+"]),
    garrasCola4:      M("Garras y cola", 4, 4, 3, 4),
    // Combatiente
    escalpelo:        R("Escalpelo gauss", 4, 4, 2, 3, ["Piercing 1"]),
    teslaC:           R("Lanzapartículas tesla (concentrado)", 4, 4, 2, 3),
    teslaR:           R("Lanzapartículas tesla (relámpago viviente)", 4, 4, 2, 3, ['Blast 2"']),
    garrasCola:       M("Garras y cola", 3, 4, 3, 4),
  },
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // palabras: CANÓPTICO (los constructos: Macrocitos y Trepatumbas), MACROCITO, y el tipo de agente
  agentes: {
    geomante:    { nombre: "Geomante", lider: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["partemateria", "seismo", "barrido"],
      unicas: ["perturbacionGeomantica", "controlCanoptico", "brechaMolecular"], palabras: ["lider", "criptecnologo", "geomante"] },
    trepatumbas: { nombre: "Trepatumbas Canóptico", apl: 2, move: 5, save: 3, wounds: 18, armas: ["segadorC", "segadorB", "garras"],
      palabras: ["canoptico", "trepatumbas"] },
    acelerador:  { nombre: "Acelerador Macrocito Canóptico", apl: 2, move: 7, save: 4, wounds: 7, armas: ["chispazo", "garrasChispazo"],
      unicas: ["sobrecarga", "sobrecargaCraneal"], palabras: ["canoptico", "macrocito", "acelerador"] },
    reanimador:  { nombre: "Reanimador Macrocito Canóptico", apl: 2, move: 7, save: 4, wounds: 7, armas: ["rayoAtomizador", "garrasCola4"],
      unicas: ["hazNanoescarabajos"], palabras: ["canoptico", "macrocito", "reanimador"] },
    combatiente: { nombre: "Combatiente Macrocito Canóptico", apl: 2, move: 7, save: 4, wounds: 7, armas: ["escalpelo", "garrasCola"],
      palabras: ["canoptico", "macrocito", "combatiente"] },
  },
  // Opciones de arma (equipo: las armas que lleva en lugar de las de su ficha); cada agente elige por separado.
  // max: cuántos agentes del comando pueden llevar esa opción (solo un Aislador transdimensional).
  elecciones: [{
    id: "armasTrepatumbas", agentes: ["trepatumbas"],
    opciones: [
      { id: "ccSegador",  nombre: "Segador gauss doble y garras", equipo: ["segadorC", "segadorB", "garras"] },
      { id: "ccAislador", nombre: "Aislador transdimensional y garras", equipo: ["aislador", "garras"], max: 1 },
    ],
  }, {
    id: "armasCombatienteCC", agentes: ["combatiente"],
    opciones: [
      { id: "ccEscalpelo", nombre: "Escalpelo gauss y garras y cola", equipo: ["escalpelo", "garrasCola"] },
      { id: "ccTesla",     nombre: "Lanzapartículas tesla y garras y cola", equipo: ["teslaC", "teslaR", "garrasCola"] },
    ],
  }],
  // composición fija: 1 Geomante, 2 Trepatumbas, 1 Acelerador, 1 Reanimador y 3 Combatientes
  composicion: {
    selecciones: 8,
    requiere: [
      { claves: ["geomante"], min: 1, max: 1, nombre: "Geomante" },
      { claves: ["trepatumbas"], min: 2, max: 2, nombre: "Trepatumbas" },
      { claves: ["acelerador"], min: 1, max: 1, nombre: "Acelerador" },
      { claves: ["reanimador"], min: 1, max: 1, nombre: "Reanimador" },
      { claves: ["combatiente"], min: 3, max: 3, nombre: "Combatiente" },
    ],
    repetibles: ["trepatumbas", "combatiente"],
  },
  plantilla: ["geomante", "trepatumbas", "trepatumbas", "acelerador", "reanimador", "combatiente", "combatiente", "combatiente"],
  ejemplos: [
    { nombre: "Círculo completo", desc: "El Geomante dirige a sus constructos desde la matriz de nodos.",
      agentes: ["geomante", "trepatumbas", "trepatumbas", "acelerador", "reanimador", "combatiente", "combatiente", "combatiente"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js
  recomendados: [
    { id: "recomendado:cc-matriz", nombre: "Matriz sólida", desc: "Dos Segadores gauss y Combatientes tesla: aguantar dentro de la matriz y barrer a quien entre.",
      agentes: ["geomante", "trepatumbas", "trepatumbas", "acelerador", "reanimador", "combatiente", "combatiente", "combatiente"],
      faccion: { 1: { armasTrepatumbas: "ccSegador" }, 2: { armasTrepatumbas: "ccSegador" }, 5: { armasCombatienteCC: "ccTesla" }, 6: { armasCombatienteCC: "ccTesla" }, 7: { armasCombatienteCC: "ccEscalpelo" } },
      equipo: ["ataud", "cambiafases", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:cc-destierro", nombre: "Destierro", desc: "Un Aislador transdimensional para borrar agentes grandes; Escalpelos para perforar armaduras.",
      agentes: ["geomante", "trepatumbas", "trepatumbas", "acelerador", "reanimador", "combatiente", "combatiente", "combatiente"],
      faccion: { 1: { armasTrepatumbas: "ccAislador" }, 2: { armasTrepatumbas: "ccSegador" }, 5: { armasCombatienteCC: "ccEscalpelo" }, 6: { armasCombatienteCC: "ccEscalpelo" }, 7: { armasCombatienteCC: "ccTesla" } },
      equipo: ["ataud", "cambiafases", "granadasEspeciales", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:cc-nodos", nombre: "Nodos despiertos", desc: "Mover la matriz cada punto de inflexión para llegar a los objetivos.",
      agentes: ["geomante", "trepatumbas", "trepatumbas", "acelerador", "reanimador", "combatiente", "combatiente", "combatiente"],
      faccion: { 1: { armasTrepatumbas: "ccSegador" }, 2: { armasTrepatumbas: "ccAislador" }, 5: { armasCombatienteCC: "ccTesla" }, 6: { armasCombatienteCC: "ccTesla" }, 7: { armasCombatienteCC: "ccTesla" } },
      equipo: ["nodosDespiertos", "cambiafases", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};

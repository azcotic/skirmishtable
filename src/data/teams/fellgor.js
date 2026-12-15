/**
 * Expoliagores Impíos (Fellgor Ravagers): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (octubre de 2026). Solo datos; nunca texto de reglas.
 *
 * Reglas de arma propias de este comando (nombre canónico en inglés, su efecto está en src/ui/fellgor.js y
 * src/engine/dice.js): "Headhunter" (Cazacabezas*, Cuernoentrañas), "Sensory" (Cazador sensorial*, Triturador) y
 * "Demolishing" (Golpes demoledores*, Vándalo).
 *
 * Pendiente (ver docs/PENDIENTE.md): ¡Al ataque! (gambito), Torbellino de cuchillas, Ataque contundente, Capa de oscuridad,
 * Portaicono y la LPA 1 para controlar marcadores (marcadores / movimiento especial), y los ardides Asalto despiadado e
 * Impulso sangriento.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export default {
  id: "3464059773",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Expoliagores Impíos",
  arquetipos: ["Buscar y destruir", "Infiltración"],   // arquetipos de operación táctica: por confirmar en sus reglas de equipo
  prefijo: "fg",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion). Astartes se
  // añade sola si algún agente lo es; las que se eligen antes de jugar (tácticas, plan) tienen su propia sección.
  reglasFaccion: ['furiaAsesina'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Temperamento violento', 'Emboscada', 'Disparos desgarradores', 'Determinación temeraria'],
    tiroteo: ['Asalto despiadado', 'Rabia salvaje', 'Furia animal', 'Impulso sangriento'],
  },
  armas: {
    // Cuernoférreo
    pistolaCorrompida: R("Pistola corrompida", 4, 4, 3, 5, ['Range 8"', "Rending"]),
    pistolaPlasmaN:    R("Pistola de plasma (normal)", 4, 4, 3, 5, ['Range 8"', "Piercing 1"]),
    pistolaPlasmaS:    R("Pistola de plasma (sobrecarga)", 4, 4, 4, 5, ['Range 8"', "Lethal 5+", "Piercing 1", "Hot"]),
    mazaBestial:       M("Maza bestial", 4, 3, 4, 4, ["Brutal"]),
    espadaSierra:      M("Espada sierra corrompida", 4, 3, 4, 5, ["Rending"]),
    // comunes
    pistolaAutomatica: R("Pistola automática", 4, 4, 2, 3, ['Range 8"']),
    cuchilla:          M("Cuchilla", 4, 3, 4, 5),
    // Flujogrey, Portalacras, Cuernoentrañas
    cuchillasTriples:  M("Cuchillas triples", 4, 3, 4, 5, ["Ceaseless"]),
    punoBionico:       M("Puño biónico", 4, 3, 4, 5, ["Brutal"]),
    cortacraneos:      M("Cortacráneos", 4, 3, 4, 5, ["Lethal 5+", "Headhunter"]),
    // Domador
    latigoDisparo:     R("Látigo de púas (disparo)", 4, 2, 2, 3, ['Range 3"', "Stun", "Lethal 4+"]),
    latigoCombate:     M("Látigo de púas (combate)", 4, 3, 2, 3, ["Shock", "Lethal 4+"]),
    // Triturador
    garrasLetales:     M("Garras letales", 4, 4, 4, 6, ["Ceaseless", "Sensory"]),
    // Chamán
    maldicionTecnologica: R("Maldición tecnológica", 4, 3, 1, 3, ["Seek Light", "Rending", "Saturate", "PSYCHIC"]),
    baculoGrey:        M("Báculo de la grey", 4, 3, 3, 5, ["Shock"]),
    // Vándalo
    aplastacuerpos:    M("Aplastacuerpos", 4, 4, 5, 5, ["Brutal", "Demolishing"]),
  },
  // Opciones de arma de la hoja del comando (equipo: las armas que lleva en lugar de las de su ficha)
  elecciones: [{
    id: "armasCuernoferreo", agentes: ["cuernoferreo"],
    opciones: [
      { id: "corrompida", nombre: "Pistola corrompida y espada sierra corrompida", equipo: ["pistolaCorrompida", "espadaSierra"] },
      { id: "plasma", nombre: "Pistola de plasma y maza bestial", equipo: ["pistolaPlasmaN", "pistolaPlasmaS", "mazaBestial"] },
    ],
  }, {
    id: "armasCombatiente", agentes: ["combatiente"],
    opciones: [
      { id: "maza", nombre: "Pistola automática y maza bestial", equipo: ["pistolaAutomatica", "mazaBestial"] },
      { id: "cuchilla", nombre: "Pistola automática y cuchilla", equipo: ["pistolaAutomatica", "cuchilla"] },
    ],
  }],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // imagen: retrato del agente en battlekit.killteam.ru (solo el enlace; el navegador la baja de allí; ver src/data/battlekit.js)
  agentes: {
    cuernoferreo:  { nombre: "Cuernoférreo", imagen: "https://battlekit.killteam.ru/img/rosters/36.png", lider: true, apl: 2, move: 6, save: 5, wounds: 11, armas: ["pistolaCorrompida", "espadaSierra"], palabras: ["cuernoferreo"] },
    penaDeMuerte:  { nombre: "Pena de Muerte", imagen: "https://battlekit.killteam.ru/img/rosters/37.png", apl: 2, move: 6, save: 4, wounds: 10, armas: ["pistolaAutomatica", "mazaBestial"],
      unicas: ["tanidoGong"], palabras: ["penaDeMuerte"] },
    flujogrey:     { nombre: "Flujogrey", imagen: "https://battlekit.killteam.ru/img/rosters/38.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["cuchillasTriples"], unicas: ["torbellinoCuchillas"], palabras: ["flujogrey"] },
    portalacras:   { nombre: "Portalacras", imagen: "https://battlekit.killteam.ru/img/rosters/39.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["pistolaAutomatica", "punoBionico"], unicas: ["ataqueContundente"], palabras: ["portalacras"] },
    cuernoentranas: { nombre: "Cuernoentrañas", imagen: "https://battlekit.killteam.ru/img/rosters/40.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["pistolaAutomatica", "cortacraneos"], dobleCombate: true, palabras: ["cuernoentranas"] },
    domador:       { nombre: "Domador", imagen: "https://battlekit.killteam.ru/img/rosters/41.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["pistolaAutomatica", "latigoDisparo", "latigoCombate"], unicas: ["incitarFuria"], palabras: ["domador"] },
    triturador:    { nombre: "Triturador", imagen: "https://battlekit.killteam.ru/img/rosters/42.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["garrasLetales"], palabras: ["triturador"] },
    chaman:        { nombre: "Chamán", imagen: "https://battlekit.killteam.ru/img/rosters/43.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["pistolaAutomatica", "maldicionTecnologica", "baculoGrey"],
      unicas: ["rejuvenecimiento", "capaOscuridad"], palabras: ["chaman", "psiquico"] },
    putrecuerno:   { nombre: "Putrecuerno", imagen: "https://battlekit.killteam.ru/img/rosters/44.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["pistolaAutomatica", "cuchilla"], palabras: ["putrecuerno"] },
    vandalo:       { nombre: "Vándalo", imagen: "https://battlekit.killteam.ru/img/rosters/45.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["aplastacuerpos"], unicas: ["golpeCircular"], palabras: ["vandalo"] },
    combatiente:   { nombre: "Combatiente", imagen: "https://battlekit.killteam.ru/img/rosters/46.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["pistolaAutomatica", "mazaBestial"], palabras: ["combatiente"] },
  },
  // composición: 1 Cuernoférreo y 9 agentes de la lista; cada uno una sola vez salvo los Combatientes
  composicion: {
    selecciones: 10,
    requiere: [{ claves: ["cuernoferreo"], min: 1, max: 1, nombre: "Cuernoférreo" }],
    repetibles: ["combatiente"],
  },
  plantilla: ["cuernoferreo", "penaDeMuerte", "flujogrey", "portalacras", "cuernoentranas", "domador", "triturador", "chaman", "vandalo", "combatiente"],
  ejemplos: [
    { nombre: "Manada completa", desc: "Un poco de todo: apoyo del Chamán, asalto y muchos golpes.",
      agentes: ["cuernoferreo", "penaDeMuerte", "flujogrey", "portalacras", "cuernoentranas", "domador", "triturador", "chaman", "vandalo", "combatiente"] },
    { nombre: "Furia a granel", desc: "Muchos Combatientes y los cazadores más brutales.",
      agentes: ["cuernoferreo", "triturador", "vandalo", "cuernoentranas", "domador", "chaman", "combatiente", "combatiente", "combatiente", "combatiente"] },
  ],
  // Equipos recomendados (pantalla de formación): 3 por comando, completos y con la forma de un equipo guardado
  // (src/game/equiposGuardados.js): agentes en orden, elecciones de facción por índice de agente, equipo, granadas
  // (cuántas de las 2 especiales son de humo y de las 2 explosivas son frag) y tácticas. `recomendadosDe(id)`
  // (index.js) les añade el comando; tests/unit/equipos-guardados.test.js comprueba que todos cumplen las reglas.
  recomendados: [
    { id: "recomendado:fg-manada-completa", nombre: "Manada completa", desc: "Un poco de todo: apoyo del Chamán, asalto y muchos golpes.",
      agentes: ["cuernoferreo", "penaDeMuerte", "flujogrey", "portalacras", "cuernoentranas", "domador", "triturador", "chaman", "vandalo", "combatiente"],
      faccion: { 0: { armasCuernoferreo: "corrompida" }, 9: { armasCombatiente: "maza" } },
      equipo: ["adornos", "marcas", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:fg-furia-a-granel", nombre: "Furia a granel", desc: "Muchos Combatientes y los cazadores más brutales.",
      agentes: ["cuernoferreo", "triturador", "vandalo", "cuernoentranas", "domador", "chaman", "combatiente", "combatiente", "combatiente", "combatiente"],
      faccion: { 0: { armasCuernoferreo: "plasma" }, 6: { armasCombatiente: "maza" }, 7: { armasCombatiente: "maza" }, 8: { armasCombatiente: "cuchilla" }, 9: { armasCombatiente: "cuchilla" } },
      equipo: ["pintura", "selloCaos", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: [] },
    { id: "recomendado:fg-cazadores", nombre: "Cazadores", desc: "Un grupo variado de cazadores, todos distintos, con el Putrecuerno y el Domador al frente.",
      agentes: ["cuernoferreo", "penaDeMuerte", "flujogrey", "portalacras", "domador", "triturador", "chaman", "vandalo", "putrecuerno", "combatiente"],
      faccion: { 0: { armasCuernoferreo: "corrompida" }, 9: { armasCombatiente: "cuchilla" } },
      equipo: ["marcas", "selloCaos", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
  ],
};

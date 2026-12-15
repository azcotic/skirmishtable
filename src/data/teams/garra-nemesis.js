/**
 * Garra Némesis (Nemesis Claw, Night Lords): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español e inglés (02/10/2024). Solo datos (atributos,
 * ATAQ./IMP./DAÑO y el nombre de cada regla de arma); nunca texto de reglas.
 * Las reglas de arma van con su nombre canónico en inglés (lo que entiende el motor); la
 * interfaz las muestra en español (src/i18n/es.js, REGLAS_ARMA).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export default {
  id: "3352828814",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Garra Némesis",
  arquetipos: ["Infiltración", "Buscar y destruir"],   // arquetipos de operación táctica: oficial (por confirmar en sus reglas de equipo en español)
  prefijo: "gn",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion). Astartes se
  // añade sola si algún agente lo es; las que se eligen antes de jugar (tácticas, plan) tienen su propia sección.
  reglasFaccion: ['astartesGN', 'ataviados'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Venimos a por vosotros', 'La caza negra', 'Avistar la presa', 'Volver a la oscuridad'],
    tiroteo: ['Vocogrito', 'Muerte al falso emperador', 'Predisposición homicida', 'Luchador rastrero'],
  },
  // Astartes (regla de facción): dos Disparar (al menos uno con pistola bólter, bólter o pistola bólter con mirilla)
  // o dos Combatir en su activación; reacciona con cualquier orden
  astartesBolter: true,
  armas: {
    pistolaBolter:    R("Pistola bólter", 4, 3, 3, 4, ['Range 8"']),
    pistolaPlasmaN:   R("Pistola de plasma (normal)", 4, 3, 3, 5, ['Range 8"', "Piercing 1"]),
    pistolaPlasmaS:   R("Pistola de plasma (sobrecarga)", 4, 3, 4, 5, ['Range 8"', "Hot", "Lethal 5+", "Piercing 1"]),
    mirillaCorto:     R("Pistola bólter con mirilla (corto alcance)", 4, 3, 3, 4, ['Range 8"', "Lethal 5+"]),
    mirillaLargo:     R("Pistola bólter con mirilla (largo alcance)", 4, 3, 3, 4),
    vialTerrotoxinas: R("Vial de terrotoxinas", 5, 3, 2, 0, ['Range 6"', 'Blast 2"', "Devastating 3", "Limited 1", "Saturate", "Terrorchem*"]),
    lanzallamas:      R("Lanzallamas", 4, 2, 3, 3, ['Range 8"', "Saturate", 'Torrent 2"']),
    rifleFusion:      R("Rifle de fusión", 4, 3, 6, 3, ['Range 6"', "Devastating 4", "Piercing 2"]),
    riflePlasmaN:     R("Rifle de plasma (normal)", 4, 3, 4, 6, ["Piercing 1"]),
    riflePlasmaS:     R("Rifle de plasma (sobrecarga)", 4, 3, 5, 6, ["Hot", "Lethal 5+", "Piercing 1"]),
    bolterPesadoC:    R("Bólter pesado (concentrado)", 5, 3, 4, 5, ["Heavy (Reposition only)", "Piercing Crits 1"]),
    bolterPesadoB:    R("Bólter pesado (barrido)", 4, 3, 4, 5, ["Heavy (Reposition only)", "Piercing Crits 1", 'Torrent 1"']),
    lanzamisilesF:    R("Lanzamisiles (frag)", 4, 3, 3, 5, ['Blast 2"', "Heavy (Reposition only)"]),
    lanzamisilesP:    R("Lanzamisiles (perforante)", 4, 3, 5, 7, ["Heavy (Reposition only)", "Piercing 1"]),
    bolter:           R("Bólter", 4, 3, 3, 4),
    cuchillaSierra:   M("Cuchilla sierra de Nostramo", 5, 3, 4, 5, ["Rending"]),
    filoContaminado:  M("Filo contaminado", 5, 3, 3, 5, ["Terrorchem*"]),
    archaSierra:      M("Archa sierra de Nostramo", 5, 3, 4, 6, ["Rending"]),
    punoEnergia:      M("Puño de energía", 5, 4, 5, 7, ["Brutal"]),
    mazaEnergia:      M("Maza de energía", 5, 3, 4, 6, ["Shock"]),
    armaEnergia:      M("Arma de energía", 5, 3, 4, 6, ["Lethal 5+"]),
    garrasRelampago:  M("Garras relámpago", 5, 3, 4, 5, ["Ceaseless", "Lethal 5+"]),
    espadaSierra:     M("Espada sierra", 5, 3, 4, 5),
    punos:            M("Puños", 4, 3, 3, 4),
  },
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // imagen: retrato del agente en battlekit.killteam.ru (solo el enlace; el navegador la baja de allí; ver src/data/battlekit.js)
  agentes: {
    visionario:    { nombre: "Visionario", imagen: "https://battlekit.killteam.ru/img/rosters/319.png", lider: true, astartes: true, unicas: ["premonicion", "corazonada"], apl: 3, move: 6, save: 3, wounds: 15, armas: ["pistolaBolter", "armaEnergia"] },
    siembramiedos: { nombre: "Siembramiedos", imagen: "https://battlekit.killteam.ru/img/rosters/320.png", astartes: true, unicas: ["envenenarObjetivo"], apl: 3, move: 6, save: 3, wounds: 14, armas: ["mirillaCorto", "mirillaLargo", "vialTerrotoxinas", "filoContaminado"] },
    tirador:       { nombre: "Tirador", imagen: "https://battlekit.killteam.ru/img/rosters/325.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["riflePlasmaN", "riflePlasmaS", "pistolaBolter", "punos"] },
    tiradorPesado: { nombre: "Tirador pesado", imagen: "https://battlekit.killteam.ru/img/rosters/324.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["bolterPesadoC", "bolterPesadoB", "pistolaBolter", "punos"] },
    aullador:      { nombre: "Aullador", imagen: "https://battlekit.killteam.ru/img/rosters/321.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["garrasRelampago"] },
    robapieles:    { nombre: "Robapieles", imagen: "https://battlekit.killteam.ru/img/rosters/322.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["pistolaBolter", "archaSierra"] },
    ventrilokar:   { nombre: "Ventrilokar", imagen: "https://battlekit.killteam.ru/img/rosters/323.png", astartes: true, unicas: ["imitacionDesconcertante"], apl: 3, move: 6, save: 3, wounds: 14, armas: ["pistolaBolter", "espadaSierra"] },
    combatiente:   { nombre: "Combatiente", imagen: "https://battlekit.killteam.ru/img/rosters/326.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["pistolaBolter", "espadaSierra"] },
  },
  // Opciones de arma de la hoja de equipo (equipo: las armas que lleva en lugar de las de su ficha). Los agentes del
  // mismo tipo eligen juntos (src/game/formacion.js). La primera opción es la de su ficha.
  elecciones: [{
    id: "armasVisionario", agentes: ["visionario"],
    opciones: [
      { id: "gnPuno",    nombre: "Pistola bólter y puño de energía", equipo: ["pistolaBolter", "punoEnergia"] },
      { id: "gnMaza",    nombre: "Pistola bólter y maza de energía", equipo: ["pistolaBolter", "mazaEnergia"] },
      { id: "gnArmaE",   nombre: "Pistola bólter y arma de energía", equipo: ["pistolaBolter", "armaEnergia"] },
      { id: "gnPlasmaC", nombre: "Pistola de plasma y cuchilla sierra de Nostramo", equipo: ["pistolaPlasmaN", "pistolaPlasmaS", "cuchillaSierra"] },
    ],
  }, {
    id: "armasTirador", agentes: ["tirador"],
    opciones: [
      { id: "gnLanzallamas", nombre: "Lanzallamas", equipo: ["lanzallamas", "pistolaBolter", "punos"] },
      { id: "gnFusion",      nombre: "Rifle de fusión", equipo: ["rifleFusion", "pistolaBolter", "punos"] },
      { id: "gnPlasma",      nombre: "Rifle de plasma", equipo: ["riflePlasmaN", "riflePlasmaS", "pistolaBolter", "punos"] },
    ],
  }, {
    id: "armasPesado", agentes: ["tiradorPesado"],
    opciones: [
      { id: "gnBolterP",  nombre: "Bólter pesado", equipo: ["bolterPesadoC", "bolterPesadoB", "pistolaBolter", "punos"] },
      { id: "gnMisiles",  nombre: "Lanzamisiles", equipo: ["lanzamisilesF", "lanzamisilesP", "pistolaBolter", "punos"] },
    ],
  }, {
    id: "armasCombatiente", agentes: ["combatiente"],
    opciones: [
      { id: "gnEspada", nombre: "Pistola bólter y espada sierra", equipo: ["pistolaBolter", "espadaSierra"] },
      { id: "gnBolter", nombre: "Bólter y puños", equipo: ["bolter", "punos"] },
    ],
  }],
  // composición: 6 agentes, el Visionario y 5 más; cada uno una sola vez salvo el Combatiente
  composicion: {
    selecciones: 6,
    requiere: [{ claves: ["visionario"], min: 1, nombre: "Visionario" }],
    repetibles: ["combatiente"],
  },
  // el comando de prueba: el Visionario y 5 agentes de la lista (cada uno una vez)
  plantilla: ["visionario", "siembramiedos", "tirador", "tiradorPesado", "aullador", "robapieles"],
  // configuraciones de ejemplo (pantallas de inicio); todas cumplen la composición
  ejemplos: [
    { nombre: "Equilibrada", desc: "Un poco de todo: disparo, combate y control.",
      agentes: ["visionario", "siembramiedos", "tirador", "tiradorPesado", "aullador", "robapieles"] },
    { nombre: "Asalto", desc: "Cargar y despedazar: agentes de combate cuerpo a cuerpo.",
      agentes: ["visionario", "aullador", "robapieles", "ventrilokar", "combatiente", "combatiente"] },
    { nombre: "Fuego de apoyo", desc: "Disparar desde lejos y cubrirse.",
      agentes: ["visionario", "tirador", "tiradorPesado", "siembramiedos", "combatiente", "ventrilokar"] },
  ],
  // Equipos recomendados (pantalla de formación): 3 por comando, completos y con la forma de un equipo guardado
  // (src/game/equiposGuardados.js): agentes en orden, elecciones de facción por índice de agente, equipo, granadas
  // (cuántas de las 2 especiales son de humo y de las 2 explosivas son frag) y tácticas. `recomendadosDe(id)`
  // (index.js) les añade el comando; tests/unit/equipos-guardados.test.js comprueba que todos cumplen las reglas.
  recomendados: [
    { id: "recomendado:gn-equilibrado", nombre: "Equilibrado", desc: "Un poco de todo: disparo, combate y control.",
      agentes: ["visionario", "siembramiedos", "tirador", "tiradorPesado", "aullador", "robapieles"],
      faccion: { 0: { armasVisionario: "gnArmaE" }, 2: { armasTirador: "gnPlasma" }, 3: { armasPesado: "gnBolterP" } }, equipo: ["granadasEspeciales", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:gn-asalto", nombre: "Asalto", desc: "Cargar y despedazar: agentes de combate cuerpo a cuerpo.",
      agentes: ["visionario", "aullador", "robapieles", "ventrilokar", "combatiente", "combatiente"],
      faccion: { 0: { armasVisionario: "gnPuno" }, 4: { armasCombatiente: "gnEspada" }, 5: { armasCombatiente: "gnEspada" } }, equipo: ["granadasEspeciales", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: [] },
    { id: "recomendado:gn-fuego-de-apoyo", nombre: "Fuego de apoyo", desc: "Disparar desde lejos y cubrirse.",
      agentes: ["visionario", "tirador", "tiradorPesado", "siembramiedos", "combatiente", "ventrilokar"],
      faccion: { 0: { armasVisionario: "gnPlasmaC" }, 1: { armasTirador: "gnFusion" }, 2: { armasPesado: "gnMisiles" }, 4: { armasCombatiente: "gnBolter" } }, equipo: ["granadasEspeciales", "granadasExplosivas"], granadas: { esp: 2, exp: 0 }, tacticas: [] },
  ],
};

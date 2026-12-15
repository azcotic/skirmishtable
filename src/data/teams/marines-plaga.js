/**
 * Marines de Plaga (Plague Marines, Guardia de la Muerte): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español. Solo datos; nunca texto de reglas. Las reglas de arma van
 * con su nombre canónico en inglés (ver garra-nemesis.js): "Toxic" (Tóxica) y "Poison" (Veneno) son
 * propias de este comando; su efecto está en src/engine/efectos.js (veneno de plaga) y src/ui/plaga.js.
 *
 * Pendiente (ver docs/PENDIENTE.md): granada de plaga (equipo de facción cuyo perfil aún no tenemos),
 * ardides, equipo de facción, Icono del contagio y Portador del icono (necesitan marcadores / el ardid).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export default {
  id: "3466172522",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Marines de Plaga",
  arquetipos: ["Seguridad", "Buscar y destruir"],   // arquetipos de operación táctica: oficial
  prefijo: "mp",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion). Astartes se
  // añade sola si algún agente lo es; las que se eligen antes de jugar (tácticas, plan) tienen su propia sección.
  reglasFaccion: ['veneno', 'asquerosamente'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Contagio', 'Lentos y mortíferos', 'Nube de moscas', 'Nurgletes'],
    tiroteo: ['Veneno virulento', 'Final ponzoñoso', 'Robustez enfermiza', 'Maldición de la podredumbre'],
  },
  armas: {
    // Campeón
    pistolaPlasmaN:   R("Pistola de plasma (normal)", 4, 3, 3, 5, ['Range 8"', "Piercing 1"]),
    pistolaPlasmaS:   R("Pistola de plasma (sobrecarga)", 4, 3, 4, 5, ['Range 8"', "Lethal 5+", "Piercing 1", "Hot"]),
    espadaPlaga:      M("Espada de plaga", 5, 3, 4, 5, ["Severe", "Toxic", "Poison"]),
    // comunes
    bolter:           R("Bólter", 4, 3, 3, 4),
    bolterToxico:     R("Bólter", 4, 3, 3, 4, ["Toxic"]),
    pistolaBolter:    R("Pistola bólter", 4, 3, 3, 4, ['Range 8"']),
    punos:            M("Puños", 4, 3, 3, 4),
    // Luchador
    mayalCorrupcion:  M("Mayal de corrupción", 5, 3, 4, 5, ["Brutal", "Shock", "Severe", "Poison"]),
    // Tirador pesado
    regurgitador:     R("Regurgitador de plaga", 5, 2, 3, 3, ['Range 7"', 'Blast 2"', "Saturate", "Severe", "Poison"]),
    // Portaicono y Combatiente
    cuchilloPlaga:    M("Cuchillo de plaga", 5, 3, 3, 4, ["Severe", "Poison"]),
    cuchilloPlaga4:   M("Cuchillo de plaga", 4, 3, 3, 4, ["Severe", "Poison"]),
    // Conjuraplagas maligno (todas psíquicas)
    entropia:         R("Entropía", 4, 3, 3, 7, ["PSYCHIC", 'Range 7"', "Saturate", "Severe", "Poison"]),
    vientoPlaga:      R("Viento de plaga", 6, 3, 2, 3, ["PSYCHIC", 'Blast 1"', "Saturate", "Severe", "Poison"]),
    baculoCorrompido: M("Báculo corrompido", 4, 3, 3, 4, ["Stun", "Shock"]),
  },
  // Astartes (regla de facción): como los Ángeles de la Muerte, con pistola bólter, bólter o arma psíquica
  astartesBolter: true,
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // imagen: retrato del agente en battlekit.killteam.ru (solo el enlace; el navegador la baja de allí; ver src/data/battlekit.js)
  agentes: {
    campeon:     { nombre: "Campeón Marine de Plaga", imagen: "https://battlekit.killteam.ru/img/rosters/385.png", lider: true, astartes: true, apl: 3, move: 5, save: 3, wounds: 15, armas: ["pistolaPlasmaN", "pistolaPlasmaS", "espadaPlaga"],
      palabras: ["campeon"] },
    // Granadero: granada de plaga pendiente; granada perforante sin gastar usos del comando y con +1 a Impactar (src/game/granadas.js)
    bombardero:  { nombre: "Bombardero", imagen: "https://battlekit.killteam.ru/img/rosters/387.png", astartes: true, apl: 3, move: 5, save: 3, wounds: 14, armas: ["bolter", "punos"], palabras: ["bombardero"] },
    luchador:    { nombre: "Luchador", imagen: "https://battlekit.killteam.ru/img/rosters/388.png", astartes: true, apl: 3, move: 5, save: 3, wounds: 14, armas: ["pistolaBolter", "mayalCorrupcion"], unicas: ["mayalGiratorio"], palabras: ["luchador"] },
    tiradorPesado: { nombre: "Tirador pesado", imagen: "https://battlekit.killteam.ru/img/rosters/389.png", astartes: true, apl: 3, move: 5, save: 3, wounds: 14, armas: ["pistolaBolter", "regurgitador", "punos"], palabras: ["tiradorPesado"] },
    portaicono:  { nombre: "Portaicono", imagen: "https://battlekit.killteam.ru/img/rosters/390.png", astartes: true, apl: 3, move: 5, save: 3, wounds: 14, armas: ["pistolaBolter", "cuchilloPlaga"], palabras: ["portaicono"] },
    conjuraplagas: { nombre: "Conjuraplagas maligno", imagen: "https://battlekit.killteam.ru/img/rosters/386.png", astartes: true, apl: 3, move: 5, save: 3, wounds: 14, armas: ["entropia", "vientoPlaga", "baculoCorrompido"],
      unicas: ["miasmaVenenoso", "vitalidadPutrida"], palabras: ["conjuraplagas"] },
    combatiente: { nombre: "Combatiente", imagen: "https://battlekit.killteam.ru/img/rosters/391.png", astartes: true, apl: 3, move: 5, save: 3, wounds: 14, armas: ["bolterToxico", "cuchilloPlaga4"], palabras: ["combatiente"] },
  },
  // composición: 1 Campeón y 5 agentes distintos de la lista (máximo uno de cada tipo)
  composicion: {
    selecciones: 6,
    requiere: [{ claves: ["campeon"], min: 1, max: 1, nombre: "Campeón" }],
    repetibles: [],
  },
  plantilla: ["campeon", "bombardero", "luchador", "tiradorPesado", "conjuraplagas", "combatiente"],
  ejemplos: [
    { nombre: "Equilibrada", desc: "Un poco de todo: fuego pesado, psíquica y combate.",
      agentes: ["campeon", "bombardero", "luchador", "tiradorPesado", "conjuraplagas", "combatiente"] },
    { nombre: "Asalto", desc: "Avanzar hasta la zona de control enemiga y envenenarlo todo.",
      agentes: ["campeon", "luchador", "combatiente", "portaicono", "bombardero", "conjuraplagas"] },
  ],
  // Equipos recomendados (pantalla de formación): 3 por comando, completos y con la forma de un equipo guardado
  // (src/game/equiposGuardados.js): agentes en orden, elecciones de facción por índice de agente, equipo, granadas
  // (cuántas de las 2 especiales son de humo y de las 2 explosivas son frag) y tácticas. `recomendadosDe(id)`
  // (index.js) les añade el comando; tests/unit/equipos-guardados.test.js comprueba que todos cumplen las reglas.
  recomendados: [
    { id: "recomendado:mp-equilibrado", nombre: "Equilibrado", desc: "Un poco de todo: fuego pesado, psíquica y combate.",
      agentes: ["campeon", "bombardero", "luchador", "tiradorPesado", "conjuraplagas", "combatiente"],
      faccion: {}, equipo: ["granadasPlaga", "municionPlaga", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:mp-asalto", nombre: "Asalto", desc: "Avanzar hasta la zona de control enemiga y envenenarlo todo.",
      agentes: ["campeon", "luchador", "combatiente", "portaicono", "bombardero", "conjuraplagas"],
      faccion: {}, equipo: ["campanas", "ventilacion", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: [] },
    { id: "recomendado:mp-fuego-y-plaga", nombre: "Fuego y plaga", desc: "Aguantar con el Portaicono y soltar granadas, fuego pesado y psíquica desde el centro.",
      agentes: ["campeon", "portaicono", "tiradorPesado", "bombardero", "conjuraplagas", "combatiente"],
      faccion: {}, equipo: ["granadasPlaga", "campanas", "granadasEspeciales", "granadasExplosivas"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
  ],
};

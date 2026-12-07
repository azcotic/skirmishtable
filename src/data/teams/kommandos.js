/**
 * Orkomandos (Ork Kommandos): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (junio de 2026). Solo datos; nunca texto de reglas. Las reglas de arma
 * van con su nombre canónico en inglés (ver garra-nemesis.js); "Explosive*" (Explosiva*) y "Hidden*" (Posición oculta*)
 * son propias de este comando (el * remite a la ficha).
 *
 * Reglas de la ficha y del comando: src/game/kommandos.js y src/ui/kommandos.js.
 * Pendiente (ver docs/PENDIENTE.md): marcadores (Abrir brecha, Tengo un plan, fichas de Explosivos/Dinamita/Arpón),
 * Gancho pa' trepar, ¡Bum! y Explosiva (Garrapato Bomba), Prescindible, ardides ¡Ssshhhh! y ¡Machakazloz!.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export default {
  id: "3348911404",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Orkomandos",
  prefijo: "ok",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion). Astartes se
  // añade sola si algún agente lo es; las que se eligen antes de jugar (tácticas, plan) tienen su propia sección.
  reglasFaccion: ['degolladorez'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['¡Dakka! ¡Dakka! ¡Dakka!', '¡Waaagh!', 'Ezkondidoz', '¡Sssshhhh!'],
    tiroteo: ['¡Machakazloz!', 'Zolo ez un razguño', 'Aztutoz pero brutoz', 'No te parez'],
  },
  armas: {
    // Noble
    piztola:          R("Piztola", 4, 4, 3, 4, ['Range 8"']),
    piztolaCulata:    R("Piztola", 4, 4, 3, 4),                       // con Culata plegable: sin Alcance
    granRebanadora:   M("Gran rebanadora", 5, 3, 5, 6),
    garraEnergia:     M("Garra d'energía", 4, 3, 5, 7, ["Brutal", "Shock"]),
    // Garrapato Bomba
    explozivoz:       R("Explozivoz", 6, 4, 4, 5, ['Blast 1"', "Limited 1", "Explosive*"]),
    mordizquitoz:     M("Mordizquitoz", 3, 4, 4, 5),
    // Orkorraso
    rebanadora:       M("Rebanadora", 4, 3, 4, 5),
    // Orkoriete
    arieteAzedio:     M("Ariete de azedio", 4, 4, 5, 5, ["Brutal", "Shock", "Severe"]),
    // Achicharrador
    achicharradorTromba:    R("Achicharrador (tromba)", 4, 2, 3, 3, ['Range 4"', "Seek", "Saturate", 'Torrent 0"']),
    achicharradorEstandar:  R("Achicharrador (estándar)", 4, 2, 3, 3, ['Range 8"', 'Torrent 2"', "Saturate"]),
    // Teleko
    piztolaKalambrazo:       R("Piztola kalambrazo", 6, 4, 1, 0, ['Range 8"', "Stun", "Devastating 2", "Severe"]),
    piztolaKalambrazoCulata: R("Piztola kalambrazo", 6, 4, 1, 0, ["Stun", "Devastating 2", "Severe"]),
    // Zueltadakka
    dakkaLargo:       R("Dakkatralladora (largo alcance)", 5, 4, 3, 4),
    dakkaCorto:       R("Dakkatralladora (corto alcance)", 5, 4, 3, 4, ['Range 9"', "Ceaseless"]),
    // Kanijo
    rebanadoraGrot:   M("Rebanadora de Grot", 3, 5, 1, 4),
    // Chiko Kobete
    lanzakobetezApuntado: R("Lanzakobetez (apuntado)", 6, 4, 4, 5, ['Blast 1"', "Ceaseless", "Heavy (Dash only)"]),
    lanzakobetezMovil:    R("Lanzakobetez (móvil)", 6, 4, 4, 5, ['Blast 1"']),
    // Rajador
    kuchillozArrojadizoz: R("Kuchilloz arrojadizoz", 4, 3, 2, 5, ['Range 6"', "Silent"]),
    rebanadorazGemelaz:   M("Rebanadoraz gemelaz", 4, 3, 4, 5, ["Ceaseless", "Lethal 5+"]),
    // Francotiradork (oculto, inmóvil, barrido: confirmado con la tarjeta)
    akribilladorOculto:  R("Akribillador pezado kon mirilla (oculto)", 5, 3, 3, 3, ["Devastating 2", "Heavy", "Silent", "Hidden*"]),
    akribilladorInmovil: R("Akribillador pezado kon mirilla (inmóvil)", 5, 3, 3, 3, ["Devastating 2", "Heavy"]),
    akribilladorBarrido: R("Akribillador pezado kon mirilla (barrido)", 5, 3, 3, 4, ['Heavy (Dash only)', 'Torrent 1"']),
    // comunes
    punos:            M("Puñoz", 3, 3, 3, 4),            // así lo escriben las tarjetas de los Orkomandos
    // equipo de facción (se reparten al armar el comando: src/game/kommandos.js)
    rebanadoraEquipo: M("Rebanadora", 3, 3, 4, 5),
    dinamita:         R("Dinamita", 5, 4, 4, 5, ['Range 4"', 'Blast 1"', "Heavy (Reposition only)", "Saturate"]),
    arpon:            R("Arpón", 4, 4, 4, 5, ['Range 8"', "Stun", "Lethal 5+"]),
  },
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // palabras: ORKOMANDO / ORKO en todos; GROT, GARRAPATO BOMBA, NOBLE... por tipo
  // imagen: retrato del agente en battlekit.killteam.ru (solo el enlace; el navegador la baja de allí; ver src/data/battlekit.js)
  agentes: {
    noble:         { nombre: "Noble Orkomando", imagen: "https://battlekit.killteam.ru/img/rosters/1.png", lider: true, apl: 3, move: 6, save: 5, wounds: 14, armas: ["piztola", "granRebanadora"],
      unicas: ["manozALaObra"], palabras: ["orkomando", "orko", "lider", "noble"] },
    garrapatoBomba: { nombre: "Garrapato Bomba", imagen: "https://battlekit.killteam.ru/img/rosters/11.png", apl: 2, move: 6, save: 5, wounds: 5, armas: ["explozivoz", "mordizquitoz"],
      palabras: ["orkomando", "orko", "garrapatoBomba"] },
    orkorraso:     { nombre: "Orkorraso", imagen: "https://battlekit.killteam.ru/img/rosters/9.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["piztola", "rebanadora"],
      palabras: ["orkomando", "orko", "orkorraso"] },
    orkoriete:     { nombre: "Orkoriete", imagen: "https://battlekit.killteam.ru/img/rosters/3.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["piztola", "arieteAzedio"],
      unicas: ["abrirBrecha"], palabras: ["orkomando", "orko", "orkoriete"] },
    achicharrador: { nombre: "Achicharrador", imagen: "https://battlekit.killteam.ru/img/rosters/7.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["achicharradorTromba", "achicharradorEstandar", "punos"],
      palabras: ["orkomando", "orko", "achicharrador"] },
    teleko:        { nombre: "Teleko", imagen: "https://battlekit.killteam.ru/img/rosters/6.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["piztolaKalambrazo", "punos"],
      unicas: ["ezkuchadme"], palabras: ["orkomando", "orko", "teleko"] },
    zueltadakka:   { nombre: "Zueltadakka", imagen: "https://battlekit.killteam.ru/img/rosters/5.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["dakkaLargo", "dakkaCorto", "punos"],
      unicas: ["dakkaATodaMecha"], palabras: ["orkomando", "orko", "zueltadakka"] },
    kanijo:        { nombre: "Kanijo Komando", imagen: "https://battlekit.killteam.ru/img/rosters/10.png", apl: 2, move: 6, save: 5, wounds: 5, armas: ["rebanadoraGrot"],
      unicas: ["ganchoPaTrepar"], palabras: ["orkomando", "orko", "grot", "kanijo"] },
    chikoKobete:   { nombre: "Chiko Kobete", imagen: "https://battlekit.killteam.ru/img/rosters/8.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["lanzakobetezApuntado", "lanzakobetezMovil", "punos"],
      palabras: ["orkomando", "orko", "chikoKobete"] },
    rajador:       { nombre: "Rajador", imagen: "https://battlekit.killteam.ru/img/rosters/2.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["kuchillozArrojadizoz", "rebanadorazGemelaz"],
      palabras: ["orkomando", "orko", "rajador"] },
    francotiradork: { nombre: "Francotiradork", imagen: "https://battlekit.killteam.ru/img/rosters/4.png", apl: 2, move: 6, save: 5, wounds: 10, armas: ["akribilladorOculto", "akribilladorInmovil", "akribilladorBarrido", "punos"],
      palabras: ["orkomando", "orko", "francotiradork"] },
  },
  // Opciones de arma del Noble (equipo: las armas que lleva en lugar de las de su ficha)
  elecciones: [{
    id: "armasNoble", agentes: ["noble"],
    opciones: [
      { id: "granRebanadora", nombre: "Piztola y gran rebanadora", equipo: ["piztola", "granRebanadora"] },
      { id: "garraEnergia",   nombre: "Piztola y garra d'energía", equipo: ["piztola", "garraEnergia"] },
    ],
  }],
  // composición: 1 Noble + 9 selecciones. El Garrapato Bomba y el Kanijo cuentan como media selección (marcados
  // con * en la lista de selección de comando). Solo el Orkorraso se repite.
  composicion: {
    selecciones: 10,
    medio: ["garrapatoBomba", "kanijo"],
    requiere: [{ claves: ["noble"], min: 1, max: 1, nombre: "Noble Orkomando" }],
    repetibles: ["orkorraso"],
  },
  arquetipos: ["Infiltración", "Buscar y destruir"],
  plantilla: ["noble", "orkorraso", "orkorraso", "orkoriete", "achicharrador", "teleko", "zueltadakka", "chikoKobete", "rajador", "francotiradork"],
  ejemplos: [
    { nombre: "Equilibrada", desc: "Fuego de apoyo, un ariete y muchos Orkorrasos.",
      agentes: ["noble", "orkorraso", "orkorraso", "orkoriete", "achicharrador", "teleko", "zueltadakka", "chikoKobete", "rajador", "francotiradork"] },
    { nombre: "Cuchillos en la sombra", desc: "Avanzar oculto y caer sobre el enemigo con la regla Degolladorez.",
      agentes: ["noble", "orkorraso", "orkorraso", "orkorraso", "orkoriete", "rajador", "teleko", "zueltadakka", "achicharrador", "kanijo", "garrapatoBomba"] },
  ],
  // Equipos recomendados (pantalla de formación): 3 por comando, completos y con la forma de un equipo guardado
  // (src/game/equiposGuardados.js): agentes en orden, elecciones de facción por índice de agente, equipo, granadas
  // (cuántas de las 2 especiales son de humo y de las 2 explosivas son frag) y tácticas. `recomendadosDe(id)`
  // (index.js) les añade el comando; tests/unit/equipos-guardados.test.js comprueba que todos cumplen las reglas.
  recomendados: [
    { id: "recomendado:ok-equilibrada", nombre: "Equilibrada", desc: "Fuego de apoyo, un ariete y muchos Orkorrasos.",
      agentes: ["noble", "orkorraso", "orkorraso", "orkoriete", "achicharrador", "teleko", "zueltadakka", "chikoKobete", "rajador", "francotiradork"],
      faccion: { 0: { armasNoble: "granRebanadora" } }, equipo: ["rebanadoraz", "dinamita", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:ok-cuchillos-en-la-sombra", nombre: "Cuchillos en la sombra", desc: "Avanzar oculto y caer sobre el enemigo con la regla Degolladorez.",
      agentes: ["noble", "orkorraso", "orkorraso", "orkorraso", "orkoriete", "rajador", "teleko", "zueltadakka", "achicharrador", "kanijo", "garrapatoBomba"],
      faccion: { 0: { armasNoble: "garraEnergia" } }, equipo: ["culata", "arpon", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
    { id: "recomendado:ok-fuego-y-dinamita", nombre: "Fuego y dinamita", desc: "Mucho disparo y explosivos, con el Kanijo y el Garrapato Bomba de apoyo.",
      agentes: ["noble", "orkorraso", "orkorraso", "orkoriete", "achicharrador", "zueltadakka", "chikoKobete", "francotiradork", "rajador", "kanijo", "garrapatoBomba"],
      faccion: { 0: { armasNoble: "granRebanadora" } }, equipo: ["dinamita", "rebanadoraz", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: [] },
  ],
};

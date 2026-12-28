/**
 * Aguijones Alados Véspid (Vespid Stingwings, Imperio T'au): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (con la fe de erratas de octubre de 2026). Solo datos; nunca texto de reglas.
 *
 * Reglas de arma propias (nombre canónico en inglés; su efecto está en src/ui/vespid.js): "Neutron Fragment*" (Fragmento de
 * neutrones*), "Neutron Bombardment*" (Bombardeo de neutrones*) y "Skytorch*" (Antorcha celeste*: solo durante Asalto con antorcha
 * celeste). Reglas del comando (Comunión, Carga de neutrones, Volar, ardides, equipo): src/game/vespid.js y src/ui/vespid.js.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export default {
  id: "3356062570",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Aguijones Alados Véspid",
  arquetipos: ["Reconocimiento", "Buscar y destruir"],
  prefijo: "av",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['comunion', 'cargaNeutrones', 'volar'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Exoesqueleto endurecido', 'Agilidad aérea', 'Depredadores aerotransportados', 'Aguijón'],
    tiroteo: ['Ocelos', 'Vuelo raudo', 'Sobrecarga de neutrones', 'Veneno agresivo'],
  },
  armas: {
    blasterLider:   R("Bláster de neutrones", 4, 3, 3, 3, ["Devastating 2"]),                    // Himenóptero
    blaster:        R("Bláster de neutrones", 4, 4, 3, 3, ["Devastating 2"]),                    // Combatiente
    rifleN:         R("Rifle acelerador de neutrones (normal)", 4, 4, 4, 4, ["Devastating 2", "Neutron Fragment*"]),
    rifleA:         R("Rifle acelerador de neutrones (apuntado)", 4, 3, 4, 4, ["Devastating 2", "Lethal 5+", "Heavy (Dash only)", "Neutron Fragment*"]),
    aguijonN:       R("Aguijón de neutrones", 4, 4, 3, 3, ['Range 8"', "Devastating 2"]),
    granadaN:       R("Granada de neutrones", 4, 4, 3, 3, ['Range 6"', 'Blast 2"', "Devastating 2", "Limited 1", "Saturate"]),
    lanzagranadasN: R("Lanzagranadas de neutrones", 4, 4, 3, 3, ['Blast 2"', "Devastating 2", "Neutron Bombardment*"]),
    lanzallamas:    R("Lanzallamas (normal)", 4, 2, 3, 3, ['Range 8"', 'Torrent 2"', "Saturate"]),
    antorcha:       R("Lanzallamas (antorcha celeste)", 4, 2, 3, 3, ["Saturate", 'Torrent 0"', "Skytorch*"]),
    garras:         M("Garras", 3, 4, 3, 4),
    topetazo:       M("Topetazo", 3, 5, 1, 2),
  },
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // palabras: DRON (la Comunión y casi todo el equipo no lo afectan) y el tipo de agente
  agentes: {
    himenoptero:     { nombre: "Himenóptero Véspid", lider: true, peana: 28, apl: 2, move: 6, save: 5, wounds: 10, armas: ["blasterLider", "garras"],
      unicas: ["cascoComunion"], palabras: ["lider", "himenoptero"] },
    dron:            { nombre: "Dron de vigilancia", peana: 25, apl: 2, move: 8, save: 2, wounds: 5, armas: ["topetazo"],
      unicas: ["guiaAerea"], palabras: ["dron"] },
    aguijonlargo:    { nombre: "Aguijónlargo Véspid", peana: 28, apl: 2, move: 6, save: 5, wounds: 9, armas: ["rifleN", "rifleA", "garras"], palabras: ["aguijonlargo"] },
    cepasombria:     { nombre: "Cepasombría Véspid", peana: 28, apl: 2, move: 6, save: 3, wounds: 9, armas: ["aguijonN", "granadaN", "garras"], palabras: ["cepasombria"] },
    bombaceleste:    { nombre: "Bombaceleste Véspid", peana: 28, apl: 2, move: 6, save: 5, wounds: 9, armas: ["lanzagranadasN", "garras"], palabras: ["bombaceleste"] },
    guardiaenjambre: { nombre: "Guardiaenjambre Véspid", peana: 28, apl: 2, move: 6, save: 5, wounds: 9, armas: ["lanzallamas", "antorcha", "garras"],
      unicas: ["asaltoAntorcha"], palabras: ["guardiaenjambre"] },
    combatiente:     { nombre: "Combatiente Véspid", peana: 28, apl: 2, move: 6, save: 5, wounds: 9, armas: ["blaster", "garras"], palabras: ["combatiente"] },
  },
  // Entrar en comunión (Himenóptero): el ardid de estrategia que cuesta 0 PM mientras esté en la mesa y sin enemigos en su zona de control
  elecciones: [{
    id: "entrarComunion", agentes: ["himenoptero"],
    opciones: [
      { id: "avDepredadores", nombre: "Depredadores aerotransportados", ardid: "Depredadores aerotransportados" },
      { id: "avAgilidad", nombre: "Agilidad aérea", ardid: "Agilidad aérea" },
      { id: "avExoesqueleto", nombre: "Exoesqueleto endurecido", ardid: "Exoesqueleto endurecido" },
      { id: "avAguijon", nombre: "Aguijón", ardid: "Aguijón" },
    ],
  }],
  // composición: 1 Himenóptero, 1 Dron de vigilancia y 9 de la lista (cada uno una vez, salvo los Combatientes)
  composicion: {
    selecciones: 11,
    requiere: [
      { claves: ["himenoptero"], min: 1, max: 1, nombre: "Himenóptero" },
      { claves: ["dron"], min: 1, max: 1, nombre: "Dron de vigilancia" },
    ],
    repetibles: ["combatiente"],
  },
  plantilla: ["himenoptero", "dron", "aguijonlargo", "cepasombria", "bombaceleste", "guardiaenjambre", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"],
  ejemplos: [
    { nombre: "Enjambre completo", desc: "Todos los especialistas y cinco Combatientes.",
      agentes: ["himenoptero", "dron", "aguijonlargo", "cepasombria", "bombaceleste", "guardiaenjambre", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js
  recomendados: [
    { id: "recomendado:av-tormenta", nombre: "Tormenta de neutrones", desc: "Vuela y dispara cada turno: Depredadores aerotransportados gratis y puntos de Comunión de sobra.",
      agentes: ["himenoptero", "dron", "aguijonlargo", "cepasombria", "bombaceleste", "guardiaenjambre", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"],
      faccion: { 0: { entrarComunion: "avDepredadores" } },
      equipo: ["neuroestimulante", "convergencia", "acelerador", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:av-garras", nombre: "Lluvia de garras", desc: "Caer en picado y rematar en combate: Aguijón gratis y Estimulante de agresividad.",
      agentes: ["himenoptero", "dron", "aguijonlargo", "cepasombria", "bombaceleste", "guardiaenjambre", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"],
      faccion: { 0: { entrarComunion: "avAguijon" } },
      equipo: ["agresividad", "acelerador", "neuroestimulante"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:av-escurridizo", nombre: "Enjambre escurridizo", desc: "Agilidad aérea gratis para aguantar los disparos mientras cumples la misión.",
      agentes: ["himenoptero", "dron", "aguijonlargo", "cepasombria", "bombaceleste", "guardiaenjambre", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"],
      faccion: { 0: { entrarComunion: "avAgilidad" } },
      equipo: ["convergencia", "neuroestimulante", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
  ],
};

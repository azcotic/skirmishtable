/**
 * Sucesores Recuperadores (Hearthkyn Salvagers, Ligas de Votann): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (abril de 2026), con sus erratas: el propulsor de salto mueve 8″ y el Sherpa da 1 PM y una opción de
 * equipo más. Solo datos; nunca texto de reglas.
 *
 * Los nombres van sin el «Sucesor» que llevan todos en la hoja oficial: en un teléfono no aporta nada.
 *
 * Reglas del comando (Agravio, ardides, equipo y acciones): src/game/sucesores.js (sin DOM), src/ui/sucesores.js, src/ui/sucesores-mapa.js y
 * src/ui/sucesores-ia.js.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const KIN = { apl: 2, move: 5, save: 3, wounds: 8, peana: 28 };
const PESADA = "Heavy (Reposition only)";
const TODOS = ["theyn", "bulldozer", "medico", "granadero", "propulsor", "radiovinculado", "analista", "localizador", "sherpa", "tirador"];

export const SUCESORES = 'sucesores.recuperadores';

export default {
  id: SUCESORES,
  nombre: "Sucesores Recuperadores",
  arquetipos: ["Reconocimiento", "Seguridad"],
  prefijo: "re",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['agravioRE'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['La necesidad mantiene', 'El trabajo obtiene', 'Defensa templada', 'Potencia de fuego cercana'],
    tiroteo: ['Los Ancestros nos observan', 'Esfuerzo final', 'Robusto', 'Trabarse por la recompensa'],
  },
  armas: {
    pistola3:   R("Pistola bólter modelo Autoch", 4, 3, 3, 4, ['Range 8"', "Accurate 1"]),                      // Theyn
    bolter:     R("Bólter modelo Autoch", 4, 4, 3, 4, ["Accurate 1"]),
    revolver3:  R("Rebóltver", 4, 3, 3, 5, ['Range 8"']),                                                       // Theyn
    plasma:     R("Pistola de plasma EtaCarn", 4, 4, 3, 5, ['Range 8"', "Piercing 1"]),
    blaster:    R("Bláster iónico", 4, 4, 3, 4, ["Piercing Crits 1"]),
    iones:      R("Pistola de iones", 4, 3, 3, 4, ['Range 8"', "Piercing Crits 1"]),
    pistola:    R("Pistola bólter modelo Autoch", 4, 4, 3, 4, ['Range 8"', "Accurate 1"]),
    revolver:   R("Rebóltver", 4, 4, 3, 5, ['Range 8"']),                                                       // Médico de campo
    carga:      R("Carga C8 HX", 4, 3, 4, 6, ['Range 4"', 'Blast 1"', PESADA, "Limited 1", "Piercing 1", "Saturate"]),   // Granadero
    rotativoC:  R("Cañón rotativo LasMAX (concentrado)", 5, 4, 4, 5, ["Ceaseless", PESADA, "Saturate"]),        // Tirador
    rotativoB:  R("Cañón rotativo LasMAX (barrido)", 4, 4, 4, 5, ["Ceaseless", PESADA, "Saturate", 'Torrent 1"']),
    fusil:      R("Fusil lineal magnético", 4, 4, 4, 2, ["Devastating 3", "Heavy (Dash only)", "Piercing 2"]),
    haz:        R("Haz de plasma EtaCarn", 4, 4, 5, 6, ["Piercing 1", "Beam*"]),
    misilesA:   R("Lanzamisiles L7 (área)", 4, 4, 3, 5, ['Blast 2"']),
    misilesC:   R("Lanzamisiles L7 (concentrado)", 4, 4, 5, 6, ["Piercing 1"]),
    automatico: R("Rifle automático LasMAX", 4, 4, 4, 5, ["Ceaseless", "Rending"]),
    guantelete: M("Guantelete conmocionador", 4, 4, 5, 7, ["Brutal", "Shock"]),
    armaPlasma: M("Arma de plasma", 4, 3, 4, 6, ["Lethal 5+"]),
    armaSalto:  M("Arma de plasma", 4, 3, 4, 6, ["Lethal 5+", "Force Impact*"]),                                // Combatiente con propulsor de salto
    nudillos:   M("Nudillos de conmoción", 4, 3, 4, 4, ["Shock", "Ceaseless", "Lethal 5+"]),
    cuchillo4:  M("Cuchillo de plasma", 4, 4, 3, 5, ["Lethal 5+"]),                                             // Médico de campo
    cuchillo:   M("Cuchillo de plasma", 3, 4, 3, 5, ["Lethal 5+"]),                                             // equipo de facción
    punos:      M("Puños", 3, 4, 2, 3),
  },
  // Opciones de arma de la hoja del comando (equipo: las armas que lleva en lugar de las de su ficha). El Theyn elige dos:
  // cada una trae solo una parte de sus armas (parte)
  elecciones: [
    { id: "armaTheyn", parte: true, agentes: ["theyn"], opciones: [
      { id: "pistolaRE", nombre: "Pistola bólter modelo Autoch", equipo: ["pistola3"] },
      { id: "bolterTheynRE", nombre: "Bólter modelo Autoch", equipo: ["bolter"] },
      { id: "revolverRE", nombre: "Rebóltver", equipo: ["revolver3"] },
      { id: "plasmaRE", nombre: "Pistola de plasma EtaCarn", equipo: ["plasma"] },
      { id: "blasterTheynRE", nombre: "Bláster iónico", equipo: ["blaster"] },
      { id: "ionesRE", nombre: "Pistola de iones", equipo: ["iones"] },
    ] },
    { id: "filoTheyn", parte: true, agentes: ["theyn"], opciones: [
      { id: "armaPlasmaRE", nombre: "Arma de plasma", equipo: ["armaPlasma"] },
      { id: "guanteleteRE", nombre: "Guantelete conmocionador", equipo: ["guantelete"] },
    ] },
    { id: "armaTiradorRE", unica: true, agentes: ["tirador"], opciones: [
      { id: "automaticoRE", nombre: "Rifle automático LasMAX", equipo: ["automatico", "punos"] },
      { id: "hazRE", nombre: "Haz de plasma EtaCarn", equipo: ["haz", "punos"] },
      { id: "rotativoRE", nombre: "Cañón rotativo LasMAX", equipo: ["rotativoC", "rotativoB", "punos"] },
      { id: "misilesRE", nombre: "Lanzamisiles L7", equipo: ["misilesC", "misilesA", "punos"] },
      { id: "fusilRE", nombre: "Fusil lineal magnético", equipo: ["fusil", "punos"] },
    ] },
    { id: "armaSucesor", agentes: ["radiovinculado", "analista", "localizador", "sherpa", "combatiente"], opciones: [
      { id: "bolterRE", nombre: "Bólter modelo Autoch", equipo: ["bolter", "punos"] },
      { id: "blasterRE", nombre: "Bláster iónico", equipo: ["blaster", "punos"] },
    ] },
  ],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  agentes: {
    theyn:          { ...KIN, nombre: "Theyn", lider: true, wounds: 9, armas: ["pistola3", "armaPlasma"], palabras: ["lider", "theyn"] },
    bulldozer:      { ...KIN, nombre: "Bulldôzer", armas: ["pistola", "nudillos"], palabras: ["bulldozer"], unicas: ["nudillazoRE"] },
    medico:         { ...KIN, nombre: "Médico de campo", armas: ["revolver", "cuchillo4"], palabras: ["medico"], unicas: ["botiquinRE"] },
    granadero:      { ...KIN, nombre: "Granadero", armas: ["pistola", "carga", "punos"], palabras: ["granadero"], unicas: ["vayrRE"] },
    tirador:        { ...KIN, nombre: "Tirador", armas: ["automatico", "punos"], palabras: ["tirador"] },
    propulsor:      { ...KIN, nombre: "Combatiente con propulsor de salto", move: 8, armas: ["pistola", "armaSalto"], palabras: ["propulsor"] },
    radiovinculado: { ...KIN, nombre: "Radiovinculado", armas: ["bolter", "punos"], palabras: ["radiovinculado"], unicas: ["senalRE", "interferirRE"] },
    analista:       { ...KIN, nombre: "Anâlista", armas: ["bolter", "punos"], palabras: ["analista"], unicas: ["evaluacionRE"] },
    localizador:    { ...KIN, nombre: "Locâlizador", armas: ["bolter", "punos"], palabras: ["localizador"], unicas: ["avistarRE", "escaneoRE"] },
    sherpa:         { ...KIN, nombre: "Sherpa", armas: ["bolter", "punos"], palabras: ["sherpa"] },
    combatiente:    { ...KIN, nombre: "Combatiente", armas: ["bolter", "punos"], palabras: ["combatiente"] },
  },
  // composición: el Theyn y nueve más. Solo se repiten el Combatiente y el Tirador (hasta tres, cada uno con un arma distinta)
  composicion: {
    selecciones: 10,
    requiere: [
      { claves: ["theyn"], min: 1, max: 1, nombre: "Theyn" },
      { claves: ["tirador"], min: 0, max: 3, nombre: "Tirador", plural: "Tiradores" },
    ],
    repetibles: ["combatiente", "tirador"],
  },
  // Buenos suministros: con el Sherpa, una opción de equipo más (src/game/equipo.js, topeEquipo)
  equipoExtra: { sherpa: 1 },
  plantilla: TODOS,
  ejemplos: [{ nombre: "Abordaje", desc: "El Theyn, todos los especialistas y un Tirador.", agentes: TODOS }],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js. Los tres llevan a todos los especialistas; cambian el Tirador, las armas
  // del Theyn y el equipo (cinco opciones: el Sherpa da una más)
  recomendados: [
    { id: "recomendado:re-abordaje", nombre: "Abordaje", desc: "Equilibrado: el rifle automático limpia el camino y los picos recogen sin pelear el marcador.",
      agentes: TODOS, faccion: { 0: { armaTheyn: "revolverRE", filoTheyn: "armaPlasmaRE" }, 5: { armaSucesor: "bolterRE" }, 6: { armaSucesor: "blasterRE" }, 7: { armaSucesor: "bolterRE" }, 8: { armaSucesor: "blasterRE" }, 9: { armaTiradorRE: "automaticoRE" } },
      equipo: ["cuchillosRE", "herramientasRE", "mandatoRE", "barricadasLigeras", "comunicaciones"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:re-cuentas", nombre: "Ajuste de cuentas", desc: "De cerca: Theyn con guantelete, cuchillos para todos y anclajes para llegar por arriba.",
      agentes: TODOS, faccion: { 0: { armaTheyn: "plasmaRE", filoTheyn: "guanteleteRE" }, 5: { armaSucesor: "blasterRE" }, 6: { armaSucesor: "blasterRE" }, 7: { armaSucesor: "blasterRE" }, 8: { armaSucesor: "blasterRE" }, 9: { armaTiradorRE: "hazRE" } },
      equipo: ["cuchillosRE", "anclajesRE", "herramientasRE", "granadasExplosivas", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:re-posicion", nombre: "Posición tomada", desc: "A distancia: cañón rotativo y bólteres tras las barricadas, y una segunda oportunidad para ganar la iniciativa.",
      agentes: TODOS, faccion: { 0: { armaTheyn: "bolterTheynRE", filoTheyn: "armaPlasmaRE" }, 5: { armaSucesor: "bolterRE" }, 6: { armaSucesor: "bolterRE" }, 7: { armaSucesor: "bolterRE" }, 8: { armaSucesor: "bolterRE" }, 9: { armaTiradorRE: "rotativoRE" } },
      equipo: ["mandatoRE", "anclajesRE", "herramientasRE", "barricadasLigeras", "barricadaPesada"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};

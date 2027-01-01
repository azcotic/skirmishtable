/**
 * Bandaestirpe Acechante (Farstalker Kinband, los Kroot del Imperio T'au): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (junio de 2026), con sus erratas: los filos hacen 3/5. Solo datos; nunca texto de reglas.
 *
 * Los nombres van sin el «Kroot» con el que acaban todos en la hoja oficial: en un teléfono no aporta nada.
 *
 * Reglas del comando (Acechante, presa marcada, ardides, equipo y acciones): src/game/bandaestirpe.js (sin DOM), src/ui/bandaestirpe.js,
 * src/ui/bandaestirpe-mapa.js y src/ui/bandaestirpe-ia.js.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const KROOT = { apl: 2, move: 6, save: 5, wounds: 8, peana: 28 };
const PESADA = "Heavy (Reposition only)";

export const BANDAESTIRPE = 'bandaestirpe.acechante';

export default {
  id: BANDAESTIRPE,
  nombre: "Bandaestirpe Acechante",
  arquetipos: ["Infiltración", "Reconocimiento"],
  prefijo: "ba",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['acechanteBA'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Degolladores', 'Pícaro', 'Tomar como presa', 'Brincar'],
    tiroteo: ['Emboscada salvaje', 'Escabullirse', 'Hurtar', 'Vengar la Bandaestirpe'],
  },
  armas: {
    rifle3:      R("Rifle Kroot", 4, 3, 3, 4),                                                                  // Negociamuertes y Sangrefría
    rifle:       R("Rifle Kroot", 4, 4, 3, 4),
    induccion:   R("Arma de inducción", 4, 4, 4, 5),                                                            // Negociamuertes
    trabuco:     R("Trabuco Kroot", 4, 3, 3, 3, ['Range 6"']),
    detonante:   R("Arco acelerador (flecha detonante)", 4, 3, 4, 5, ["Piercing 1"]),                           // Cazaarquero
    planeadora:  R("Arco acelerador (flecha planeadora)", 4, 3, 3, 4, ["Silent"]),
    voltaica:    R("Arco acelerador (flecha voltaica)", 4, 3, 3, 5, ['Blast 1"']),
    desollador:  R("Desollador dvorgita", 5, 2, 3, 3, ['Range 6"', "Piercing 2", PESADA, 'Torrent 2"']),        // Tirador pesado
    triballesta: R("Triballesta londaxi", 5, 4, 4, 5, ["Rending", "Piercing 1", PESADA]),
    cazaOculto:  R("Rifle de caza Kroot (oculto)", 4, 2, 3, 3, ["Devastating 3", "Heavy", "Silent", "Hidden*"]),   // Largavista
    cazaMovil:   R("Rifle de caza Kroot (móvil)", 4, 3, 3, 4),
    cazaInmovil: R("Rifle de caza Kroot (inmóvil)", 4, 2, 3, 3, ["Devastating 3", "Heavy"]),
    pistolasC:   R("Pistolas Kroot dobles (concentradas)", 4, 3, 3, 5, ['Range 8"', "Ceaseless", "Lethal 5+"]),    // Pistolero
    pistolasS:   R("Pistolas Kroot dobles (salva)", 4, 3, 3, 5, ['Range 8"', "Salvo*"]),
    ritual:      M("Filo ritual", 4, 3, 4, 5),
    filo:        M("Arma de filo", 3, 3, 3, 5),
    filos:       M("Filos de Cortapieles", 4, 3, 3, 5, ["Ceaseless", "Lethal 5+"]),
    filoAcecho:  M("Filo de Acechador", 4, 3, 3, 5, ["Rending", "Balanced"]),
    colmillos:   M("Colmillos destripadores", 4, 3, 3, 4, ["Rending"]),
  },
  // Opciones de arma de la hoja del comando (equipo: las armas que lleva en lugar de las de su ficha)
  elecciones: [
    { id: "armaNegociamuertes", agentes: ["negociamuertes"], opciones: [
      { id: "rifleBA", nombre: "Rifle Kroot", equipo: ["rifle3", "ritual"] },
      { id: "induccionBA", nombre: "Arma de inducción", equipo: ["induccion", "ritual"] },
    ] },
    { id: "armaPesadaBA", agentes: ["tiradorPesado"], opciones: [
      { id: "desolladorBA", nombre: "Desollador dvorgita", equipo: ["desollador", "filo"] },
      { id: "triballestaBA", nombre: "Triballesta londaxi", equipo: ["triballesta", "filo"] },
    ] },
    { id: "armaCombatienteBA", agentes: ["combatiente"], opciones: [
      { id: "rifleCombatienteBA", nombre: "Rifle Kroot", equipo: ["rifle", "filo"] },
      { id: "trabucoBA", nombre: "Trabuco Kroot", equipo: ["trabuco", "filo"] },
    ] },
  ],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  agentes: {
    negociamuertes: { ...KROOT, nombre: "Negociamuertes", lider: true, peana: 32, wounds: 9, armas: ["rifle3", "ritual"], palabras: ["lider", "negociamuertes"] },
    cazaarquero:    { ...KROOT, nombre: "Cazaarquero", armas: ["detonante", "planeadora", "voltaica", "filo"], palabras: ["cazaarquero"], unicas: ["energizarBA"] },
    largavista:     { ...KROOT, nombre: "Largavista", armas: ["cazaMovil", "cazaInmovil", "cazaOculto", "filo"], palabras: ["largavista"], unicas: ["largaVistaBA"] },
    sangrefria:     { ...KROOT, nombre: "Sangrefría", wounds: 9, armas: ["rifle3", "filo"], palabras: ["sangrefria"] },
    pistolero:      { ...KROOT, nombre: "Pistolero", armas: ["pistolasC", "pistolasS", "filo"], palabras: ["pistolero"] },
    cortapieles:    { ...KROOT, nombre: "Cortapieles", armas: ["filos"], palabras: ["cortapieles"] },
    acechador:      { ...KROOT, nombre: "Acechador", armas: ["trabuco", "filoAcecho"], palabras: ["acechador"], unicas: ["furtivoBA"] },
    mastin:         { ...KROOT, nombre: "Mastín de guerra", move: 8, wounds: 7, armas: ["colmillos"], palabras: ["mastin"], unicas: ["traerBA"] },
    rastreador:     { ...KROOT, nombre: "Rastreador", armas: ["rifle", "filo"], palabras: ["rastreador"], unicas: ["pechraBA", "ojosBA"] },
    tiradorPesado:  { ...KROOT, nombre: "Tirador pesado", armas: ["desollador", "filo"], palabras: ["tiradorPesado"] },
    combatiente:    { ...KROOT, nombre: "Combatiente", armas: ["rifle", "filo"], palabras: ["combatiente"] },
  },
  // composición: el Negociamuertes y once más. Solo se repiten el Combatiente y, hasta dos, el Mastín de guerra
  composicion: {
    selecciones: 12,
    requiere: [
      { claves: ["negociamuertes"], min: 1, max: 1, nombre: "Negociamuertes" },
      { claves: ["mastin"], min: 0, max: 2, nombre: "Mastín de guerra" },
    ],
    repetibles: ["combatiente", "mastin"],
  },
  plantilla: ["negociamuertes", "cazaarquero", "largavista", "sangrefria", "pistolero", "cortapieles", "acechador", "mastin", "mastin", "rastreador", "tiradorPesado", "combatiente"],
  ejemplos: [
    { nombre: "Partida de caza", desc: "El Negociamuertes, todos los especialistas, dos mastines y un Combatiente.",
      agentes: ["negociamuertes", "cazaarquero", "largavista", "sangrefria", "pistolero", "cortapieles", "acechador", "mastin", "mastin", "rastreador", "tiradorPesado", "combatiente"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js. Los tres llevan a todos los especialistas; cambian las armas que se eligen
  // y el equipo
  recomendados: [
    { id: "recomendado:ba-caceria", nombre: "La cacería", desc: "Equilibrado: el desollador y las balas perforantes abren armaduras, y la carne cura a quien haga falta.",
      agentes: ["negociamuertes", "cazaarquero", "largavista", "sangrefria", "pistolero", "cortapieles", "acechador", "mastin", "mastin", "rastreador", "tiradorPesado", "combatiente"],
      faccion: { 0: { armaNegociamuertes: "rifleBA" }, 10: { armaPesadaBA: "desolladorBA" }, 11: { armaCombatienteBA: "trabucoBA" } },
      equipo: ["perforanteBA", "carneBA", "trofeoBA", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:ba-lejos", nombre: "Tiro desde la maleza", desc: "A distancia: triballesta y rifles de largo alcance, con balas perforantes y de toxinas.",
      agentes: ["negociamuertes", "cazaarquero", "largavista", "sangrefria", "pistolero", "cortapieles", "acechador", "mastin", "mastin", "rastreador", "tiradorPesado", "combatiente"],
      faccion: { 0: { armaNegociamuertes: "rifleBA" }, 10: { armaPesadaBA: "triballestaBA" }, 11: { armaCombatienteBA: "rifleCombatienteBA" } },
      equipo: ["perforanteBA", "toxinasBA", "comunicaciones", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:ba-trofeos", nombre: "Trofeos", desc: "De cerca: el Negociamuertes con arma de inducción, carne para aguantar y un trofeo para el golpe decisivo.",
      agentes: ["negociamuertes", "cazaarquero", "largavista", "sangrefria", "pistolero", "cortapieles", "acechador", "mastin", "mastin", "rastreador", "tiradorPesado", "combatiente"],
      faccion: { 0: { armaNegociamuertes: "induccionBA" }, 10: { armaPesadaBA: "desolladorBA" }, 11: { armaCombatienteBA: "trabucoBA" } },
      equipo: ["carneBA", "trofeoBA", "toxinasBA", "comunicaciones"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};

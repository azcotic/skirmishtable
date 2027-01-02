/**
 * Los Caballeros del Delirio: comando casero (homebrew) del usuario, inspirado en los Cortes Comecarne de Age of Sigmar. No es un comando oficial de
 * Kill Team: números, composición y reglas salen de su documento. Solo datos; nunca texto de reglas.
 *
 * Nombres: los oficiales en español de GW (Perfiles de batalla de Age of Sigmar, diciembre de 2026). El documento traía «Cazador de Sangre Abominable
 * (?)» y «Cortesano Acechante»: en español son Guardián Sangriento Abominable y Cortesano Acechador (de la Cripta). El Portador del Relicario y el
 * Carnicero de la Cripta no existen como unidades oficiales: conservan el nombre del documento.
 *
 * Reglas: src/game/delirio.js (sin DOM), src/ui/delirio.js (tiradas, ardides y acciones), src/ui/delirio-mapa.js (lo que se coloca y se dibuja en el
 * mapa) y src/ui/delirio-ia.js (la computadora).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export const DELIRIO = 'delirio.caballeros';

export default {
  id: DELIRIO,
  nombre: "Los Caballeros del Delirio",
  arquetipos: ["Buscar y destruir", "Reconocimiento"],
  prefijo: "de",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['decretoDE', 'festinDE', 'ilusionDE'],
  ardides: {
    estrategia: ['Marcha del Festín', 'Juramento del Caballo', 'Ecos de la Corte', 'Sed de Sangre Real'],
    tiroteo: ['Desprecio por el Dolor', 'Grito de Locura', 'Carga Imparable', 'Banquete Oportuno'],
  },
  armas: {
    alarido:     R("Alarido Infernal", 4, 3, 3, 4, ['Range 6"', 'Torrent 1"', "Piercing 1", "Saturate"]),
    gritoCaza:   R("Grito de Caza", 4, 3, 2, 4, ['Range 6"', "Piercing 1"]),
    gritoMortal: R("Grito Mortal", 4, 3, 2, 3, ['Range 6"', "Piercing 1", "Saturate"]),
    maldicion:   R("Maldición de Sangre", 4, 3, 3, 4, ["PSYCHIC", 'Range 6"', "Saturate"]),
    cuchillas:   M("Cuchillas de carnicero", 4, 3, 4, 6, ["Severe"]),
    garrote:     M("Garrote de hueso", 4, 3, 5, 6, ["Brutal"]),
    garras:      M("Garras", 4, 3, 4, 5),
    afiladas:    M("Garras afiladas", 4, 3, 4, 5),
    aladas:      M("Garras aladas", 4, 3, 4, 5, ["Ceaseless"]),
    reales:      M("Garras reales", 4, 3, 4, 5, ["Rending"]),
    colmillos:   M("Garras y colmillos reales", 4, 2, 4, 6, ["Lethal 5+"]),
    maza:        M("Gran maza de hueso", 4, 3, 5, 7, ["Brutal"]),
    relicario:   M("Relicario de huesos", 4, 3, 4, 5, ["Shock"]),
  },
  // palabras: «regenera» (Regeneración o Sangre de Reyes: 2 heridas al activarse) y «vuela» (Volar)
  agentes: {
    archirregente: { nombre: "Archirregente Abominable", lider: true, peana: 40, apl: 3, move: 6, save: 4, wounds: 14, armas: ["reales", "maldicion"], palabras: ["lider", "abominable", "regenera"], unicas: ["frenesiRealDE"] },
    rey:           { nombre: "Rey Necrófago Abominable", lider: true, peana: 32, apl: 3, move: 7, save: 4, wounds: 14, armas: ["colmillos"], palabras: ["lider", "abominable"] },
    guardian:      { nombre: "Guardián Sangriento Abominable", lider: true, peana: 40, apl: 3, move: 7, save: 4, wounds: 13, armas: ["aladas", "gritoCaza"], palabras: ["lider", "abominable", "vuela"] },
    acechador:     { nombre: "Cortesano Acechador", peana: 50, apl: 3, move: 6, save: 4, wounds: 15, armas: ["maza"], palabras: ["cortesano", "regenera"] },
    infernal:      { nombre: "Cortesano Infernal", peana: 50, apl: 3, move: 7, save: 4, wounds: 13, armas: ["alarido", "garras"], palabras: ["cortesano", "vuela"], unicas: ["cantoGuerraDE"] },
    portador:      { nombre: "Portador del Relicario", peana: 50, apl: 3, move: 6, save: 4, wounds: 15, armas: ["relicario"], palabras: ["portador", "regenera"] },
    carnicero:     { nombre: "Carnicero de la Cripta", peana: 50, apl: 3, move: 6, save: 4, wounds: 14, armas: ["cuchillas"], palabras: ["carnicero"] },
    horror:        { nombre: "Horror de la Cripta", peana: 50, apl: 3, move: 6, save: 4, wounds: 15, armas: ["garrote"], palabras: ["horror", "regenera"] },
    desollador:    { nombre: "Desollador de la Cripta", peana: 50, apl: 3, move: 7, save: 4, wounds: 13, armas: ["gritoMortal", "afiladas"], palabras: ["desollador", "vuela"] },
  },
  // composición: 1 líder y 5 agentes más; los especialistas, uno de cada; Horrores y Desolladores, sin límite
  composicion: {
    selecciones: 6,
    requiere: [{ claves: ["archirregente", "rey", "guardian"], min: 1, max: 1, nombre: "Líder" }],
    repetibles: ["horror", "desollador"],
  },
  plantilla: ["guardian", "acechador", "infernal", "portador", "horror", "desollador"],
  ejemplos: [
    { nombre: "Corte de Hueso y Trono", desc: "Un muro de carne que se cura solo, plantado en el Trono.", agentes: ["archirregente", "acechador", "portador", "horror", "horror", "horror"] },
    { nombre: "Cacería Alada del Rey", desc: "Alas, gritos y cuchillas sobre la Bestia.", agentes: ["rey", "infernal", "carnicero", "desollador", "desollador", "desollador"] },
    { nombre: "Banquete Equilibrado", desc: "Un poco de todo en la mesa.", agentes: ["guardian", "acechador", "infernal", "portador", "horror", "desollador"] },
  ],
  // Equipos recomendados (pantalla de formación): los tres del documento. Ver garra-nemesis.js
  recomendados: [
    { id: "recomendado:de-hueso-trono", nombre: "Corte de Hueso y Trono", desc: "Seis moles que se curan solas toman el Trono y no se levantan. El Portador pesa más en los objetivos.",
      agentes: ["archirregente", "acechador", "portador", "horror", "horror", "horror"], faccion: {}, equipo: ["calizDE", "reliquiaDE", "mantoDE", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:de-caceria-alada", nombre: "Cacería Alada del Rey", desc: "Vuelan sobre todo, gritan de cerca y caen juntos sobre la Bestia. Pegan pronto o no cenan.",
      agentes: ["rey", "infernal", "carnicero", "desollador", "desollador", "desollador"], faccion: {}, equipo: ["unguentoDE", "calizDE", "reliquiaDE", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:de-banquete", nombre: "Banquete Equilibrado", desc: "Gritos, aguante en los objetivos y buena pegada: el menú para conocer a la corte.",
      agentes: ["guardian", "acechador", "infernal", "portador", "horror", "desollador"], faccion: {}, equipo: ["calizDE", "reliquiaDE", "unguentoDE", "mantoDE"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};

/**
 * Ángeles de la Muerte (Angels of Death): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (26/08/2026). Sus cartas de tácticas de capítulo quedaron sin actualizar: valen la hoja de
 * erratas y el PDF inglés de la misma fecha (Resueltos, Robustos, Tiradores certeros y Especialistas en asedios). Solo datos;
 * nunca texto de reglas. Las reglas de arma van con su nombre canónico en inglés (ver garra-nemesis.js).
 *
 * Los 9 agentes revisados contra sus fichas de datos. Las reglas propias de cada ficha (Líder
 * heroico, Granadero, Capa de camuflaje, Óptica…) y las de facción están en docs/PENDIENTE.md.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

// combinaciones de arma a distancia y de combate (una opción de cada categoría)
const combinar = (distancia, combate) => distancia.flatMap(([d, nd]) => combate.map(([c, nc]) =>
  ({ id: `${d}+${c}`, nombre: `${nd} y ${nc.charAt(0).toLowerCase()}${nc.slice(1)}`, equipo: [d, c] })));
const COMBATE_SARGENTO = [["armaEnergia", "Arma de energía"], ["espadaSierra", "Espada sierra"],
  ["martilloTrueno", "Martillo de trueno"], ["punoEnergia", "Puño de energía"]];
// el Sargento Intercesor: las mismas armas de combate con 4 ataques en lugar de 5, o solo los puños
const COMBATE_INTERCESOR = [...COMBATE_SARGENTO.map(([k, n]) => [k + "4", n]), ["punos", "Puños"]];

// Tácticas de capítulo (regla de facción): se elige una primaria y una secundaria para el comando.
// ids solo con letras (viajan en las partidas en línea); sus efectos están en src/ui/ardides.js.
export const TACTICAS = [
  { id: "agresivos",  nombre: "Agresivos" },
  { id: "duelistas",  nombre: "Duelistas" },
  { id: "resueltos",  nombre: "Resueltos" },
  { id: "sigilosos",  nombre: "Sigilosos" },
  { id: "moviles",    nombre: "Móviles" },
  { id: "robustos",   nombre: "Robustos" },
  { id: "tiradores",  nombre: "Tiradores certeros" },
  { id: "asedios",    nombre: "Especialistas en asedios" },
];

export default {
  id: "2272196183",                 // modelos azules (Ultramarines) del catálogo de Steam
  nombre: "Ángeles de la Muerte",
  arquetipos: ["Seguridad", "Buscar y destruir"],   // arquetipos de operación táctica: oficial
  prefijo: "am",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion). Astartes se
  // añade sola si algún agente lo es; las que se eligen antes de jugar (tácticas, plan) tienen su propia sección.
  reglasFaccion: [],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Doctrina de combate', 'Y no conocerán el miedo', 'Tácticas flexibles', 'Indomitus'],
    tiroteo: ['Ajustar doctrina', 'Fisiología transhumana', 'Asalto de choque', 'Ira de venganza'],
  },
  armas: {
    // fichas del Capitán y del Sargento Intercesor de Asalto
    pistolaBolterPesada: R("Pistola bólter pesada", 4, 3, 3, 4, ['Range 8"', "Piercing Crits 1"]),
    pistolaPlasmaN:      R("Pistola de plasma (normal)", 4, 3, 3, 5, ['Range 8"', "Piercing 1"]),
    pistolaPlasmaS:      R("Pistola de plasma (sobrecarga)", 4, 3, 4, 5, ['Range 8"', "Lethal 5+", "Piercing 1", "Hot"]),
    pistolaLanzallamas:  R("Pistola lanzallamas", 4, 2, 3, 3, ['Range 6"', 'Torrent 1"', "Saturate"]),
    armaEnergia:         M("Arma de energía", 5, 3, 4, 6, ["Lethal 5+"]),
    espadaSierra:        M("Espada sierra", 5, 3, 4, 5),
    martilloTrueno:      M("Martillo de trueno", 5, 4, 5, 6, ["Stun", "Shock"]),
    punoEnergia:         M("Puño de energía", 5, 4, 5, 7, ["Brutal"]),
    punoEnergiaCapitan:  M("Puño de energía", 5, 3, 5, 7, ["Brutal"]),   // el del Capitán impacta a 3+
    // Sargento Intercesor, Tirador Intercesor y Tirador Intercesor Pesado
    rifleBolter:         R("Rifle bólter", 4, 3, 3, 4, ["Piercing Crits 1"]),
    rifleBolterAuto:     R("Rifle bólter automático", 4, 3, 3, 4, ['Torrent 1"']),
    silencioPesado:      R("Rifle bólter silencio (pesado)", 4, 3, 3, 5, ["Piercing Crits 1", "Lethal 5+", "Heavy (Dash only)"]),
    silencioMovil:       R("Rifle bólter silencio (móvil)", 4, 3, 3, 4),
    armaEnergia4:        M("Arma de energía", 4, 3, 4, 6, ["Lethal 5+"]),
    espadaSierra4:       M("Espada sierra", 4, 3, 4, 5),
    martilloTrueno4:     M("Martillo de trueno", 4, 4, 5, 6, ["Stun", "Shock"]),
    punoEnergia4:        M("Puño de energía", 4, 4, 5, 7, ["Brutal"]),
    punos:               M("Puños", 4, 3, 3, 4),
    lanzagranadasFrag:   R("Lanzagranadas auxiliar (frag)", 4, 3, 2, 4, ['Blast 2"']),
    lanzagranadasPerf:   R("Lanzagranadas auxiliar (perforante)", 4, 3, 4, 5, ["Piercing 1"]),
    bolterPesadoC:       R("Bólter pesado (concentrado)", 5, 3, 4, 5, ["Piercing Crits 1"]),
    bolterPesadoB:       R("Bólter pesado (barrido)", 4, 3, 4, 5, ["Piercing Crits 1", 'Torrent 1"']),
    pistolaBolter:       R("Pistola bólter", 4, 3, 3, 4, ['Range 8"']),
    // Francotirador Eliminador
    francoEjecutor:      R("Rifle bólter de francotirador (ejecutor)", 4, 2, 3, 4, ["Seek Light", "Heavy (Dash only)", "Saturate", "Silent"]),
    francoHiperfrag:     R("Rifle bólter de francotirador (hiperfrag)", 4, 2, 2, 4, ['Blast 1"', "Heavy (Dash only)", "Silent"]),
    francoMortis:        R("Rifle bólter de francotirador (mortis)", 4, 2, 3, 3, ["Devastating 3", "Piercing 1", "Heavy (Dash only)", "Silent"]),
  },
  // Astartes (regla de facción): dos Disparar (al menos uno con un arma bólter) o dos Combatir;
  // con estas armas, el segundo disparo con la misma cuesta 1 PA más
  astartesBolter: true,
  armasPesadasAstartes: ["francoEjecutor", "francoHiperfrag", "francoMortis", "bolterPesadoC", "bolterPesadoB"],
  tacticas: TACTICAS,
  // Opciones de arma de la hoja del comando (equipo: las armas que lleva en lugar de las de su ficha)
  elecciones: [{
    // Veterano del Capítulo (Sargentos): una táctica de capítulo adicional solo para este agente
    id: "veterano", agentes: ["sargentoAsalto", "sargentoIntercesor"],
    opciones: TACTICAS.map(t => ({ id: t.id, nombre: t.nombre, tactica: t.id })),
  }, {
    id: "armasSargentoAsalto", agentes: ["sargentoAsalto"],
    opciones: [
      ...combinar([["pistolaBolterPesada", "Pistola bólter pesada"], ["pistolaLanzallamas", "Pistola lanzallamas"]], COMBATE_SARGENTO),
      { id: "plasma+espadaSierra", nombre: "Pistola de plasma y espada sierra", equipo: ["pistolaPlasmaN", "pistolaPlasmaS", "espadaSierra"] },
    ],
  }, {
    id: "armasSargento", agentes: ["sargentoIntercesor"],
    opciones: combinar([["rifleBolterAuto", "Rifle bólter automático"], ["rifleBolter", "Rifle bólter"],
      ["silencio", "Rifle bólter silencio"]], COMBATE_INTERCESOR)
      .map(o => ({ ...o, equipo: o.equipo.flatMap(k => k === "silencio" ? ["silencioPesado", "silencioMovil"] : [k]) })),
  }, {
    id: "armasTiradorIntercesor", agentes: ["tiradorIntercesor"],
    opciones: [
      { id: "auto",     nombre: "Rifle bólter automático", equipo: ["lanzagranadasFrag", "lanzagranadasPerf", "rifleBolterAuto", "punos"] },
      { id: "bolter",   nombre: "Rifle bólter",            equipo: ["lanzagranadasFrag", "lanzagranadasPerf", "rifleBolter", "punos"] },
      { id: "silencio", nombre: "Rifle bólter silencio",   equipo: ["lanzagranadasFrag", "lanzagranadasPerf", "silencioPesado", "silencioMovil", "punos"] },
    ],
  }, {
    id: "armasCombatienteIntercesor", agentes: ["combatienteIntercesor"],
    opciones: [
      { id: "auto",     nombre: "Rifle bólter automático y puños", equipo: ["rifleBolterAuto", "punos"] },
      { id: "bolter",   nombre: "Rifle bólter y puños",            equipo: ["rifleBolter", "punos"] },
      { id: "silencio", nombre: "Rifle bólter silencio y puños",   equipo: ["silencioPesado", "silencioMovil", "punos"] },
    ],
  }],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // imagen: retrato del agente en battlekit.killteam.ru (solo el enlace; el navegador la baja de allí; ver src/data/battlekit.js)
  agentes: {
    // habilidades: reglas que preguntan al jugador en una ventana (ver src/ui/ardides.js, habilidadesDe).
    //   id: clave del texto en T.habilidades · cuando: momento en que se ofrece (danoNormal: un dado de
    //   ataque normal va a hacerle daño) · ventana: tipo de pregunta (siNo) · usos: "batalla" = una vez
    capitan:               { nombre: "Capitán Marine Espacial", imagen: "https://battlekit.killteam.ru/img/rosters/306.png", lider: true, astartes: true, apl: 3, move: 6, save: 3, wounds: 15, armas: ["pistolaPlasmaN", "pistolaPlasmaS", "punoEnergiaCapitan"],
      habilidades: [{ id: "aura", cuando: "danoNormal", ventana: "siNo", usos: "batalla" }] },
    sargentoAsalto:        { nombre: "Sargento Intercesor de Asalto", imagen: "https://battlekit.killteam.ru/img/rosters/54.png", lider: true, astartes: true, apl: 3, move: 6, save: 3, wounds: 15, armas: ["pistolaBolterPesada", "espadaSierra"] },
    tiradorPesado:         { nombre: "Tirador Intercesor Pesado", imagen: "https://battlekit.killteam.ru/img/rosters/309.png", astartes: true, apl: 3, move: 5, save: 3, wounds: 18, armas: ["bolterPesadoC", "bolterPesadoB", "pistolaBolter", "punos"] },
    tiradorIntercesor:     { nombre: "Tirador Intercesor", imagen: "https://battlekit.killteam.ru/img/rosters/59.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["lanzagranadasFrag", "lanzagranadasPerf", "rifleBolter", "punos"] },
    sargentoIntercesor:    { nombre: "Sargento Intercesor", imagen: "https://battlekit.killteam.ru/img/rosters/55.png", lider: true, astartes: true, apl: 3, move: 6, save: 3, wounds: 15, armas: ["rifleBolter", "espadaSierra4"] },
    // Granadero: usa granadas frag y perforantes sin gastar los usos del comando y con +1 a Impactar (src/game/granadas.js)
    granaderoAsalto:       { nombre: "Granadero Intercesor de Asalto", imagen: "https://battlekit.killteam.ru/img/rosters/57.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["pistolaBolterPesada", "espadaSierra"] },
    combatienteAsalto:     { nombre: "Combatiente Intercesor de Asalto", imagen: "https://battlekit.killteam.ru/img/rosters/56.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["pistolaBolterPesada", "espadaSierra"] },
    // Capa de camuflaje (src/ui/ardides.js) y la acción única Óptica (src/game/unicas.js, src/ui/unicas.js)
    francotirador:         { nombre: "Francotirador Eliminador", imagen: "https://battlekit.killteam.ru/img/rosters/308.png", astartes: true, apl: 3, move: 7, save: 3, wounds: 12, armas: ["francoEjecutor", "francoHiperfrag", "francoMortis", "pistolaBolter", "punos"], unicas: ["optica"] },
    combatienteIntercesor: { nombre: "Combatiente Intercesor", imagen: "https://battlekit.killteam.ru/img/rosters/58.png", astartes: true, apl: 3, move: 6, save: 3, wounds: 14, armas: ["rifleBolter", "punos"] },
  },
  // composición (hoja del comando): 1 líder y 5 agentes de la lista; cada uno una sola vez salvo
  // los combatientes
  composicion: {
    selecciones: 6,
    requiere: [{ claves: ["sargentoAsalto", "sargentoIntercesor", "capitan"], min: 1, max: 1, nombre: "Líder" }],
    repetibles: ["combatienteAsalto", "combatienteIntercesor"],
  },
  plantilla: ["sargentoIntercesor", "tiradorIntercesor", "combatienteIntercesor", "combatienteIntercesor", "tiradorPesado", "francotirador"],
  ejemplos: [
    { nombre: "Línea de bólteres", desc: "Disparar desde la cobertura con rifles bólter y apoyo pesado.",
      agentes: ["sargentoIntercesor", "tiradorIntercesor", "combatienteIntercesor", "combatienteIntercesor", "tiradorPesado", "francotirador"] },
    { nombre: "Asalto", desc: "Avanzar rápido y trabarse en combate con los Intercesores de Asalto.",
      agentes: ["sargentoAsalto", "granaderoAsalto", "combatienteAsalto", "combatienteAsalto", "combatienteAsalto", "tiradorIntercesor"] },
    { nombre: "Capitán", desc: "El Capitán al frente de un comando mixto.",
      agentes: ["capitan", "granaderoAsalto", "combatienteAsalto", "tiradorIntercesor", "tiradorPesado", "francotirador"] },
  ],
  // Equipos recomendados (pantalla de formación): 3 por comando, completos y con la forma de un equipo guardado
  // (src/game/equiposGuardados.js): agentes en orden, elecciones de facción por índice de agente, equipo, granadas
  // (cuántas de las 2 especiales son de humo y de las 2 explosivas son frag) y tácticas. `recomendadosDe(id)`
  // (index.js) les añade el comando; tests/unit/equipos-guardados.test.js comprueba que todos cumplen las reglas.
  recomendados: [
    { id: "recomendado:am-linea-de-bolteres", nombre: "Línea de bólteres", desc: "Disparar desde la cobertura con rifles bólter y apoyo pesado.",
      agentes: ["sargentoIntercesor", "tiradorIntercesor", "combatienteIntercesor", "granaderoAsalto", "tiradorPesado", "francotirador"],
      faccion: { 0: { veterano: "sigilosos", armasSargento: "rifleBolter+espadaSierra4" }, 1: { armasTiradorIntercesor: "bolter" },
        2: { armasCombatienteIntercesor: "bolter" } },
      equipo: ["sellos", "auspex", "granadasEspeciales", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: ["tiradores", "robustos"] },
    { id: "recomendado:am-asalto", nombre: "Asalto", desc: "El Sargento de Asalto y su Granadero se traban mientras los tiradores los cubren.",
      agentes: ["sargentoAsalto", "granaderoAsalto", "combatienteAsalto", "tiradorPesado", "francotirador", "tiradorIntercesor"],
      faccion: { 0: { veterano: "duelistas", armasSargentoAsalto: "pistolaBolterPesada+espadaSierra" }, 5: { armasTiradorIntercesor: "auto" } },
      equipo: ["relicarios", "escudos", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: ["agresivos", "moviles"] },
    { id: "recomendado:am-capitan", nombre: "Capitán", desc: "El Capitán al frente de un comando mixto.",
      agentes: ["capitan", "granaderoAsalto", "combatienteAsalto", "tiradorIntercesor", "tiradorPesado", "francotirador"],
      faccion: { 3: { armasTiradorIntercesor: "silencio" } },
      equipo: ["sellos", "escudos", "granadasEspeciales", "granadasExplosivas"], granadas: { esp: 2, exp: 1 }, tacticas: ["resueltos", "tiradores"] },
    // Por capítulo: las reglas no dicen qué tácticas lleva cada uno. Son una propuesta, según cómo pelea en el trasfondo y lo que aconsejan las guías
    // (Goonhammer: Agresivos y Duelistas para los Ángeles Sangrientos; Robustos con Duelistas; Sigilosos o Robustos con fuego de bólter).
    // color: src/data/capitulos.js; se cambia aparte
    { id: "recomendado:am-ultramarines", capitulo: true, nombre: "Ultramarines", desc: "El Capitán y un comando para todo: aguanta los disparos y afina el bólter.",
      agentes: ["capitan", "tiradorIntercesor", "combatienteIntercesor", "granaderoAsalto", "tiradorPesado", "francotirador"], faccion: { 1: { armasTiradorIntercesor: "bolter" }, 2: { armasCombatienteIntercesor: "bolter" } },
      equipo: ["sellos", "auspex", "granadasEspeciales", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: ["robustos", "tiradores"] },
    { id: "recomendado:am-angeles-sangrientos", capitulo: true, nombre: "Ángeles Sangrientos", desc: "Asalto puro: críticos en combate y bloqueos con cada éxito.",
      agentes: ["sargentoAsalto", "granaderoAsalto", "combatienteAsalto", "tiradorPesado", "francotirador", "tiradorIntercesor"], faccion: { 0: { veterano: "moviles", armasSargentoAsalto: "pistolaBolterPesada+espadaSierra" }, 5: { armasTiradorIntercesor: "auto" } },
      equipo: ["relicarios", "escudos", "sellos", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: ["agresivos", "duelistas"], color: "rojo" },
    { id: "recomendado:am-punos-imperiales", capitulo: true, nombre: "Puños Imperiales", desc: "Quietos y con bólter: la cobertura del enemigo no le sirve de nada.",
      agentes: ["sargentoIntercesor", "tiradorIntercesor", "combatienteIntercesor", "tiradorPesado", "francotirador", "granaderoAsalto"], faccion: { 0: { veterano: "robustos", armasSargento: "rifleBolter+punoEnergia4" }, 1: { armasTiradorIntercesor: "bolter" }, 2: { armasCombatienteIntercesor: "bolter" } },
      equipo: ["auspex", "sellos", "barricadasLigeras", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: ["asedios", "tiradores"], color: "amarillo" },
    { id: "recomendado:am-salamandras", capitulo: true, nombre: "Salamandras", desc: "Fuego y martillo de cerca, con una armadura que cuesta romper.",
      agentes: ["sargentoAsalto", "granaderoAsalto", "combatienteAsalto", "tiradorPesado", "francotirador", "tiradorIntercesor"], faccion: { 0: { veterano: "duelistas", armasSargentoAsalto: "pistolaLanzallamas+martilloTrueno" }, 5: { armasTiradorIntercesor: "bolter" } },
      equipo: ["sellos", "escudos", "relicarios", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: ["robustos", "resueltos"], color: "verde" },
    { id: "recomendado:am-guardia-del-cuervo", capitulo: true, nombre: "Guardia del Cuervo", desc: "A cubierto casi intocables, con rifles silencio y humo para acercarse.",
      agentes: ["sargentoIntercesor", "tiradorIntercesor", "combatienteIntercesor", "tiradorPesado", "francotirador", "granaderoAsalto"], faccion: { 0: { veterano: "moviles", armasSargento: "silencio+armaEnergia4" }, 1: { armasTiradorIntercesor: "silencio" }, 2: { armasCombatienteIntercesor: "silencio" } },
      equipo: ["auspex", "granadasEspeciales", "sellos", "comunicaciones"], granadas: { esp: 2, exp: 1 }, tacticas: ["sigilosos", "tiradores"], color: "negro" },
    { id: "recomendado:am-templarios-negros", capitulo: true, nombre: "Templarios Negros", desc: "Duelistas que avanzan sin miedo a los disparos.",
      agentes: ["sargentoAsalto", "granaderoAsalto", "combatienteAsalto", "tiradorPesado", "francotirador", "tiradorIntercesor"], faccion: { 0: { veterano: "agresivos", armasSargentoAsalto: "pistolaBolterPesada+armaEnergia" }, 5: { armasTiradorIntercesor: "auto" } },
      equipo: ["relicarios", "escudos", "sellos", "granadasEspeciales"], granadas: { esp: 1, exp: 1 }, tacticas: ["duelistas", "robustos"], color: "negro" },
    { id: "recomendado:am-cicatrices-blancas", capitulo: true, nombre: "Cicatrices Blancas", desc: "Golpean, se van y vuelven a cargar: nadie los deja trabados.",
      agentes: ["sargentoAsalto", "granaderoAsalto", "combatienteAsalto", "tiradorPesado", "francotirador", "tiradorIntercesor"], faccion: { 0: { veterano: "duelistas", armasSargentoAsalto: "pistolaBolterPesada+armaEnergia" }, 5: { armasTiradorIntercesor: "auto" } },
      equipo: ["escudos", "granadasEspeciales", "granadasExplosivas", "sellos"], granadas: { esp: 2, exp: 1 }, tacticas: ["moviles", "agresivos"], color: "blanco" },
    { id: "recomendado:am-angeles-oscuros", capitulo: true, nombre: "Ángeles Oscuros", desc: "Plasma del Capitán y fuego firme: ni aturdidos pierden el paso.",
      agentes: ["capitan", "tiradorIntercesor", "combatienteIntercesor", "granaderoAsalto", "tiradorPesado", "francotirador"], faccion: { 1: { armasTiradorIntercesor: "bolter" }, 2: { armasCombatienteIntercesor: "bolter" } },
      equipo: ["auspex", "sellos", "relicarios", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: ["resueltos", "tiradores"], color: "verdeoscuro" },
  ],
};

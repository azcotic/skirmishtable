/**
 * Acciones únicas psíquicas de los Hechiceros del Aquelarre Disforme (sin DOM).
 * Los textos están en src/i18n/es.js (T.unicas); aquí solo los números y las reglas de quién puede.
 *
 * - proteccionDestino: un agente amigo visible; mientras dure, quien le dispare repite sus dados de
 *   defensa fallados (src/engine/dice.js, repiteDefensa).
 * - saboteaDestino: un enemigo a 9″ o menos y visible; mientras dure, repite los 6 de sus dados de
 *   ataque al disparar, combatir o contraatacar (repiteSeises) y su LPA cuenta 1 menos para
 *   controlar un marcador (aún no hay marcadores).
 * - ritual: un agente amigo a 6″ o menos y visible recupera hasta 2D3 heridas; una vez por punto de
 *   inflexión para todo el bando.
 * - prender: un enemigo visible; mientras dure, las armas de los agentes del bando contra él tienen
 *   Incesante.
 * - cuerno (Cuerno de la manada, 0 PA, no psíquica): +1″ de Movimiento a los Tzaangor amigos hasta el siguiente
 *   punto de inflexión.
 * - flujoTemporal: un agente amigo a 6″ o menos y visible deja un marcador donde está y, al final de su siguiente
 *   activación, vuelve a él (src/game/aquelarre.js).
 *
 * Los efectos duran hasta que el agente que los puso empiece su siguiente activación, quede
 * incapacitado o un agente amigo repita la acción (lo que ocurra antes).
 */
import { opGap } from '../engine/geometry.js';
import { opcionesDe } from '../data/teams/index.js';
import { KINDS } from '../engine/world.js';
import { combatirDoble, empezo, enZonaDeControl, puede } from './acciones.js';
import { asterismoActivo } from '../ui/saurios-plan.js';
import { ESPECIALES, esLiberador, quedan } from './granadas.js';
import { bombaViruelas, unicaConFuria } from './fellgor.js';
import { hayVisionario, objetivosEnvenenables, puntosClarividencia, usadaEsePI } from './nemesis.js';
import { KACHIVACHEZ, costeBrecha, esOrkorraso, kachivacheLibre, puntoBrecha } from './kommandos.js';

export const UNICAS = {
  // Equipo universal (src/ui/objetos.js): Recarga de munición en el depósito (0 PA) y Moverse con barricada (1 PA)
  reabastecer: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, equipo: true },
  moverBarricada: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, equipo: true },
  proteccionDestino: { pa: 1, objetivo: 'amigo', alcance: null, duradera: true },
  saboteaDestino: { pa: 1, objetivo: 'enemigo', alcance: 9, duradera: true },
  ritual: { pa: 1, objetivo: 'amigo', alcance: 6, unaPorPI: true },
  prender: { pa: 1, objetivo: 'enemigo', alcance: null, duradera: true },
  cuerno: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, unaPorPI: true },
  // Granadas especiales del equipo universal (src/game/granadas.js): las puede usar cualquier agente del comando
  granadaHumo: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, granada: true },
  granadaAturdidora: { pa: 1, objetivo: 'enemigo', alcance: 6, granada: true },
  flujoTemporal: { pa: 1, objetivo: 'amigo', alcance: 6 },
  // Ángeles de la Muerte: Óptica (Francotirador Eliminador): hasta el inicio de su siguiente activación, sus blancos no cuentan
  // como ofuscados (src/ui/unicas.js); no en zona de control enemiga
  optica: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, duradera: true },
  // Marines de Plaga (src/game/plaga.js): Miasma venenoso y Vitalidad pútrida (psíquicas) y Mayal giratorio (cuenta como Combatir)
  miasmaVenenoso: { pa: 1, objetivo: 'enemigo', alcance: 7, plaga: true },
  vitalidadPutrida: { pa: 1, objetivo: 'amigo', propio: true, alcance: 3, unaPorPI: true, plaga: true },
  mayalGiratorio: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, plaga: true, combate: true },
  // Orkomandos (src/game/kommandos.js): Apoyo (+1 LPA a un Orkomando amigo; ¡Manoz a la obra!, no como reacción), ¡Dakka a toda mecha! (Correr y
  // Disparar libres; no en zona de control ni con orden de ocultarse), Abrir brecha (marcador de Brecha junto al terreno; 1 PA
  // menos si ya se reposicionó o cargó) y Gancho pa' trepar (cuenta como Reposicionarse: se redespliega junto a un punto de terreno)
  manozALaObra: { pa: 1, objetivo: 'amigo', alcance: 6, kommandos: true, apoyo: true, noReaccion: true, excluir: ['garrapatoBomba'] },
  ezkuchadme: { pa: 1, objetivo: 'amigo', alcance: 6, kommandos: true, apoyo: true, excluir: ['garrapatoBomba'] },
  dakkaATodaMecha: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, kommandos: true, noOculto: true },
  abrirBrecha: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, kommandos: true },
  ganchoPaTrepar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, kommandos: true },
  // Expoliagores Impíos (src/game/fellgor.js, src/ui/fellgor.js). Torbellino de cuchillas: Reposicionarse libre (se paga al
  // soltar al agente). Ataque contundente: Combatir y Disparar libres, también en zona de control (`libre`). Capa de
  // oscuridad: efecto sobre el propio Chamán (src/ui/fellgor.js, capaCubre).
  tanidoGong: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, duradera: true, fellgor: true },
  golpeCircular: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, noOcultarse: true, fellgor: true },
  incitarFuria: { pa: 1, objetivo: 'amigo', alcance: 3, excluir: ['chaman', 'cuernoferreo'], fellgor: true },
  rejuvenecimiento: { pa: 1, objetivo: 'amigo', propio: true, alcance: 6, herido: true, sinFuria: true, fellgor: true },
  torbellinoCuchillas: { pa: 2, objetivo: null, alcance: null, sinObjetivo: true, noOcultarse: true, fellgor: true },
  ataqueContundente: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, libre: true, fellgor: true },
  capaOscuridad: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, duradera: true, fellgor: true },
  // Garra Némesis (src/game/nemesis.js, src/ui/nemesis.js): premonicion y corazonada gastan puntos de Clarividencia del Visionario;
  // envenenarObjetivo pone una ficha en un marcador de objetivo; imitacionDesconcertante: un enemigo a 6″ (sin exigir vista)
  premonicion: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, nemesis: true },
  corazonada: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, nemesis: true },
  envenenarObjetivo: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, nemesis: true },
  imitacionDesconcertante: { pa: 1, objetivo: 'enemigo', alcance: 6, sinVista: true, nemesis: true },
  // Exploradores Lobo (src/game/lobos.js, src/ui/lobos.js): Bálsamos curativos (1D3+3 a un amigo en su zona de control, una vez
  // por punto de inflexión), Sentidos de cazador (Severa o Saturación a su carabina), Llamar a la tormenta (psíquica: mover la
  // Tormenta u ofuscar a un amigo dentro de ella) y Colocar / Recoger la Mina de disrupción (Maestro Trampero)
  balsamosCurativos: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, lobos: true },
  sentidosCazador: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, lobos: true },
  llamarTormenta: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, lobos: true },
  colocarMina: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, lobos: true },
  recogerMina: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, lobos: true },
  // Caballeros Grises (src/game/caballeros.js, src/ui/caballeros.js): los cuatro poderes colectivos (0 PA, 1 PPC, una vez por
  // punto de inflexión en el comando) y las acciones psíquicas de los agentes (1 PPC además de sus PA)
  resguardo: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, cg: true },
  manoMartillo: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, cg: true },
  resurgir: { pa: 0, objetivo: 'amigo', alcance: 6, herido: true, cg: true },
  tortura: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, cg: true },
  llamaPurificadora: { pa: 1, objetivo: 'enemigo', alcance: 6, cg: true },
  premonicionCG: { pa: 1, objetivo: 'amigo', alcance: 6, cg: true },
  punteriaAstral: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, cg: true },
  pasoDisforme: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, pendiente: 'paso', cg: true },   // se usa al moverlo (botón 🪽, input.js)
  maestriaNemesis: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, cg: true },
  // Sacerdotes de los Saurios de Lustria: `sl` (textos en T.unicasSL), `sacerdote` (el Asterismo Tepok suma 3″ al
  // alcance), `solo` (palabras de agente que puede recibirla), `herido` (solo a quien tenga heridas perdidas)
  luzChotec: { pa: 1, objetivo: 'amigo', alcance: 6, sl: true, sacerdote: true, solo: ['saurio', 'kroxigor'], herido: true },
  // `propio`: también puede elegirse a sí mismo (un agente siempre se ve y está a la distancia que sea de sí mismo: Reglas básicas).
  // Círculo Canóptico (src/game/canoptico.js, src/ui/canoptico.js). `matriz`: además del alcance y la vista, vale un objetivo que
  // esté en la matriz de nodos de obeliscos del bando si el agente también lo está (Control canóptico y Brecha molecular: si el
  // objetivo está en ella y el agente lo ve, esté donde esté) (alternativasUnica). `solo: ['canoptico']`:
  // solo constructos (no el Geomante).
  perturbacionGeomantica: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, noOcultarse: true, canoptico: true },
  controlCanoptico: { apoyo: true, pa: 1, objetivo: 'amigo', alcance: 6, matriz: true, solo: ['canoptico'], noReaccion: true, canoptico: true },
  brechaMolecular: { apoyo: true, pa: 1, objetivo: 'amigo', propio: true, alcance: 6, matriz: true, canoptico: true },
  // Manipulador de matriz (equipo): 0 PA, también en zona de control (`libre`); la ofrecen unicasExtra a los agentes del Círculo
  manipuladorMatriz: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, libre: true, canoptico: true },
  sobrecarga: { pa: 1, objetivo: 'amigo', alcance: 3, matriz: true, solo: ['canoptico'], canoptico: true },
  sobrecargaCraneal: { pa: 1, objetivo: 'enemigo', alcance: 3, matriz: true, canoptico: true },
  hazNanoescarabajos: { pa: 1, objetivo: 'amigo', propio: true, alcance: 6, matriz: true, herido: true, canoptico: true },
  // Aguijones Alados Véspid (src/game/vespid.js, src/ui/vespid.js). Casco de comunión: un amigo a 3″ hace ya una acción de misión;
  // Asalto con antorcha celeste: volar y quemar la franja recorrida; Ocelos y Vuelo raudo: ardides de tiroteo (1 PM) que se usan antes
  // de actuar, por eso salen como botones
  cascoComunion: { pa: 0, objetivo: null, alcance: 3, sinObjetivo: true, libre: true, noReaccion: true, vespid: true },
  guiaAerea: { pa: 1, objetivo: null, alcance: 6, sinObjetivo: true, duradera: true, apoyo: true, vespid: true },
  asaltoAntorcha: { pa: 2, objetivo: null, alcance: null, sinObjetivo: true, noOcultarse: true, vespid: true },
  ocelos: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, libre: true, vespid: true },
  vueloRaudo: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, vespid: true },
  // Mántifex (src/game/mantifex.js, src/ui/mantifex.js). Excavar: salir del TÚNEL o bajar a él (también en zona de control);
  // Evasión serpenteante: ardid de tiroteo (1 PM) que sale como botón
  excavar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, libre: true, mantifex: true },
  embestidaToxica: { pa: 1, objetivo: null, alcance: 2, sinObjetivo: true, libre: true, mantifex: true },
  sacoDorsal: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mantifex: true },
  evasionSerpenteante: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, libre: true, mantifex: true },
  presagioCeleste: { pa: 1, objetivo: 'amigo', alcance: 6, sl: true, sacerdote: true, solo: ['eslizon'] },
  veloCeleste: { pa: 1, objetivo: 'amigo', alcance: 6, sl: true, sacerdote: true, duradera: true, porAgente: true },
  // Peña de Noblez (src/game/noblez.js, src/ui/noblez.js). Kortar y Machakar cuentan como Combatir; baztaKateto es el gambito del Jefe
  // Kazike (no sale en su ficha: está aquí para que el aparato de comunicaciones le sume alcance)
  kortar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, combate: true, noblez: true },
  machakar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, combate: true, noblez: true },
  baztaKateto: { pa: 0, objetivo: 'amigo', propio: true, alcance: 6, apoyo: true, noblez: true },
  // Mandrágoras (src/ui/mandragoras.js): Envolver en Fuegoimpío (cualquier agente visible, también ella), Proyección pareidólica (blanco
  // válido o ensombrecido; en zona de control solo si es el único enemigo en ella: `filtrosUnica`) y Tejer las tinieblas (marcador)
  envolverFuegoimpio: { pa: 1, objetivo: 'cualquiera', propio: true, alcance: null, duradera: true, mandragoras: true },
  proyeccionPareidolica: { pa: 1, objetivo: 'enemigo', alcance: null, sinVista: true, libre: true, duradera: true, mandragoras: true },
  tejerTinieblas: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mandragoras: true },
  // Exoarmaduras XV26 Sigilo (src/game/xv26.js, src/ui/xv26.js). Interferir sistemas cuesta 1 PA más con orden de ocultarse; packXV no es una
  // acción (responde a la activación de un enemigo): está aquí para que el aparato de comunicaciones le sume alcance
  telemetriaXV: { pa: 1, objetivo: 'enemigo', alcance: null, xv: true },
  interferirXV: { pa: 1, objetivo: 'enemigo', alcance: null, xv: true },
  fotonesXV: { pa: 1, objetivo: 'enemigo', alcance: null, xv: true },
  packXV: { pa: 0, objetivo: 'amigo', propio: true, alcance: 3, apoyo: true, xv: true },
  // Rastreadores (src/game/rastreadores.js, src/ui/rastreadores.js). Marcador telemétrico: con Kauyon y orden de ocultarse, 0 PA; el Shas'la, también
  // trabado (filtro en vetoUnica). Pilotaje remoto se puede repetir en la misma activación (repite)
  marcadorRA: { pa: 1, objetivo: 'enemigo', alcance: null, libre: true, ra: true },
  senalRA: { pa: 1, objetivo: 'amigo', alcance: 6, apoyo: true, ra: true },
  pilotajeRA: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, noReaccion: true, repite: true, ra: true },
  botiquinRA: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, ra: true },
  interferirRA: { pa: 1, objetivo: 'enemigo', alcance: null, noOcultarse: true, ra: true },
  induccionRA: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, duradera: true, ra: true },
  granadaFotonicaRA: { pa: 1, objetivo: 'enemigo', alcance: null, unaPorPI: true, ra: true },
  // Bandaestirpe Acechante (src/game/bandaestirpe.js, src/ui/bandaestirpe.js). Ataque furtivo: una carga corta y un combate; Traer: moverse y, por el
  // camino, recoger o dejar un marcador
  energizarBA: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, ba: true },
  largaVistaBA: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, duradera: true, ba: true },
  furtivoBA: { pa: 2, objetivo: null, alcance: null, sinObjetivo: true, noReaccion: true, ba: true },
  traerBA: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, ba: true },
  pechraBA: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, ba: true },
  ojosBA: { pa: 1, objetivo: 'amigo', alcance: 6, apoyo: true, ba: true },
  // Señores Dragoneros Exoditas (src/game/exoditas.js, src/ui/exoditas.js). La Canción la tiene el Cantarroca; las demás las dan las mejoras
  cancionEX: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, ex: true },
  lamentosEX: { pa: 1, objetivo: 'enemigo', alcance: null, ex: true },
  purificacionEX: { pa: 1, objetivo: 'amigo', propio: true, alcance: null, repite: true, ex: true },
  vientoEX: { pa: 1, objetivo: 'amigo', propio: true, alcance: null, ex: true },
  guardiaEX: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, noOcultarse: true, noReaccion: true, ex: true },
  // Sucesores Recuperadores (src/game/sucesores.js, src/ui/sucesores.js). Nudillazo brutal: se hace trabado, y después una carga corta; Señal: a
  // cualquiera de los suyos en la mesa, sin distancia ni vista; VÂYR-3, Evaluación y Escaneo ponen un marcador
  nudillazoRE: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, libre: true, re: true },
  botiquinRE: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, re: true },
  vayrRE: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, re: true },
  senalRE: { pa: 1, objetivo: 'amigo', alcance: null, sinVista: true, apoyo: true, re: true },
  interferirRE: { pa: 1, objetivo: 'enemigo', alcance: null, sinVista: true, re: true },
  evaluacionRE: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, re: true },
  avistarRE: { pa: 1, objetivo: 'enemigo', alcance: null, re: true },
  escaneoRE: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, re: true },
  // Los Caballeros del Delirio (src/game/delirio.js, src/ui/delirio.js): Frenesí Real (Archirregente) y Canto de Guerra (Cortesano Infernal)
  frenesiRealDE: { pa: 1, objetivo: 'amigo', propio: true, alcance: 6, de: true },
  cantoGuerraDE: { pa: 1, objetivo: 'enemigo', alcance: 6, de: true },
  // Marea Skaven (src/game/skaven.js, src/ui/skaven.js). Roed sus huesos da 1 LPA; ¡Sálvese quien pueda! cambia al Equipo de Arma Pesada por
  // Guerreros; Enjambre de Ratas la da el equipo (una por punto de inflexión en el comando)
  roedSK: { pa: 1, objetivo: 'amigo', alcance: 6, apoyo: true, sk: true },
  consumirSK: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, sk: true },
  marchitarSK: { pa: 1, objetivo: 'enemigo', alcance: 6, sk: true },
  sobrecargaSK: { pa: 0, objetivo: null, alcance: null, sinObjetivo: true, sk: true },
  salveseSK: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, sk: true },
  libroSK: { pa: 1, objetivo: 'enemigo', alcance: 6, sk: true },
  ruinaSK: { pa: 1, objetivo: 'amigo', alcance: 6, sk: true },
  enjambreSK: { pa: 1, objetivo: null, alcance: 3, sinObjetivo: true, unaPorPI: true, sk: true },
  // Acciones de misión de la operación crítica (src/game/misiones.js, src/ui/ops.js): las tiene cualquier agente mientras se
  // juegue esa operación; sus vetos (PI 1, objetivo que controla, ya hecha) los pone ops.js en vetoUnica
  misionAsegurar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionSaquear: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionTransmitir: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionOrbe: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionCompilar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionEnviar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionDescargar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionReiniciar: { pa: 2, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  // las de la operación táctica de cada bando (solo las tiene quien la juega)
  misionDespejar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionEstandarte: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionDispositivo: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionRecuperar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionExplorar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  // Recoger y Dejar marcador: cualquier agente, cuando hay algo que recoger o lleva algo
  misionRecoger: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
  misionDejar: { pa: 1, objetivo: null, alcance: null, sinObjetivo: true, mision: true },
};

// Reglas que impiden acciones únicas (Depredador instintivo del Lobo Fenrisiano; Mina de disrupción ya colocada):
// (op, id, tray) => código de motivo (T.unicas.motivo) | null
export const vetoUnica = [];
// Acciones que dan otras reglas a un agente (las de misión de la operación crítica; el equipo de facción, como el
// Manipulador de matriz): (agente) => [ids]
export const unicasExtra = [];

// Las acciones únicas de un agente: las de su ficha y las prestadas por Cábala psíquica
// Kachivachez táktikoz: el Orkorraso tiene siempre las dos granadas especiales (una vez por punto de inflexión cada una, gratis)
export const unicasDe = op => [...new Set([...unicasExtra.flatMap(f => f(op) || []), ...((KINDS[op.kind] || {}).unicas || []), ...(op.unicasPrestadas || []), ...ESPECIALES.filter(id => ((op.granadas || {})[id] || 0) > 0),
  ...(esOrkorraso(op) ? KACHIVACHEZ : []), ...(esLiberador(op) ? ESPECIALES : []), ...(bombaViruelas(op) ? ['granadaAturdidora'] : [])])];   // Bomba de viruelas (Putrecuerno)
// lo que otras reglas suman al alcance (aparato de comunicaciones, a las acciones de Apoyo): (agente, id) => pulgadas
export const alcanceExtra = [];
// el alcance de la acción: Maestro del Immaterium suma 3″ a los requisitos de distancia psíquicos
export function alcanceUnica(op, id) {
  const base = UNICAS[id].alcance;
  if (base == null) return null;
  // Asterismo Tepok: las acciones de 1 PA de los Sacerdotes suben 3″
  const tepok = UNICAS[id].sacerdote && asterismoActivo(op.team, 'tepok') ? 3 : 0;
  return base + tepok + alcanceExtra.reduce((n, f) => n + (f(op, id) || 0), 0) + opcionesDe(op).reduce((s, o) => s + (o.distanciaPsiquica || 0), 0);
}

// Lo que cuesta ahora en PA (Abrir brecha: 1 menos durante un movimiento)
// PA que añaden otras reglas (Recoger un objetivo con Células de energía): (agente, id) => PA extra
export const paExtraUnica = [];
// Reglas que abaratan 1 PA la primera acción de misión de cada activación (también Recoger y Dejar marcador): Apéndice mutante
// (Aquelarre Disforme) y Tengo un plan, chavalez (Teleko de los Orkomandos). (agente) => true
export const descuentoMision = [];
// Reglas por las que un enemigo en su zona de control no le impide las acciones de misión (Apéndice mutante): (agente) => true
export const misionEnZona = [];
const conDescuento = (op, id) => !!UNICAS[id].mision && descuentoMision.some(f => f(op)) && !(op.used || []).some(u => u.startsWith('unica:mision'));
export const paUnica = (op, id) => Math.max(0, (id === 'abrirBrecha' ? costeBrecha(op) : UNICAS[id].pa) + paExtraUnica.reduce((a, f) => a + (f(op, id) || 0), 0)
  - (conDescuento(op, id) ? 1 : 0));

// Otra forma de llegar al objetivo, además de alcance y vista (la matriz del Círculo Canóptico; blanco válido del Miasma venenoso):
// (agente, objetivo, id) => true
export const alternativasUnica = [];
// Requisito propio de una acción sobre su objetivo: { [id]: (agente, objetivo) => bool }
export const filtrosUnica = {};
// Los agentes a los que se puede dirigir; `ven(a, b)` dice si a ve a b (lo presta la interfaz)
export function objetivosUnica(op, id, ops, ven) {
  const u = UNICAS[id], r = alcanceUnica(op, id);
  const alt = o => o.id === op.id || alternativasUnica.some(f => f(op, o, id));
  return ops.filter(o => o.alive && o.deployed !== false && (u.propio || o.id !== op.id)
    && (u.objetivo === 'cualquiera' ? true : u.objetivo === 'amigo' ? o.team === op.team && (KINDS[o.kind] || {}).comando === (KINDS[op.kind] || {}).comando : o.team !== op.team)
    && (alt(o) || ((r == null || opGap(op, o) <= r + 1e-9) && (u.sinVista || ven(op, o))))
    && (id !== 'ritual' && id !== 'vitalidadPutrida' || o.wounds < o.maxW)
    && (!u.herido || o.wounds < o.maxW)
    && !(u.excluir || []).some(p => ((KINDS[o.kind] || {}).palabras || []).includes(p))
    && (!u.sinFuria || !o.furia)
    && (!filtrosUnica[id] || filtrosUnica[id](op, o))
    && (!u.solo || u.solo.some(p => ((KINDS[o.kind] || {}).palabras || []).includes(p))));
}

// ¿Puede `op` realizar la acción ahora? -> { ok: true } o { ok: false, motivo }
export function puedeUnica(op, id, ops, tray) {
  const u = UNICAS[id], no = motivo => ({ ok: false, motivo });
  if (!u) return no('desconocida');
  if (u.pendiente) return no(typeof u.pendiente === 'string' ? 'pendiente_' + u.pendiente : 'pendiente');
  for (const f of vetoUnica) { const m = f(op, id, tray); if (m) return no(m); }
  if (id === 'corazonada') {   // saltarse una activación: la gasta el bando, aunque el Visionario ya esté usado
    if (!op.alive) return no('fuera');
    if (!hayVisionario(op.team) || puntosClarividencia(op.team) < 1) return no('sinClarividencia');
    if (usadaEsePI('corazonada', op.team)) return no('yaEsePI');
    return { ok: true };
  }
  if (u.noReaccion && op.reaccion) return no('reaccion');
  if (u.noOculto && op.order === 'conceal') return no('ocultarse');
  if (!op.alive || !op.ready) return no('usado');
  if (op.furia && !unicaConFuria(id)) return no('furia');          // Furia asesina: solo el Golpe circular
  if (u.noOcultarse && op.order === 'conceal') return no('ocultarse');
  if ((op.ap ?? op.apl) < paUnica(op, id)) return no('sinPA');
  if (op.reaccion && paUnica(op, id) > 1) return no('sinPA');   // reaccionando, solo acciones de 1 PA
  if (!u.combate && !u.repite && (op.used || []).includes('unica:' + id)) return no('yaHecha');   // ninguna acción se repite en la misma activación o reacción
  if (u.combate) {   // Mayal giratorio: cuenta como Combatir (se puede en zona de control, no con orden de ocultarse; Astartes: hasta 2)
    if (op.order === 'conceal') return no('ocultarse');
    const n = (op.used || []).filter(x => x === 'fight').length;
    if (n >= (op.reaccion || !((KINDS[op.kind] || {}).astartes || combatirDoble.some(f => f(op))) ? 1 : 2)) return no('yaCombatio');
  } else if (!u.libre && !u.cg && !(u.mision && misionEnZona.some(f => f(op))) && enZonaDeControl(op, ops).length) return no('enZonaDeControl');   // los poderes de los Caballeros Grises sí; Manipulador de matriz también
  if ((op.vetadas || []).includes('u:' + id)) return no('vetada');
  if (u.granada && quedan(ops, op.team, id) <= 0 && !kachivacheLibre(op, id, tray) && !bombaViruelas(op, id) && !esLiberador(op)) return no(esOrkorraso(op) ? 'yaEsePI' : 'sinGranadas');
  if (id === 'ritual' && tray.ritual && tray.ritual[op.team] === tray.tp) return no('yaEsePI');
  if (id === 'luzChotec' && tray.luz && tray.luz[op.team] === tray.tp) return no('yaEsePI');
  if (id === 'vitalidadPutrida' && op.vitalidadTP === tray.tp) return no('yaEsePI');
  if (id === 'cuerno' && op.cuernoTP === tray.tp) return no('yaEsePI');
  if (id === 'hazNanoescarabajos' && op.hazTP === tray.tp) return no('yaEsePIAgente');
  if (id === 'premonicion') { if (puntosClarividencia(op.team) < 1) return no('sinClarividencia'); if (op.premonicionTP === tray.tp) return no('yaEsePI'); }
  if (id === 'envenenarObjetivo' && !objetivosEnvenenables(op).length) return no('sinObjetivosEnvenenar');
  if (id === 'imitacionDesconcertante' && (op.imitaciones || []).length >= 3) return no('yaUsadaTodas');
  // Torbellino de cuchillas: es un Reposicionarse (libre): no en la misma activación que Cargar o Retroceder
  if (id === 'torbellinoCuchillas' && (op.used || []).some(u => u === 'charge' || u === 'fallBack')) return no('torbellinoMovido');
  if (id === 'abrirBrecha' && !puntoBrecha(op)) return no('sinTerreno');
  if (id === 'ganchoPaTrepar') {   // cuenta como Reposicionarse: no tras Cargar o Retroceder, ni si ya se reposicionó
    const r = puede(op, 'reposition', ops);
    if (!r.ok) return no(r.motivo === 'sinPA' ? 'sinPA' : 'ganchoMovido');
  }
  return { ok: true };
}

/* ---------- efectos que duran ---------- */
// fx = { id, de: id del agente que la hizo, act: cuántas activaciones había terminado entonces }
export function vigente(fx, ops) {
  const s = ops.find(o => o.id === fx.de);
  if (!s || !s.alive) return false;
  const act = s.activaciones || 0, iniciada = s.ready && empezo(s);
  return act === fx.act || (act === fx.act + 1 && !iniciada);
}
export const efectoEn = (op, id, ops) => (op && op.fx || []).find(f => f.id === id && vigente(f, ops)) || null;
// Pone el efecto en `objetivo`; el de un agente amigo anterior con la misma acción se acaba
export function ponerEfecto(op, id, objetivo, ops) {
  // `porAgente`: solo se acaba el efecto que puso este mismo agente (varios Sacerdotes pueden tener el suyo)
  const mismo = UNICAS[id] && UNICAS[id].porAgente;
  for (const o of ops) if (o.fx) o.fx = o.fx.filter(f => !(f.id === id && (mismo ? f.de === op.id : (ops.find(x => x.id === f.de) || {}).team === op.team)));
  objetivo.fx = [...(objetivo.fx || []), { id, de: op.id, act: op.activaciones || 0 }];
}

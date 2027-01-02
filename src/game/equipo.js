/**
 * Equipo del comando (sin DOM): el catálogo y las reglas de la elección.
 * Cada jugador elige hasta 4 opciones de equipo, mezclando universal y de facción, y no puede repetir
 * ninguna. Las opciones sin efecto implementado todavía llevan `pendiente: true` (se pueden elegir, la
 * pantalla avisa de que aún no hacen nada). Los textos están en src/i18n/es.js (T.equipo).
 */
export const MAX_EQUIPO = 4;
// Cuántas opciones de equipo se pueden llevar ahora: alguna misión de la campaña deja llevar más (lo pone src/ui/inicio.js)
let tope = MAX_EQUIPO;
// Opciones de más por llevar a un agente (Buenos suministros del Sherpa de los Sucesores Recuperadores): campo equipoExtra de su comando
export const equipoExtra = (comando, agentes) => Object.entries((comando && comando.equipoExtra) || {}).reduce((n, [k, v]) => n + ((agentes || []).includes(k) ? v : 0), 0);
export const topeEquipo = (comando = null, agentes = null) => tope + equipoExtra(comando, agentes);
export const ponerTopeEquipo = n => { tope = n; };

// Universal (todos los comandos). `cant`: cuántos elementos trae la opción.
export const UNIVERSAL = [
  { id: 'deposito' },
  { id: 'alambre' },
  { id: 'comunicaciones' },
  { id: 'minas' },
  { id: 'barricadasLigeras', cant: 2 },
  { id: 'barricadaPesada' },
  { id: 'barricadaPortatil' },
  { id: 'escaleras', cant: 2 },
  { id: 'granadasEspeciales', cant: 2 },
  { id: 'granadasExplosivas', cant: 2 },
  { id: 'cargaDemolicion', pendiente: true },
];

// De facción, por id del comando (src/data/teams)
const FACCION = {
  '3348897103': [{ id: 'balas' }, { id: 'faucesdaemonicas' }, { id: 'tunicas' }, { id: 'pergaminos' }],   // Aquelarre Disforme
  '3272457903': [{ id: 'puntas' }, { id: 'escudosEstegadon' }, { id: 'plumas' }, { id: 'idolo' }, { id: 'tambores' }],   // Saurios de Lustria
  '3466172522': [{ id: 'campanas' }, { id: 'granadasPlaga' }, { id: 'municionPlaga' }, { id: 'ventilacion' }],   // Marines de Plaga
  '3348911404': [{ id: 'rebanadoraz' }, { id: 'dinamita' }, { id: 'arpon' }, { id: 'culata' }],   // Orkomandos
  '3604255424': [{ id: 'armasGelidas' }, { id: 'colgantes' }, { id: 'collares' }, { id: 'trofeos' }],   // Exploradores Lobo
  '3464059773': [{ id: 'adornos' }, { id: 'marcas' }, { id: 'selloCaos' }, { id: 'pintura' }],   // Expoliagores Impíos
  '3352828814': [{ id: 'pielDesollada' }, { id: 'cepoCadena' }, { id: 'trofeoAtroz' }, { id: 'inhibidores' }],   // Garra Némesis
  '2591533422': [{ id: 'donEmperador' }, { id: 'bendicionSanctica' }, { id: 'plataVerdadera' }, { id: 'sellos' }],   // Caballeros Grises
  '3592724257': [{ id: 'ataud' }, { id: 'cambiafases' }, { id: 'manipulador' }, { id: 'nodosDespiertos' }],   // Círculo Canóptico
  '3356062570': [{ id: 'neuroestimulante' }, { id: 'convergencia' }, { id: 'acelerador' }, { id: 'agresividad' }],   // Aguijones Alados Véspid
  '3352896702': [{ id: 'cepoMandragora' }, { id: 'glifoSombrio' }, { id: 'gemaAlma' }, { id: 'dardosHueso' }],   // Mandrágoras
  '3499872484': [{ id: 'cromatoesporas' }, { id: 'sentidosAgudizados' }, { id: 'sangreAcida' }, { id: 'carneMetamorfica' }],   // Mántifex
  'pena.noblez': [{ id: 'palozJefe' }, { id: 'garrapatoPikon' }, { id: 'ezpezialMekaniko' }, { id: 'armaduraPezada' }],   // Peña de Noblez
  '2272196183': [{ id: 'sellos' }, { id: 'relicarios' }, { id: 'escudos' }, { id: 'auspex' }],                              // Ángeles de la Muerte
  'xv26.sigilo': [{ id: 'multiapuntadoresXV' }, { id: 'interferidoresXV' }, { id: 'filtrosXV' }, { id: 'selectoresXV' }],   // Exoarmaduras XV26 Sigilo
  '3466150755': [{ id: 'visorRA' }, { id: 'altaIntensidadRA' }, { id: 'fotonicaRA' }, { id: 'orbitalRA' }],   // Rastreadores
  'bandaestirpe.acechante': [{ id: 'perforanteBA' }, { id: 'toxinasBA' }, { id: 'carneBA' }, { id: 'trofeoBA' }],   // Bandaestirpe Acechante
  'exoditas.dragoneros': [{ id: 'armaduraEX' }, { id: 'talismanesEX' }, { id: 'matricesEX' }, { id: 'joyasEX' }],   // Señores Dragoneros Exoditas
  'sucesores.recuperadores': [{ id: 'cuchillosRE' }, { id: 'anclajesRE' }, { id: 'herramientasRE' }, { id: 'mandatoRE' }],   // Sucesores Recuperadores
  'delirio.caballeros': [{ id: 'calizDE' }, { id: 'reliquiaDE' }, { id: 'unguentoDE' }, { id: 'mantoDE' }],   // Los Caballeros del Delirio
  'skaven.marea': [{ id: 'estofadoSK' }, { id: 'venenoSK' }, { id: 'enjambreSK' }, { id: 'talismanesSK' }],   // Marea Skaven
  'legion.condenados': [{ id: 'proyectilesAparicion' }, { id: 'lectorTarot' }, { id: 'sellosExecracion' }, { id: 'llamasFantasmales' }],   // Legión de los Condenados
};

// A qué agentes les sirve cada opción de facción, para enseñarla en su ficha (src/ui/ficha.js y formacion.js). Sin entrada: a todos.
// false: es del comando entero (PM, puntos, iniciativa) y solo sale en sus reglas. (agente del catálogo, su clave, nombres de sus armas)
const sin = (...claves) => (a, k) => !claves.includes(k), con = (...claves) => (a, k) => claves.includes(k);
const de = palabra => a => (a.palabras || []).includes(palabra), arma = re => (a, k, armas) => armas.some(n => re.test(n));
const noOrko = sin('garrapatoBomba', 'kanijo'), noDron = sin('dron'), noFenris = sin('loboFenrisiano'), noKanijo = a => !de('grot')(a);
const noMastin = sin('mastin'), balaKroot = arma(/^(rifle kroot|trabuco kroot|pistolas kroot dobles)/i);      // Bandaestirpe Acechante
// Rastreadores: quién tiene Marcador telemétrico en su ficha
const marca = a => (a.unicas || []).includes('marcadorRA');
const AFECTA = {
  balas: arma(/^(bólter infierno|pistola bólter infierno|pistola automática)/i), faucesdaemonicas: de('rubrica'), tunicas: de('hechicero'), pergaminos: de('hechicero'),
  puntas: arma(/^(escupedardos|jabalinas)/i), escudosEstegadon: (a, k) => de('saurio')(a) && k !== 'guardiaSaurio', plumas: a => !!a.lider, idolo: false,
  municionPlaga: arma(/bólter/i), rebanadoraz: noOrko, dinamita: noOrko, arpon: noOrko, culata: arma(/^piztola/i),
  armasGelidas: arma(/^filopuñal/i), colgantes: noFenris, collares: noFenris, trofeos: noFenris,
  adornos: false, donEmperador: false, cambiafases: con('geomante'), nodosDespiertos: false,
  neuroestimulante: false, acelerador: noDron, agresividad: noDron, gemaAlma: arma(/^rayo impío/i), sentidosAgudizados: false,
  palozJefe: noKanijo, garrapatoPikon: noKanijo, armaduraPezada: noKanijo, ezpezialMekaniko: (a, k, armas) => armas.some(n => /^piztola/i.test(n) || /akribillador/i.test(n) && !/pezado/i.test(n)),
  multiapuntadoresXV: arma(/^cañón rotativo/i), proyectilesAparicion: arma(/^(pistola bólter|bólter)$/i), lectorTarot: false,
  visorRA: noDron, altaIntensidadRA: (a, k) => marca(a) && k !== 'telemetrico', fotonicaRA: a => marca(a) && noDron(a), orbitalRA: marca,
  perforanteBA: balaKroot, toxinasBA: balaKroot, carneBA: noMastin, trofeoBA: noMastin,
  armaduraEX: de('montado'), talismanesEX: de('montado'), matricesEX: arma(/^(carabina solar|rifle largo)/i), joyasEX: de('montado'),
  cuchillosRE: sin('medico'), mandatoRE: false,
  estofadoSK: a => !de('pesada')(a), venenoSK: a => !de('pesada')(a), enjambreSK: a => !de('pesada')(a),
};
// Las opciones de facción elegidas que le sirven a ese agente: [id]
export const equipoDelAgente = (elegidas, agente, clave, armas) => (elegidas || []).filter(id => AFECTA[id] === undefined || (AFECTA[id] && AFECTA[id](agente, clave, armas)));

export const equipoDeFaccion = comando => (comando && FACCION[comando.id]) || [];
export const todoElEquipo = comando => [...equipoDeFaccion(comando).map(e => ({ ...e, faccion: true })), ...UNIVERSAL];
export const esDeFaccion = (comando, id) => equipoDeFaccion(comando).some(e => e.id === id);

// ¿Se puede añadir `id` a lo ya elegido? -> { ok: true } o { ok: false, motivo }
export function puedeElegir(comando, elegidos, id, agentes = null) {
  if (elegidos.includes(id)) return { ok: false, motivo: 'repetido' };
  if (!todoElEquipo(comando).some(e => e.id === id)) return { ok: false, motivo: 'desconocido' };
  if (elegidos.length >= topeEquipo(comando, agentes)) return { ok: false, motivo: 'lleno' };
  return { ok: true };
}
// Alterna una opción (la quita si ya estaba). Devuelve la lista nueva.
export function alternarEquipo(comando, elegidos, id, agentes = null) {
  if (elegidos.includes(id)) return elegidos.filter(x => x !== id);
  return puedeElegir(comando, elegidos, id, agentes).ok ? [...elegidos, id] : elegidos;
}
// Lo que se guarda en tray.equipoFaccion: las opciones de facción elegidas (los efectos de ardides.js las leen)
// y, aparte, en tray.equipoUniversal, las universales.
export const separar = (comando, elegidos) => ({
  faccion: elegidos.filter(id => esDeFaccion(comando, id)),
  universal: elegidos.filter(id => !esDeFaccion(comando, id)),
});

// Objetos del equipo universal que se colocan en la mesa como marcadores, ANTES de desplegar a los agentes:
// id de la opción -> [tipo de marcador (src/game/marcadores.js), cuántos].
export const OBJETOS_EQUIPO = {
  deposito: [['deposito', 1]], alambre: [['alambre', 1]], comunicaciones: [['comunicaciones', 1]], minas: [['mina', 1]],
  barricadasLigeras: [['barricadaLigera', 2]], barricadaPesada: [['barricadaPesada', 1]], barricadaPortatil: [['barricadaPortatil', 1]],
  escaleras: [['escalera', 2]],
};
export const TIPOS_OBJETO = new Set(Object.values(OBJETOS_EQUIPO).flatMap(l => l.map(([t]) => t)));
// Lo que le falta colocar a un bando: [{ tipo, faltan }] a partir de sus opciones universales y de los marcadores ya puestos.
export function objetosPorColocar(universal, marcadores, equipo) {
  const falta = new Map();
  for (const id of universal || []) for (const [tipo, n] of OBJETOS_EQUIPO[id] || []) falta.set(tipo, (falta.get(tipo) || 0) + n);
  for (const m of marcadores || []) if (m.equipo === equipo && falta.has(m.tipo)) falta.set(m.tipo, falta.get(m.tipo) - 1);
  return [...falta].filter(([, n]) => n > 0).map(([tipo, faltan]) => ({ tipo, faltan }));
}

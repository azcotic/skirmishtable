/**
 * Nombres propios en español oficial: comandos, agentes y armas de los comandos de prueba
 * (Garra Némesis y Aquelarre Disforme; también Ángeles de la Muerte, para más adelante),
 * tal como aparecen en sus reglas de equipo de GW en español (02/10/2024).
 * Solo nombres (son marcas de GW que usamos para decir con qué funciona la app); nunca
 * texto de reglas.
 *
 * El catálogo de Steam (src/data/tts-teams.js, generado) trae los nombres de los mods en
 * inglés y con variantes ("Rubric Gunner (Warpflamer)", "Tzaangor Horn Blower"…):
 * nombreES() los pasa al nombre oficial y traducirCatalogo() lo aplica al arrancar.
 */
import garraNemesis from '../data/teams/garra-nemesis.js';
import aquelarreDisforme from '../data/teams/aquelarre-disforme.js';
import angelesMuerte from '../data/teams/angeles-muerte.js';
import sauriosLustria from '../data/teams/saurios-lustria.js';
import marinesPlaga from '../data/teams/marines-plaga.js';
import kommandos from '../data/teams/kommandos.js';
import fellgor from '../data/teams/fellgor.js';
import exploradoresLobo from '../data/teams/exploradores-lobo.js';
import caballerosGrises from '../data/teams/caballeros-grises.js';
import circuloCanoptico from '../data/teams/circulo-canoptico.js';
import aguijonesVespid from '../data/teams/aguijones-vespid.js';
import mandragoras from '../data/teams/mandragoras.js';
import mantifex from '../data/teams/mantifex.js';
import legionCondenados from '../data/teams/legion-condenados.js';
import xv26Sigilo from '../data/teams/xv26-sigilo.js';
import rastreadores from '../data/teams/rastreadores.js';
import bandaestirpe from '../data/teams/bandaestirpe.js';
import exoditas from '../data/teams/exoditas.js';
import sucesores from '../data/teams/sucesores.js';
import delirio from '../data/teams/delirio.js';
import skaven from '../data/teams/skaven.js';
import penaNoblez from '../data/teams/pena-noblez.js';

export const COMANDOS = {
  'Angels of Death': 'Ángeles de la Muerte',
  'Warpcoven': 'Aquelarre Disforme',
  'Nemesis Claw': 'Garra Némesis',
  'Plague Marines': 'Marines de Plaga',
  'Ork Kommandos': 'Orkomandos',
  'Seraphon': 'Saurios de Lustria',
  'Skaven': 'Marea Skaven',
  'Vespid Stingwings': 'Aguijones Alados Véspid',
  'Raveners': 'Mántifex',
  'Grey Knights': 'Caballeros Grises',
  'Fellgor Ravagers': 'Expoliagores Impíos',
  'Wolf scouts': 'Exploradores Lobo',
  'Canoptek Circle': 'Círculo Canóptico',
  'Mandrakes': 'Mandrágoras',
  'Legion of the Damned': 'Legión de los Condenados',
  'Nobz Mob': 'Peña de Noblez',
  'XV26 Stealth Battlesuits': 'Exoarmaduras XV26 Sigilo',
  'Pathfinders': 'Rastreadores',
  'Farstalker Kinband': 'Bandaestirpe Acechante',
  'Exodite Dragon Masters': 'Señores Dragoneros Exoditas',
  'Hearthkyn Salvagers': 'Sucesores Recuperadores',
  'Knights of Delusion': 'Los Caballeros del Delirio',      // comando casero, a partir de los Cortes Comecarne de Age of Sigmar
};

export const AGENTES = {
  // Ángeles de la Muerte
  'Space Marine Captain': 'Capitán Marine Espacial',
  'Assault Intercessor Sergeant': 'Sargento Intercesor de Asalto',
  'Intercessor Sergeant': 'Sargento Intercesor',
  'Assault Intercessor Grenadier': 'Granadero Intercesor de Asalto',
  'Assault Intercessor Warrior': 'Combatiente Intercesor de Asalto',
  'Eliminator Sniper': 'Francotirador Eliminador',
  'Heavy Intercessor Gunner': 'Tirador Intercesor Pesado',
  'Intercessor Gunner': 'Tirador Intercesor',
  'Intercessor Warrior': 'Combatiente Intercesor',
  // Aquelarre Disforme
  'Sorcerer of Destiny': 'Hechicero del Destino',
  'Sorcerer of Tempyrion': 'Hechicero Tempíreo',
  'Sorcerer of Warpfire': 'Hechicero del Fuego Disforme',
  'Rubric Marine Gunner': 'Tirador Marine Rúbrica',
  'Rubric Marine Icon Bearer': 'Portaicono Marine Rúbrica',
  'Rubric Marine Warrior': 'Combatiente Marine Rúbrica',
  'Tzaangor Champion': 'Campeón Tzaangor',
  'Tzaangor Horn Bearer': 'Portacuerno Tzaangor',
  'Tzaangor Icon Bearer': 'Portaicono Tzaangor',
  'Tzaangor Warrior': 'Combatiente Tzaangor',
  // Saurios de Lustria (comando casero, a partir de los Seraphon de Age of Sigmar)
  'Saurus Oldblood': 'Saurio Escamadura',
  'Skink Starseer': 'Sacerdote Estelar Eslizón',
  'Saurus Warriors': 'Combatiente Saurio',
  'Saurus Guard': 'Guardia Saurio',
  'Kroxigor': 'Kroxigor',
  'Skink': 'Combatiente Eslizón',
  'Chameleon Skink': 'Eslizón Camaleón',
  'Skink Starpriest': 'Sacerdote Eslizón',
  // Marines de Plaga
  'Plague Marine Champion': 'Campeón Marine de Plaga',
  'Plague Marine Bombadier': 'Bombardero',
  'Plague Marine Fighter': 'Luchador',
  'Plague Marine Heavy Gunner': 'Tirador pesado',
  'Plague Marine Icon Bearer': 'Portaicono',
  'Malignant Plaguecaster': 'Conjuraplagas maligno',
  'Plague Marine Warrior': 'Combatiente',
  // Orkomandos
  'Kommando Boss Nob': 'Noble Orkomando',
  'Bomb Squig': 'Garrapato Bomba',
  'Kommando Boy': 'Orkorraso',
  'Breacha Boy': 'Orkoriete',
  'Da Burna Boy': 'Achicharrador',
  'Comms Boy': 'Teleko',
  'Dakka Boy': 'Zueltadakka',
  'Sneeky Grot': 'Kanijo Komando',
  'Rokkit Boy': 'Chiko Kobete',
  'Slasha Snikrot': 'Rajador',
  'Snipa Boy': 'Francotiradork',
  // Exploradores Lobo ('Gunner' ya está: Tirador)
  'Pack Leader': 'Jefe de Manada',
  'Fangbearer': 'Portacolmillos',
  'Frosteye': 'Ojogélido',
  'Trapmaster': 'Maestro Trampero',
  'Rune Priest Skjald': 'Sacerdote Rúnico Escaldo',
  'Hunter': 'Cazador',
  'Fenrisian Wolf': 'Lobo Fenrisiano',
  // Expoliagores Impíos
  'Ironhorn': 'Cuernoférreo',
  'Deathknell': 'Pena de Muerte',
  'Fluxbray': 'Flujogrey',
  'Gnarlscar': 'Portalacras',
  'Gorehorn': 'Cuernoentrañas',
  'Herd-Goad': 'Domador',
  'Mangler': 'Triturador',
  'Shaman': 'Chamán',
  'Toxhorn': 'Putrecuerno',
  'Vandal': 'Vándalo',
  // Caballeros Grises (comando casero, v3.1)
  'Grey Knight Justicar': 'Justicar',
  'Grey Knight Purifier': 'Purificador',
  'Grey Knight Interceptor': 'Interceptor',
  'Grey Knight Prognosticar': 'Prognosticador',
  'Grey Knight Purgator': 'Purgador',
  'Grey Knight Duelist': 'Duelista',
  // Aguijones Alados Véspid
  'Vespid Strain Leader': 'Himenóptero Véspid',
  'Oversight Drone': 'Dron de vigilancia',
  'Vespid Longsting': 'Aguijónlargo Véspid',
  'Vespid Shadestrain': 'Cepasombría Véspid',
  'Vespid Skyblast': 'Bombaceleste Véspid',
  'Vespid Swarmguard': 'Guardiaenjambre Véspid',
  'Vespid Warrior': 'Combatiente Véspid',
  // Mántifex
  'Ravener Prime': 'Primus',
  'Felltalon': 'Garravil',
  'Tremorscythe': 'Guadaña trémula',
  'Venomspitter': 'Escupeveneno',
  'Ravener Warrior': 'Combatiente Mántifex',
  'Wrecker': 'Demoledor',
  // Círculo Canóptico
  'Geomancer': 'Geomante',
  'Tomb Crawler': 'Trepatumbas Canóptico',
  'Macrocyte Accelerator': 'Acelerador Macrocito Canóptico',
  'Macrocyte Reanimator': 'Reanimador Macrocito Canóptico',
  'Macrocyte Warrior': 'Combatiente Macrocito Canóptico',
  // Mandrágoras
  'Nightfiend': 'Nocturna',
  'Abyssal': 'Abisal',
  'Chooser of the Flesh': 'Catadora de Carnes',
  'Dirgemaw': 'Fauces Fúnebres',
  'Shadeweaver': 'Tejesombras',
  'Mandrake Warrior': 'Combatiente',
  // Peña de Noblez
  'Killa Boss': 'Jefe Kazike',
  'Boss Nob': 'Jefe Noble',
  'Dakka Boss': 'Jefe Dakka',
  'Hacka Boss': 'Jefe Korta',
  'Klaw Boss': 'Jefe Garra',
  'Klobber Boss': 'Jefe Machaka',
  'Skorcha Boss': 'Jefe Kema',
  'Bomb Grot': 'Kanijo Bombaz',
  'Knife Grot': 'Kanijo Kuchilloz',
  'Gun Grot': 'Kanijo Piztolaz',
  // Garra Némesis
  'Visionary': 'Visionario',
  'Fearmonger': 'Siembramiedos',
  'Gunner': 'Tirador',
  'Heavy Gunner': 'Tirador pesado',
  'Screecher': 'Aullador',
  'Skinthief': 'Robapieles',
  'Ventrilokar': 'Ventrilokar',
  'Night Lord Warrior': 'Combatiente',
  // Rastreadores
  "Shas'ui Pathfinder": "Shas'ui",
  "Shas'la Pathfinder": "Shas'la",
  'Assault Grenadier Pathfinder': 'Granadero de asalto',
  'Blooded Pathfinder': 'Aguerrido',
  'Comms Specialist Pathfinder': 'Técnico de comunicaciones',
  'Drone Controller Pathfinder': 'Controlador de drones',
  'Marksman Pathfinder': 'Ojo preciso',
  'Medical Technician Pathfinder': 'Técnico sanitario',
  'Transpectral Interference Pathfinder': 'Interferidor transpectral',
  'Weapons Expert Pathfinder': 'Experto en armas',
  'MB3 Recon Drone': 'Dron de reconocimiento MB3',
  'MV1 Gun Drone': 'Dron de combate MV1',
  'MV4 Shield Drone': 'Dron de defensa MV4',
  'MV7 Marker Drone': 'Dron telemétrico MV7',
  'MV31 Pulse Accelerator Drone': 'Dron acelerador de inducción MV31',
  'MV33 Grav-Inhibitor Drone': 'Dron antigravedad MV33',
  // Legión de los Condenados
  'Legionnaire Sergeant': 'Sargento de la Legión',
  'Legionnaire Ancient': 'Anciano de la Legión',
  'Legionnaire Gunner': 'Tirador de la Legión',
  'Legionnaire Incinerator': 'Incinerador de la Legión',
  'Spectral Legionnaire': 'Espectro de la Legión',
};

// Ardides de cada comando: viven en el archivo de cada comando (src/data/teams/<comando>.js, campo ardides), junto a sus
// agentes. Clave: id del comando en el catálogo de Steam (src/data/tts-teams.js).
export const ARDIDES = Object.fromEntries([garraNemesis, aquelarreDisforme, angelesMuerte, sauriosLustria, marinesPlaga, kommandos, fellgor, caballerosGrises, exploradoresLobo, circuloCanoptico, aguijonesVespid, mandragoras, mantifex, legionCondenados, penaNoblez, xv26Sigilo, rastreadores, bandaestirpe, exoditas, sucesores, delirio, skaven]
  .map(c => [c.id, c.ardides]));
ARDIDES['3352921015'] = aquelarreDisforme.ardides;   // Aquelarre Disforme (modelos de Space Marine 2)

// variantes con que los mods de Steam nombran a los mismos agentes
const ALIAS = {
  'Rubric Gunner': 'Rubric Marine Gunner',
  'Rubric Icon Bearer': 'Rubric Marine Icon Bearer',
  'Tzaangor Horn Blower': 'Tzaangor Horn Bearer',
};

export const ARMAS = {
  // Ángeles de la Muerte
  'Bolt rifle': 'Rifle bólter',
  'Auto bolt rifle': 'Rifle bólter automático',
  'Stalker bolt rifle': 'Rifle bólter silencio',
  'Heavy bolt pistol': 'Pistola bólter pesada',
  'Hand flamer': 'Pistola lanzallamas',
  'Plasma pistol': 'Pistola de plasma',
  'Auxiliary grenade launcher': 'Lanzagranadas auxiliar',
  'Chainsword': 'Espada sierra',
  'Power fist': 'Puño de energía',
  'Power weapon': 'Arma de energía',
  'Thunder hammer': 'Martillo de trueno',
  'Fists': 'Puños',
  // Aquelarre Disforme
  'Inferno bolt pistol': 'Pistola bólter infierno',
  'Prosperine khopesh': 'Khopesh prosperiano',
  'Warpflame pistol': 'Pistola de llamas disformes',
  'Warpflamer': 'Lanzallamas disforme',
  'Soulreaper cannon': 'Cañón cosechaalmas',
  'Greataxe': 'Gran hacha',
  'Greatblade': 'Espadón',
  'Tzaangor blades': 'Armas de Tzaangor',
  'Tzaangor blade & shield': 'Arma y escudo de Tzaangor',
  'Autopistol': 'Pistola automática',
  // Marines de Plaga
  'Plague sword': 'Espada de plaga',
  'Plague knife': 'Cuchillo de plaga',
  'Plague spewer': 'Regurgitador de plaga',
  'Flail of corruption': 'Mayal de corrupción',
  'Entropy': 'Entropía',
  'Plague wind': 'Viento de plaga',
  'Corrupted staff': 'Báculo corrompido',
  // Caballeros Grises
  'Nemesis force sword': 'Espada de fuerza némesis',
  'Nemesis daemon hammer': 'Martillo daemon némesis',
  'Nemesis warding stave': 'Bastón de custodia némesis',
  'Nemesis falchions': 'Alfanjes némesis',
  'Storm bolter': 'Bólter de tormenta',
  'Psycannon': 'Psicañón',
  'Incinerator': 'Incinerador',
  'Psilencer': 'Psilenciador',
  // Peña de Noblez
  'Kustom shoota': 'Akribillador ezpezial',
  'Kustom big shoota': 'Akribillador pezado ezpezial',
  'Kombi-rokkit': 'Kombikobete',
  'Power klaw': "Garra d'energía",
  'Kustom choppa': 'Rebanadora ezpezial',
  'Gitstikka': 'Pinchapeña',
  'Gobsmakka': 'Partebokaz',
  // Garra Némesis
  'Bolt pistol': 'Pistola bólter',
  'Boltgun': 'Bólter',
  'Power maul': 'Maza de energía',
  'Nostraman chainblade': 'Cuchilla sierra de Nostramo',
  'Flamer': 'Lanzallamas',
  'Meltagun': 'Rifle de fusión',
  'Plasma gun': 'Rifle de plasma',
  'Heavy bolter': 'Bólter pesado',
  'Missile launcher': 'Lanzamisiles',
  // Rastreadores
  'Ion rifle': 'Rifle iónico',
  'Rail rifle': 'Rifle acelerador',
  // Círculo Canóptico
  'Twin gauss reaper': 'Segador gauss doble',
  'Transdimensional isolator': 'Aislador transdimensional',
  // como las abrevian los mods entre paréntesis
  'Blades': 'Armas',
  'Blade & Shield': 'Arma y escudo',
};

// detalles entre paréntesis en los nombres de los mods que no son armas
const DETALLES = {
  'Space Marine 2 Models': 'modelos de Space Marine 2',
};

const buscar = (tabla, s) => {
  const k = Object.keys(tabla).find(x => x.toLowerCase() === s.trim().toLowerCase());
  return k ? tabla[k] : null;
};
const unaArma = s => buscar(ARMAS, s) || s.trim();

// "Rubric Gunner (Warpflamer)" -> "Tirador Marine Rúbrica (Lanzallamas disforme)".
// Lo que no reconoce lo devuelve igual.
export function nombreES(en) {
  if (typeof en !== 'string' || !en) return en;
  const directo = buscar(COMANDOS, en) || buscar(AGENTES, ALIAS[en.trim()] || en) || buscar(ARMAS, en);
  if (directo) return directo;
  const m = /^(.*?)\s*\((.+)\)\s*$/.exec(en);
  if (!m) return en;
  const base = nombreES(m[1]);
  const detalle = buscar(DETALLES, m[2]) || buscar(ARMAS, m[2]) || m[2].split(/\s*&\s*/).map(unaArma)
    .map((s, i) => i ? s.toLowerCase() : s).join(' y ');
  return `${base} (${detalle})`;
}

// Pasa a español, una sola vez al arrancar, los nombres del catálogo de equipos de Steam.
// Se cambia en el lugar: el resto de la app compara nombres del mismo catálogo.
export function traducirCatalogo(equipos) {
  for (const t of equipos) {
    t.name = nombreES(t.name);
    for (const m of t.models || []) m.name = nombreES(m.name);
  }
  return equipos;
}

// Armas de la partida de prueba (src/config.js, equipos de reserva Ash y Slate): nombres genéricos en español.
export const ARMAS_DEMO = { srgFire: 'Arma de fuego maestra', srgBlade: 'Espada de energía', firearm: 'Arma de fuego', knife: 'Cuchillo', blades: 'Espadas pesadas' };
export function traducirArmasDemo(wpn) {
  for (const [k, n] of Object.entries(ARMAS_DEMO)) if (wpn[k]) wpn[k].name = n;
  return wpn;
}

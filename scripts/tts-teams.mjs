// Write src/data/tts-teams.js: the Kill Team (2024) operatives of each team mod on the Steam
// Workshop, as links to their models on the Steam CDN — the photoscanned miniature and its
// base, with the transforms the mod gives them. Like tts-sources.js it holds links only: the
// browser loads the models from Steam when a player picks a team.
// Usage: npm run tts:teams   (saves are cached in cache/teams/)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseBSON } from '../src/import/tts.js';

// The Yellowscribed Kill Team series (one author, consistent layout: each operative is a
// base model with the miniature as a child object, named "[w/w] Operative").
const TEAMS = [
  '3348911404', '3357789238', '3352828814', '3348897103', '3352921015', '3352910203', '3352896702',
  '3352829910', '3685236310', '3464050043', '3464054760', '3464059773', '3466150755', '3466172522', '3547861860',
  '3604255424',   // Wolf Scouts (Exploradores Lobo; otro autor, mismo formato "E {13/13} Nombre")
];
// Mods de otros autores, sin el formato "w/w Nombre": qué modelo (por su nombre en el mod) es
// cada agente, con sus heridas. Un modelo puede servir para varios agentes (el mod no los trae
// todos: el Tirador Intercesor usa el Intercesor), pero cada escaneo se asigna a uno solo: el tercer dato
// de cada agente es qué variantes (0, 1, 2… por orden de aparición en el mod) le tocan; así el Granadero y el
// Combatiente no salen con la misma figura. `nombre`: el del equipo en el catálogo.
const STORMVAULT = 'https://raw.githubusercontent.com/AoS-TTS/Stormvault/main/Order/Seraphon.json';   // mesa de TTS en GitHub, no un mod de Steam
const MAPEOS = {
  // Akalonian's Primaris Ultramarines: escaneos pintados de azul, para los Ángeles de la Muerte
  '2272196183': { nombre: 'Angels of Death', agentes: {
    'Captain': [['Space Marine Captain', 15]],
    'Intercessor Sergeant': [['Intercessor Sergeant', 15]],
    'Intercessor': [['Intercessor Warrior', 14, [2, 3, 4, 5]], ['Intercessor Gunner', 14, [0, 1]]],
    'Assault Intercessor Sergeant': [['Assault Intercessor Sergeant', 15]],
    'Assault Intercessor': [['Assault Intercessor Warrior', 14, [1, 2, 3]], ['Assault Intercessor Grenadier', 14, [0]]],
    'Heavy Intercessor': [['Heavy Intercessor Gunner', 18]],
    'Eliminator': [['Eliminator Sniper', 12]],
  } },
  // Malkavichs Model Updates (Age of Sigmar 4.0): modelos actuales de los Seraphon, para los Saurios de
  // Lustria (comando casero). Cada agente usa los de su unidad de Age of Sigmar. El mod no trae Eslizones
  // Camaleón: el Camaleón usa el Chameleon Skink con cerbatanas (Boltspitters) de Stormvault.
  '3272457903': { nombre: 'Seraphon', agentes: {
    'Saurus Oldblood': [['Saurus Oldblood', 14]],
    'Skink Starseer': [['Skink Starseer', 10]],
    'Saurus Warrior': [['Saurus Warriors', 12]],
    'Saurus Warrior Champion': [['Saurus Warriors', 12]],
    'Saurus Warrior Musician': [['Saurus Warriors', 12]],
    'Saurus Warrior Standard Bearer': [['Saurus Warriors', 12]],
    'Saurus Guard': [['Saurus Guard', 12]],
    'Saurus Guard Champion': [['Saurus Guard', 12]],
    'Saurus Guard Musician': [['Saurus Guard', 12]],
    'Saurus Guard Standard Bearer': [['Saurus Guard', 12]],
    'Kroxigor': [['Kroxigor', 18]],
    'Kroxigor w/Moonstone Hammer': [['Kroxigor', 18]],
    'Kroxigor Warspawned': [['Kroxigor', 18]],
    'Kroxigor Warspawned w/Starfang Warpick': [['Kroxigor', 18]],
    'Skink': [['Skink', 7]],
    'Skink Starpriest': [['Skink Starpriest', 8]],
  }, mezclar: [{ url: STORMVAULT, agentes: { 'Chameleon Skinks with Boltspitters': [['Chameleon Skink', 8]] } }] },
  // Grey Knight Kill Team 2021: un escaneo por arma (Justicar y combatiente con cada arma némesis, y los tres
  // artilleros), para los Caballeros Grises (comando casero, v3.1). Los combatientes se reparten entre los
  // agentes: cada arma némesis le toca a uno, y el nombre lleva el arma para elegir el modelo que la porta.
  '2591533422': { nombre: 'Grey Knights', agentes: {
    'Justicar Sword': [['Grey Knight Justicar (Nemesis force sword)', 15]],
    'Justicar Hammer': [['Grey Knight Justicar (Nemesis daemon hammer)', 15]],
    'Justicar Stave': [['Grey Knight Justicar (Nemesis warding stave)', 15]],
    'Justicar Falchions': [['Grey Knight Justicar (Nemesis falchions)', 15]],
    'Grey Knight Warrior Falchions': [['Grey Knight Purifier (Nemesis falchions)', 14], ['Grey Knight Duelist (Nemesis falchions)', 14]],
    'Grey Knight Warrior Sword': [['Grey Knight Duelist (Nemesis force sword)', 14], ['Grey Knight Purifier (Nemesis force sword)', 14]],
    'Grey Knight Warrior Hammer': [['Grey Knight Interceptor (Nemesis daemon hammer)', 14], ['Grey Knight Purifier (Nemesis daemon hammer)', 14]],
    'Grey Knight Warrior Stave': [['Grey Knight Prognosticar (Nemesis warding stave)', 14], ['Grey Knight Interceptor (Nemesis warding stave)', 14]],
    'Grey Knight Gunner Psycannon': [['Grey Knight Purgator (Psycannon)', 14]],
    'Grey Knight Gunner Incinerator': [['Grey Knight Purgator (Incinerator)', 14]],
    'Grey Knight Gunner Psilencer': [['Grey Knight Purgator (Psilencer)', 14]],
  } },
};
// Canoptek Circle KT 25: escaneos con su arma en el nombre ("Tomb Crawler, Gauss"); se pasan al formato "Agente (arma)".
// El mod trae al Trepatumbas con 21 heridas (antes de la fe de erratas): se usan las 18 actuales.
MAPEOS['3592724257'] = { nombre: 'Canoptek Circle', agentes: {
  'E {14/14} Geomancer': [['Geomancer', 14]],
  'E {7/7} Macrocyte Accelerator': [['Macrocyte Accelerator', 7]],
  'E {7/7} Macrocyte Reanimator': [['Macrocyte Reanimator', 7]],
  // los Combatientes "Gauss" y "Tesla" del mod son los mismos tres escaneos (sin el arma cambiada)
  'E {7/7} Macrocyte Warrior, Gauss': [['Macrocyte Warrior', 7]],
  'E {7/7} Macrocyte Warrior, Tesla': [['Macrocyte Warrior', 7]],
  'E {21/21} Tomb Crawler, Gauss': [['Tomb Crawler (Twin gauss reaper)', 18]],
  'E {21/21} Tomb Crawler, Isolator': [['Tomb Crawler (Transdimensional isolator)', 18]],
} };
// Kill Team Ravener cards and minis: los seis Mántifex. El mod trae las heridas de antes de la fe de erratas (20 y 21): van las actuales.
MAPEOS['3499872484'] = { nombre: 'Raveners', agentes: {
  'E {21/21} Ravener Prime': [['Ravener Prime', 19]],
  'E {20/20} Felltalon': [['Felltalon', 18]],
  'E {20/20} Venomspitter': [['Venomspitter', 18]],
  'E {20/20} Warrior': [['Tremorscythe', 18, [0]]],   // el mod no trae Combatiente: usa ahí los de los demás, y el primero es la Guadaña trémula
  'E {20/20} Wrecker': [['Wrecker', 18]],
}, mezclar: [{ id: '3295693597', agentes: { 'Ravener': [['Ravener Warrior', 18, [2]]] }, pinta: '#mantifex' }] };   // el Combatiente: el Ravener clásico de cuatro guadañas (Seaborne), repintado como los demás
// Peña de Noblez (KT3 - Nobz Mob - Proxy): trae a todos menos al Jefe Noble, que usa los Kazikes que no lleva el comando
MAPEOS['3851844456'] = { nombre: 'Nobz Mob', agentes: {
  'C {16/16} Killa Boss (Kustom Shoota)': [['Jefe Kazike (Akribillador pezado ezpezial)', 16]],
  'C {16/16} Killaboss (Shoota/Klaw)': [['Jefe Kazike (Garra d\'energía)', 16], ['Jefe Noble (Garra d\'energía)', 15]],
  'C {16/16} Killa Boss (Shoota/Choppa)': [['Jefe Kazike (Rebanadora ezpezial)', 16], ['Jefe Noble (Rebanadora ezpezial)', 15]],
  'C {16/16} Killa Boss (Rokkit/Klaw)': [['Jefe Noble (Kombikobete)', 15]],
  'C {16/16} Killa Boss (Rokkit/Choppa)': [['Jefe Noble (Kombikobete)', 15]],
  'C {15/15} Dakka Boss': [['Jefe Dakka', 15]], 'C {15/15} Hacka Boss': [['Jefe Korta', 15]], 'C {15/15} Klaw Boss': [['Jefe Garra', 15]],
  'C {15/15} Klobber Boss (Shoota)': [['Jefe Machaka (Akribillador ezpezial)', 15]], 'C {15/15} Klobber Boss (Rokkit)': [['Jefe Machaka (Kombikobete)', 15]],
  'C {15/15} Skorcha Boss': [['Jefe Kema', 15]],
  'C {5/5} Bomb Grot': [['Kanijo Bombaz', 5]], 'C {5/5} Knife Grot': [['Kanijo Kuchilloz', 5]], 'C {5/5} Gun Grot': [['Kanijo Piztolaz', 5]],
} };
// Legión de los Condenados
MAPEOS['3862324754'] = { nombre: 'Legion of the Damned', agentes: {
  'E {13/13} LEGIONNAIRE SERGEANT': [['Sargento de la Legión', 13]], 'E {12/12} LEGIONNAIRE ANCIENT': [['Anciano de la Legión', 12]],
  'E {12/12} LEGIONNAIRE GUNNER': [['Tirador de la Legión (Rifle de plasma)', 12, [0]], ['Tirador de la Legión (Rifle de fusión)', 12, [1]]], 'E {12/12} LEGIONNAIRE INCINERATOR': [['Incinerador de la Legión', 12]],
  'E {12/12} SPECTRAL LEGIONNAIRE': [['Espectro de la Legión', 12]],
} };
// Exoarmaduras XV26 Sigilo (XV26 Battlesuits, «Patient Hunters»): siete exoarmaduras con poses distintas y los dos drones. No trae al Infiltrador:
// usa las segundas figuras del Designador, el Neutralizador y el Faro Celeste, así tres Infiltradores salen con miniaturas distintas
MAPEOS['3847578993'] = { nombre: 'XV26 Stealth Battlesuits', agentes: {
  'E {13/13} XV26 SHAS’VRE': [["Shas'vre XV26", 13]],
  'E {12/12} XV26 DESIGNATOR': [['Designador XV26', 12, [0]], ['Infiltrador XV26', 12, [1]]],
  'E {12/12} XV26 NEUTRALISER': [['Neutralizador XV26', 12, [0]], ['Infiltrador XV26', 12, [1]]],
  'E {12/12} XV26 LODESTAR': [['Faro Celeste XV26', 12, [0]], ['Infiltrador XV26', 12, [1]]],
  'E {12/12} XV26 LIBERATOR': [['Liberador XV26', 12]],
  'E {7/7} MV15 GUN DRONE': [['Dron de combate MV15', 7]], 'E {7/7} MV75 MARKER DRONE': [['Dron telemétrico MV75', 7]],
} };
// Bandaestirpe Acechante (Farstalker Kinband): ningún mod suelto trae a todos con el arma que toca. Los escaneos de «Kill Team Table» (un mismo pintor,
// con los dos Mastines distintos) son la base; de otros tres mods, el Negociamuertes con arma de inducción, el Desollador dvorgita y más
// Combatientes, para que los repetidos no salgan iguales
MAPEOS['3284357948'] = { nombre: 'Farstalker Kinband', agentes: {
  'E {9/9} Kill-broker (KR)': [['Negociamuertes (Rifle Kroot)', 9]],
  'E {8/8} Bow-hunter': [['Cazaarquero', 8]], 'E {8/8} Long-sight': [['Largavista', 8]], 'E {9/9} Cold-blood': [['Sangrefría', 9]], 'E {8/8} Pistolier': [['Pistolero', 8]],
  'E {8/8} Cut-skin': [['Cortapieles', 8]], 'E {8/8} Stalker': [['Acechador', 8]], 'E {7/7} Hound': [['Mastín de guerra', 7]], 'E {8/8} Tracker': [['Rastreador', 8]],
  'E {8/8} Heavy Gunner (LT)': [['Tirador pesado (Triballesta londaxi)', 8]], 'E {8/8} Warrior (R)': [['Combatiente (Rifle Kroot)', 8]],
}, mezclar: [
  { id: '3166087409', agentes: { '{9/9} Kill-broker': [['Negociamuertes (Arma de inducción)', 9]], '{8/8} Heavy Gunner w/ skinner': [['Tirador pesado (Desollador dvorgita)', 8]] } },
  { id: '2908663466', agentes: { 'E {8/8} Warrior w/ rifle': [['Combatiente (Rifle Kroot)', 8]], 'E {8/8} Warrior w/ scattergun': [['Combatiente (Trabuco Kroot)', 8]] } },
  { id: '3653990982', agentes: { '1/1 Kroot Carnivores': [['Combatiente (Rifle Kroot)', 8]], '1/1 Kroot Carnivore w/ tanglebomb launcher': [['Combatiente (Trabuco Kroot)', 8]] } },
] };
// Señores Dragoneros Exoditas («Dragon master Exodites - Killteam»): los tres jinetes y cuatro Dracolitas distintas, todos en la misma escala
MAPEOS['3791306284'] = { nombre: 'Exodite Dragon Masters', agentes: {
  'E {24/24} Dragon Master Clanblade': [['Filo del Clan', 24]], 'E {24/24} Dragon Master Leystalker': [['Leyacechador', 24]],
  'E {24/24} Dragon Master Stonesinger': [['Cantarroca', 24]], 'E {7/7} Drakolithe': [['Dracolita', 7]],
} };
// Sucesores Recuperadores (Hearthkyn Salvagers): la bolsa de ese nombre de un mod con varios comandos (`bolsa`: solo se mira dentro de ella). Trae a todos, pero
// una sola figura de Tirador: las de las otras cuatro armas, y dos Combatientes más para que los repetidos no salgan iguales, de la colección de Seaborne
MAPEOS['3837669956'] = { nombre: 'Hearthkyn Salvagers', bolsa: 'Hearthkyn Salvagers', agentes: {
  'E {9/9} Theyn': [['Theyn', 9]], 'E {8/8} Dôzr': [['Bulldôzer', 8]], 'E {8/8} Field Medic': [['Médico de campo', 8]], 'E {8/8} Grenadier': [['Granadero', 8]],
  'E {8/8} Gunner': [['Tirador (Cañón rotativo LasMAX)', 8]], 'E {8/8} Jump Pack Warrior': [['Propulsor de salto', 8]], 'E {8/8} Kinlynk': [['Radiovinculado', 8]],
  'E {8/8} Kognitâar': [['Anâlista', 8]], 'E {8/8} Lokâtr': [['Locâlizador', 8]], 'E {8/8} Lugger': [['Sherpa', 8]],
  'E {8/8} Warrior': [['Combatiente (Bláster iónico)', 8, [0]], ['Combatiente (Bólter modelo Autoch)', 8, [1]]],
}, mezclar: [{ id: '3287157623', agentes: {
  'Hearthkyn Warrior with HYlas Auto Rifle': [['Tirador (Rifle automático LasMAX)', 8]], 'Hearthkyn Warrior with Plasma Beamer': [['Tirador (Haz de plasma EtaCarn)', 8]],
  'Hearthkyn Warrior with Missile Launcher': [['Tirador (Lanzamisiles L7)', 8]], 'Hearthkyn Warrior with Railgun': [['Tirador (Fusil lineal magnético)', 8]],
  'Hearthkyn Warrior with Bolter': [['Combatiente (Bólter modelo Autoch)', 8]], 'Hearthkyn Warrior with Ion Rifle': [['Combatiente (Bláster iónico)', 8]],
} }] };
// Los Caballeros del Delirio (comando casero, a partir de los Cortes Comecarne de Age of Sigmar). `chica`: las texturas, reducidas por el servidor de Steam;
// `escala`: figuras de otra talla que aquí van en peana de 50 mm; `peana`: los modelos de otro mod toman la peana negra de ese agente
MAPEOS['3453955637'] = { nombre: 'Knights of Delusion', chica: true, agentes: {
  'Abhorrant Archregent': [['Archirregente Abominable', 14]], 'Abhorrant Ghoul King': [['Rey Necrófago Abominable', 14]], 'Abhorrant Gorewarden': [['Guardián Sangriento Abominable', 13]],
  'Crypt Horror': [['Horror de la Cripta', 15]], 'Crypt Horror Champion': [['Horror de la Cripta', 15]], 'Crypt Flayer': [['Desollador de la Cripta', 13]], 'Crypt Flayer Champion': [['Desollador de la Cripta', 13]],
  'Crypt Haunter Courtier': [['Cortesano Acechador', 15]], 'Crypt Infernal Courtier': [['Cortesano Infernal', 13]], 'Royal Decapitator': [['Carnicero de la Cripta', 14]],
}, escala: { 'Carnicero de la Cripta': 1.55 }, mezclar: [{ id: '1662954211', peana: 'Horror de la Cripta', agentes: {
  // variantes por orden de aparición: cinco Horrores (sobran los dos que ya trae el otro mod) y nueve Desolladores
  '4/4 Crypt horror': [['Horror de la Cripta', 15, [3, 4]]], 'Crypt flayer 4/4': [['Desollador de la Cripta', 13, [3, 5]]], 'Crypt haunter coutier 6/6': [['Portador del Relicario', 15, [1]]],
} }] };
// Marea Skaven (comando casero): los Skaven actuales de «Xeno's 40k 10e Skaven Homebrew», con peanas lisas de 14 KB. `chicas`: las texturas, reducidas por el
// servidor de Steam (una sola pesaba 68 MB). Lo que ese mod no trae, o trae repetido, sale de otros dos; `base` les pone la misma peana ligera
const PEANA_SK = { obj: 'https://cdn.steamusercontent.com/ugc/10789802620685497/E769B6A6D7CDF0726DA6E97581218D526F1A414D/', material: 0, color: [0.0863, 0.0863, 0.0863] };
MAPEOS['3631034212'] = { nombre: 'Skaven', chicas: true, agentes: {
  '5/5 Clawlord': [['Señor de las Garras', 10]], '5/5 Grey Seer': [['Vidente Gris', 9]], '5/5 Arch-Warlock': [['Archibrujo', 9]],
  '4/4 Rat Ogors': [['Rata Ogro (Garras y Colmillos)', 14, [0]]], '4/4 Rat Ogors w/ Warpfire Gun': [['Rata Ogro (Cañón de Fuego Disforme)', 14, [0]]],
  '3/3 Ratling Guns': [['Equipo de Arma Pesada (Ametralladora Ratling)', 10, [0]]], '3/3 Warpfire Throwers': [['Equipo de Arma Pesada (Lanzallamas de Disformidad)', 10, [0]]],
  '1/1 Plague Monks Champion': [['Sacerdote de Plaga', 8, [0]]], '2/2 Acolyte Globadiers': [['Acólito del Viento Envenenado', 7, [0]]],
  '1/1 Stormvermin Champion': [['Alimaña', 8, [0]]],
  '1/1 Clanrats': [['Guerrero del Clan (Arma tosca y escudo)', 7, [0]]], '1/1 Clanrats Champion': [['Guerrero del Clan (Arma tosca y escudo)', 7, [0]]],
  '1/1 Clanrats Musician': [['Guerrero del Clan (Arma tosca y escudo)', 7, [0]]],
}, mezclar: [{ id: '2919271193', base: PEANA_SK, agentes: {
  '5/5 Deathmaster': [['Maestro de la Muerte', 8, [0]]], '1/1 Clanrat Musican': [['Músico del Clan', 7, [0]]], '1/1 Stormvermin': [['Alimaña', 8, [3]]],
  '1/1 Clanrat': [['Guerrero del Clan (Arma tosca y escudo)', 7, [7, 8]]], '1/1 Clanrat Standard Bearer': [['Portaestandarte del Clan', 7, [2]]],
} }, { id: '1703264561', agentes: { 'Krrk The Almost-Trusted': [['Guerrero del Clan (Pistola robada)', 7]], 'Lurking Skaven': [['Guerrero del Clan (Pistola robada)', 7]] } }] };
TEAMS.push(...Object.keys(MAPEOS));
// Retoques a un mod que se lee solo (serie Yellowscribed): nombres con erratas, heridas que ya no son las vigentes y modelos de otro mod.
// Rastreadores (Pathfinders): el archivo de su MV7 ya no está en Steam; el de «T'au Faction Tools» es del mismo autor y del mismo lote que sus MV31 y MV33
const RETOQUES = { '3466150755': {
  nombres: { 'Weaons Expert Pathfinder (Ion Rifle)': 'Weapons Expert Pathfinder (Ion rifle)', 'Weapons Expert Pathdfinder (Rail Rifle)': 'Weapons Expert Pathfinder (Rail rifle)' },
  heridas: { 'Weapons Expert Pathfinder (Ion rifle)': 7, 'MV4 Shield Drone': 7 },
  mezclar: [{ id: '3519840420', agentes: { 'MV7 Marker Drone': [['MV7 Marker Drone', 7]] } }],
} };
// Un equipo cuyos modelos vienen de otro mod: el catálogo conserva el id con el que lo conoce el resto del código. Los Véspid, de ForceOrg
// (naranjas, como el arte oficial; los del mod 3356062570 son verdes); y con las piezas T'au repintadas de blanco (src/view3d/repintar.js).
const ID_CATALOGO = { '3685236310': '3356062570', '3851844456': 'pena.noblez', '3862324754': 'legion.condenados', '3847578993': 'xv26.sigilo', '3284357948': 'bandaestirpe.acechante', '3791306284': 'exoditas.dragoneros', '3837669956': 'sucesores.recuperadores', '3453955637': 'delirio.caballeros', '3631034212': 'skaven.marea' }, REPINTAR = { '3685236310': '#tau', '3847578993': '#eva', '3284357948': '#kroot' };
const API = 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/';
const CDN = 'cdn.steamusercontent.com';
// other hosts kept; imgur over https (a page served over https can't fetch http links)
const cdn = u => u ? u.replace(/^https?:\/\/[^/]*steamusercontent[^/]*\//, `https://${CDN}/`).replace(/^http:\/\/i\.imgur\.com\//, 'https://i.imgur.com/') : null;
const CACHE = new URL('../cache/teams/', import.meta.url);
mkdirSync(CACHE, { recursive: true });

async function details(ids) {
  const body = new URLSearchParams({ itemcount: String(ids.length) });
  ids.forEach((id, i) => body.set(`publishedfileids[${i}]`, id));
  return (await (await fetch(API, { method: 'POST', body })).json()).response.publishedfiledetails;
}
async function save(d) {
  const file = new URL(`${d.publishedfileid}-${d.time_updated}.bson`, CACHE);
  if (!existsSync(file)) writeFileSync(file, Buffer.from(await (await fetch(d.file_url)).arrayBuffer()));
  const buf = readFileSync(file);
  return buf[0] === 0x7b ? JSON.parse(buf) : parseBSON(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
}

const clean = s => (s || '').replace(/\[[0-9a-fA-F]{6}\]|\[-\]|\[\/?[bius]\]|\[sup\]|\[\/sup\]/g, '').trim();
const r4 = v => +(+v || 0).toFixed(4);
const tf = t => ({ p: [r4(t.posX), r4(t.posY), r4(t.posZ)], r: [r4(t.rotX), r4(t.rotY), r4(t.rotZ)], s: [r4(t.scaleX), r4(t.scaleY), r4(t.scaleZ)] });
const col = c => c && [c.r, c.g, c.b].some(v => Math.abs(v - 1) > 1e-3) ? [r4(c.r), r4(c.g), r4(c.b)] : null;
// one drawable: an OBJ (with texture) or a Unity bundle, plus its local transform and tint
// Una textura de varios MB, reducida por el propio servidor de imágenes de Steam (como en src/pve/modelos.js)
const chica = u => u ? cdn(u).replace(`//${CDN}/`, '//images.steamusercontent.com/') + '?imw=1024&imh=1024&ima=fit&impolicy=Letterbox' : undefined;
let reducir = false;      // el equipo que se está leyendo pide sus texturas reducidas (mapeo.chica)
function part(o, local) {
  const cm = o.CustomMesh, ca = o.CustomAssetbundle, md = o.Model && o.Model.Source ? o.Model : null;      // Custom_Object: el formato nuevo de Tabletop Simulator 2
  const e = md ? { obj: cdn(md.Source), tex: chica((md.Materials || []).map(m => m.Texture).find(Boolean)), material: 1 }
    : cm ? { obj: cdn(cm.MeshURL), tex: (reducir ? chica : cdn)(cm.DiffuseURL) || undefined, material: cm.MaterialIndex || 0 }
    : ca ? { bundle: cdn(ca.AssetbundleURL), material: ca.MaterialIndex || 0 } : null;
  if (!e || !(e.obj || e.bundle)) return null;
  const c = col(o.ColorDiffuse);
  if (c) e.color = c;
  if (local) Object.assign(e, tf(o.Transform));
  return e;
}

// todas las piezas de un modelo, también las de hijos de hijos (p. ej. el Capitán: dos mitades, una dentro de
// la otra). La posición se acumula; se supone que los hijos no giran ni escalan a sus piezas (en este mod es así).
function descendientes(o, p0 = [0, 0, 0]) {
  const out = [];
  for (const c of o.ChildObjects || []) {
    const e = part(c, true), p = (e ? e.p : tf(c.Transform || {}).p).map((v, i) => r4(v + p0[i]));
    if (e) out.push({ ...e, p });
    out.push(...descendientes(c, p));
  }
  return out;
}

// drop models whose files are gone from Steam (deleted uploads answer 404)
const alive = new Map();
async function live(url) {
  if (!alive.has(url)) alive.set(url, fetch(url, { headers: { Range: 'bytes=0-0' }, signal: AbortSignal.timeout(60000) })
    .then(r => r.ok, () => true));   // a timeout isn't proof it's gone
  return alive.get(url);
}
// lo que hay en la primera bolsa con ese nombre que tenga figuras dentro
function bolsaDe(lista, nombre) {
  for (const o of lista || []) {
    const dentro = o.ContainedObjects || [];
    if (clean(o.Nickname) === nombre && dentro.some(c => c.CustomMesh && (c.ChildObjects || []).length)) return dentro;
    const r = bolsaDe(dentro, nombre);
    if (r) return r;
  }
  return null;
}
// --solo <id del mod>: rehace solo ese equipo y deja los demás como están en el catálogo
const solo = process.argv.includes('--solo') ? process.argv[process.argv.indexOf('--solo') + 1] : null;
const teams = solo ? (await import('../src/data/tts-teams.js')).TTS_TEAMS.filter(t => t.id !== (ID_CATALOGO[solo] || solo)) : [];
for (const d of await details(solo ? [solo] : TEAMS)) {
  if (d.result !== 1 || !d.file_url) { console.log(`skip ${d.publishedfileid} (result ${d.result})`); continue; }
  const root = await save(d);
  const mapeo = MAPEOS[d.publishedfileid], retoque = RETOQUES[d.publishedfileid] || {};
  const name = mapeo ? mapeo.nombre : clean(d.title).replace(/\s*\(Yellowscribed\)\s*/i, '').replace(/\s*(Kill Team\b|KT26$)/i, '').trim();
  reducir = !!(mapeo && mapeo.chica);
  const models = [], seen = new Set(), variante = {};   // variante: cuántos modelos con ese nombre se han visto
  // el nombre de la miniatura: "14/14 Nombre", "{14/14} Nombre", "E {14/14} Nombre" o, con
  // mapeo, el nombre del mod; devuelve [[nombre, heridas], …] (varios si el modelo hace de varios)
  const agentesDe = nick => {
    if (mapeo) return mapeo.agentes[nick] || null;
    const m = /^\s*(?:E\s+)?[{]?\s*(\d+)\s*\/\s*(\d+)\s*[}]?\s*(.+)$/.exec(nick);
    if (!m) return null;
    const n = (retoque.nombres || {})[m[3].trim()] || m[3].trim();
    return [[n, (retoque.heridas || {})[n] || +m[2]]];
  };
  const recorrer = (root, agentesDe) => (function visit(o) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(visit); return; }
    const agentes = agentesDe(clean(o.Nickname));
    const base = agentes && part(o, false);
    if (base) {
      const parts = descendientes(o);
      const key = JSON.stringify([base.obj || base.bundle, parts.map(p => [p.obj || p.bundle, p.tex])]);
      if (!seen.has(key)) {
        seen.add(key);
        const t = o.Transform || {};
        const nick = clean(o.Nickname), i = variante[nick] = (variante[nick] ?? -1) + 1;
        for (const [n, w, solo] of agentes) if (!solo || solo.includes(i)) models.push({ name: n, w, s: [r4(t.scaleX), r4(t.scaleY), r4(t.scaleZ)], base, parts });
      }
    }
    for (const k in o) if (k !== 'LuaScript' && k !== 'XmlUI' && k !== 'ChildObjects') visit(o[k]);
  })(root.ObjectStates);
  recorrer(mapeo && mapeo.bolsa ? { ObjectStates: bolsaDe(root.ObjectStates, mapeo.bolsa) } : root, agentesDe);
  // modelos sueltos de otros mods (mezclar: [{ id, agentes }]), para agentes que el mod principal no trae
  for (const x of (mapeo && mapeo.mezclar) || retoque.mezclar || []) {
    const [dx] = x.url ? [{ publishedfileid: 'externo', result: 1, file_url: x.url, time_updated: 'web' }] : await details([x.id]);
    const antes = models.length;
    if (dx.result === 1 && dx.file_url) recorrer(await save(dx), nick => x.agentes[nick] || null);
    else console.log(`  mezclar: ${x.id || x.url} no disponible`);
    if (x.peana) for (const m of models.slice(antes)) if (m.parts.length) m.base = models.find(q => q.name === x.peana).base;
    if (x.base) for (const m of models.slice(antes)) if (m.parts.length) m.base = { ...x.base };
    if (x.pinta) for (const m of models.slice(antes)) for (const e of [m.base, ...m.parts]) if (e.tex) { e.tex += x.pinta; delete e.color; }   // src/view3d/repintar.js
  }
  for (const m of models) { const k = ((mapeo && mapeo.escala) || {})[m.name]; if (k) m.s = m.s.map(v => r4(v * k)); }
  if (mapeo && mapeo.chicas) for (const m of models) for (const e of [m.base, ...m.parts]) if (e.tex) e.tex = chica(e.tex);
  const ok = [];
  for (const m of models) {
    const urls = [m.base, ...m.parts].flatMap(e => [e.obj || e.bundle, e.tex]).filter(Boolean);
    if ((await Promise.all(urls.map(live))).every(Boolean)) ok.push(m);
    else console.log(`  dropped ${m.name}: a file is gone from Steam`);
  }
  ok.sort((a, b) => a.name.localeCompare(b.name));
  const pinta = REPINTAR[d.publishedfileid];
  if (pinta) for (const m of ok) for (const e of [m.base, ...m.parts]) if (e.tex) e.tex += pinta;
  teams.push({ id: ID_CATALOGO[d.publishedfileid] || d.publishedfileid, name, models: ok });
  console.log(`${d.publishedfileid}  ${name}: ${ok.length} models`);
}
teams.sort((a, b) => a.name.localeCompare(b.name));
const out = new URL('../src/data/tts-teams.js', import.meta.url);
writeFileSync(out, `/**
 * Kill Team operatives from Steam Workshop team mods (Yellowscribed series, and others mapped in
 * scripts/tts-teams.mjs, MAPEOS): links to each
 * miniature and its base on the Steam CDN, with the mod's transforms. Generated by
 * scripts/tts-teams.mjs — links only, no third-party content.
 */
export const TTS_TEAMS = [
${teams.map(t => ` {"id":${JSON.stringify(t.id)},"name":${JSON.stringify(t.name)},"models":[\n${t.models.map(m => `  ${JSON.stringify(m)},`).join('\n')}\n ]},`).join('\n')}
];
`);
console.log(`wrote src/data/tts-teams.js (${teams.length} teams, ${teams.reduce((a, t) => a + t.models.length, 0)} models)`);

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

export const COMANDOS = {
  'Angels of Death': 'Ángeles de la Muerte',
  'Warpcoven': 'Aquelarre Disforme',
  'Nemesis Claw': 'Garra Némesis',
  'Plague Marines': 'Marines de Plaga',
  'Ork Kommandos': 'Orkomandos',
  'Seraphon': 'Saurios de Lustria',
  'Fellgor Ravagers': 'Expoliagores Impíos',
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
  // Garra Némesis
  'Visionary': 'Visionario',
  'Fearmonger': 'Siembramiedos',
  'Gunner': 'Tirador',
  'Heavy Gunner': 'Tirador pesado',
  'Screecher': 'Aullador',
  'Skinthief': 'Robapieles',
  'Ventrilokar': 'Ventrilokar',
  'Night Lord Warrior': 'Combatiente',
};

// Ardides de cada comando (solo los nombres oficiales; su efecto se lee en la ficha del comando).
// Clave: id del comando en el catálogo de Steam (src/data/tts-teams.js).
const ARDIDES_GN = {
  estrategia: ['Venimos a por vosotros', 'La caza negra', 'Avistar la presa', 'Volver a la oscuridad'],
  tiroteo: ['Vocogrito', 'Muerte al falso emperador', 'Predisposición homicida', 'Luchador rastrero'],
};
const ARDIDES_AD = {
  estrategia: ['Protección etérea', 'El destino es mi arma', 'Hermandad de hechiceros', 'Rebaño salvaje'],
  tiroteo: ['Todo es polvo', 'Plan caprichoso', 'Cábala psíquica', 'Rebaño mutante'],
};
const ARDIDES_AM = {
  estrategia: ['Doctrina de combate', 'Y no conocerán el miedo', 'Tácticas flexibles', 'Indomitus'],
  tiroteo: ['Ajustar doctrina', 'Fisiología transhumana', 'Asalto de choque', 'Ira de venganza'],
};
const ARDIDES_SL = {
  estrategia: ['Emboscada en la jungla', 'Furia predadora'],
  tiroteo: ['Escurridizos', 'Colmillo en la brecha', 'Señor del Espacio y el Tiempo'],
};
const ARDIDES_MP = {
  estrategia: ['Contagio', 'Lentos y mortíferos', 'Nube de moscas', 'Nurgletes'],
  tiroteo: ['Veneno virulento', 'Final ponzoñoso', 'Robustez enfermiza', 'Maldición de la podredumbre'],
};
const ARDIDES_OK = {
  estrategia: ['¡Dakka! ¡Dakka! ¡Dakka!', '¡Waaagh!', 'Ezkondidoz', '¡Sssshhhh!'],
  tiroteo: ['¡Machakazloz!', 'Zolo ez un razguño', 'Aztutoz pero brutoz', 'No te parez'],
};
const ARDIDES_FG = {
  estrategia: ['Temperamento violento', 'Emboscada', 'Disparos desgarradores', 'Determinación temeraria'],
  tiroteo: ['Asalto despiadado', 'Rabia salvaje', 'Furia animal', 'Impulso sangriento'],
};
export const ARDIDES = {
  '3348911404': ARDIDES_OK,   // Orkomandos
  '3464059773': ARDIDES_FG,   // Expoliagores Impíos (Fellgor Ravagers)
  '3466172522': ARDIDES_MP,   // Marines de Plaga
  '3272457903': ARDIDES_SL,   // Saurios de Lustria (comando casero)
  '2272196183': ARDIDES_AM,   // Ángeles de la Muerte
  '3352828814': ARDIDES_GN,   // Garra Némesis
  '3348897103': ARDIDES_AD,   // Aquelarre Disforme
  '3352921015': ARDIDES_AD,   // Aquelarre Disforme (modelos de Space Marine 2)
};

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

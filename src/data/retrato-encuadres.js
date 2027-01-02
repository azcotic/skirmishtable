/**
 * Encuadres de los retratos 2D (src/view3d/retratos.js), elegidos a mano en la pantalla
 * #/encuadres (src/ui/encuadres.js, solo con el servidor de desarrollo): por comando y agente, la
 * posición de la cámara `p` y el punto al que mira `t`, relativos a la figura (en alturas de la
 * figura), y `g`, el frente de la miniatura en grados (0 = +z, 90 = +x; la mesa 3D la gira para que
 * mire hacia donde apunta su línea de visión). Solo números: ningún contenido de terceros. Lo escribe
 * esa pantalla al guardar.
 * Clave: id del mod en el catálogo de Steam y nombre del agente.
 */
export const ENCUADRES = {
 "pve.terror": {
  "Enjambre de Devoradores": { "p": [-1.9,2.75,-5.23], "t": [0,0.5,0], "g": 180 },
  "Red Terror": { "p": [-1.1,2.02,-3.023], "t": [0,0.52,0], "g": 180 },
  "Termagante": { "p": [-1.827,2.12,-3.918], "t": [0,0.55,0], "g": 180 },
  "Termagante#2": { "p": [-1.827,2.12,-3.918], "t": [0,0.55,0], "g": 180 },
  "Termagante#3": { "p": [-1.827,2.12,-3.918], "t": [0,0.55,0], "g": 180 }
 },
 "3499872484": {
  "Combatiente Mántifex": { "p": [0,0.85,1.6], "t": [0,0.68,0], "g": 0 }
 },
 "2272196183": {
  "Granadero Intercesor de Asalto": { "p": [0.688,0.328,-2.173], "t": [0,0.66,0], "g": 178 },
  "Sargento Intercesor de Asalto": { "p": [0.574,0.981,-2.208], "t": [0,0.66,0], "g": 180 },
  "Francotirador Eliminador": { "p": [-1.306,1.184,-2.022], "t": [0,0.66,0], "g": 245 },
  "Tirador Intercesor Pesado": { "p": [-2.251,0.671,-0.49], "t": [0,0.66,0], "g": 241 },
  "Tirador Intercesor": { "p": [-2.239,0.844,-0.511], "t": [0,0.66,0], "g": 231 },
  "Sargento Intercesor": { "p": [-0.218,0.568,2.291], "t": [0,0.66,0], "g": 332 },
  "Combatiente Intercesor": { "p": [2.292,0.878,0.086], "t": [0,0.66,0], "g": 121 },
  "Capitán Marine Espacial": { "p": [0.599,0.836,-1.483], "t": [0,0.66,0], "g": 173 },
  "Combatiente Intercesor de Asalto": { "p": [0.745,1.448,-2.032], "t": [0,0.66,0], "g": 171 },
  "Combatiente Intercesor de Asalto#2": { "p": [0.45,1.284,-2.171], "t": [0,0.66,0], "g": 181 },
  "Combatiente Intercesor de Asalto#3": { "p": [0.809,1.116,-2.108], "t": [0,0.66,0], "g": 117 },
  "Combatiente Intercesor#2": { "p": [-2.267,1.083,-0.003], "t": [-0.005,0.66,0.11], "g": 262 },
  "Combatiente Intercesor#3": { "p": [-2.08,0.912,-0.957], "t": [0,0.66,0], "g": 299 },
  "Combatiente Intercesor#4": { "p": [-1.947,0.603,-1.23], "t": [0,0.66,0], "g": 235 }
 },
 "3272457903": {
  "Kroxigor": { "p": [1.339,1.113,-0.308], "t": [0.277,0.8,0.02], "g": 63 },
  "Combatiente Saurio": { "p": [0.434,0.957,1.59], "t": [0,0.7,0], "g": 7 },
  "Combatiente Eslizón": { "p": [-0.738,0.986,1.919], "t": [0.037,0.76,0.015], "g": 18 },
  "Sacerdote Eslizón": { "p": [0.409,-0.339,1.256], "t": [0.038,0.58,-0.011], "g": 32 },
  "Sacerdote Estelar Eslizón": { "p": [-0.114,0.53,-1.299], "t": [0,0.66,0], "g": 179 },
  "Saurio Escamadura": { "p": [0.556,0.63,-1.198], "t": [-0.142,0.72,-0.11], "g": 177 },
  "Guardia Saurio": { "p": [-0.98,0.315,2.461], "t": [0,0.66,0], "g": 0 },
  "Eslizón Camaleón": { "p": [-0.913,0.775,1.555], "t": [0.23,0.66,0.193], "g": 14 },
  "Kroxigor#2": { "p": [0.413,0.47,-1.21], "t": [0,0.755,0], "g": 132 },
  "Combatiente Saurio#2": { "p": [0.859,1.429,1.93], "t": [0,0.66,0], "g": 7 },
  "Combatiente Saurio#3": { "p": [1.166,0.748,-2.233], "t": [0,0.66,0], "g": 183 },
  "Combatiente Saurio#4": { "p": [0.433,0.425,0.972], "t": [0,0.34,0], "g": 0 }
 },
 "3348897103": {
  "Tirador Marine Rúbrica (Cañón cosechaalmas)": { "p": [-1.815,1.032,0.297], "t": [0,0.66,0], "g": 320 },
  "Tirador Marine Rúbrica (Lanzallamas disforme)": { "p": [2.189,0.568,0.711], "t": [0,0.66,0], "g": 108 },
  "Portaicono Marine Rúbrica": { "p": [0.125,-0.106,2.169], "t": [0,0.66,0], "g": 353 },
  "Combatiente Marine Rúbrica": { "p": [0.239,0.775,-1.763], "t": [0,0.66,0], "g": 167 },
  "Hechicero del Destino": { "p": [-1.789,1.367,-0.754], "t": [0,0.66,0], "g": 245 },
  "Hechicero Tempíreo": { "p": [1.011,0.608,-0.716], "t": [0,0.49,0], "g": 183 },
  "Hechicero del Fuego Disforme": { "p": [-0.025,0.441,-1.682], "t": [0,0.635,0], "g": 183 },
  "Campeón Tzaangor": { "p": [0.764,0.877,0.897], "t": [0,0.475,0], "g": 67 },
  "Portacuerno Tzaangor": { "p": [1.036,0.195,1.382], "t": [0,0.635,0], "g": 86 },
  "Portaicono Tzaangor": { "p": [-1.366,0.63,0.992], "t": [0,0.495,0], "g": 349 },
  "Combatiente Tzaangor (Pistola automática y espada sierra)": { "p": [0.345,-0.203,-2.108], "t": [0,0.66,0], "g": 192 },
  "Combatiente Tzaangor (Arma y escudo)": { "p": [-1.54,0.465,-1.702], "t": [0,0.66,0], "g": 221 },
  "Combatiente Tzaangor (Armas)": { "p": [2.278,0.328,0.068], "t": [0,0.66,0], "g": 84 }
 },
 "3352828814": {
  "Siembramiedos": { "p": [0.195,0.706,-2.295], "t": [0,0.66,0], "g": 190 },
  "Tirador": { "p": [-1.191,0.637,-1.971], "t": [0,0.66,0], "g": 229 },
  "Tirador pesado": { "p": [-0.301,1.448,-2.144], "t": [0,0.66,0], "g": 188 },
  "Combatiente": { "p": [-1.618,0.731,-1.626], "t": [0,0.525,0], "g": 221 },
  "Aullador": { "p": [-1.349,-0.163,-2.537], "t": [0,0.615,0], "g": 190 },
  "Robapieles": { "p": [-1.941,0.857,-2.325], "t": [0,0.66,0], "g": 208 },
  "Ventrilokar": { "p": [-1.15,-0.108,-1.881], "t": [0,0.56,0], "g": 171 },
  "Visionario": { "p": [-0.724,1.116,-2.138], "t": [0,0.66,0], "g": 179 }
 },
 "3466150755": {
  "Aguerrido": { "p": [-0.376,1.448,-2.132], "t": [0,0.66,0], "g": 190 },
  "Controlador de drones": { "p": [-0.74,1.448,-2.034], "t": [0,0.66,0], "g": 200 },
  "Dron acelerador de inducción MV31": { "p": [1.359,1.28,-0.634], "t": [0,0.78,0], "g": 90 },
  "Dron antigravedad MV33": { "p": [1.541,1.2,-0.718], "t": [0,0.7,0], "g": 90 },
  "Dron de combate MV1": { "p": [-0.634,1.28,-1.359], "t": [0,0.78,0], "g": 180 },
  "Dron de defensa MV4": { "p": [-0.634,1.28,-1.359], "t": [0,0.78,0], "g": 180 },
  "Dron de reconocimiento MB3": { "p": [-0.845,1.15,-1.813], "t": [0,0.64,0], "g": 180 },
  "Dron telemétrico MV7": { "p": [1.359,1.28,-0.634], "t": [0,0.78,0], "g": 90 },
  "Experto en armas (Rifle acelerador)": { "p": [-0.915,1.448,-1.962], "t": [0,0.66,0], "g": 205 },
  "Experto en armas (Rifle iónico)": { "p": [0.74,1.448,-2.034], "t": [0,0.66,0], "g": 160 },
  "Granadero de asalto": { "p": [0,1.448,-2.165], "t": [0,0.66,0], "g": 180 },
  "Interferidor transpectral": { "p": [-1.083,1.448,-1.875], "t": [0,0.66,0], "g": 210 },
  "Ojo preciso": { "p": [-1.531,1.448,-1.531], "t": [0,0.66,0], "g": 225 },
  "Shas'la": { "p": [-0.376,1.448,-2.132], "t": [0,0.66,0], "g": 190 },
  "Shas'ui": { "p": [1.392,1.448,1.658], "t": [0,0.66,0], "g": 40 },
  "Técnico de comunicaciones": { "p": [0.56,1.448,-2.091], "t": [0,0.66,0], "g": 165 },
  "Técnico sanitario": { "p": [-1.242,1.448,-1.773], "t": [0,0.66,0], "g": 215 }
 },
 "exoditas.dragoneros": {
  "Cantarroca": { "p": [-1.457,1,-2.432], "t": [0,0.6,-0.1], "g": 180 },
  "Dracolita": { "p": [-2.019,1.5,-4.097], "t": [0,0.55,-0.3], "g": 180 },
  "Dracolita#2": { "p": [-2.817,2.1,-5.798], "t": [0,0.55,-0.5], "g": 180 },
  "Dracolita#3": { "p": [-2.817,2.1,-5.798], "t": [0,0.55,-0.5], "g": 180 },
  "Dracolita#4": { "p": [-2.019,1.5,-4.097], "t": [0,0.55,-0.3], "g": 180 },
  "Filo del Clan": { "p": [-1.5,1.05,-2.748], "t": [0,0.6,-0.15], "g": 180 },
  "Leyacechador": { "p": [-1.352,1.1,-3.05], "t": [0,0.6,-0.15], "g": 180 }
 },
 "bandaestirpe.acechante": {
  "Acechador": { "p": [-1.392,1.448,1.658], "t": [0,0.66,0], "g": 320 },
  "Cazaarquero": { "p": [-2.161,1.4,-0.787], "t": [0,0.66,0], "g": 250 },
  "Combatiente (Rifle Kroot)": { "p": [1.242,1.448,1.773], "t": [0,0.66,0], "g": 35 },
  "Combatiente (Rifle Kroot)#2": { "p": [-1.962,1.448,-0.915], "t": [0,0.66,0], "g": 245 },
  "Combatiente (Rifle Kroot)#3": { "p": [0.74,1.448,2.034], "t": [0,0.66,0], "g": 20 },
  "Combatiente (Trabuco Kroot)": { "p": [2.034,1.448,0.74], "t": [0,0.66,0], "g": 70 },
  "Combatiente (Trabuco Kroot)#2": { "p": [0.74,1.448,2.034], "t": [0,0.66,0], "g": 20 },
  "Cortapieles": { "p": [0.74,1.448,2.034], "t": [0,0.66,0], "g": 20 },
  "Largavista": { "p": [2.266,1.3,-1.057], "t": [0,0.6,0], "g": 115 },
  "Mastín de guerra": { "p": [1.915,1.35,1.607], "t": [0,0.52,0], "g": 50 },
  "Mastín de guerra#2": { "p": [2.266,1.35,-1.057], "t": [0,0.52,0], "g": 115 },
  "Negociamuertes (Arma de inducción)": { "p": [0.376,1.448,-2.132], "t": [0,0.66,0], "g": 170 },
  "Negociamuertes (Rifle Kroot)": { "p": [-0.74,1.448,-2.034], "t": [0,0.66,0], "g": 200 },
  "Pistolero": { "p": [-0.376,1.448,-2.132], "t": [0,0.66,0], "g": 190 },
  "Rastreador": { "p": [0,1.25,-2.5], "t": [0,0.55,0], "g": 180 },
  "Sangrefría": { "p": [1.082,1.448,1.875], "t": [0,0.66,0], "g": 30 },
  "Tirador pesado (Desollador dvorgita)": { "p": [0.855,1.3,-2.349], "t": [0,0.6,0], "g": 160 },
  "Tirador pesado (Triballesta londaxi)": { "p": [2.349,1.3,-0.855], "t": [0,0.6,0], "g": 110 }
 },
 "sucesores.recuperadores": {
  "Anâlista": { "p": [0.341,1.35,2.426], "t": [0,0.64,0], "g": 8 },
  "Bulldôzer": { "p": [1.225,1.35,-2.122], "t": [0,0.64,0], "g": 150 },
  "Combatiente (Bláster iónico)": { "p": [1.225,1.35,-2.122], "t": [0,0.64,0], "g": 150 },
  "Combatiente (Bláster iónico)#2": { "p": [0.634,1.35,-2.367], "t": [0,0.64,0], "g": 165 },
  "Combatiente (Bólter modelo Autoch)": { "p": [0.341,1.35,-2.426], "t": [0,0.64,0], "g": 172 },
  "Combatiente (Bólter modelo Autoch)#2": { "p": [0.918,1.35,-2.272], "t": [0,0.64,0], "g": 158 },
  "Propulsor de salto": { "p": [0.923,1.55,2.537], "t": [0,0.88,0], "g": 20 },
  "Granadero": { "p": [-1.035,1.35,-2.22], "t": [0,0.64,0], "g": 205 },
  "Locâlizador": { "p": [-0.205,1.4,-2.341], "t": [0,0.66,0], "g": 185 },
  "Médico de campo": { "p": [0.757,1.35,-2.33], "t": [0,0.64,0], "g": 162 },
  "Radiovinculado": { "p": [0.608,1.4,-2.27], "t": [0,0.66,0], "g": 165 },
  "Sherpa": { "p": [-0.24,1.35,-2.287], "t": [0,0.64,0], "g": 186 },
  "Theyn": { "p": [0.855,1.45,2.349], "t": [0,0.76,0], "g": 20 },
  "Tirador (Cañón rotativo LasMAX)": { "p": [1.607,1.35,-1.915], "t": [0,0.64,0], "g": 140 },
  "Tirador (Fusil lineal magnético)": { "p": [1.174,1.35,-2.207], "t": [0,0.64,0], "g": 152 },
  "Tirador (Haz de plasma EtaCarn)": { "p": [1.035,1.35,-2.22], "t": [0,0.64,0], "g": 155 },
  "Tirador (Lanzamisiles L7)": { "p": [0.918,1.35,-2.272], "t": [0,0.64,0], "g": 158 },
  "Tirador (Rifle automático LasMAX)": { "p": [1.035,1.35,-2.22], "t": [0,0.64,0], "g": 155 }
 },
 "skaven.marea": {
  "Acólito del Viento Envenenado": { "p": [-0.634,1.35,-2.367], "t": [0,0.64,0], "g": 195 },
  "Alimaña": { "p": [-0.214,1.35,-2.441], "t": [0,0.64,0], "g": 185 },
  "Alimaña#2": { "p": [0.923,1.35,2.537], "t": [0,0.64,0], "g": 20 },
  "Archibrujo": { "p": [1,1.1,-1.732], "t": [0,0.56,0], "g": 150 },
  "Equipo de Arma Pesada (Ametralladora Ratling)": { "p": [0,1.7,3.4], "t": [0,0.55,0], "g": 0 },
  "Equipo de Arma Pesada (Lanzallamas de Disformidad)": { "p": [0,1.1,2.3], "t": [0,0.42,0], "g": 0 },
  "Guerrero del Clan (Arma tosca y escudo)": { "p": [-0.425,1.35,-2.413], "t": [0,0.64,0], "g": 190 },
  "Guerrero del Clan (Arma tosca y escudo)#2": { "p": [0.787,1.35,-2.161], "t": [0,0.64,0], "g": 160 },
  "Guerrero del Clan (Arma tosca y escudo)#3": { "p": [-0.65,1.1,-1.785], "t": [0,0.48,0], "g": 200 },
  "Guerrero del Clan (Arma tosca y escudo)#4": { "p": [0.425,1.35,2.413], "t": [0,0.64,0], "g": 10 },
  "Guerrero del Clan (Arma tosca y escudo)#5": { "p": [0.425,1.35,2.413], "t": [0,0.64,0], "g": 10 },
  "Guerrero del Clan (Pistola robada)": { "p": [2.7,1.35,0], "t": [0,0.64,0], "g": 90 },
  "Guerrero del Clan (Pistola robada)#2": { "p": [2.122,1.35,1.225], "t": [0,0.64,0], "g": 60 },
  "Maestro de la Muerte": { "p": [-1,1.1,1.732], "t": [0,0.42,0], "g": 330 },
  "Músico del Clan": { "p": [0,1.35,2.45], "t": [0,0.64,0], "g": 0 },
  "Portaestandarte del Clan": { "p": [-0.492,1.05,1.835], "t": [0,0.42,0], "g": 345 },
  "Rata Ogro (Cañón de Fuego Disforme)": { "p": [0.235,1.35,-2.69], "t": [0,0.64,0], "g": 175 },
  "Rata Ogro (Garras y Colmillos)": { "p": [0.699,1.35,-2.608], "t": [0,0.64,0], "g": 165 },
  "Sacerdote de Plaga": { "p": [-0.2,1.35,-2.291], "t": [0,0.64,0], "g": 185 },
  "Señor de las Garras": { "p": [0,0.9,-1.7], "t": [0,0.38,0], "g": 180 },
  "Vidente Gris": { "p": [1.455,1.05,-1.221], "t": [0,0.48,0], "g": 130 }
 },
 "xv26.sigilo": {
  "Designador XV26": { "p": [1.531,1.448,1.531], "t": [0,0.66,0], "g": 45 },
  "Dron de combate MV15": { "p": [-0.567,1.349,1.216], "t": [0,0.86,0], "g": 335 },
  "Dron telemétrico MV75": { "p": [-1.322,1.349,-0.233], "t": [0,0.86,0], "g": 260 },
  "Faro Celeste XV26": { "p": [-2.117,1.448,-0.45], "t": [0,0.66,0], "g": 258 },
  "Infiltrador XV26": { "p": [-0.56,1.448,-2.091], "t": [0,0.66,0], "g": 195 },
  "Infiltrador XV26#2": { "p": [-1.773,1.448,-1.242], "t": [0,0.66,0], "g": 235 },
  "Infiltrador XV26#3": { "p": [-1.448,1.448,-1.609], "t": [0,0.66,0], "g": 222 },
  "Liberador XV26": { "p": [0.301,1.448,-2.143], "t": [0,0.66,0], "g": 172 },
  "Neutralizador XV26": { "p": [-1.082,1.448,-1.875], "t": [0,0.66,0], "g": 210 },
  "Shas'vre XV26": { "p": [-1.448,1.448,1.609], "t": [0,0.66,0], "g": 318 }
 },
 "stormvault-seraphon": {
  "Eslizón Camaleón": { "p": [-0.462,0.533,1.376], "t": [0,0.555,0], "g": 0 }
 },
 "delirio.caballeros": {
  "Archirregente Abominable": { "p": [-1.025,1.225,2.198], "t": [0,0.62,0], "g": 335 },
  "Rey Necrófago Abominable": { "p": [-0.32,1.2,1.816], "t": [0,0.74,0], "g": 350 },
  "Guardián Sangriento Abominable": { "p": [0,1.068,2.038], "t": [0,0.56,0], "g": 0 },
  "Carnicero de la Cripta": { "p": [0.527,0.958,1.968], "t": [0,0.45,0], "g": 15 },
  "Cortesano Acechador": { "p": [0,1.225,2.426], "t": [0,0.62,0], "g": 0 },
  "Cortesano Infernal": { "p": [0,0.84,1.844], "t": [0,0.38,0], "g": 0 },
  "Portador del Relicario": { "p": [-1.623,1.185,1.803], "t": [0,0.58,0], "g": 318 },
  "Horror de la Cripta": { "p": [0,1.185,2.426], "t": [0,0.58,0], "g": 0 },
  "Horror de la Cripta#2": { "p": [0,1.205,2.426], "t": [0,0.6,0], "g": 0 },
  "Horror de la Cripta#3": { "p": [0,1.185,2.426], "t": [0,0.58,0], "g": 0 },
  "Horror de la Cripta#4": { "p": [0,1.185,2.426], "t": [0,0.58,0], "g": 0 },
  "Desollador de la Cripta": { "p": [0,1.056,2.232], "t": [0,0.5,0], "g": 0 },
  "Desollador de la Cripta#2": { "p": [0,1.056,2.232], "t": [0,0.5,0], "g": 0 },
  "Desollador de la Cripta#3": { "p": [0,1.036,2.232], "t": [0,0.48,0], "g": 0 },
  "Desollador de la Cripta#4": { "p": [0,1.179,2.523], "t": [0,0.55,0], "g": 0 }
 }
};

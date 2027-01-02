/**
 * Iconos de las habilidades, en dos capas que junta el navegador (src/ui/sprites.js):
 * - la silueta: public/iconos/<facción>.webp, una hoja transparente por facción con lo suyo, y comunes.webp con lo que comparten
 *   varias (Astartes, granadas...), que así se dibuja y se baja una sola vez;
 * - el fondo: public/iconos/fondo-<facción>.webp, un único camuflaje por facción que se repite sin costuras; cada icono enseña un
 *   trozo distinto. El canto de la ficha y el oscurecido de los bordes los pone src/ardides.css.
 * El índice de todo está en src/data/ardides-sprites.js. Van aparte y no incrustadas en la página: solo se bajan las de los comandos
 * que se ven, y el service worker las guarda por versión.
 *
 * Estilo: ficha de cartón serigrafiada. Una silueta blanca y plana, con los detalles recortados en negativo, sobre un camuflaje
 * de los colores vivos de la facción. Las siluetas son dibujos originales hechos con Stitch, en hojas de 3 x 3 en blanco sobre
 * negro (scripts/siluetas/*.webp); aquí se cortan por posición, se centran y se les pone su sombra dura.
 *
 * Añadir habilidades: la hoja en scripts/siluetas/, sus 9 nombres en HOJAS.
 * Uso: node scripts/ardides-sprites.mjs   (compone en el Chromium de las pruebas)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.join(AQUI, '..');
const N = 144, COLS = 6;      // lado del icono y columnas de cada hoja
const CELDAS = 4, C = 112;    // el camuflaje mide CELDAS x CELDAS iconos, de C px cada uno

// fondo de cada comando: [fondo, mancha, mancha viva, cuánta viva (0 a 1), patrón]. Sin patrón, camuflaje. Los comandos de una misma
// facción comparten patrón y cambian de color: 'panal' (Imperio T'au), 'quitina' (tiránidos y sus cultos) y 'espinas' (drukhari)
const FACCIONES = {
  am: ['#0a2a86', '#1450d0', '#2a86ff', .34],   // Ángeles de la Muerte
  fg: ['#3a1410', '#7a2418', '#c8402a', .3],    // Expoliagores Impíos: sangre y cuero
  ok: ['#2c1c14', '#2f5a1c', '#5c9a26', .4],    // Kommandos: marrón oscuro y verde de camuflaje
  sl: ['#06443f', '#0a8a80', '#e6ae24', .32],   // Saurios de Lustria: turquesa y dorado
  gn: ['#052a48', '#0b4a76', '#b01c28', .5],    // Garra Némesis
  mp: ['#34450a', '#64820f', '#b4c41a', .34],   // Marines de Plaga
  cg: ['#2c4570', '#5480b0', '#10b8e8', .34],   // Caballeros Grises
  el: ['#2a4254', '#4f7890', '#e88c10', .34],   // Exploradores Lobo
  ad: ['#053e5e', '#087ba6', '#e2a21c', .4],     // Aquelarre Disforme: azul de Marine Rúbrica y dorado
  cc: ['#07140f', '#12382a', '#22e05a', .28],   // Círculo Canóptico: metal casi negro y verde vivo
  md: ['#1c1238', '#4a35a0', '#19c0b0', .3, 'espinas'],   // Mandrágoras: violeta frío y llama verde azulada
  mx: ['#3a0f2e', '#8a2560', '#e6d2a6', .3, 'quitina'],   // Mántifex: morado carne y hueso
  av: ['#6b3a08', '#c07a18', '#17a3a0', .3, 'panal'],     // Aguijones Alados Véspid: ocre y azul verdoso
  lc: ['#120c0a', '#3a1408', '#ff7a1a', .3],   // Legión de los Condenados: negro carbón y llama
  nz: ['#3a2408', '#8a5a10', '#5c9a26', .36],   // Peña de Noblez: ocre de óxido y verde orko
  xv: ['#101c28', '#24506a', '#f0a81c', .22, 'panal'],    // Exoarmaduras XV26 Sigilo: azul noche y ámbar
  ra: ['#4a3a1e', '#8c7038', '#d8482a', .3, 'panal'],     // Rastreadores: arena y rojo
  ba: ['#1c2c14', '#466424', '#d8901c', .28, 'panal'],     // Bandaestirpe Acechante: verde bosque y ámbar
  re: ['#3a1c0c', '#a8551f', '#e8d4a8', .28, 'panal'],     // Sucesores Recuperadores: naranja de minero y crema
  sk: ['#1c1f12', '#4a5220', '#7be03a', .24, 'espinas'],   // Marea Skaven: mugre parda y verde de cristal brujo
  de: ['#2a1016', '#6a2230', '#d8c49a', .28, 'quitina'],   // Caballeros del Delirio: granate de capa vieja y hueso
  ex: ['#0c3438', '#1f7468', '#c8482c', .28, 'quitina'],   // Señores Dragoneros Exoditas: verde azulado de escama y rojo de cresta
};
// colores reservados para los demás comandos de esas facciones (al añadir uno, pasar su línea a FACCIONES)
const RESERVADOS = {
  fs: ['#231a3c', '#54408c', '#f0a030', .3, 'quitina'],   // Filosierpe: índigo y naranja
  hp: ['#1e2c22', '#45604a', '#c04a78', .3, 'quitina'],   // Hermanos de Progenie: verde militar y rosa
  ma: ['#0a2a26', '#126a58', '#b8203a', .3, 'espinas'],   // Mano del Arconte: verde oscuro y carmesí
};
// lo que hay en cada celda de cada hoja, de izquierda a derecha y de arriba abajo (null: dibujada, aún sin usar).
// «fg:Nombre»: de esa facción; «comunes:Nombre»: de todas las que tengan una regla con ese nombre; sin prefijo, de los Ángeles de
// la Muerte; «a|b»: dos nombres para el mismo dibujo
const HOJAS = {
  'marines-1': ['Doctrina de combate', 'comunes:Y no conocerán el miedo', 'Tácticas flexibles', 'Indomitus', 'Ajustar doctrina', 'comunes:Fisiología transhumana', 'Asalto de choque', 'Ira de venganza', 'comunes:Astartes'],
  'marines-2': ['devastadora', 'tactica', 'asalto', 'agresivos', 'duelistas', 'resueltos', 'sigilosos', 'moviles', 'robustos'],
  'marines-3': ['tiradores', 'asedios', 'Líder heroico', 'Aura de hierro', 'Guerra según las doctrinas', 'Veterano del Capítulo', 'comunes:Granadero|Especialista granadero', 'Capa de camuflaje', 'optica|Óptica'],
  'expoliagores-1': ['fg:Temperamento violento', 'fg:Emboscada', 'fg:Disparos desgarradores', 'fg:Determinación temeraria', 'fg:Asalto despiadado', 'fg:Rabia salvaje', 'fg:Furia animal', 'fg:Impulso sangriento', 'fg:alataque|¡Al ataque!'],
  'expoliagores-2': ['fg:tanidoGong|Tañido de gong', 'fg:golpeCircular|Golpe circular', 'fg:incitarFuria|Incitar furia', 'fg:rejuvenecimiento|Rejuvenecimiento apoplético', 'fg:torbellinoCuchillas|Torbellino de cuchillas', 'fg:ataqueContundente|Ataque contundente', 'fg:capaOscuridad|Capa de oscuridad', 'fg:Furia asesina', 'fg:Gong de guerra'],
  'expoliagores-3': ['fg:Portaicono', 'fg:Filos giratorios', null, 'fg:Campeón', 'fg:Cazacabezas', 'fg:A latigazos', 'fg:Cazador sensorial', 'fg:Berserker', 'fg:Salvaje'],
  'kommandos-1': ['ok:¡Dakka! ¡Dakka! ¡Dakka!', 'ok:¡Waaagh!', 'ok:Ezkondidoz', 'ok:¡Sssshhhh!', 'ok:¡Machakazloz!', 'ok:Zolo ez un razguño', 'ok:Aztutoz pero brutoz', 'ok:No te parez', 'ok:Degolladorez'],
  'kommandos-2': ['ok:manozALaObra|¡Manoz a la obra!', 'ok:ezkuchadme|Ezkuchadme', 'ok:dakkaATodaMecha|¡Dakka a toda mecha!', 'ok:abrirBrecha|Abrir brecha', "ok:ganchoPaTrepar|Gancho pa' trepar", 'ok:La hora de laz tortaz', 'ok:¡Bum!', 'ok:Eztúpido', 'ok:Prescindible'],
  'kommandos-3': ['ok:Kachivachez táktikoz', 'ok:Achicharrador', 'ok:Tengo un plan, chavalez', 'ok:Ezkurridizo', 'ok:Lanzakobetez', 'ok:¿Ez lo mejor ke zabez hazer?', 'comunes:Posición oculta', 'ok:Explozivoz: Explosiva', null],
  'nemesis-1': ['gn:Venimos a por vosotros', 'gn:La caza negra', 'gn:Avistar la presa', 'gn:Volver a la oscuridad', 'gn:Vocogrito', 'gn:Muerte al falso emperador', 'gn:Predisposición homicida', 'gn:Luchador rastrero', 'gn:premonicion'],
  'nemesis-2': ['gn:corazonada', 'gn:envenenarObjetivo', 'gn:imitacionDesconcertante', 'gn:Clarividencia', 'gn:Portento', 'gn:Terrotoxinas', 'gn:Veneno de terrotoxinas', null, 'gn:Apetito por la crueldad'],
  mixta: ['gn:Arrancadle la piel', 'gn:Tirano de los pozos de desollado', 'gn:Atormentador cruel', 'fg:Dones tóxicos', 'fg:Bomba de viruelas', 'fg:Golpes demoledores', null, 'gn:Portaicono', 'fg:Furia del guerrero'],
  'saurios-1': ['sl:Emboscada en la jungla', 'sl:Furia predadora', 'sl:Escurridizos', 'sl:Colmillo en la brecha', 'sl:Señor del Espacio y el Tiempo', 'sl:luzChotec|Luz de Chotec', 'sl:presagioCeleste|Presagio celeste', 'sl:veloCeleste|Velo celeste', 'sl:Sangre fría'],
  'saurios-2': ['sl:Orden primordial', 'sl:Mordisco', 'sl:Ejemplo depredador', 'sl:Lector de estrellas', 'sl:Escudriñar las estrellas', 'sl:Escudo de escamas', 'sl:Cohortes ordenadas', 'sl:Semilla de renacimiento', 'sl:Guardián inquebrantable'],
  'saurios-3': ['sl:Protectores abnegados', 'sl:Barrido del martillo', 'sl:Inmenso', 'sl:Ágil', null, 'sl:Camuflaje cromático', 'sl:eterna', 'sl:garra', 'sl:acechadora'],
  'plaga-1': ['mp:Contagio', 'mp:Lentos y mortíferos', 'mp:Nube de moscas', 'mp:Nurgletes', 'mp:Veneno virulento', 'mp:Final ponzoñoso', 'mp:Robustez enfermiza', 'mp:Maldición de la podredumbre', 'mp:mayalGiratorio|Mayal giratorio'],
  'plaga-2': ['mp:Bendición del Abuelo', 'mp:Veneno', 'mp:Tóxica', null, 'mp:Icono del contagio', 'mp:miasmaVenenoso|Miasma venenoso', 'mp:vitalidadPutrida|Vitalidad pútrida', 'mp:Fortaleza repugnante', null],
  'aquelarre-1': ['ad:Protección etérea', 'ad:El destino es mi arma', 'ad:Hermandad de hechiceros', 'ad:Rebaño salvaje', 'ad:Todo es polvo', 'ad:Plan caprichoso', 'ad:Cábala psíquica', 'ad:Rebaño mutante', null],
  'aquelarre-2': ['ad:proteccionDestino', 'ad:saboteaDestino', 'ad:ritual', 'ad:prender', 'ad:cuerno', null, null, null, null],
  'caballeros-1': ['cg:Marea de Sombras', 'cg:Marea de Unidad', 'cg:Marea de Celeridad', 'cg:Marea de Escalada', 'cg:Solo en la muerte termina el deber', 'cg:Hojas custodias', 'cg:resguardo', 'cg:manoMartillo', 'cg:resurgir'],
  'caballeros-2': ['cg:tortura', 'cg:llamaPurificadora', 'cg:premonicionCG', 'cg:punteriaAstral', 'cg:pasoDisforme', 'cg:maestriaNemesis', 'cg:Canalizar psíquico colectivo', 'cg:plata', null],
  'lobos-1': ['el:Mordisco de la tormenta', 'el:Luchadores salvajes', 'el:Ocultos en la tormenta', 'el:Ira tempestuosa', 'el:Tocado por Lokyar', 'el:Sentidos aguzados', 'el:Devolver el ataque', 'el:balsamosCurativos|Bálsamos curativos', 'el:sentidosCazador|Sentidos de cazador'],
  'lobos-2': ['el:llamarTormenta|Llamar a la tormenta', 'el:colocarMina', 'el:recogerMina', 'el:Astucia lupina', 'el:Rudo veterano', 'el:Cirugía espiritual', 'el:Tormenta ejecutora', 'el:Furia de la tempestad', 'el:Mina de proximidad'],
  'lobos-3': ['el:Mina de disrupción', 'el:Lanzar las runas', 'el:Temperamento fiero', 'el:Depredador instintivo', 'el:sinparar|Sin parar', 'el:tormenta', null, null, null],
  'canoptico-1': ['cc:Hiperescudos', 'cc:Amplificación transdinámica', 'cc:Repulsión criptogravítica', 'cc:Drenaalmas', 'cc:Estallido de escudos', 'cc:Animar nodos de obeliscos', 'cc:Respuesta nodal', 'cc:Esclavo para el sacrificio', 'cc:perturbacionGeomantica'],
  'canoptico-2': ['cc:controlCanoptico', 'cc:brechaMolecular', 'cc:manipuladorMatriz', null, 'cc:sobrecargaCraneal', 'cc:hazNanoescarabajos', 'cc:nodos|Matriz de nodos de obeliscos', 'cc:Control de nodo de obeliscos', 'cc:Centinela armado'],
  'canoptico-3': ['cc:Firmeza', 'cc:Destierro dimensional', 'cc:Reanimar', 'cc:Defensa agresiva', 'cc:Constructo prescindible', 'cc:Escabullirse incesantemente', 'cc:sobrecarga', null, null],
  'mixta-2': [null, 'gn:Aullador', null, 'fg:Astuto', null, 'sl:Emboscador', 'mp:Portador del icono', 'ad:flujoTemporal', null],
  // equipo universal: humo, aturdidora, mina, alambre, barricada, escalera, depósito, carga de demolición, comunicaciones
  equipo: ['comunes:granadaHumo|granadasEspeciales', 'comunes:granadaAturdidora', 'comunes:minas', 'comunes:alambre', 'comunes:barricadaPesada', 'comunes:escaleras', 'comunes:deposito|reabastecer', 'comunes:cargaDemolicion', 'comunes:comunicaciones'],
  // equipo de facción
  'objetos-1': ['ad:balas', 'ad:faucesdaemonicas', 'ad:tunicas', 'ad:pergaminos', 'sl:puntas', 'sl:escudosEstegadon', 'sl:plumas', 'sl:idolo', 'sl:tambores'],
  'objetos-2': ['mp:campanas', 'mp:granadasPlaga', 'mp:municionPlaga', 'mp:ventilacion', 'ok:rebanadoraz', 'ok:dinamita', 'ok:arpon', 'ok:culata', 'fg:adornos'],
  'objetos-3': ['el:armasGelidas', 'el:colgantes', 'el:collares', 'el:trofeos', 'fg:marcas', 'fg:selloCaos', 'fg:pintura', 'gn:pielDesollada', 'gn:cepoCadena'],
  'objetos-4': ['gn:trofeoAtroz', 'gn:inhibidores', 'cg:donEmperador', 'cg:bendicionSanctica', 'cg:plataVerdadera', 'comunes:sellos', 'am:relicarios', 'am:escudos', 'am:auspex'],
  'objetos-5': ['cc:ataud', 'cc:cambiafases', 'cc:manipulador', 'cc:nodosDespiertos', 'comunes:barricadasLigeras', 'comunes:barricadaPortatil|moverBarricada', 'comunes:granadasExplosivas', null, null],
  'vespid-1': ['av:Agilidad aérea|avAgilidad', 'av:Aguijón|avAguijon', 'av:Depredadores aerotransportados|avDepredadores', 'av:Exoesqueleto endurecido|avExoesqueleto', 'av:Ocelos|ocelos', 'av:Sobrecarga de neutrones', 'av:Veneno agresivo', 'av:Vuelo raudo|vueloRaudo', 'av:acelerador'],
  'vespid-2': ['av:agresividad', 'av:convergencia', 'av:neuroestimulante', 'av:cargaNeutrones|Carga de neutrones|Volar y Carga de neutrones', 'av:comunion|Comunión', 'av:volar|Volar', 'av:guiaAerea', 'av:asaltoAntorcha', 'av:cascoComunion|Entrar en comunión'],
  'mandragoras-1': ['md:Filo en la oscuridad', 'md:Horror reptante', 'md:Mortaja de crepúsculo', 'md:Pesadilla inescapable', 'md:Desaparición sibilina', 'md:Festín de almas', 'md:Mordisco de las sombras', 'md:No hay donde esconderse', 'md:cepoMandragora'],
  'mandragoras-2': ['md:dardosHueso', 'md:gemaAlma|Gema de alma', 'md:glifoSombrio|Glifo sombrío', 'md:ensombrecido|Ensombrecido', 'md:entesUmbrios|Entes umbríos', 'md:pasoSombrio|Paso sombrío', 'md:rompealmas|Rompealmas', 'md:envolverFuegoimpio', 'md:proyeccionPareidolica'],
  'mandragoras-3': ['md:tejerTinieblas', 'md:Susurros atormentadores', 'md:Oubliex', 'md:Cosecha de almas', 'md:Cobrarse una parte', 'md:Persecución obsesiva', 'md:Portal sombrío', 'md:Guerrera sombría', 'md:Fuegoimpío'],
  'mantifex-1': ['mx:Muerte desde abajo', 'mx:Acechadores desde el túnel', 'mx:Emergencia entrelazada', 'mx:Desaparición sibilina', 'mx:Evasión serpenteante|evasionSerpenteante', 'mx:Horror subterráneo', 'mx:Golpe cavador', 'mx:Frenesí de muerte', 'mx:cromatoesporas'],
  'mantifex-2': ['mx:sangreAcida', 'mx:carneMetamorfica', 'mx:sentidosAgudizados', null, 'mx:tunelMX|Túnel', 'mx:instintosMX|Instintos de depredador', 'mx:embestidaToxica|Embestida tóxica', 'mx:sacoDorsal|Saco dorsal distendido', 'mx:Cresta neurodepredadora'],
  'mantifex-3': ['mx:Enlace sináptico', 'mx:Veneno', 'mx:Emboscada subterránea', 'mx:Cazador hipersensorial', 'mx:Comportamiento instintivo', 'mx:Cascarón reforzado', 'mx:Machacar', 'mx:excavar|excavarMX|Excavar', null],
  'legion-1': ['lc:Proyectiles de condenación', 'lc:Rencor ardiente', 'lc:Apariciones inmortales', 'lc:Fuerza sobrenatural', null, 'lc:Mártires eternos', null, null, 'lc:piromortisLC|Piromortis'],
  'legion-2': ['lc:proyectilesAparicion|Proyectiles Aparición', 'lc:lectorTarot', 'lc:sellosExecracion', 'lc:llamasFantasmales|Llamas fantasmales', 'lc:llegarLC|Llegar en momentos de necesidad', 'lc:Anclado en la realidad', 'lc:Aura de hierro', 'lc:Vexila Mortis', 'lc:Vanguardia llameante'],
  'legion-3': ['lc:Sembrar el miedo', 'lc:Formas espectrales', 'lc:Portador del icono', 'lc:Venganza llameante', 'lc:manifestacionLC', null, null, null, null],
  'noblez-1': ['nz:¡Al lío, chikoz!', 'nz:Loz orkoz nunka pierden', 'nz:Kon ganaz de bronka|Cabreado|Cabreado: aguantar|Cabreado: pegar', 'nz:Kanijo zuertudo', 'nz:Apalizar', 'nz:¡Allá vamoz!', 'nz:palozJefe', 'nz:garrapatoPikon|Garrapato pikón', 'nz:ezpezialMekaniko|Ezpezial del Mekániko'],
  'noblez-2': ['nz:armaduraPezada', 'nz:Loz fuertez mandan', 'nz:Kanijo furriel', "nz:¡Bazta d'azer el kateto!", 'nz:Amenaza verde', 'nz:Perzonalizá', 'nz:Akorazado', 'nz:kortar|Kortar', 'nz:Tránkaloz'],
  'noblez-3': ['nz:Manoz de garraz', 'nz:Tiparrako duro', 'nz:machakar|Machakar', 'nz:Bombaz palo', null, 'nz:Furtivo', 'nz:Luchador taimado', 'nz:¡Eh, ezo ez mío!', 'nz:¡Déjame probar ezo!'],
  'mixta-3': [null, null, 'lc:La ira del Emperador', 'nz:¡Boom!', 'lc:Rifle de fusión y rifle de plasma', 'nz:¡Waaagh!', 'nz:¡Dakka! ¡Dakka! ¡Dakka!|Salva|Rociar', 'nz:Quemar', 'nz:Estrujar'],
  'xv-1': ['xv:Cazadores pacientes', 'xv:Vínculos de unidad', 'xv:Preparar emboscada', 'xv:Contramedidas de oleada holográfica', 'xv:Retropropulsores vectorizados', 'xv:Camuflaje fantasmal', 'xv:Propulsores al máximo', null, 'comunes:kauyonXV|Kauyon'],
  'xv-2': ['xv:camposSigiloXV|Campos de sigilo', 'xv:multiapuntadoresXV|Multiapuntadores XV26', 'xv:interferidoresXV|Interferidores de redes', 'xv:filtrosXV|Filtros solnegro avanzados', 'comunes:Controlador de Dron XV26|Controlador de drones', 'comunes:Marcador telemétrico|marcadoresRA', 'comunes:Marcador telemétrico concentrado|altaIntensidadRA|Marcador telemétrico de alta intensidad', 'xv:Baliza', 'xv:Lanzador de electrobengalas'],
  'xv-3': ['xv:Pack de sensores multiespectro', 'comunes:Interferir sistemas', 'comunes:Lanzador de granada de fotones|fotonicaRA|Granada fotónica', 'xv:Protocolos de encubrimiento', null, null, null, null, 'comunes:Dron|dronesRA'],
  'xv-4': ['xv:w/Bláster fundidor', 'armas:w/Cañón rotativo', 'xv:w/Pistola de inducción', 'xv:w/Bomba PEM', 'armas:w/Carabina de inducción doble', 'comunes:Protocolos de salvamento', 'xv:selectoresXV|Selectores de objetivo integrados', 'xv:Por el Bien Supremo', 'xv:Granadero'],
  'ra-1': ['ra:w/Carabina de inducción', 'ra:w/Carabina de inducción silenciada', 'ra:w/Granada fundidora', 'ra:w/Rifle acelerador de precisión', 'ra:w/Rifle acelerador', 'ra:w/Rifle iónico', 'ra:w/Culata', 'ra:w/Brazo biónico', 'ra:Veterano'],
  'ra-2': ['ra:Barrido de reconocimiento', 'ra:Fuego de supresión', 'ra:¡A cubierto!', 'ra:Una causa valiosa', 'ra:Fuego de apoyo', 'ra:Descarga a bocajarro', 'ra:Mont’ka', 'ra:visorRA', 'ra:orbitalRA'],
  'ra-3': ['ra:senalRA|Señal', 'ra:pilotajeRA|Pilotaje remoto', 'ra:botiquinRA|Botiquín', 'ra:induccionRA|Acelerador de inducción', 'ra:Activación en grupo|Vínculo', 'ra:¡Sanitario!', 'ra:Amortiguador de inercia', 'ra:Visión multidimensional', 'ra:Valor en primera línea'],
  'ba-1': ['ba:w/Rifle Kroot', 'ba:w/Arma de inducción', 'ba:w/Trabuco Kroot', 'ba:w/Arco acelerador', 'ba:w/Desollador dvorgita', 'ba:w/Triballesta londaxi', 'ba:w/Rifle de caza Kroot', 'ba:w/Pistolas Kroot dobles|Salva', 'ba:w/Filo ritual'],
  'ba-2': ['ba:w/Arma de filo', 'ba:w/Filos de Cortapieles', 'ba:w/Filo de Acechador', 'ba:w/Colmillos destripadores', 'ba:Degolladores', 'ba:Pícaro', 'ba:Tomar como presa', 'ba:Brincar', 'ba:Emboscada salvaje'],
  'ba-3': ['ba:Escabullirse', 'ba:Hurtar', 'ba:Vengar la Bandaestirpe', 'ba:Ordenar la muerte', 'ba:perforanteBA', 'ba:toxinasBA', 'ba:carneBA', 'ba:trofeoBA', 'ba:Chillido de victoria'],
  'ba-4': ['ba:energizarBA', 'ba:furtivoBA', 'ba:traerBA', 'ba:pechraBA', 'ba:ojosBA', 'ba:Robusto', 'ba:Duelista feroz', 'ba:Asalto salvaje', 'ba:largaVistaBA'],
  'ba-5': ['ba:Bestia', 'ba:Malhumorado', 'ba:Desenfundado rápido', 'ba:Acechador', 'ba:Listo para cualquier cosa', 'ba:acechanteBA', 'ba:Sangre fría', null, null],
  'ex-1': ['ex:w/Carabina solar', null, 'ex:w/Escupitajo de draco de cresta venenosa', 'ex:w/Ira de la roca|Ira de la roca|iraRoca', 'ex:w/Filos lunares', 'ex:w/Filo de caza', 'ex:w/Báculo pétreo', 'ex:w/Colmillos y espolones de dracocorcel', 'ex:w/Colmillos y espolones'],
  'ex-2': ['ex:w/Rifle largo', 'ex:Precisión veloz', 'ex:Furia de draco', 'ex:Evasión sinuosa', 'ex:Chocar y derribar', 'ex:Espíritu de supervivencia', 'ex:Salto', 'ex:Hambre feral', 'ex:Jinetes expertos'],
  'ex-3': ['ex:talismanesEX', 'ex:matricesEX', 'ex:joyasEX', 'ex:cancionEX', null, 'ex:purificacionEX|Purificación de la Luna Pálida', 'ex:vientoEX|Viento protector', null, 'ex:agilidadEX'],
  'ex-4': ['ex:tacticasEX', 'ex:velocesEX', 'ex:Escudo de escamas', 'ex:Mejoras de Filo del Clan', 'ex:Mejoras de Leyacechador', null, 'ex:Apuntada', 'ex:Evasión sobrenatural', 'ex:armaduraEX'],
  'ex-5': ['ex:Bestia', 'ex:Canto letal', 'ex:Nimbo espectral', 'ex:Ataque reflejado', 'ex:puntaLanza|Punta de lanza del clan', 'ex:Esgrimista experto', 'ex:Verdugo nómada', 'ex:Fantasma esquivo', 'ex:Disparo predestinado'],
  'ex-6': ['ex:Centinela del Nexo|guardiaEX', 'ex:Manto crepuscular', 'ex:Sembrar las semillas', null, 'ex:Escama oscura Implacable', null, null, 'ex:lamentosEX|Lamentos del mundo', 'ex:Mejoras de Cantarroca'],
  're-1': ['re:w/Pistola bólter modelo Autoch', 're:w/Bólter modelo Autoch', 're:w/Rebóltver', 're:w/Pistola de plasma EtaCarn', 're:w/Bláster iónico', 're:w/Pistola de iones', 're:w/Carga C8 HX', 're:w/Cañón rotativo LasMAX', 're:w/Fusil lineal magnético'],
  're-2': ['re:w/Haz de plasma EtaCarn', 're:w/Lanzamisiles L7', 're:w/Rifle automático LasMAX', 're:w/Guantelete conmocionador', 're:w/Arma de plasma', 're:w/Nudillos de conmoción', 're:w/Cuchillo de plasma', 're:cuchillosRE', 're:anclajesRE'],
  're-3': ['re:agravioRE|Agravio', 're:La necesidad mantiene', 're:El trabajo obtiene', 're:Defensa templada', 're:Potencia de fuego cercana', 're:Los Ancestros nos observan', 're:Esfuerzo final', 're:Robusto', 're:Trabarse por la recompensa'],
  're-4': ['re:Ojo de los ancestros', 're:Táctico', 're:herramientasRE', 're:mandatoRE', 're:nudillazoRE', 're:botiquinRE|Botiquín', 're:vayrRE', 're:senalRE|Señal', 're:interferirRE'],
  're-5': ['re:evaluacionRE', 're:avistarRE', 're:escaneoRE', 're:Cresta de campo entrelazado', 're:Peleador', 're:¡Sanitario!', 're:Haz', 're:Propulsor de salto', 're:Impacto brutal'],
  're-6': ['re:Buenos suministros', 're:¡Yo me encargo!', 're:Asegurar restos', null, null, null, null, null, null],
  'de-1': ['de:w/Alarido Infernal', 'de:w/Grito de Caza', 'de:w/Grito Mortal', 'de:w/Maldición de Sangre', 'de:w/Cuchillas de carnicero', 'de:w/Garrote de hueso', 'de:w/Garras afiladas|w/Garras', 'de:w/Garras aladas', 'de:w/Garras reales'],
  'de-2': ['de:w/Garras y colmillos reales', 'de:w/Gran maza de hueso', 'de:w/Relicario de huesos', 'de:decretoDE|El Decreto del Rey', 'de:festinDE|Frenesí Alimenticio', 'de:ilusionDE|Armadura de la Ilusión', 'de:Marcha del Festín', 'de:Juramento del Caballo', 'de:Ecos de la Corte'],
  'de-3': ['de:Sed de Sangre Real', 'de:Desprecio por el Dolor', 'de:Grito de Locura', 'de:Carga Imparable', 'de:Banquete Oportuno', 'de:calizDE', null, 'de:unguentoDE', 'de:mantoDE'],
  'de-4': ['de:frenesiRealDE', 'de:Sangre de Reyes', 'de:Señor de la Cacería', 'de:Paso Sobrenatural', 'de:Volar', 'de:Descenso Real', 'de:Regeneración', 'de:Ejemplo Noble', 'de:cantoGuerraDE'],
  'de-5': ['de:Estandarte del Delirio', 'de:Olor a Sangre', 'de:Golpe de Gracia', 'de:reliquiaDE', null, null, null, null, null],
  'sk-1': ['sk:w/Ametralladora Ratling', 'sk:w/Cañón de Fuego Disforme', 'sk:w/Estrellas arrojadizas', 'sk:w/Globo de Viento Envenenado', 'sk:w/Guantelete Lanzallamas', 'sk:w/Lanzallamas de Disformidad|Arma Pesada', 'sk:w/Pistola maestra robada', 'sk:w/Pistola robada', 'sk:w/Rayo de Disformidad'],
  'sk-2': ['sk:w/Viento de Plaga', 'sk:w/Alabarda', 'sk:w/Alabarda Jaula de Tormenta', 'sk:w/Arma tosca y escudo', 'sk:w/Báculo con punta de piedra bruja', 'sk:w/Bastón de Piedra Bruja', 'sk:w/Cuchillo oxidado', 'sk:w/Espada forjada en disformidad', 'sk:w/Espadas Lloronas'],
  'sk-3': ['sk:w/Garras', 'sk:w/Garras y Colmillos', 'sk:w/Garrote', 'sk:muerteSK', 'sk:numeroSK', 'sk:¡Corred-Escabullíos!', 'sk:Liderar desde Atrás', 'sk:Marea Incesante', 'sk:Frenesí de la Manada'],
  'sk-4': ['sk:¡Demasiado Rápido para Pegar-Pegar!', 'sk:Voluntad de la Rata Cornuda', 'sk:¡Más-Más Poder!', 'sk:Puñalada por la Espalda', 'sk:estofadoSK', 'sk:venenoSK', 'sk:enjambreSK', 'sk:talismanesSK', 'sk:Rata Acorralada'],
  'sk-5': ['sk:roedSK', 'sk:consumirSK', 'sk:marchitarSK', 'sk:sobrecargaSK', 'sk:Ciencia-Brujería', 'sk:Avalancha de Músculo', 'sk:Monstruo', 'sk:salveseSK', 'sk:Asesino de las Sombras'],
  'sk-6': ['sk:Acrobacia', 'sk:Aura Pestilente', 'sk:libroSK', 'sk:Guardaespaldas de Élite', 'sk:Granadero', 'sk:Muerte Explosiva', 'sk:ruinaSK', 'sk:Estandarte de la Rata Cornuda', 'sk:Activación en Grupo'],
  'ra-4': ['ra:Analizar', 'ra:Generador de escudos', 'ra:Inhibidor de gravedad', 'ra:Arte de la guerra', null, null, null, null, null],
  // las armas («w/Nombre», sin el modo que va entre paréntesis): src/ui/armas.js. «armas:», las que llevan varios comandos
  'armas-1': ['armas:w/Pistola bólter', 'armas:w/Bólter|w/Rifle bólter', 'armas:w/Rifle bólter automático', 'armas:w/Pistola de plasma', 'armas:w/Rifle de plasma', 'armas:w/Rifle de fusión', 'armas:w/Lanzallamas', 'armas:w/Lanzallamas pesado', 'armas:w/Bólter pesado'],
  'armas-2': ['armas:w/Pistola bólter pesada', 'armas:w/Pistola lanzallamas', 'armas:w/Lanzamisiles', 'armas:w/Rifle bólter silencio', 'armas:w/Rifle bólter de francotirador', 'armas:w/Lanzagranadas auxiliar', 'armas:w/Pistola bólter con mirilla', 'armas:w/Pistola automática', 'armas:w/Carabina bólter instigador'],
  'armas-3': ['armas:w/Espada sierra', 'armas:w/Arma de energía', 'armas:w/Martillo de trueno', 'armas:w/Puño de energía', 'armas:w/Puños', null, 'armas:w/Maza de energía', 'armas:w/Garras relámpago', 'el:w/Filopuñal'],
  'armas-4': ['el:w/Pistola bólter absolvor', 'el:w/Fauces del Mundo Lobo', 'el:w/Golpe de trueno', 'el:w/Báculo rúnico', 'el:w/Colmillos', 'gn:w/Cuchilla sierra de Nostramo', 'gn:w/Filo contaminado', 'gn:w/Archa sierra de Nostramo', 'gn:w/Vial de terrotoxinas'],
  'armas-5': ['ad:w/Proyectil de condenación', 'ad:w/Descarga de flujo', 'ad:w/Tormenta de fuego', 'ad:w/Quemar mente', 'ad:w/Pistola bólter infierno', 'ad:w/Pistola de llamas disformes', 'ad:w/Cañón cosechaalmas', 'ad:w/Lanzallamas disforme', 'ad:w/Bólter infierno'],
  'armas-6': ['ad:w/Bastón de psicofuerza', 'ad:w/Khopesh prosperiano', 'ad:w/Gran hacha', 'ad:w/Espadón', 'ad:w/Armas de Tzaangor|w/Arma y escudo de Tzaangor', 'lc:w/Filo llameante', 'lc:w/Armas espectrales', 'cg:w/Bólter de tormenta', 'cg:w/Incinerador'],
  'armas-7': ['cg:w/Psilenciador', 'cg:w/Psicañón', 'cg:w/Martillo daemon némesis', 'cg:w/Alfanjes némesis', 'cg:w/Espada de fuerza némesis', 'cg:w/Bastón de custodia némesis', 'fg:w/Cuchilla', 'fg:w/Pistola corrompida', 'ad:w/Daga'],
  'armas-8': ['fg:w/Maza bestial', 'fg:w/Espada sierra corrompida', 'fg:w/Cuchillas triples', 'fg:w/Puño biónico', 'fg:w/Cortacráneos', 'fg:w/Látigo de púas', 'fg:w/Garras letales', 'fg:w/Maldición tecnológica', 'fg:w/Báculo de la grey'],
  'armas-9': ['fg:w/Aplastacuerpos', 'mp:w/Espada de plaga', 'mp:w/Mayal de corrupción', 'mp:w/Regurgitador de plaga', 'mp:w/Cuchillo de plaga', 'mp:w/Entropía', 'mp:w/Viento de plaga', 'mp:w/Báculo corrompido', 'armas:w/Topetazo'],
  'armas-10': ['cc:w/Tembloarcha', 'cc:w/Aislador transdimensional', 'cc:w/Segador gauss doble', 'cc:w/Garras', 'cc:w/Chispazo', 'cc:w/Garras y chispazo', 'cc:w/Rayo atomizador', 'cc:w/Garras y cola', 'cc:w/Escalpelo gauss'],
  'armas-11': ['cc:w/Lanzapartículas tesla', 'av:w/Bláster de neutrones', 'av:w/Rifle acelerador de neutrones', 'av:w/Aguijón de neutrones', 'av:w/Granada de neutrones', 'av:w/Lanzagranadas de neutrones', 'av:w/Garras', 'md:w/Rayo impío', 'md:w/Marchitador'],
  'armas-12': ['md:w/Descarga impía', 'md:w/Filo trémulo', 'md:w/Filo impío', 'md:w/Grito horripilante', 'md:w/Dardo de hueso', 'mx:w/Hoja de cola', 'mx:w/Pinza de cola', 'mx:w/Glándulas tóxicas', 'mx:w/Proyectil venenoso'],
  'armas-13': ['mx:w/Mazahueso', 'mx:w/Espolones afilados y garras aceradas', 'mx:w/Guadañas tóxicas', 'mx:w/Espolones afilados', 'mx:w/Espolones afilados y garras aplastadoras', 'armas:w/Piztola', 'ok:w/Gran rebanadora', "armas:w/Garra d'energía", 'ok:w/Explozivoz'],
  'armas-14': ['ok:w/Mordizquitoz', 'ok:w/Rebanadora', 'ok:w/Ariete de azedio', 'ok:w/Achicharrador', 'ok:w/Piztola kalambrazo', 'ok:w/Dakkatralladora', 'ok:w/Rebanadora de Grot', 'ok:w/Lanzakobetez', 'ok:w/Kuchilloz arrojadizoz'],
  'armas-15': ['ok:w/Rebanadoraz gemelaz', 'ok:w/Akribillador pezado kon mirilla', 'ok:w/Dinamita', 'ok:w/Arpón', 'nz:w/Akribillador ezpezial', 'nz:w/Akribillador pezado ezpezial', 'nz:w/Kombikobete', 'nz:w/Pinchapeña', 'nz:w/Rebanadora ezpezial'],
  'armas-16': ['nz:w/Partebokaz', 'nz:w/Akribilladorez ezpezialez', 'nz:w/Kacho rebanadora', "nz:w/Garraz d'energía", 'nz:w/Kemakema pezado', 'nz:w/Bidón de combustible', 'nz:w/Bolsa de bombas', 'nz:w/Cuchillo', 'armas:w/Puñoz'],
  'armas-17': ['sl:w/Jabalina estelar', 'sl:w/Espada de celestita', 'sl:w/Rayo astral', 'sl:w/Daga de obsidiana', 'sl:w/Lanza de celestita', 'sl:w/Maza de celestita', 'sl:w/Alabarda de celestita', 'sl:w/Martillo lunar', 'sl:w/Escupedardos'],
  'armas-18': ['sl:w/Jabalinas', 'sl:w/Cerbatana venenosa', 'sl:w/Báculo celestial', 'mx:w/Perforacarnes', 'mx:w/Garras y colmillos', 'mx:w/Espolones afilados y fauces', 'sl:w/Daga', null, null],
  'vespid-3': [null, 'av:Dron evasivo', 'av:Ingenio espectral', 'av:Camuflado', 'av:Fragmento de neutrones', 'av:Lluvia de neutrones', null, 'av:Instintos de combatiente', 'av:Bombardeo de neutrones'],
};

const lista = Object.entries(HOJAS).flatMap(([hoja, n]) => n.flatMap((x, celda) => { if (!x) return []; const m = /^([a-z]+):(.*)$/.exec(x); return { hoja, celda, id: m ? m[2] : x, eq: m ? m[1] : 'am' }; }));
const indice = {}, cuantos = {};
for (const x of lista) { x.i = cuantos[x.eq] = (cuantos[x.eq] ?? -1) + 1; for (const n of x.id.split('|')) (indice[x.eq] ??= {})[n] = x.i; }
const imagenes = Object.fromEntries(Object.keys(HOJAS).map(h => [h, 'data:image/webp;base64,' + fs.readFileSync(path.join(AQUI, 'siluetas', h + '.webp')).toString('base64')]));

const nav = await chromium.launch(), pag = await nav.newPage();
const { siluetas, fondos } = await pag.evaluate(async ({ lista, imagenes, F, N, COLS, CELDAS, C }) => {
  const im = {}; for (const [k, u] of Object.entries(imagenes)) { im[k] = new Image(); im[k].src = u; await im[k].decode(); }
  const azar = s => () => { s = (s + 0x6d2b79f5) | 0; let q = Math.imul(s ^ s >>> 15, 1 | s); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  // Las siluetas de una hoja. No se corta recto por la celda, porque algún dibujo se sale de la suya: cada trazo va a la
  // celda donde está su centro, y los trocitos pegados a un borde (chispas, esquirlas), al dibujo que tienen más cerca.
  const hojas = {};
  const partir = hoja => hojas[hoja] ??= (() => {
    const I = im[hoja], W = I.width, H = I.height, [, g] = lienzo(W, H); g.drawImage(I, 0, 0);
    const p = g.getImageData(0, 0, W, H).data, v = new Float32Array(W * H), et = new Int32Array(W * H), trazos = [null];
    for (let k = 0; k < W * H; k++) v[k] = Math.max(0, Math.min(1, (p[k * 4] - 80) / 105));
    for (let k = 0; k < W * H; k++) {
      if (v[k] <= .3 || et[k]) continue;
      const n = trazos.length, t = { n: 0, sx: 0, sy: 0, x0: W, y0: H, x1: 0, y1: 0 }, pila = [k]; et[k] = n;
      while (pila.length) { const q = pila.pop(), x = q % W, y = q / W | 0; t.n++; t.sx += x; t.sy += y; t.x0 = Math.min(t.x0, x); t.x1 = Math.max(t.x1, x); t.y0 = Math.min(t.y0, y); t.y1 = Math.max(t.y1, y);
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b, m = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && v[m] > .3 && !et[m]) { et[m] = n; pila.push(m); } } }
      trazos.push(t);
    }
    const reales = trazos.filter(t => t && t.n >= 12), grandes = reales.filter(t => t.n > W * H * .0012);
    const celdaDe = t => Math.min(2, Math.floor(t.sx / t.n / W * 3)) + 3 * Math.min(2, Math.floor(t.sy / t.n / H * 3));
    for (const t of reales) t.celda = celdaDe(t);
    // los trocitos pegados al borde de su celda pueden ser del vecino: se unen en cadena, siempre el más cercano a algo ya colocado
    const borde = (v, L) => Math.min(...[1, 2].map(k => Math.abs(v - k * L / 3))), dudoso = t => !grandes.includes(t) && Math.min(borde(t.sx / t.n, W), borde(t.sy / t.n, H)) < W * .045;
    const duda = new Set(reales.filter(dudoso)), dueno = new Uint8Array(W * H), R = Math.round(W * .06);
    const coloca = t => { const n = trazos.indexOf(t); for (let y = t.y0; y <= t.y1; y++) for (let x = t.x0; x <= t.x1; x++) if (et[y * W + x] === n) dueno[y * W + x] = t.celda + 1; };
    for (const t of reales) if (!duda.has(t)) coloca(t);
    while (duda.size) {
      let cual = null, mejor = 1e9, celda = 0;
      for (const t of duda) for (let y = Math.max(0, t.y0 - R); y <= Math.min(H - 1, t.y1 + R); y++) for (let x = Math.max(0, t.x0 - R); x <= Math.min(W - 1, t.x1 + R); x++) { const q = dueno[y * W + x]; if (!q) continue; const d = Math.hypot(Math.max(0, t.x0 - x, x - t.x1), Math.max(0, t.y0 - y, y - t.y1)); if (d < mejor) { mejor = d; cual = t; celda = q - 1; } }
      if (!cual) { for (const t of duda) t.celda = -1; break; }       // motas sin dueño
      cual.celda = celda; coloca(cual); duda.delete(cual);
    }
    return Array.from({ length: 9 }, (_, celda) => {
      const de = reales.filter(t => t.celda === celda), x0 = Math.min(...de.map(t => t.x0)) - 1, y0 = Math.min(...de.map(t => t.y0)) - 1, w = Math.max(...de.map(t => t.x1)) - x0 + 2, h = Math.max(...de.map(t => t.y1)) - y0 + 2;
      const [c, q] = lienzo(w, h), d = q.createImageData(w, h), mias = new Set(de.map(t => trazos.indexOf(t)));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x + x0, Y = y + y0, k = Y * W + X, o = (y * w + x) * 4; if (X < 0 || Y < 0 || X >= W || Y >= H || !mias.has(et[k])) continue; d.data[o] = 248; d.data[o + 1] = 245; d.data[o + 2] = 235; d.data[o + 3] = v[k] * 255; }
      q.putImageData(d, 0, 0); return { c, x0: 0, y0: 0, w, h };
    });
  })();
  const silueta = (hoja, celda) => partir(hoja)[celda];
  // Cada hoja, solo con 16 tonos: cuánto hay de blanco (5 pasos) y cuánto de sombra debajo (3 pasos). Así el WebP sin pérdida ocupa
  // la mitad que uno con pérdida, que guarda la transparencia entera. Se compone a 4x y se reduce.
  const E = 4, G = N * E, BL = 4, SO = 2, hojasF = {};
  for (const eq of new Set(lista.map(x => x.eq))) hojasF[eq] = lienzo(COLS * N, Math.ceil(lista.filter(x => x.eq === eq).length / COLS) * N);
  const alfa = (hoja, celda, dx) => {          // la cobertura (0 a 1) del dibujo a su tamaño, movido dx px
    const [c, g] = lienzo(G, G), [d, q] = lienzo(N, N), s = silueta(hoja, celda), hueco = G * .88, z = Math.min(hueco / s.w, hueco / s.h), w = s.w * z, h = s.h * z;
    g.imageSmoothingQuality = q.imageSmoothingQuality = 'high'; g.drawImage(s.c, s.x0, s.y0, s.w, s.h, (G - w) / 2 + dx * E, (G - h) / 2 + dx * E, w, h);
    q.drawImage(c, 0, 0, N, N); return q.getImageData(0, 0, N, N).data;
  };
  lista.forEach(({ hoja, celda, eq, i }) => {
    const blanco = alfa(hoja, celda, 0), sombra = alfa(hoja, celda, 2.4), d = new ImageData(N, N);
    for (let k = 0; k < N * N * 4; k += 4) {
      const w = Math.round(blanco[k + 3] / 255 * BL) / BL, o = Math.round(sombra[k + 3] / 255 * SO) / SO * .75 * (1 - w), t = w + o;
      if (t) { d.data[k] = (248 * w + 2 * o) / t; d.data[k + 1] = (245 * w + 6 * o) / t; d.data[k + 2] = (235 * w + 14 * o) / t; d.data[k + 3] = t * 255; }
    }
    hojasF[eq][1].putImageData(d, i % COLS * N, Math.floor(i / COLS) * N);
  });
  const L = CELDAS * C, camuflaje = ([base, mancha, viva, cuanto], semilla) => {
    const r = azar(semilla), [c, g] = lienzo(L, L);
    g.fillStyle = base; g.fillRect(0, 0, L, L);
    // manchas de lados rectos, como cinta recortada; lo que se sale por un lado entra por el otro, para que no haya costura
    const trozo = (color, x, y, k) => {
      const n = 5 + Math.floor(r() * 3), a0 = r() * 6.28, pts = Array.from({ length: n }, (_, j) => { const a = a0 + j / n * 6.283, d = k * (.6 + r() * .75); return [x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d]; });
      g.fillStyle = color; for (const dx of [-L, 0, L]) for (const dy of [-L, 0, L]) { g.beginPath(); for (const [a, b] of pts) g.lineTo(a + dx, b + dy); g.closePath(); g.fill(); }
    };
    for (let y = 0; y < CELDAS; y++) for (let x = 0; x < CELDAS; x++) for (let j = 0; j < 5; j++) trozo(mancha, (x + r()) * C, (y + r()) * C, C * .22);
    // las vivas, solo en las esquinas y los lados de cada celda: en el centro irá la silueta y no se puede perder
    for (let y = 0; y < CELDAS; y++) for (let x = 0; x < CELDAS; x++) for (const [a, b] of [[0, 0], [.5, 0], [0, .5]])
      if (r() < .45 + cuanto) trozo(viva, (x + a + (r() - .5) * .2) * C, (y + b + (r() - .5) * .2) * C, C * (.09 + cuanto * .2));
    for (let j = 0; j < 200 * CELDAS * CELDAS; j++) { g.fillStyle = r() < .55 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.09)'; const k = C / N * (.5 + r() * 1.8); g.fillRect(r() * L, r() * L, k * (1 + r() * 3), k); }   // tinta gastada
    return c;
  };
  // lo que se dibuja cerca de un lado se repite en el opuesto, para que el fondo no tenga costura
  const envuelve = (g, dibuja) => { for (const dx of [-L, 0, L]) for (const dy of [-L, 0, L]) { g.save(); g.translate(dx, dy); dibuja(); g.restore(); } };
  const gasta = (g, r) => { for (let j = 0; j < 200 * CELDAS * CELDAS; j++) { g.fillStyle = r() < .55 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.09)'; const k = C / N * (.5 + r() * 1.8); g.fillRect(r() * L, r() * L, k * (1 + r() * 3), k); } };
  const PATRONES = {
    // celdas de panal con su canto y circuitos en algunas
    panal: (g, r, [base, mancha, viva, cuanto]) => {
      const cols = 8, w = L / cols, filas = 10, h = L / filas, R = w / Math.sqrt(3);
      for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
        const cx = (i + (j % 2 ? .5 : 0)) * w, cy = (j + .5) * h, t = r(), color = t < cuanto * .55 ? viva : t < .62 ? mancha : base, luz = r() * .22, nodo = r() < .3, giro = Math.floor(r() * 6);
        const hex = k => { g.beginPath(); for (let q = 0; q < 6; q++) { const a = Math.PI / 6 + q * Math.PI / 3; g.lineTo(cx + Math.cos(a) * R * k, cy + Math.sin(a) * h / 1.5 * k); } g.closePath(); };
        envuelve(g, () => {
          hex(1); g.fillStyle = 'rgba(0,0,0,.75)'; g.fill(); hex(.92); g.fillStyle = color; g.fill(); g.fillStyle = `rgba(0,0,0,${luz})`; g.fill();
          hex(.68); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 3; g.stroke();
          if (nodo) { const a = Math.PI / 6 + giro * Math.PI / 3, x = cx + Math.cos(a) * R * .9, y = cy + Math.sin(a) * h / 1.5 * .9; g.strokeStyle = g.fillStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke(); g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill(); }
        });
      }
    },
    // placas de caparazón que se montan unas sobre otras, con nervaduras y algún canto de hueso
    quitina: (g, r, [base, mancha, viva, cuanto]) => {
      const cols = 5, w = L / cols, filas = 8, h = L / filas, placas = [];
      for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) placas.push({ x: (i + (j % 2 ? .5 : 0)) * w, y: j * h, hueso: r() < cuanto * 1.1, oscura: r() < .4, k: .94 + r() * .12 });
      g.fillStyle = base; g.fillRect(0, 0, L, L);
      const una = (p, dy) => { for (const dx of [-L, 0, L]) {
        const x = p.x + dx, y = p.y + dy, a = w * .56 * p.k, b = h * 1.75;
        g.beginPath(); g.moveTo(x - a, y - h * .3); g.quadraticCurveTo(x - a * .95, y + b * .5, x, y + b * .72); g.quadraticCurveTo(x + a * .95, y + b * .5, x + a, y - h * .3); g.closePath();
        const q = g.createLinearGradient(0, y - h * .3, 0, y + b * .72); q.addColorStop(0, base); q.addColorStop(1, p.oscura ? base : mancha); g.fillStyle = q; g.fill();
        g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 9; g.stroke(); g.strokeStyle = p.hueso ? viva : 'rgba(255,255,255,.16)'; g.lineWidth = p.hueso ? 5 : 2.5; g.stroke();
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; for (const t of [-.5, 0, .5]) { g.beginPath(); g.moveTo(x + a * t * 1.1, y); g.quadraticCurveTo(x + a * t, y + b * .35, x + a * t * .35, y + b * .6); g.stroke(); }
      } };
      for (const dy of [L, 0, -L]) for (const p of [...placas].reverse()) if (p.y + dy > -h * 3 && p.y + dy < L + h) una(p, dy);   // de abajo arriba: cada fila tapa a la de debajo
    },
    // esquirlas largas y curvas, como zarzas de cuchillas
    espinas: (g, r, [base, mancha, viva, cuanto]) => {
      g.fillStyle = base; g.fillRect(0, 0, L, L);
      const zarza = (color, x, y, a, largo, ancho, curva) => envuelve(g, () => {
        g.translate(x, y); g.rotate(a); const filo = (px, py, k, an) => { g.save(); g.translate(px, py); g.rotate(an); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(largo * k * .5, -ancho * k * 1.5 + curva * k, largo * k, curva * k); g.quadraticCurveTo(largo * k * .5, ancho * k * .4 + curva * k * .5, 0, ancho * k); g.closePath(); g.fillStyle = color; g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3; g.stroke(); g.restore(); };
        for (const [t, an] of [[.25, -1], [.45, .9], [.62, -.8]]) filo(largo * t, curva * t * t, .3, an);
        filo(0, 0, 1, 0);
      });
      for (let j = 0; j < 46; j++) zarza(mancha, r() * L, r() * L, -.75 + (r() - .5) * 1.1 + (r() < .5 ? Math.PI : 0), 110 + r() * 90, 13 + r() * 8, (r() - .5) * 60);
      for (let j = 0; j < 60 * cuanto; j++) zarza(viva, r() * L, r() * L, -.75 + (r() - .5) * 1.4 + (r() < .5 ? Math.PI : 0), 70 + r() * 70, 8 + r() * 5, (r() - .5) * 50);
    },
  };
  const fondo = (f, semilla) => { if (!f[4]) return camuflaje(f, semilla); const [c, g] = lienzo(L, L), r = azar(semilla); PATRONES[f[4]](g, r, f); gasta(g, r); return c; };
  return { siluetas: Object.fromEntries(Object.entries(hojasF).map(([eq, [c]]) => [eq, c.toDataURL('image/webp', 1)])),
    fondos: Object.fromEntries(Object.entries(F).map(([eq, f], k) => [eq, fondo(f, k * 7919 + 41).toDataURL('image/webp', .6)])) };
}, { lista, imagenes, F: process.argv.includes('--reservados') ? { ...FACCIONES, ...RESERVADOS } : FACCIONES, N, COLS, CELDAS, C });
await nav.close();

const DIR = path.join(RAIZ, process.argv.includes('--reservados') ? 'cache/iconos-reservados' : 'public/iconos'), hojas = {}, urls = {};
fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
const guarda = (nombre, u) => {
  const datos = Buffer.from(u.split(',')[1], 'base64');
  fs.writeFileSync(path.join(DIR, nombre + '.webp'), datos);
  return [`./iconos/${nombre}.webp?v=${createHash('sha1').update(datos).digest('hex').slice(0, 10)}`, (datos.length / 1024).toFixed(1) + ' KB'];
};
for (const [eq, u] of Object.entries(siluetas)) {
  const [url, peso] = guarda(eq, u); hojas[eq] = { url, filas: Math.ceil((cuantos[eq] + 1) / COLS) };
  console.log(eq, cuantos[eq] + 1, 'siluetas ·', peso);
}
for (const [eq, u] of Object.entries(fondos)) { const [url, peso] = guarda('fondo-' + eq, u); urls[eq] = url; console.log('fondo-' + eq, '·', peso); }
if (!process.argv.includes('--reservados')) fs.writeFileSync(path.join(RAIZ, 'src/data/ardides-sprites.js'), `// Generado por scripts/ardides-sprites.mjs: la hoja de siluetas y el fondo de cada facción (public/iconos) y el lugar de cada
// icono en su hoja (no editar a mano). «comunes»: lo que comparten varias facciones.
export const COLUMNAS = ${COLS};
export const CELDAS = ${CELDAS};   // el fondo mide CELDAS x CELDAS iconos
export const HOJAS = ${JSON.stringify(hojas, null, 1)};
export const FONDOS = ${JSON.stringify(urls, null, 1)};
export const SPRITES = ${JSON.stringify(indice, null, 1)};
`);

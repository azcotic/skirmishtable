# Pendientes para el siguiente agente

Escrito al cerrar la sesión del 30-nov-2026. Léelo entero antes de tocar nada. Complementa a
`docs/PENDIENTES-PROXIMA-SESION.md` y `docs/PENDIENTE.md` (listas anteriores) y a `CLAUDE.md`.

## 0. Cómo trabajar con este usuario (lo más importante)

El usuario despidió al agente anterior por frustración. Las causas, para no repetirlas:

- **Entregar algo distinto a lo que pidió y presentarlo como "listo".** Antes de decir que algo está hecho,
  compáralo con lo que el usuario describió o mostró (sus imágenes de referencia, sus frases). Si no coincide,
  no se sube ni se anuncia.
- **Verificar lo visual con capturas leídas por ti**, no con tests. Y con red real: el entorno SÍ tiene red
  al CDN de Steam (se midieron tamaños con peticiones `Range`); un agente anterior se excusó con "sin red" y
  entregó fichas con letras.
- **Empezar los mensajes por lo que falla**, no por lo que funciona. Mensajes cortos.
- **Español neutro latinoamericano con tuteo; NUNCA voseo** (el usuario es de Venezuela).
- **Push a `main` solo cuando el usuario lo pide** ("sube a main"). Nunca `--force`. Antes de subir: `npm test`
  completo una vez (ahora tarda ~13 s).
- **NO añadir pruebas nuevas** (hay 685; ver `CLAUDE.md` → Política de pruebas). Verificar con capturas.
- **Un solo proceso pesado a la vez** (e2e, vite, suites). Varios agentes a la vez se ahogan por timeouts.
- Interpretar las reglas del juego uno mismo ("no sé leer las reglas"); preguntar solo dudas reales.
- Reglas de Kill Team 2024 en español oficial (`src/i18n/nombres.js`, glosario `G` en `es.js`); nunca copiar texto
  de reglas ni subir contenido de terceros al repo (licencia en `CLAUDE.md`).
- Las imágenes de referencia de otros juegos (Alchemist Code, FFTA, etc.) son solo inspiración de estilo.
- El usuario sugirió que un modelo más capaz entendería mejor lo que quiere ("captar la vibra"): si puedes,
  haz tú el trabajo de interfaz visual en vez de delegarlo a un modelo más pequeño, o delega con instrucciones
  muy literales y exige capturas contra la referencia.

## 1. Estado del repositorio

- `main` = `origin/main` = `80b0ee5` (todo subido). Suite: 685 tests en verde, 3 omitidos, ~13 s
  (`isolate: false` en `vite.config.js`; riesgo: una prueba intermitente de `ardides.test.js` falló una vez,
  pasó sola; si falla algo solo en la suite completa, sospecha del estado compartido).
- Ramas ya fusionadas en `main` (se pueden borrar): casi todas las `feat/*`, `docs/*`, `chore/*`.
- **Sin fusionar y vacía:** `feat/seleccion-equipo-t4` (worktree `../kt-equipos-t4`), el agente la creó y se
  detuvo antes de escribir nada. Úsala para lo de la sección 2.
- Muchos worktrees viejos en `../kt-*` y `.claude/worktrees/agent-*`: limpia con `git worktree remove` y
  `git worktree prune` cuando verifiques que no tienen nada sin fusionar.
- El tool `Agent` con `isolation: worktree` falla en esta máquina (mayúsculas de la letra de unidad): crea
  los worktrees a mano: `git worktree add ../kt-<tarea> -b <tipo>/<tarea> main`.

## 2. PRIORIDAD 1: pantallas de selección de equipo (lo que el usuario más reclama)

Estado en `main` (commit `80b0ee5`): flujo nuevo en todos los dispositivos (`src/ui/modomapa.js`,
`facciones.js`, `formacion.js`, `src/game/formacion.js`, cableado en `inicio.js`, `?inicio=antiguo` vuelve al
viejo). Funciona, pero NO se parece a lo que el usuario pidió. Lo que debe cambiar:

1. **Miniaturas reales, no letras.** En la facción solo sale la inicial (GN, etc.) y en la formación los agentes
   son fichas con texto. El usuario quiere ver las **miniaturas (retratos sacados de los modelos 3D de Steam)**,
   como la pantalla de formación de FFTA: los personajes **de pie sobre la plataforma**. Averigua por qué no
   aparecen (`retratoDeFaccion`/`retratoDe` en `src/view3d/retratos.js`; ¿nunca se invoca en estas pantallas?
   ¿falla el render? ¿los modelos solo se cargan tras el botón "Cargar de Steam" de la partida?). Cargar
   automáticamente los modelos del equipo que se muestra (~12–25 MB; indicador de progreso discreto; caché
   IndexedDB `skirmishtable.retratos3`; respetar ahorro de datos/conexión lenta con botón "Ver miniatura").
   Verifica en navegador real con red (Playwright, WebGL por software: dale 120–180 s) y lee las capturas.
2. **Carrusel de facciones como 3 tarjetas:** la del centro es la seleccionada (más grande), se ven a ambos
   lados las vecinas (más pequeñas/atenuadas); deslizar o tocar una vecina la pasa al centro; retrato grande,
   nombre, descripción corta, y "Elegir" + datos (dificultad, estilo, agentes) dentro de la tarjeta central. Sin
   paneles vacíos (hoy el panel derecho queda casi vacío en escritorio).
3. **Botón "Retratos" del Inicio no se ve en el sitio publicado:** se ocultó fuera de vite dev porque la
   herramienta de encuadres (`src/ui/encuadres.js`) solo existe ahí. Hazlo visible siempre, como el editor de
   puertas: localStorage + "Exportar código" (para pegar en `src/data/retrato-encuadres.js`), panel compacto y
   plegable. El botón "Puertas" sí se ve y funciona.
4. Decisiones del agente anterior por confirmar con el usuario: el aviso "Vas a entrar a la zona de
   aniquilación" sale tras "Listo" de cada bando humano (¿mejor al final, antes de "¡A jugar!"?); no hay
   pantalla de bienvenida aparte (arranca en Modo + mapa); el flujo nuevo no ofrece fichas simples.
5. Diseño de referencia: `docs/SELECCION-EQUIPO.md` (flujo, datos de equipos guardados, pesos medidos, plan de
   tandas) y Stitch proyecto `12376261920113563893` (pantallas modo+mapa, formación, aviso; Stitch inventó
   armas/cifras de relleno; usa datos reales de `src/data/teams/`). Datos ya hechos: `src/game/equiposGuardados.js`
   (clave `skirmishtable.equipos`), 3 recomendados por comando (`recomendadosDe`), `src/data/faccion-insignia.js`.
   Aquelarre Disforme: siempre versión clásica (nada de SM2).
6. Pesos medidos: miniatura media 3,9 MB (malla 1,2 + textura 3,2); equipo completo mediana 39 MB; en partida
   se bajan solo los agentes elegidos (~12–25 MB); mapa Volkus ≈59 MB, Gallowdark ≈16,5 MB. Riesgo real en
   teléfono: texturas 4096² ocupan ~64 MB en GPU.

## 3. HUD del teléfono horizontal (hecho, con pendientes)

Entregado y subido (`src/ui/relevancia.js`, `menuunico.js`, `bandos.js`, `dadounico.js`, `acciones.js`,
`apaisado.js`, `styles.css`): mapa a pantalla completa, abanico de botones abajo a la derecha, menú ☰ arriba a la
derecha, marcador con puntos de misión, verde = aliado / rojo = enemigo, orden naranja = trabarse / azul =
ocultarse, solo botones relevantes (oculto → sin Apuntar/Disparar/Combatir/Cargar; Disparar solo tras Apuntar;
Mover/Correr en un solo botón; Habilidad solo con acciones activables), sin pistas de texto fijas, una sola caja
de dados, sin botón de confirmar cuando ataca la computadora. Referencia visual del usuario: pantalla de Stitch
"HUD Táctico Móvil – Estilo The Alchemist Code". **El usuario aún no ha probado esta versión en su teléfono.**
Pendiente:

- **Interruptor táctil "Subir"** para escalar a pisos superiores en el mapa 2D del teléfono (hoy solo con
  Mayús + arrastrar, `src/ui/input.js` `goalLayer`); en 3D funciona arrastrando sobre la superficie del piso.
- **Botón "Pelea en la puerta"** en el abanico (la lógica está en `src/game/puertas.js`; ya entra entre los
  blancos de Combatir en `panels.js`).
- Dudas abiertas: ¿mapa aún más grande? ¿verde fijo para el bando 0 en dos jugadores en un dispositivo (hoy
  cambia con el turno)? ¿"Fin" naranja en vez de dorado? Aro de combate (`ENGAGE_COL`) sigue rojo.
- Falta ver los dados con color de bando en captura; panel de Habilidad en 667×375 (captura anterior al ajuste).
- Botón "Objetos" no existe (no hay equipo usable en la interfaz); ardides de tiroteo quedan fuera de Habilidad.
- Hallazgos de la auditoría de UI aún sin resolver: estados de carga/error de modelos de Steam (progreso y
  "Reintentar"), reglas decididas dentro de la UI (`ardides.js` por nombre de arma, `inicio.js` calcula el
  ganador), estilos genéricos (píldoras, monoespaciada en etiquetas), nombres de terreno en inglés que salen de
  `engine/grid.js` ("Heavy rubble", "Stronghold"), nota de Steam como chip. El informe estaba en el scratchpad
  temporal (puede no existir): repite la auditoría con el skill `threejs-game-ui-designer` (ya instalado en
  `C:\Users\artur\.claude\skills\`; hay que reiniciar Claude Code para que aparezca).
- Rediseño vertical/tablet (tanda 7 de `docs/DISENO-UI.md`): el escritorio no cambia por ahora ("la UI de PC me
  gusta"). La tira de agentes pendientes se DESCARTÓ.

## 4. Puertas de Volkus

Hecho y subido: terreno accesible en el motor (+1″, bloquea visión, funciona al Correr), marca ámbar en 2D/3D,
`PUERTAS_PIEZA` con 1 puerta en cada una de las 2 Fortalezas y 2 Ruinas grandes (marcadas por el usuario con
`?editor=puertas`), editor compacto y plegable, solo Volkus 1 disponible (`SOLO_UN_MAPA` en `src/config.js`;
`?mapas=todos` los muestra). Pendiente: el usuario no ha confirmado que se pase por las puertas en una partida;
limitación: si la pieza está girada en ángulo no múltiplo de 90° el rectángulo marca de más; el usuario dijo que
en la selección de mapa solo deben estar los "revisados en retratos-map": **no existe nada con ese nombre en el
código**, pregúntale a qué se refería (hoy solo Volkus 1).

## 5. Marcadores (sistema `tray.marcadores`)

Fases 1.1–1.3 hechas (humo, nube, fichas de TTS migradas, objetivos colocables apagados por defecto, red y
guardado). Faltan: fase 3 sincronización en línea, fase 4 colocar/quitar marcadores con el dedo, fase 5 equipo
universal (depósito, comunicaciones, minas, alambre, barricadas, escaleras), fase 6 ganchos de reglas (Portador
del icono +1 LPA, Cazadores de reliquias, Flujo temporal, Apéndice mutante). Aún se podría ofrecer un modo
donde el mapa no traiga objetivos fijos (hoy los colocados se suman).

## 6. Equipos y reglas

- Equipos hechos: Garra Némesis, Aquelarre Disforme (clásico), Ángeles de la Muerte, Saurios de Lustria,
  Marines de Plaga, Orkomandos, Expoliagores Impíos (Fellgor). Granadas universales y Túnicas arcanas hechas.
- Datos que faltan del usuario: fotos de Garra Némesis (4 ardides de tiroteo + equipo de facción), ficha del
  Aquelarre (armas del Hechicero), costes reales de PM de ardides de los 3 equipos nuevos (hoy 1 PM por defecto),
  dudas del equipo universal (barricada pesada vs portátil).
- Reglas aún sin efecto: Kommandos (Gancho pa' trepar, Explosiva/¡Bum!, Kachivachez táktikoz, ardides
  ¡Sssshhhh!/¡Machakazloz!), Fellgor (¡Al ataque!, Torbellino de cuchillas, Ataque contundente, Capa de
  oscuridad, Bomba de viruelas, Asalto despiadado, Impulso sangriento; Combatiente sin modelo de Steam), Portador
  del icono, Capitán Líder heroico, Óptica del Francotirador.
- Huecos de juego en línea: ventanas de ardides, Nube/Nurgletes, Apoyo, la computadora no recibe ventanas ni
  equipo.

## 7. Pruebas (política y posibles mejoras)

Ver `CLAUDE.md` → "Política de pruebas" y `docs/OPTIMIZACION-PRUEBAS.md`. No añadir tests. Posible recorte:
limitar `ia-saurios` (4 s con 2 tests) a una muestra. Los e2e son lentos (core 12–25 min, móvil ~19 min):
correr solo `-g` con regex sin espacios ni `|`, nunca la suite completa salvo antes de un lanzamiento.
Los e2e usan `skirmishtable.inicio=omitir` y por tanto no recorren el flujo de inicio nuevo.

## 8. Otros

- `README`/`docs/ARCHITECTURE.md` explican el motor. PWA lista (manifest, `public/sw.js`, iconos propios;
  "Instalar app" y "Pantalla completa" en Opciones); sin conexión abre, pero la mesa 3D no carga (three.js y
  fuentes vienen del CDN).
- Vertical en 3D: la cámara por defecto recorta los lados de la mesa durante el despliegue (se podría encuadrar
  la zona activa).
- Comentario opcional: limpiar clave `skirmishtable.sidebar` de `playwright.config.js`.

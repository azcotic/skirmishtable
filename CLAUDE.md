# CLAUDE.md

## Qué es este proyecto

Fork de [jfreal/skirmishtable](https://github.com/jfreal/skirmishtable) convertido en una app para
**aprender a jugar Kill Team (2024)** y, más adelante, jugar contra la computadora y contra un amigo.

El plan completo está en `docs/PLAN.md`. Léelo antes de empezar una tarea.

**Prioridad desde el 26/12/2026: la versión 2.0** (`docs/PLAN-2.0.md`): rendimiento en el teléfono y juego cómodo. No se agregan
reglas ni comandos nuevos hasta cerrarla. Antes de tocar la interfaz, la mesa o las animaciones, lee `docs/GUIA-JUEGO.md`.

**Etapa actual:** interfaz cómoda en teléfono y tablet, simplificada y 100% en español.
No tocamos `src/engine/` salvo que la interfaz lo exija.

## Reglas de la interfaz

- **Todo texto visible en español.** Nada de cadenas sueltas en el código: van en `src/i18n/es.js`.
  Los nombres de comandos, agentes y armas van **siempre en español oficial**, tal como aparecen en
  las reglas de equipo de GW en español (`src/i18n/nombres.js`); las acciones y conceptos se traducen
  según el glosario de ese archivo.
- **Terminología oficial de GW en español.** El glosario (`G` en `src/i18n/es.js`) sigue las Reglas
  breves y las reglas de equipo oficiales en español (PDF gratuitos de warhammer-community.com):
  agente, comando, zona de aniquilación, orden de trabarse / ocultarse, apostado / usado, Combatir,
  lesionado, PM, PA, LPA. No inventar traducciones de términos del juego: buscarlos ahí. Solo se usan
  los términos; nunca se copia texto de reglas.
- **Mobile-first.** Diseñar primero para teléfono vertical (~390 px), después tablet (~768–1024 px),
  después escritorio. Botones de al menos 44×44 px. Respetar `env(safe-area-inset-*)` y usar `100dvh`.
- **El tablero ocupa la pantalla.** Lo demás va en barra superior, barra de acciones contextual,
  hoja inferior o menú ☰ (ver §3 del plan).
- **Solo Kill Team.** Los rulesets Infinity y Ashfall no se muestran.
- **Dos vistas:** 3D con modelos de Steam y 2D con fichas circulares con la imagen de cada miniatura
  (estilo VTT). Las imágenes se generan en el navegador desde el modelo 3D (ver §3b del plan).
- **Comandos:** hay dieciséis jugables (`src/data/teams/index.js`). Para añadir otro o revisar una regla, seguir la skill
  `.claude/skills/comando-nuevo/SKILL.md`: dice de dónde bajar los PDF oficiales de GW en español y qué archivos tocar.
  Todo comando nuevo declara y verifica sus reglas de despliegue Automático (`REGLAS_DESPLIEGUE` en `src/game/despliegue-auto.js`; paso 8 de la skill).
- **Colocar en el mapa se confirma:** todo lo que ponga o mueva algo en la mesa usa Colocar / Volver
  (`src/ui/colocar.js`) y no gasta PM ni PA hasta confirmar. Pedido expreso del usuario.
- **Mapas:** se ofrecen los dieciocho de Volkus (2024, 2025 y 2026) y los seis de Armageddon (2026) (`MAPAS_OFRECIDOS` en `src/config.js`); por defecto, orientación y mapa al azar.
  Comparten las mismas piezas; la foto cenital de cada uno la hace el navegador la primera vez. La mitad se despliega por el
  borde largo: usar `DROPZONES` y `geometria()`, nunca suponer los bordes cortos.

## Licencia y contenido de terceros (heredado del original, obligatorio)

El código es dominio público (Unlicense). **Nunca subir contenido de terceros** al repo, a su
historial ni al sitio publicado: modelos, texturas, escaneos, imágenes de cartas o fichas, mapas,
PDFs, **texto de reglas**, partidas guardadas de TTS, capturas que los muestren, fuentes o iconos con
licencia que exija aviso.

- Los recursos de terceros llegan al jugador de una sola forma: su navegador los descarga del origen
  (CDN de Steam, imgur) a partir de los catálogos de enlaces en `src/data/tts-*.js`. Desde el 30-nov-2026 el usuario
  autorizó también battlekit.killteam.ru (logos y retratos de equipo), con el mismo método: solo enlaces en
  `src/data/battlekit.js` y respaldo propio (emblemas de pixel art) si no cargan.
- Las fichas 2D generadas desde los modelos se guardan **solo en la caché del navegador**.
- Las reglas y perfiles de agentes se escriben como números y explicaciones con nuestras palabras.
- Copias locales solo en carpetas ignoradas por git (`cache/`, `public/models/`,
  `public/meshpack.json`). Revisar `git status` antes de cada commit.
- "Kill Team", "Warpcoven", "Nemesis Claw", "Angels of Death", "Volkus" y similares son marcas de Games Workshop;
  usarlas solo para decir con qué funciona la app. Proyecto de fans no oficial.

## Flujo de git

- Trabajamos en **nuestro fork**. `upstream` apunta al repo original, solo para traer mejoras.
- Un worktree nuevo puede nacer de una versión vieja: antes de trabajar, `git fetch origin && git merge origin/main`.
- Una rama y un worktree por tarea (`git worktree add ../kt-<tarea> -b <tipo>/<tarea>`).
- Por defecto, nada de commits directos a `main`: PR desde la rama a `main` del fork.
- **Excepción:** cuando el usuario pida explícitamente subir o fusionar a `main`, se puede hacer
  directamente (merge de la rama en `main` y `git push origin main`), sin PR. Antes: `git fetch origin`,
  merge de `origin/main` en la rama y `npm test` en verde. Nunca con `--force`.
- Commits pequeños y descriptivos. Antes del PR: `git fetch origin`, merge de `origin/main`,
  `npm test` en verde y, si tocaste la interfaz, `npm run test:e2e`.

## Comandos

```sh
npm ci                  # instalar dependencias bloqueadas (usar ci, no install)
npm run dev -- --host   # servidor de desarrollo, accesible desde el teléfono en la misma red
npm test                # tests del motor (Vitest), suite completa: solo antes del PR
npm run test:cambios    # solo los sectores que toca tu cambio (lee git diff + archivos sin commitear)
npm run test:sector -- red ia   # uno o varios sectores a mano
npm run test:sectores   # lista sectores, nº de archivos/tests y tiempo medido (-- --medir lo actualiza)
npm run build           # build de producción -> dist/
npm run test:e2e        # Playwright contra el build: los 32 tests (lento)
npm run test:e2e:core   # por grupos: core (17), mobile (5), net (9), picture (1)
npm run test:e2e:failed # solo los que fallaron en la última ejecución
npm run tts:teams       # regenerar el catálogo de equipos de Steam
```

### Pruebas unitarias por sectores

Los sectores viven en `scripts/sectores.mjs` (motor, juego, comandos, red, ia, ui-i18n, meta) junto con la tabla
que asigna cada archivo de `src/` a los sectores que afecta. **Regla:** durante el trabajo corre
`npm run test:cambios`: imprime qué sectores eligió y por qué; si el cambio es amplio o no reconoce un archivo,
corre todos. Usa `--base <rama>` para cambiar la base (por defecto `origin/main`) y `--dry` para solo ver la
elección. La suite completa (`npm test`) solo antes del PR o de subir a `main`. Si añades un archivo en
`tests/unit/`, ponlo en un sector (`tests/unit/sectores.test.js` falla si falta). Vitest usa pocos workers a
propósito (ver `vite.config.js`; `VITEST_MAX_WORKERS` lo cambia). Las pruebas corren con `isolate: false`
(los módulos se reutilizan entre archivos: la suite pasó de ~53 s a ~11-15 s, 61 archivos / 688 tests). Por eso un
archivo de test **no debe depender de estado global ajeno** ni dejar estado global sucio (restablécelo en `beforeEach`).

Los tests e2e son lentos en este equipo (disco duro, WebGL por software): corre solo el grupo
que toca tu cambio y deja la suite completa para antes del PR.

- El build solo se rehace si cambió algo de `src/`, `index.html`, etc. (`scripts/e2e.mjs`);
  `-- --build` lo fuerza. Los argumentos extra van a Playwright: `npm run test:e2e:core -- -g "undo"`.
- En local corren 2 navegadores a la vez (`E2E_WORKERS` lo cambia); con más, los tests se
  ahogan y fallan por timeout en `page.goto`, sin que el código tenga la culpa.
- Cada worktree usa su propio puerto (derivado de su carpeta; `E2E_PORT` lo fija), así que
  dos worktrees pueden correr e2e a la vez sin compartir servidor.
- Unitarios: Vitest guarda las transformaciones entre ejecuciones (`fsModuleCache`), así que
  la segunda vez es bastante más rápida. Para un archivo: `npx vitest run tests/unit/shots.test.js`.

### Política de pruebas: lecciones aprendidas (obligatoria)

Llegamos a más de 600 pruebas unitarias en 60 archivos y la suite se volvió el cuello de botella: tardaba
~45-53 s en el mejor caso (con `isolate: false` ahora ~11-15 s; no lo quites) y más de 5 min cuando varios agentes compartían CPU, lo que daba timeouts y horas
perdidas. El usuario lo pidió varias veces. Conclusiones:

- **No se añaden pruebas nuevas por defecto.** Cada tarea que "agrega sus tests" empuja la suite hacia
  arriba y nadie la poda. Solo se agrega una prueba si el usuario lo pide o si es la única forma de proteger
  una regla del juego recién corregida; en ese caso va **como un caso más en una tabla `test.each`** del
  archivo temático que ya existe. **Nunca crear archivos de test nuevos por tarea.**
- **Verificar la interfaz con capturas** (Playwright, leídas por quien las toma), no con tests e2e nuevos.
- **Durante el trabajo: solo `npm run test:cambios`.** La suite completa corre **una sola vez**, justo antes
  de subir a `main`. Nunca para "comprobar una fusión" que no se va a subir.
- **Un solo proceso pesado a la vez.** Varios agentes corriendo suites, e2e y servidores vite a la vez se
  ahogan entre sí y fallan por timeout sin culpa del código. Al delegar en paralelo, solo un agente corre
  pruebas pesadas.
- **Consolidar, no acumular:** menos archivos grandes y temáticos arrancan más rápido que muchos pequeños;
  los casos repetitivos van en tablas. Al tocar un archivo de test, aprovecha para podarlo si hay duplicados.
- **Al delegar a agentes**, indicarlo siempre: «NO añadas pruebas nuevas; solo `test:cambios` al final;
  verifica con capturas».

## Notas del repo

- `README.md` y `docs/ARCHITECTURE.md` explican el motor en detalle.
- El motor (`src/engine/`) no importa nada de la interfaz y corre en Node.
- Es un prototipo: priorizar que funcione sobre el pulido.

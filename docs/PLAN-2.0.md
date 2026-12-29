# Plan de la versión 2.0

Escrito el 26/12/2026. Mientras dure, **no se agregan reglas ni comandos nuevos**. La 2.0 se termina cuando la app sea rápida en
el teléfono y cómoda de jugar con una mano. El resto del trabajo (`PENDIENTE.md`) espera hasta entonces.

## Objetivos medibles (criterios de salida)

Se miden en un teléfono de gama media simulado (Playwright, 390×844, CPU ×4 más lenta, red 4G) y en el teléfono real del usuario.

| Qué | Meta 2.0 |
|---|---|
| Abrir la app hasta poder tocar «Jugar» | < 3 s (primera visita, 4G) · < 1,5 s (visitas siguientes) |
| Entrar a una partida con el mapa 2D listo | < 2 s, sin esperar a ningún modelo 3D |
| Mesa 3D lista con modelos ya guardados | < 3 s |
| Fotogramas al girar la cámara 3D | ≥ 30 fps estables (≥ 55 en escritorio) |
| Con la mesa quieta | 0 fotogramas por segundo (no se dibuja si nada cambia) |
| Tarea que bloquea la pantalla durante la partida | ninguna > 100 ms (la IA incluida) |
| Memoria de la pestaña | < 350 MB con la mesa 3D completa |
| Batería | 20 min de partida no calientan el teléfono |

## Lo que encontramos (diagnóstico del 26/12)

1. **La mesa 3D dibuja sin parar.** La animación de respiración (`src/view3d/idle.js`) fuerza un fotograma tras otro con
   sombras, antialias y el doble de píxeles (`setPixelRatio(min(2, dpr))`). Es el mayor gasto de batería y de calor.
2. **Los modelos se procesan enteros en cada visita.** Son 21 modelos de Steam: 37 MB de mallas (OBJ en texto y paquetes de
   Unity) y 8 texturas que suman 42 MB. La descarga queda en la Cache API, pero cada visita vuelve a decodificar el texto,
   descomprimir los paquetes y subir las texturas a resolución completa, con anisotropía máxima.
3. **Las fichas 2D dependen del 3D.** Para generar la imagen circular de cada miniatura hay que cargar antes su modelo 3D.
4. **three.js r128 se carga desde dos CDN** con `<script>` que bloquea el arranque.
5. **`renderAll()` se llama desde 119 sitios** y vuelve a dibujar toda la interfaz por cualquier cambio.
6. **La IA piensa en el hilo principal** y congela la pantalla de 1 a 3 s.

## Restricciones que no cambian

- **Contenido de terceros:** nada de Steam se sube al repo ni al sitio. Todo el procesado (reducir mallas, comprimir texturas,
  generar fichas) se hace **en el navegador del jugador** y se guarda en **su** almacenamiento (IndexedDB o Cache API).
- **No usar `import()` dinámico en el código de la app:** en producción falla en silencio (ver la memoria del proyecto). Para
  trabajo pesado, usar Web Workers incrustados (`?worker&inline`), como ya hace `unity-worker.js`.
- **three.js sigue saliendo de un CDN** (licencia MIT con aviso): no se empaqueta en nuestro build.
- **Pruebas:** no se añaden archivos de test. Se verifica con capturas y con el banco de rendimiento de la fase 0.
- **Español neutro con tuteo** en todo texto nuevo.

---

## Versiones (orden de entrega, decidido el 26/12/2026)

Una versión no empieza a publicarse hasta que la anterior está en `main`. Como mucho dos agentes a la vez: uno en la interfaz y otro en rendimiento.
Cada versión sube el número en `package.json` (`npm version X.Y.Z --no-git-tag-version`): es el que muestra la pantalla de inicio.

| Versión | Qué trae | Sale cuando |
|---|---|---|
| **1.9.1** | Los botones del teléfono de pie responden (`fix/toques-hud`) | El usuario da el visto bueno |
| **1.10** | HUD única: nada tapa a los agentes; vertical, horizontal y escritorio con las mismas piezas | Cada botón probado con toques en los tres tamaños y el usuario la aprueba en su teléfono |
| **1.11** | Rendimiento: la mesa 3D carga entera en el teléfono, arranque más corto, la IA no congela la pantalla | El banco de rendimiento lo confirma |
| **1.12** | Jugar cómodo: vista previa del disparo, alcance sombreado, turno de la computadora con velocidad, dados que se pueden saltar | Partida completa contra la computadora sin fallos |
| **2.0** | Cierre: partida completa en el teléfono real, metas medidas, etiqueta `v2.0` | El usuario la da por buena |

**Prioridades del usuario (27/12/2026), en este orden:**
1. Sensación de juego: los agentes recorren su ruta, fogonazo, números de daño, vibración.
2. Sonido: disparos, golpes, dados y ambiente.
3. Ritmo: velocidad del turno de la computadora y escena de combate más corta.
4. Mapa 2D con textura: foto cenital de la mesa 3D tomada en el navegador del jugador y guardada en su caché (nunca en el repo).
5. Sprites de habilidades de las demás facciones (`scripts/ardides-sprites.mjs`): hechos los Ángeles de la Muerte y las compartidas de los Astartes.

Para después de la 2.0: tutorial (2.5), los efectos que no quepan en la 1.12 (2.6), partir `panels.js` (2.7), reglas y comandos nuevos.

## Fase 0: medir (primero, antes de tocar nada)

- [x] Banco de rendimiento `scripts/rendimiento.mjs` (Playwright): perfil de teléfono (390×844, táctil, CPU ×4, 4G) y de
  escritorio. Mide arranque, entrada a partida en 2D y en 3D (con caché fría y caliente), fps al girar la cámara, fps con la
  mesa quieta, tareas largas (PerformanceObserver `longtask`), memoria (`performance.memory`) y tiempo de pensar de la IA.
  Escribe un JSON y una tabla en `cache/rendimiento/` (carpeta ignorada).
- [x] Línea base con el `main` actual, anotada al final de este documento. Cada fase se compara contra ella.

## Fase 1: rendimiento

### 1.1 Dibujar solo cuando hace falta
- [ ] Mesa 3D a demanda: sin cambios, sin cámara moviéndose y sin animaciones de dados o movimiento, no se dibuja.
- [ ] La respiración de las miniaturas pasa a ser opcional («Animación de las miniaturas»): apagada por defecto en el teléfono
  y con ahorro de batería. Encendida, se limita a 30 fps y solo para el agente seleccionado.
- [ ] Niveles de calidad **Baja / Media / Alta** con detección automática (memoria del aparato, núcleos, GPU, primer cuadro):
  - Baja: densidad de píxeles 1, sin sombras, sin antialias y texturas de 512 px.
  - Media: densidad 1,5, sombra horneada una sola vez (no por cuadro) y texturas de 1024 px.
  - Alta: como hoy.
  - La opción se puede cambiar en ⚙.
- [ ] Parar el bucle de dibujo cuando la pestaña está oculta o la vista es 2D.

### 1.2 Modelos: procesar una vez y guardar listos para usar
- [ ] Un Web Worker procesa cada modelo la primera vez que se descarga:
  - lee el OBJ o el paquete de Unity;
  - **reduce la malla** a un presupuesto de triángulos por miniatura según la calidad (≈15 000 en Baja, ≈40 000 en Media, completa en Alta);
  - **reduce la textura** a 512, 1024 o 2048 px con `createImageBitmap` y OffscreenCanvas, y la comprime (WebP);
  - guarda el resultado como binario compacto (posiciones `Float32Array`, índices, UV) en **IndexedDB**, con la versión del procesado en la clave.
- [ ] Las visitas siguientes leen el binario y crean la geometría directamente, sin decodificar texto ni descomprimir.
- [ ] Descarga en segundo plano y por prioridad: primero las miniaturas de los dos comandos de la partida, luego la escenografía.
  La partida empieza en 2D sin esperar.
- [ ] Indicador discreto de progreso, que no bloquea la partida («Preparando la mesa 3D… 40 %»).
- [ ] Botón en ⚙ para **liberar espacio** (borra los modelos procesados) y ver cuánto ocupan.

### 1.3 Fichas 2D independientes del 3D
- [ ] La ficha circular de cada miniatura se genera una sola vez (worker o lienzo fuera de pantalla), se guarda en IndexedDB
  como WebP pequeña (128 px) y no vuelve a necesitar el modelo 3D.
- [ ] Si todavía no existe, se usa el retrato de battlekit o la letra del agente, y se cambia en cuanto esté lista.
- [ ] **El teléfono abre por defecto en el mapa 2D.** El 3D es una opción que se carga en segundo plano.

### 1.4 Arranque y three.js
- [ ] Scripts de three.js con `defer` y `preconnect` al CDN. La pantalla de inicio no los necesita: se cargan mientras eliges comando.
- [ ] Evaluar pasar de r128 a una versión actual por CDN (módulos ES). Solo si no rompe la mesa: mejora el rendimiento y la memoria de las texturas.
- [ ] Service worker: la app completa funciona sin conexión tras la primera visita (ya hay `sw.js`: revisar qué guarda).

### 1.5 Interfaz y IA sin tirones
- [ ] `renderAll()` en un solo `requestAnimationFrame` por cuadro (agrupar las llamadas) y redibujar solo lo que cambió
  (ficha, barra de acciones, mapa, lista), midiendo antes y después.
- [ ] La IA piensa en un Web Worker (el motor ya corre sin DOM). Mientras piensa, la pantalla responde y se ve «La computadora está pensando…».
- [ ] Eliminar el trabajo repetido en el mapa 2D (rehacer el SVG completo): actualizar solo los agentes que cambian.

## Fase 2: un juego cómodo en el teléfono

Base ya hecha (15/12): fila de iniciativa, tarjeta del agente, anillo de acciones, decisiones en tarjeta junto al agente y avisos apilados.

### 2.1 Entrar a jugar en 2 toques
- [x] Inicio nuevo (`src/ui/portada.js`; «Aprender» queda como «Pronto»): **Jugar contra la computadora** (comandos recomendados ya elegidos), **Jugar con un amigo** y **Aprender**.
  Lo avanzado queda en **«Personalizar»**, que conserva entero el flujo actual: carrusel de facciones, elegir cualquiera de los
  comandos, formación, equipo y misiones. Pocos toques para empezar y todo lo de hoy a un toque de distancia.
- [x] Recordar la última configuración y ofrecer «Continuar partida».

### 2.2 Controles de un solo dedo
- [ ] **Mover:** tocas el agente, tocas el destino y se ve la ruta con su costo («4″ de 6″»). Un segundo toque confirma.
  Arrastrar sigue funcionando.
- [ ] **Disparar o combatir:** tocas un enemigo y sale la **vista previa** (probabilidad de impactar, daño esperado, cobertura
  u ofuscado, «puede matarlo») antes de confirmar.
- [ ] Mantener pulsado un agente abre su ficha completa (perfil, armas y reglas), sin perder el turno.
- [ ] Deshacer siempre a mano mientras no se haya tirado un dado.
- [ ] Vibración corta al confirmar y al recibir daño (`navigator.vibrate`, desactivable).

### 2.3 Ritmo de la partida
- [ ] Banner claro de turno: «Tu turno · activa un agente» / «Turno de la computadora».
- [ ] La jugada de la computadora se ve paso a paso, con velocidad ajustable (×1, ×2, saltar) y la cámara siguiendo al agente.
- [ ] Tiradas rápidas: animación de dados corta y que se puede saltar. El resultado queda resumido en la tarjeta (críticos,
  normales y daño).
- [ ] Fin de punto de inflexión y de partida con resumen (bajas, PV y quién ganó) y «Jugar otra vez».

### 2.4 Legibilidad en la mesa
- [ ] Sobre cada ficha: barra de heridas, icono de orden (trabarse u ocultarse) y si ya fue activado, legibles a 390 px.
- [ ] Al seleccionar un agente: alcance de movimiento sombreado y enemigos visibles marcados (blanco válido, en cobertura o
  fuera de alcance).
- [ ] Pulir lo que quedó del rediseño:
  - fila de iniciativa que no se desplace (comprimir retratos);
  - mesa 3D de pie con buen encuadre inicial;
  - tarjeta de decisión de pie siempre visible junto al agente;
  - «MOV.» recortado en la ficha de escritorio.

### 2.5 Aprender jugando (primer paso del modo aprendizaje)
Plan detallado, con las 15 lecciones: `docs/PLAN-TUTORIAL.md`.
- [ ] Tutorial guiado de una partida corta: 2 agentes contra 2, explicando mover, disparar, combatir, órdenes y PA, con
  flechas sobre la mesa.
- [ ] Botón «?» en cada acción con su explicación en una línea.

### 2.6 Sensación de juego (game feel)
Idea tomada de un video sobre skills para crear juegos con IA (26/12). En un táctico por turnos, el «peso» está en las acciones:
- [ ] **Mover:** el agente recorre la ruta con aceleración y frenada (2D y 3D), sin saltar al destino.
- [ ] **Disparar y combatir:** fogonazo, trazado del disparo, impacto en el blanco, sacudida corta de cámara en los críticos y
  números de daño que saltan sobre el agente.
- [ ] **Incapacitado:** la ficha se apaga y la miniatura cae o se desvanece.
- [ ] **Selección y confirmación:** aro que pulsa, sonido corto opcional y vibración.
- [ ] **Dados:** suspense breve en la tirada y críticos destacados; siempre se puede saltar.
- [ ] **Bucles con recompensa:** los PV vuelan al marcador, resumen animado al cerrar un punto de inflexión y pantalla de victoria.
- [ ] **Miniaturas normalizadas:** fichas 2D con el mismo encuadre y escala, y modelos 3D asentados en su peana y mirando al
  frente (la tarea de encuadres pendiente).
- Presupuesto: los efectos solo dibujan mientras duran (compatible con la mesa a demanda); en calidad Baja, versiones simples.

### 2.7 Código ordenado para poder avanzar
- [ ] Partir `src/ui/panels.js` (≈1.400 líneas) por responsabilidad: ficha del agente, disparo, combate, acciones únicas y fin
  de activación. Va de la mano con 1.5 (`renderAll` dirigido).

## Fase 3: estabilidad y cierre de la 2.0

- [ ] Arreglar las 2 pruebas e2e del teléfono que fallan desde antes y correr el grupo `mobile` completo.
- [ ] Partida completa de prueba en el teléfono real del usuario (2D y 3D) y en escritorio, con capturas.
- [ ] Banco de rendimiento: todas las metas de la tabla cumplidas, con los números anotados aquí.
- [ ] Subir a `main`, etiquetar `v2.0` y anotar los cambios en el README.

## Cómo se trabaja (agentes)

- Todo agente de la 2.0 lee primero `docs/GUIA-JUEGO.md` (la «skill» del proyecto: rendimiento móvil, sensación de juego,
  interfaz y orden del código). Los de interfaz usan además la skill `threejs-game-ui-designer` si está disponible.
- Cada tarea, en su propia rama. Se fusiona en `main` y el usuario decide cuándo subir.
- **Una sola tarea pesada a la vez:** el banco de rendimiento, e2e o servidores vite no corren en paralelo. Los demás agentes
  escriben código y solo corren `test:cambios` al final.
- Orden: la fase 0 primero. En la fase 1, 1.1 y 1.2/1.3 van en paralelo (archivos distintos) y 1.4/1.5 después. La fase 2
  empieza cuando la 1 haya cumplido las metas de carga y fps.
- Al cerrar cada tarea, comparar con la línea base y anotar los números.

## Línea base y resultados

### Línea base (26/12/2026, `main` en 6f17973)

Medida con `npm run rendimiento` (`scripts/rendimiento.mjs`), una sola pasada, en el equipo del usuario: Chromium sin ventana
con la GPU real (Intel UHD 630, Direct3D 11). «Fría» = perfil de navegador vacío; «caliente» = el mismo perfil reabierto, con
la caché, la Cache API y el service worker ya llenos. Los resultados completos (JSON) quedan en `cache/rendimiento/`.

**Teléfono** (390×844, táctil, densidad 3, CPU ×4 más lenta, 4G de 9 Mbps y 150 ms)

| Métrica | Caché fría | Caché caliente | Meta 2.0 |
|---|---|---|---|
| 1. Arranque hasta «Continuar» | 4,42 s | 4,63 s | < 3 s / < 1,5 s |
|    primer pintado (FCP) | 1,68 s | — | |
|    tareas largas en el arranque | 5 · máx 2752 ms | 5 · máx 3153 ms | ninguna > 100 ms |
| 2. «¡A jugar!» → mapa 2D con agentes | 0,91 s | 0,83 s | < 2 s |
|    tareas largas | 1 · máx 925 ms | 1 · máx 958 ms | ninguna > 100 ms |
| 3. Mesa 3D con modelos | no terminó (tope de 180 s; 28 de 62 MB) | no terminó (tope; 32 de 62 MB) | < 3 s (caliente) |
|    tareas largas al cargar la mesa | 177 · máx 1920 ms | 41 · máx 1087 ms | ninguna > 100 ms |
| 4. Dibujos/s con la mesa quieta | 50,6 | 48 | 0 |
|    Dibujos/s girando la cámara | 44 (p95 33 ms) | 51,9 (p95 33 ms) | ≥ 30 |
| 5. Activación de la computadora | 5,73 s | 11,18 s | |
|    tareas largas durante la IA | 5 · máx 2153 ms | 19 · máx 2145 ms | ninguna > 100 ms |
| 6. Memoria JS con la mesa 3D | 106 MB | 105 MB | < 350 MB |

**Escritorio** (1440×900, sin limitar CPU ni red)

| Métrica | Caché fría | Caché caliente | Meta 2.0 |
|---|---|---|---|
| 1. Arranque hasta «Continuar» | 1,27 s | 0,76 s | < 3 s / < 1,5 s |
|    tareas largas en el arranque | 2 · máx 380 ms | 2 · máx 418 ms | ninguna > 100 ms |
| 2. «¡A jugar!» → mapa 2D con agentes | 0,16 s | 0,16 s | < 2 s |
|    tareas largas | 1 · máx 160 ms | 1 · máx 166 ms | ninguna > 100 ms |
| 3. Mesa 3D con modelos | 13,31 s · 62 MB | 4,94 s · 62 MB | < 3 s (caliente) |
|    tareas largas al cargar la mesa | 37 · máx 2315 ms | 9 · máx 1468 ms | ninguna > 100 ms |
| 4. Dibujos/s con la mesa quieta | 60,1 | 60,1 | 0 |
|    Dibujos/s girando la cámara | 60,1 (p95 17 ms) | 60,1 (p95 17 ms) | ≥ 55 |
| 5. Activación de la computadora | 4,04 s | 2,97 s | |
|    tareas largas durante la IA | 7 · máx 751 ms | 5 · máx 181 ms | ninguna > 100 ms |
| 6. Memoria JS con la mesa 3D | 98 MB | 101 MB | < 350 MB |

Qué significa cada número:

1. **Arranque:** desde la navegación hasta que el botón «Continuar» de la primera pantalla está visible y habilitado.
2. **Mapa 2D:** desde tocar «¡A jugar!» (pulsando «Empezar sin esperar» si sale) hasta tener el mapa 2D con una ficha por agente vivo.
3. **Mesa 3D:** desde tocar «Mesa 3D» (y «Descargar de Steam» si sale) hasta que el terreno del mapa está cargado entero
   (bytes de `progress`) y no queda ninguna miniatura pendiente, estable 1 s. Tope: 180 s.
4. **Dibujos/s:** llamadas reales a `renderer.render` por segundo, 5 s con la mesa quieta y 5 s girando la cámara alrededor del
   centro (desde la página, una vuelta cada ~6 s). p95 = duración del cuadro en el percentil 95.
5. **IA:** primera activación de la computadora (se le da la iniciativa); incluye sus pausas de 900 ms entre pasos. Las ventanas de
   decisión del humano (p. ej. Vocogrito) se rechazan solas. Las tareas largas son las del `PerformanceObserver('longtask')`.
6. **Memoria:** `performance.memory.usedJSHeapSize` con la mesa 3D cargada (no incluye la memoria de la GPU).

Lo que salta a la vista:

- **En el perfil de teléfono la mesa 3D no termina de cargar nunca**, ni con caché caliente: el avance se queda quieto (en una
  prueba sin limitar red ni CPU, pero con el contexto de teléfono, se paró en 11,8 de 62 MB). En escritorio carga entera en 13 s.
  No es la red ni la CPU: algo propio del modo táctil/móvil (¿la cola de prioridades de `priorizar` en `models.js`, los retratos?) detiene las descargas. Hay que investigarlo primero en la fase 1.2.
- **El arranque en el teléfono tiene una tarea de 2,7–3,2 s** (evaluar el `index.html` de 1,5 MB con todo incrustado) y la IA
  bloquea la pantalla hasta **2,1 s** seguidos. Con la mesa quieta se dibujan ~50–60 cuadros por segundo (la respiración de las miniaturas).
- La visita caliente del teléfono no es más rápida que la fría: el documento llega por el service worker (que la emulación de 4G
  no limita) y lo que cuesta es la CPU. En una prueba de escritorio la IA falló una vez («Cannot read properties of null (reading 'id')») tras rechazar el Vocogrito.

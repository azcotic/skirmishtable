# Rediseño de la interfaz: pantalla completa con todo superpuesto

Estado: propuesta de diseño (no hay código nuevo). Prioridad: teléfono horizontal; después vertical y tablet.
Complementa el §3 de `PLAN.md`. Textos en español neutro con tuteo.

## 1. Qué no funcionó del HUD horizontal actual

El HUD horizontal probado reparte controles por varias esquinas (sobre todo abajo a la izquierda: pestañas, vistas, zoom, deshacer, dados) y tapa el tablero. El objetivo ahora es el contrario: **el tablero ocupa casi toda la pantalla y cada cosa tiene una zona fija, pequeña y que se retira sola**.

## 2. Referentes estudiados y patrones aprendidos

Aviso: solo se describen patrones con nuestras palabras. No se copian iconos, arte ni marca, y no se guardó ninguna captura. Algunas fuentes son delgadas; se indica qué quedó confirmado.

Nota sobre los títulos: no existe «Tactics Alchemist Codex». El juego que encaja es **The Alchemist Code** (RPG táctico móvil de Gumi, con servicio cerrado en 2023). Confirma con el usuario si se refería a otro.

### FFTA y FFTA2 (Final Fantasy Tactics Advance / A2: Grimoire of the Rift)
Fuentes: [guía de controles](https://almarsguides.com/retro/walkthroughs/gba/games/finalfantasytacticsadvance/misc/controls/), [resumen de la comunidad con el menú y el pronóstico](https://gamefaqs.gamespot.com/gba/560436-final-fantasy-tactics-advance/faqs/26262), [Wikipedia](https://en.wikipedia.org/wiki/Final_Fantasy_Tactics_Advance), [sistema de leyes](https://finalfantasy.fandom.com/wiki/Law_system_(Tactics_Advance)), [reseña de A2](https://rpgamer.com/review/final-fantasy-tactics-a2-grimoire-of-the-rift-review/).
- **Menú corto de turno**: al tocarle la unidad aparecen pocas órdenes (Mover, Acción, Esperar, Estado). Cada una se puede omitir; el orden no es obligatorio. Para nosotros: pocas órdenes visibles, el resto en un panel.
- **Mover resalta el alcance** en el suelo antes de confirmar; **Acción abre una lista de habilidades** y luego se elige objetivo.
- **Pronóstico al apuntar**: un recuadro con daño esperado y probabilidad de acierto; los datos del enemigo aparecen en un marco aparte del lado contrario. De aquí sale nuestra vista previa del duelo (atacante a un lado, defensor al otro, cifras al centro).
- **Cancelar siempre disponible** (botón B): retroceder un paso sin penalización. En táctil: botón «Cancelar» grande y gesto de tocar fuera.
- **Leyes en pantalla** (reglas visibles de la partida): en A2 se suavizaron porque castigaban de más. Lección: avisos de reglas informativos, no bloqueos molestos.
- Confirmado: menú y pronóstico. No encontré fuente sólida de la barra de turnos propia de FFTA.

### Tactics Ogre (Reborn / Let Us Cling Together)
Fuentes: [reseña RPGSite](https://rpgsite.net/review/13468-tactics-ogre-reborn-review), [Gematsu](https://gematsu.com/2022/10/tactics-ogre-reborn-details-unit-development-charms-battle-updates-balance-adjustments-shop-improvements-classes-and-characters), [Sportskeeda](https://sportskeeda.com/esports/tactics-ogre-reborn-ps5-preview-more-simple-visual-overhaul), [The Gamer](https://www.thegamer.com/tactics-ogre-reborn-changes-improvements/) (la página dio 404 al leerla; solo vale el resumen del buscador).
- Reborn **rehizo la interfaz de combate para que se vea claro qué opciones hay**, con ritmo más rápido y mejor guardado.
- **Retroceder turnos** (hasta 50) con una función de rebobinado: encaja con nuestro «Deshacer» y conviene ofrecerlo como botón visible en el menú único.
- Una fuente (Inverse) menciona una lista de próximos turnos a la izquierda y pronóstico de daño, esquiva y defensa antes de atacar, pero el artículo parece ser de otro juego: **dato no verificado**.

### The Alchemist Code
Fuentes: [guía de planificación de CT](https://gachazone.com/alchemist-code-ct-planning-guide/), [reseña Android Sloth](http://www.androidsloth.com/alchemist-code-preview/), [GMA News](https://www.gmanetwork.com/news/scitech/technology/633781/mobile-game-the-alchemist-code-delivers-on-strategy-rpg-brilliance/story/).
- **Orden de turnos arriba a la izquierda**, como lista de retratos pequeños. Es el referente directo de nuestra tira de pendientes. Nosotros la haremos de «quién falta por activar», sin orden fijo.
- Las habilidades con carga marcan en esa misma lista cuándo se disparan: la tira sirve también como indicador de estado (activado/pendiente).
- **Casillas de movimiento y ataque resaltadas con buen contraste** sobre el terreno 3D; la altura afecta al daño. Lección: el rango debe leerse sobre fondo oscuro y claro.
- Crítica en varias reseñas: menús confusos y UI lenta en móvil. Lección: pocos niveles de menú y animaciones breves.

### Resumen de patrones que adoptamos
1. Selección = anillo en el mapa + rango resaltado + menú corto de órdenes.
2. Lista compacta de retratos arriba a la izquierda como estado del turno.
3. Panel de habilidades a un lado, con tarjetas pequeñas; el mapa sigue visible.
4. Pronóstico con atacante y defensor enfrentados + daño esperado, y confirmar/cancelar.
5. Cancelar y deshacer siempre al alcance.

## 3. Estructura de pantalla propuesta (844×390, teléfono horizontal)

```
┌──────────────────────────────────────────────────────────────┐
│ [chips pendientes ▸ ● ● ● ● ●]   ronda/fase           [☰ menú]│ arriba
│                                                              │
│                                                      ┌─────┐ │
│              TABLERO (2D o 3D) A PANTALLA COMPLETA   │panel│ │ derecha
│                                                      │habil│ │ (solo al
│        [chip del agente: nombre · PM · heridas]      │.    │ │ explorar)
│                                                      └─────┘ │
│        [ Mover ][ Correr ][ Disparar ][ Combatir ][ Orden ][ Terminar ] │ abajo-centro
└──────────────────────────────────────────────────────────────┘
```

| Zona | Contenido | Reglas |
|---|---|---|
| Arriba-izquierda | **Tira de agentes pendientes** (chips de 36 px con área táctil de 44) y etiqueta «Pendientes N». | Sin orden fijo. Tocar un chip selecciona y centra la cámara. Los ya activados se atenúan al final con una marca. Se pliega a un solo chip en despliegue o al arrastrar el mapa. |
| Arriba-derecha | **Un solo botón ☰** que abre un panel colapsable con TODO lo que hoy está abajo a la izquierda. | Ver §3.1. Nada de controles sueltos en otras esquinas. |
| Derecha | **Panel de habilidades** semitransparente de ~300 px, solo mientras se explora qué activar. | Ver §3.2. |
| Abajo-centro | **Barra de comandos** flotante con las órdenes del agente seleccionado. | Solo hay barra si hay agente seleccionado. Botón principal («Terminar») en ámbar. |
| Centro | El tablero. | Los toques que no caen sobre un control pasan al mapa. Todo overlay usa `pointer-events: none` salvo sus botones. |
| Esquinas inferiores | Libres. | Abajo-izquierda queda vacía a propósito (mapa/pulgar). |

Safe-area: todos los márgenes con `env(safe-area-inset-*)`; la altura real con `100dvh`.

### 3.1 Menú único colapsable (arriba a la derecha)
Panel de unos 280 px, vidrio oscuro, botón de cerrar de 44 px. Secciones compactas con iconos pequeños:
- Pestañas: **Agente · Registro · Misión · Más** (el contenido reemplaza al panel; ya no son pestañas sueltas abajo).
- **Vista**: 3D | 2D | Cenital. **Zoom**: + − Encuadrar.
- **Deshacer · Rehacer · Descargar imagen**.
- **Dados**: botón que abre la bandeja de dados como hoja temporal (solo aparece al tirar o al pedirla).
- **Opciones**: sonido, tamaño de texto, idioma (Español).
Se cierra al tocar fuera o al elegir una acción de un solo uso. Recuerda la última pestaña (localStorage con try/catch).

### 3.2 Panel lateral de habilidades
Tarjetas de 52 px: icono, nombre, coste (PA), una línea de resumen. Pestañas: Acciones, Armas, Habilidades, Ardides. La tarjeta elegida se marca con borde ámbar y la pista «Elegir objetivo». El panel no tapa más del 35% del ancho; el mapa se desplaza para dejar visible al agente. Se cierra tocando fuera. Sin texto largo: el detalle sale al mantener pulsada la tarjeta.

### 3.3 Vista previa del duelo
Tarjeta de **atacante arriba a la izquierda** y de **defensor arriba a la derecha**, cada una con retrato, nombre, arma y números clave (ataques, impacto, daño, reglas como chips; salvación, heridas, cobertura). **Daño esperado, probabilidad de eliminar y línea de visión** en un recuadro inferior; botones «Cancelar» y «Confirmar ataque» abajo a la derecha. Línea punteada y distancia entre las fichas en el mapa.
Observación sobre el borrador de Stitch: las tarjetas ocupan casi 40% del alto; en la implementación deben reducirse (2 filas de datos, chips solo si caben) para que las dos fichas sigan visibles entre ellas.

### 3.4 Despliegue
La lista de despliegue pasa a ser la **misma tira de chips** de arriba a la izquierda («Por desplegar N»), plegable a un chip. Se arrastra un chip al mapa; las zonas permitidas se tiñen y un aviso breve dice «Suelta dentro de la zona». Abajo-centro solo «Deshacer» y «Listo, empezar partida» (se habilita al terminar). Nada de lista vertical.

## 4. Flujo paso a paso

1. **Inicio de turno**: la tira muestra los pendientes; el mapa no cambia.
2. **Seleccionar agente**: tocar su ficha o su chip. Anillo en el mapa, chip con nombre/PM/heridas, rango de movimiento resaltado y aparece la barra de comandos.
3. **Elegir comando**: Mover/Correr se resuelven en el mapa (arrastrar y soltar con ruta resaltada). Disparar/Combatir abren el panel de habilidades solo si hay más de un arma o habilidad; si hay una sola opción, se salta el panel.
4. **Elegir objetivo**: los objetivos válidos se resaltan; los no válidos se atenúan con la causa en una línea (sin línea de visión, fuera de alcance).
5. **Vista previa del duelo**: tarjetas de atacante y defensor, daño esperado y probabilidad de eliminar. Cambiar de arma desde la tarjeta del atacante.
6. **Confirmar o cancelar**: «Confirmar ataque» abre la bandeja de dados con la tirada; «Cancelar» o tocar fuera vuelve al paso 4 sin gastar nada.
7. **Resultado**: veredicto breve (toast de 2 s) y entrada en el registro. La ficha se actualiza (heridas, apostado/usado).
8. **Terminar activación**: «Terminar» marca al agente como activado y la tira lo atenúa. Deshacer siempre en el menú ☰.

Atajos: tocar en vacío deselecciona; botón Cancelar visible en cualquier paso intermedio.

## 5. Comportamiento en 2D y en 3D

- **Misma estructura de overlays** en ambas vistas; solo cambia el mapa.
- **2D**: fichas redondas con imagen; anillo de selección y rango dibujados en el canvas. Toques que arrastran mueven la ficha; dos dedos hacen zoom y desplazamiento.
- **3D**: anillo en el suelo y disco de rango en perspectiva; etiqueta flotante sobre el agente anclada a su posición en pantalla (con recorte para no salir del área segura). Una pista de cámara aparece solo las primeras veces («Arrastra para girar · Pellizca para zoom») y no se repite.
- Cambio de vista desde el menú ☰ sin perder selección ni panel abierto.
- Rendimiento: en 3D las tarjetas usan fondo translúcido sin `backdrop-filter` costoso cuando el equipo es modesto (detectar por fps).

## 6. Otros formatos

- **Teléfono vertical** (hecho, `src/diseno.css` bloque 3): una sola franja arriba con la fila de iniciativa (los retratos se encogen para que quepan los dos bandos, sin desplazarse) y el ☰ a la derecha (vistas, pestañas, zoom, deshacer, descarga, opciones y dados); el marcador cuelga del centro de la franja. Sin pestañas abajo: abajo a la izquierda la tarjeta del agente y abajo a la derecha el abanico. La hoja de una pestaña flota sobre la parte de abajo; la tarjeta de decisión es compacta y con alto máximo. La nota de la mesa 3D sale como aviso breve (`src/ui/notavista.js`).
- **Tablet** (≥768 px): mismo esquema horizontal con elementos algo mayores; el panel de habilidades puede quedarse fijado (pin) si hay espacio, y el menú ☰ se puede anclar abierto.
- **Escritorio**: igual que tablet, con atajos de teclado después.

## 7. Prototipos en Stitch

Proyecto: **Kill Team - UI horizontal rediseno**, ID `12376261920113563893`
(https://stitch.withgoogle.com/projects/12376261920113563893, requiere tu cuenta).

| # | Pantalla | ID de pantalla |
|---|---|---|
| 1 | Mapa 2D con agente seleccionado y barra de comandos | `bd39c840315e482abd74f04710ca0bbd` |
| 2 | Vista previa del duelo | `aa55c6cf3b5e4f69890b8057c1a837d8` |
| 3 | Panel de habilidades lateral | `29042d4e46eb492aa8ac8c05bfd075be` |
| 4 | Fase de despliegue | `890cc14a179144a8a67964af181b621c` |
| 5 | Misma estructura sobre vista 3D | `524fd5793e3d487d87ef331ce384d01a` |
| 6 | Menú único colapsable abierto | `cc7a02102c644a8fbb19856ff47c7e6f` |
| 7 | Tira de agentes pendientes | `cf2501b41c8640969413daa2fc13fb02` |

Notas: Stitch generó las pantallas con texto de ejemplo; las cifras y nombres son inventados. Las imágenes de fondo del 3D son ilustraciones generadas, no material del juego. No se guardó nada en el repo. No se generaron variantes; conviene pedirlas después de que elijas qué zonas te gustan.

## 8. Plan de implementación por tandas

Regla: sin tocar `src/engine/`. Cada tanda con `npm run test:cambios` y el grupo e2e correspondiente (`mobile`).

1. **Tanda 1, esqueleto de zonas y menú único**: crear contenedor de overlays (arriba-izq, arriba-der, derecha, abajo) con `pointer-events` selectivo; botón ☰ y panel con vista/zoom/deshacer/descargar/dados/opciones/pestañas. Archivos: `src/ui/apaisado.js`, `src/ui/hud.js`, `src/ui/controls.js`, `src/ui/panels.js`, `src/ui/sidepanel.js`, `src/ui/options.js`, `src/ui/dicebox.js` (solo ubicación), `src/i18n/es.js`, hoja de estilos. Retirar los controles de abajo a la izquierda.
2. **Tanda 2, tira de pendientes**: `src/ui/pendientes.js`, `src/ui/turno.js`, `src/ui/lista.js`; selección por chip y centrado de cámara en `src/ui/board.js`/`encuadres.js`.
3. **Tanda 3, barra de comandos y panel de habilidades**: `src/ui/acciones.js`, `src/ui/habilidades.js`, `src/ui/unicas.js`, `src/ui/ardides.js`, `src/ui/opmenu.js`. Panel lateral con tarjetas compactas; salto del panel si hay una sola opción.
4. **Tanda 4, vista previa del duelo**: `src/ui/duelo.js`, `src/ui/tirada.js`, `src/ui/threat.js`, `src/ui/ficha.js`; versión compacta de las tarjetas y confirmar/cancelar.
5. **Tanda 5, despliegue**: `src/ui/despliegue.js` y reutilizar la tira de la tanda 2.
6. **Tanda 6, 2D y 3D unificados**: anclaje de etiqueta y anillo en `src/ui/vista2d.js`, `src/ui/minis.js`, `src/ui/input.js`; pista de cámara.
7. **Tanda 7, vertical y tablet**: hoja inferior y reglas responsive; pruebas e2e `mobile`.

## 9. Dudas abiertas

- ¿El juego de referencia «Tactics Alchemist Codex» es The Alchemist Code, u otro?
- ¿La tira de pendientes debe mostrar también los agentes enemigos en partidas contra la computadora, o solo los tuyos?
- ¿Quieres que «Orden» (trabarse/ocultarse) sea botón propio o salga dentro del panel de habilidades?

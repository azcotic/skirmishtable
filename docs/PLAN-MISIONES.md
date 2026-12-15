# Plan: operaciones crítica y táctica (misiones) con puntuación automática

## Estado (7-dic-2026, tercera tanda): etapas 1 a 7 completas; de la 8, el secreto en línea

- **IA que juega la misión** (`src/ai/facil.js`, pesos en `docs/IA.md` «Misiones»): `contextoIA(bando)`
  (`src/ui/misionjuego.js`) le da los objetivos donde su bando puede hacer una acción de la crítica o de su táctica, los
  marcadores que le conviene recoger, el territorio rival (Enviado, Plantar estandarte, Flanco), Rastrear y los bonos por
  baja (Desbandada cerca de la zona rival, Dominación, Robar inteligencia, Barrer). Cada agente se acerca a la meta que más
  vale por cercanía y gana puntos por terminar donde puede actuar con PA libres; `ia.js` hace la acción después. La misión
  le llega por `ocultarSecretos(m, rival)`: **nunca** lee la táctica, la primaria ni la elección de Reiniciar del humano, y
  el registro solo explica lo de su táctica si ya la reveló.
- **Mesa 3D** (`marcasMision3D` en `src/view3d/table3d.js`): las mismas marcas que el mapa 2D (aro del color de quien
  controla, aro dorado si transmite, chapitas de asegurado, saqueado, orbe, datos, inerte, descargado, dispositivos,
  mártires, barrido / despejado), los marcadores sueltos (rombo con su glifo), la guía de territorio y lo que lleva cada
  agente sobre su nombre. El disco del objetivo se dibuja con los agentes, así el cargado sigue a quien lo lleva. Todo con
  geometrías y materiales compartidos (sprites de texto en caché).
- **Secreto en línea** (`src/net/sync.js`, `hideSecrets` en `protocol.js`): cada navegador manda su táctica, su primaria y
  su elección de Reiniciar como `'?'` (`OCULTO`) hasta que se revelan (la de Reiniciar, hasta que el rival elige la suya);
  al recibir, `fusionarSecretos` recupera las propias (y una copia en `sessionStorage` sobrevive a recargar).
  `tacticaDe` ignora `OCULTO`, así que el otro navegador no cuenta lo que no conoce: `bajasTac` (bajas contadas por
  táctica de cada bando), `finPI` / `finTac` (último PI puntuado) y `resolverReinicio` dejan que el navegador del dueño lo
  cuente al recibir la jugada (`ponerAlDia`, antes de pintar) y lo mande de vuelta una vez (`autoSends`, con tope).
  `updateProblem` toma el `'?'` del otro bando como «sin cambios» y pasar de `'?'` al valor real como revelarlo.
  `limpiarMision` acepta `'?'` y migra partidas de antes (las bajas ya contadas, contadas).

Supuestos y huecos de esta tanda:
- Casi todas las tácticas se revelan con su primer efecto; la única que puntúa al final del PI sin revelarse es Rastrear,
  que la puntúa el navegador de su dueño al recibir el fin del PI (con las posiciones de ese momento).
- No se probó con dos navegadores reales (la sala necesita la red); la lógica se comprobó en Node.
- Los PV de la bandeja (`tray.vp`) pueden tardar una jugada en sumar la primaria del rival al final de la batalla.
- La IA no usa Explorar movimientos a propósito ni Dejar marcador, y no planea varias activaciones por delante.

## Estado anterior (7-dic-2026, rama `feat/misiones`): etapas 1 a 7 hechas; la 8 en parte

Segunda tanda (etapas 2 a 7):
- **Operación de asesinato en vivo**: cada nota nueva da 1 PV al momento y se pierde si un agente enemigo vuelve a la mesa
  (`vigilarAsesinato`, antes de cada pintado); +1 PV a la nota más alta al final del 4.º PI. `notaFin` guarda la nota de
  cada bando al final de cada PI para el desglose.
- **Marcadores**: Recoger y Dejar marcador (1 PA) genéricos; `mision.cargas` (Inteligencia, Recuperación, Estandarte y los
  objetivos de Células de energía) con `lleva`; se sueltan al caer; el objetivo cargado sigue a quien lo lleva
  (`ajusteObjetivos` en board.js) y lo controla su bando (`controlForzado`).
- **Papel de los objetivos** (`papelesObjetivos`): el más cercano a la línea central es el central; los demás, del jugador
  de su lado. Territorio = la mitad de la mesa del lado de su zona de despliegue; flancos = las dos mitades a lo largo.
- **Tácticas** (12, por arquetipo; `arquetipos` en cada `src/data/teams/*.js`): elegidas en secreto en el paso «Misión»
  (o como gambito del 1.er PI en línea), con revelación por disparador y puntuación automática con topes.
- **Primaria**: gambito secreto del 1.er PI; se revela y suma al final.
- **Críticas medias** (El orbe, Datos, Reclamar propiedad, Células de energía, Descargar datos, Reiniciar) automáticas, con sus
  gambitos (Reclamar; Reiniciar en secreto).
- **Gambitos de misión** en la pantalla de ardides (el de la táctica se abre siempre en secreto, para no delatarla).
- **IA**: táctica por afinidad (`AFINIDAD_IA`), primaria, gambitos y acciones de misión cuando puede.
- **En línea**: `limpiarMision` limpia todo; `updateProblem` impide tocar la táctica, la primaria y los gambitos del rival.
- Código: lógica pura en `src/game/misiones.js`; la de la mesa en `src/ui/misionjuego.js`; la vista en `src/ui/misiones.js`.

Supuestos (a revisar con las reglas oficiales):
- «Objetivo válido» (Rastrear, Explorar) se aproxima con la visibilidad de la app (`sightAnalysis`), en los dos sentidos.
- Quién incapacitó: `incapacitadoPor` (disparo y combate) o, si falta, el agente seleccionado del otro bando.
- Los marcadores de misión miden unos 20 mm (radio 0,4″) para el control; el estandarte se planta en el centro del agente.
- Barrer y despejar: «controlar un objetivo barrido» da 1 PV por objetivo (con el tope de 2 por PI).
- Mártires y Dominación gastan sus fichas solas al final del PI, las que más PV dan primero, hasta el tope.
- Enviado: «no perdió heridas en el PI» = tiene al menos las heridas que tenía al elegirlo.
- Primaria de la IA: la crítica si hay 3 objetivos o más; si no, la de asesinato.

Lo que quedaba entonces (mesa 3D, secretos por la red, IA que busca objetivos según la misión) se hizo en la tercera
tanda (arriba). Sigue pendiente: cartas de iniciativa y mazo 2026.

---

## Estado anterior (7-dic-2026): etapas 1 a 3 en modo preliminar

Hecho:
- **Datos y lógica** (`src/data/misiones.js`, `src/game/misiones.js`, sin DOM): mazo 2025 de críticas con su carta de
  `tts-ops.js`, topes (6 PV por op. y el de cada op. por PI), Asegurar, Saquear y Transmisión automáticas, operación de
  asesinato (`pvAsesinato`) y limpieza para la red (`limpiarMision`). El estado vive en `opsState.mision`; sus PV
  automáticos (`mision.pv`, `mision.ases`) van aparte de la hoja a mano (`score`), que queda como «Editar» y se suma.
- **Acciones de misión** genéricas en `UNICAS` (`misionAsegurar`, `misionSaquear`, `misionTransmitir`, marca `mision`):
  cualquier agente las tiene mientras se juegue esa crítica (`unicasExtra`), con sus vetos (`vetoUnica`: PI 1, objetivo
  que controla su bando, ya asegurado / saqueado / transmitiendo, tope de Saquear) más los generales de `puedeUnica`
  (zona de control de un enemigo, PA, una vez por activación). Botón en oro en la barra de acciones solo si se puede.
- **Paso «Misión»** del inicio (entre despliegue y resumen): Operaciones preliminares (por defecto) u Operaciones
  aprobadas 2025, y el **modo sencillo** (+1 PV por objetivo controlado, no oficial) como opción aparte.
- **Mazo animado** (`src/ui/misiones.js`): al fijar la iniciativa del PI 1, quien la tiene tira 1D3 (preliminares) o
  roba una carta del mazo 2025 (aprobadas); una carta sale del mazo, se da la vuelta (imagen del mod si carga, si no una
  carta propia) y se lee cómo se puntúa. Respeta `prefers-reduced-motion`. En línea, el otro jugador la ve al llegarle.
- **Botón «◎ Misión»** en la barra superior: abre la hoja con las dos operaciones (con nuestras palabras y «Ver carta»),
  su estado, PV por op. con topes («Saquear 1/6 PV · este PI 1/2»), nota de asesinato y PV por PI.
- **Aviso al terminar cada PI**, marcas en los objetivos del mapa 2D (asegurado: bandera del bando; transmitiendo:
  anillo dorado; saqueado: sello gris) y desglose en la pantalla de fin.
- **IA**: al terminar sus pasos, si el agente puede hacer la acción de misión, la hace (`src/ui/ia.js`).
- **En línea**: `cleanMission` limpia `mision`; `updateProblem` deja que la crítica la decida una sola vez quien tenga
  la iniciativa (aunque sea el invitado) y solo el anfitrión cambia el modo.
- Términos oficiales: operación de asesinato (Op. As.), nota de asesinato, Op. Crít., acción de misión.

Pendiente de estas etapas:
- **Recoger / Dejar marcador** y marcadores cargados (etapa 2): no los necesitan las tres críticas preliminares. Van con
  Células de energía y las tácticas de la etapa 4 (`op.lleva`, dibujo sobre la ficha y soltar al caer).
- **Descargar datos y Reiniciar** (etapa 3): en el mazo 2025 salen, pero se apuntan a mano; también la táctica y la primaria.
- **Papel de los objetivos** (centro / de cada jugador): aún no hace falta; llega con las tácticas.
- Marcas en la **mesa 3D** (hoy solo en el mapa 2D).
- La IA no elige a qué objetivo ir según la crítica (solo hace la acción si ya está en uno).

---

Estado original: planificación (7-dic-2026). Basado en tres revisiones: el código actual, las reglas de
Operaciones aprobadas 2025 y la experiencia en teléfono. Reglas siempre con nuestras palabras; de las cartas solo
guardamos números, ids y enlaces (las imágenes siguen llegando del mod de Steam, `src/data/tts-ops.js`).

## 1. Dónde estamos

| Pieza | Hoy | Archivo |
|---|---|---|
| Elegir op. crítica, táctica y primaria | A mano en el panel «Misión» (índices del mazo); no está en el flujo de inicio | `src/ui/ops.js` |
| PV por op. y PI | Se escriben a mano (0–9 por casilla); el total pasa a `tray.vp` | `ops.js` (`score`, `scoreTotal`) |
| Objetivos | Control por suma de LPA (empate: nadie); 3 objetivos por mapa sin dueño ni «centro» | `src/engine/objetivos.js`, `world.js` |
| PV por objetivos | Automático pero **no es una regla real**: 1 PV por objetivo controlado al final del PI (`pvObj`) | `ops.js` (`puntuarObjetivos`) |
| Operación de bajas | Automática y correcta (grados, bono final) | `src/game/killop.js`, `ops.js` |
| Marcadores | Muchos tipos, con dueño y datos; se ponen gratis desde el panel | `src/game/marcadores.js` |
| Acciones de misión | **No existen** Recoger / Dejar marcador ni acciones con PA de misión. Precedentes: minas de los Lobos, Envenenar objetivo | `game/unicas.js`, `ui/lobos.js` |
| Ganchos de fase | Fin del PI (`controls.js` #endtp), fin de batalla (`inicio.js` alFinBatalla), fase de estrategia (`fijarIniciativa`) | |
| IA | Solo valora controlar objetivos | `src/ai/facil.js` |
| En línea | Sincroniza todo `opsState`; sin secreto para la primaria | `net/protocol.js` (`cleanMission`) |

## 2. Reglas que hay que modelar (Operaciones aprobadas 2025)

- Una **operación crítica** compartida; cada jugador elige en secreto una **operación táctica** de los arquetipos de su
  comando (Buscar y destruir, Seguridad, Infiltración, Reconocimiento), antes de desplegar.
- **Operación primaria**: gambito del PI 1, secreta (crítica, táctica o de bajas); al final suma la mitad (hacia arriba)
  de los PV de esa operación.
- **Tope de 6 PV por operación** (máx. 21 en total); algunas cartas tienen tope por PI (2 o 3).
- Casi todo puntúa al final de cada PI desde el 2.º; algunas al momento (Saquear, Descargar, Desbandada, la de bajas…)
  y otras al final de la batalla (marcadores cargados, primaria). 4 PI.
- 3 marcadores de objetivo: uno central y uno de cada jugador (en su territorio).
- Acciones de misión de las críticas: 1 PA, controlando el marcador, nunca en el PI 1 ni en la zona de control de un enemigo.
- Recoger marcador (1 PA) y Dejar marcador (1 PA); si cae quien lo lleva, lo suelta.
- Cartas de iniciativa para quien va perdiendo (±N, repetir): novedad de 2025.
- Ya se anunció el mazo **2026** (mantiene Asegurar, Saquear y Transmisión). Por eso todo va **guiado por datos**: un mazo
  es una lista de ids con su lógica, y se puede añadir otro sin tocar la interfaz.

Operaciones del mazo 2025 y su dificultad para la app:

| Dificultad | Críticas | Tácticas |
|---|---|---|
| Fácil | Asegurar, Saquear, Transmisión, Descargar datos, Reiniciar | Desbandada (Rout), Dominación |
| Media | El orbe, Datos, Reclamar propiedad | Mártires, Barrer y despejar, Enviado, Plantar dispositivos, Explorar movimientos |
| Difícil | Células de energía (marcadores cargados) | Robar inteligencia, Recuperación, Plantar estandarte (marcadores cargados), Flanco (territorios y flancos), Rastrear (visibilidad en los dos sentidos) |

(Nombres en español: los de las críticas son oficiales; los de las tácticas hay que confirmarlos en el PDF español antes de
publicarlos.)

## 3. Diseño técnico

- **`src/data/misiones.js`** (nuevo): mazos `{ id, tipo: 'critica'|'tactica', arquetipo, tts: índice de la carta en
  tts-ops.js, topePI }`, los arquetipos de cada comando y la afinidad para la IA. Sin texto de reglas.
- **`src/game/misiones.js`** (nuevo, sin DOM, corre en Node): estado por partida
  `{ mazo, critica, tactica:[id,id], primaria:[col,col], revelada:[bool,bool], pv:[[[c,t,b]×4]×2], marcas:{…} }`,
  una tabla `LOGICA[id] = { preparar, alFinPI, alEvento, acciones, alFinBatalla }`, los topes (6 por op., tope por PI)
  y la primaria. Los eventos (`baja`, `accion`, `finActivacion`) llegan desde la interfaz como en los ardides.
- **Acciones de misión genéricas** en el registro de acciones únicas (`UNICAS`, marca `mision: true`): Recoger
  marcador, Dejar marcador y las de cada op. (Asegurar, Saquear, Iniciar transmisión, Descargar, Compilar…), con sus
  vetos (PI 1, zona de control, ya hecha) en `puedeUnica`. Marcadores cargados: `op.lleva = idMarcador`, se dibuja
  sobre la ficha y se suelta al caer.
- **Objetivos con papel**: cada objetivo del mapa gana `papel: 'centro' | 'jugador0' | 'jugador1'` (deducido de la
  zona de despliegue más cercana) y las zonas de despliegue sirven de «territorio» para Flanco, Enviado y Desbandada.
- **`ops.js`** pasa a ser la vista: la hoja manual queda como «Editar» (corregir a mano), y `pvObj` desaparece
  (lo sustituye la crítica de verdad). Hay que migrar partidas guardadas y enlaces (los índices de cartas se mantienen).
- **En línea**: la táctica y la primaria del rival viajan ocultas hasta que se revelan (`cleanMission`, `updateProblem`).

## 4. Experiencia en el teléfono

- **Paso nuevo «Misión»** en el inicio, entre la formación y el despliegue: la crítica (la ven los dos; el anfitrión
  puede robar otra), tu táctica (pestañas con los 2 arquetipos de tu comando, una tarjeta por op. con su «cómo se
  puntúa») y, en el PI 1, la primaria (selector de tres: Crítica, Táctica, Bajas). Contra un amigo en el mismo aparato:
  «Pásale el teléfono a…» y se oculta lo elegido.
- **Durante la partida**: un chip ◎ junto a los PV en la barra superior (PV que puedes sumar este PI). Al tocarlo se abre
  la hoja «Misión»: estado de cada op. en una línea («Controlas 1 de 3 objetivos», «Falta: un agente en el borde rival»),
  tabla de PV por PI con los provisionales entre paréntesis, la primaria propia con ★ y la del rival como «?».
- **Acciones de misión** en la barra de acciones (color oro, con su coste en PA); solo aparecen cuando se pueden hacer.
- **Resumen al terminar cada PI** (aviso de 6 s): «Tú +2 (Crít. 1 · Tác. 1) · Rival +1 · Total 7–4 · Ver hoja».
- **Pantalla de fin**: el desglose suma crítica, táctica, bajas y primaria, y revela la táctica y la primaria de cada bando.
- Textos para aprender (en `T.mision.ops[id]`): una línea de resumen, hasta 3 pasos y un consejo, con nuestras palabras.
- Tablet: dos columnas desde 768 px; escritorio: la hoja vive en el panel lateral.

## 5. Etapas

Cada etapa se puede subir sola y deja la app funcionando.

1. **Base**: `data/misiones.js`, `game/misiones.js` con topes, primaria y operación de bajas dentro del mismo registro;
   papel de los objetivos; quitar `pvObj`; hoja «Misión» nueva con la puntuación de la de bajas ya automática.
2. **Acciones de marcador**: Recoger y Dejar marcador, marcadores cargados (dibujo y soltar al caer), acción de misión
   genérica en la barra.
3. **Críticas fáciles**: Asegurar, Saquear, Transmisión, Descargar datos, Reiniciar (con elección secreta en el gambito).
   Paso «Misión» del inicio con la crítica y la primaria.
4. **Tácticas de Buscar y destruir y de Seguridad**: Desbandada, Dominación, Barrer y despejar, Mártires, Enviado,
   Plantar estandarte. Elección de táctica en el paso «Misión» y revelación según su disparador.
5. **Críticas medias**: El orbe, Datos, Reclamar propiedad, Células de energía.
6. **Tácticas de Infiltración y Reconocimiento**: Plantar dispositivos, Robar inteligencia, Rastrear, Flanco,
   Recuperación, Explorar (territorios, flancos y visibilidad en los dos sentidos).
7. **IA**: elegir crítica, táctica y primaria; valorar las acciones de misión y los marcadores en `facil.js`.
8. **En línea y extras**: secreto de táctica y primaria en la red; cartas de iniciativa (±N y repetir); mazo 2026
   cuando se publique su texto.

Pruebas: sin archivos nuevos por tarea; la lógica pura de `game/misiones.js` se protege con una tabla `test.each` en un
solo archivo temático (sector `juego`), solo para las reglas de puntuación. La interfaz se verifica con capturas.

## 6. Decisiones del usuario (7-dic-2026)

1. Mazo: **2025**. El 2026 se añade cuando se publique su texto completo.
2. La regla de «1 PV por objetivo controlado» queda como **modo sencillo opcional** para aprender; por defecto se juega
   con la operación crítica real.
3. Arquetipos de los comandos caseros: Caballeros Grises, Buscar y destruir + Seguridad; Saurios, Seguridad +
   Reconocimiento (se pueden cambiar). Los oficiales, los de sus reglas de equipo.
4. Se hacen las **etapas 1 a 3 seguidas** y se avisa al terminar; luego las demás.

## 7. Operaciones preliminares del libro básico (añadido el 7-dic-2026)

El libro básico en español trae un pack de misiones más sencillo, ideal para aprender. Se toman de ahí los **términos
oficiales** (solo términos, nunca texto):

- **Operación de asesinato** (Op. As.) y **nota de asesinato** (del 1 al 5). La app hoy dice «operación de bajas» y
  «grado»: se renombra en `src/i18n/es.js`. La tabla de umbrales es la misma de `src/game/killop.js`.
- **Operación crítica** (Op. Crít.), **acción de misión**, marcador de objetivo **asegurado**, **saqueado**, que está
  **transmitiendo**.

Reglas del pack (con nuestras palabras): solo dos operaciones, la de asesinato y una crítica. Quien tiene la iniciativa
tira 1D3 para elegir la crítica: 1 Asegurar, 2 Saquear, 3 Transmisión (las mismas tres del mazo 2025). No hay
operación táctica ni primaria. La batalla dura 4 PI.

Cambios al plan:
- El paso «Misión» del inicio ofrece dos modos: **Operaciones preliminares** (por defecto, para aprender: la crítica
  sale con 1D3 y no se elige nada más) y **Operaciones aprobadas 2025** (crítica, táctica y primaria).
- La etapa 3 deja jugable primero el modo preliminar completo (asesinato + Asegurar / Saquear / Transmisión).
- El «modo sencillo» de 1 PV por objetivo controlado sigue como opción aparte.

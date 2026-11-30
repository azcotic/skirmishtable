# Selección de equipo en el teléfono: diseño

Estado: investigación y diseño. No se tocó `src/`. Solo teléfono (vertical 390×844 y horizontal 844×390); el escritorio no cambia.

## 1. Cuánto pesa traer los modelos

Medido el 30/11/2026 con peticiones `GET` con `Range: bytes=0-0` y lectura de `Content-Range` (el CDN de Steam responde `404` a `HEAD`, pero sí atiende `Range`). No se guardó nada en el repo. Para saber cómo se comprimen se bajó un OBJ al directorio temporal y se borró; para las dimensiones de las texturas se leyeron solo los primeros 64 KB de cada imagen.

Se midieron **todos** los equipos del catálogo (17), no una muestra: 252 miniaturas. Las cifras son MB (1 MB = 1 048 576 bytes) tal como los sirve el CDN, es decir, **sin descomprimir** lo que ya viene comprimido.

### Por miniatura (promedio / mínimo / máximo)

| Equipo | Mini. | Malla OBJ | Textura | Bundle Unity | Miniatura completa* |
|---|---|---|---|---|---|
| Ángeles de la Muerte | 19 | 1,05 / 0,70 / 1,85 | 1,17 / 0,27 / 2,47 | 2,59 / 0,99 / 3,12 | 2,37 / 0,98 / 4,32 |
| Garra Némesis | 9 | 1,17 / 1,12 / 1,20 | 2,25 / 2,13 / 2,40 | n/a | 3,42 / 3,29 / 3,59 |
| Aquelarre Disforme (versión clásica, la única que usamos) | 13 | 1,31 / 0,02 / 1,86 | 2,16 / 0,00 / 2,75 | n/a | 3,46 / 0,02 / 4,61 |
| Saurios (Seraphon) | 21 | 1,48 / 1,15 / 1,70 | 15,22 / 1,19 / 67,76 | 2,30 / 2,06 / 2,54 | 15,33 / 2,06 / 68,97 |
| Marines de Plaga | 7 | 1,95 / 1,90 / 1,97 | 2,55 / 2,50 / 2,62 | n/a | 4,50 / 4,47 / 4,56 |
| Orkomandos | 11 | 1,38 / 1,23 / 1,47 | 0,38 / 0,20 / 0,96 | n/a | 1,76 / 1,56 / 2,43 |
| Expoliagores (Fellgor) | 11 | n/a | n/a | 3,35 / 3,00 / 3,56 | 3,35 / 3,00 / 3,56 |
| Otros 9 equipos del catálogo | 143 | 0,4 a 1,7 | 0,4 a 15 | 1,7 a 5,4 | 1,5 a 6 (promedio) |
| **Los 252 modelos** | 252 | **1,18 / 0,01 / 2,13** (173 con malla suelta) | **3,22 / 0 / 67,76** (162 con textura) | **3,28 / 0,90 / 7,80** (76 en bundle) | **3,91** promedio |

\* Malla + textura + bundle de las piezas de la miniatura, sin la peana (la peana suele ser común a todo el equipo). Un modelo con 0,02 MB es un marcador casi vacío del mod; no es representativo.

### Por equipo completo (archivos únicos, peanas incluidas)

Mediana de los 17 equipos: **39 MB**. Promedio sin Saurios: **44 MB**. Rango habitual: 18 MB (Orkomandos) a 81 MB (Culto del Caos). Garra Némesis 31, Aquelarre Disforme 48 (solo se usa la versión clásica; la de Space Marine 2 queda descartada), Ángeles de la Muerte 48, Marines de Plaga 32, Expoliagores 37, Orkomandos 18. **Saurios: 325 MB**, por una sola textura PNG de 67,8 MB. Pero en partida solo se piden los 6 agentes elegidos, no el equipo completo: un comando de 6 pesa más o menos 12 a 25 MB (Saurios, bastante más si toca esa textura).

### Mapa y escenografía (lo que carga la mesa 3D)

Calculado con `bytes`/`texBytes` de `src/data/tts-sources.js` (ya vienen medidos) y las capas de `volkus-layouts.js` y `gallowdark-layouts.js`:

| Mapa | Piezas | Mallas | Texturas | Total |
|---|---|---|---|---|
| Volkus (los 12 mapas, mismas piezas) | 23 | 21,0 MB | 38,1 MB | **59,1 MB** |
| Gallowdark (los 2 mapas) | 48 a 51 | 14,5 MB | 2,0 MB | **16,5 MB** |
| Todo lo del catálogo del mapa | 21 modelos | 35,5 MB | 39,8 MB | 75,3 MB |

Una vez bajado un mapa de Volkus quedan en la caché las piezas de los otros 11; los de Gallowdark son aparte. Lo más pesado del mapa: 6 texturas JPEG de 7,5 a 8 MB cada una (las ruinas y la fortaleza), y los bundles de Gallowdark (muro 5,6 MB, escotilla 4,9 MB, pilar 4,1 MB).

### Conclusiones

- **El mapa de Volkus (59 MB) es lo más pesado que se baja de una sola vez**, más que un comando completo de 6 agentes (12 a 25 MB). Un equipo entero del catálogo, en cambio, rivaliza con el mapa (mediana 39 MB), pero nunca se necesita entero.
- **Dentro de cada miniatura, la textura pesa más que la malla** (3,2 MB contra 1,2 MB en promedio) y casi todas son JPEG de **4096×4096** o 2048×2048.
- **Costo oculto:** un JPEG de 4096×4096 pesa 2 a 2,7 MB en la red, pero decodificado en la tarjeta gráfica ocupa unos 64 MB (unos 85 con mipmaps); uno de 2048×2048 ocupa 16 MB. Eso, y no la red, es lo que tumba un teléfono modesto al cargar muchas miniaturas a la vez.
- Los OBJ llegan en texto plano (sin `Content-Encoding`): 1,2 MB en la red, pero comprimen a ~28 % con gzip (345 KB). Una caché propia comprimida los reduciría, pero es un cambio aparte. Los JPEG no comprimen más; los bundles ya vienen comprimidos.

### Certeza

Alta para los tamaños en red (se leyó el tamaño real de cada archivo único, sin muestreo). Media para los equipos con pocos modelos. Tamaños decodificados: solo se leyeron las dimensiones de 8 texturas representativas (todas 4096² o 2048², un PNG de 4096² en Saurios, y la mesa de 3744×2758); el resto se supone igual. Si Steam cambia o retira un archivo, la cifra cambia (el 404 de `HEAD` no significa que falte el archivo).

## 2. Flujo nuevo del menú de inicio

Hoy el inicio es largo (modo, mapa, comando, plantilla, elecciones de facción, tácticas, equipo, granadas, despliegue, resumen). Decisión final del usuario: **4 pantallas**, y todo lo del equipo se hace en la formación.

1. **Inicio**: la pantalla de bienvenida de la app (título, "Jugar", continuar partida guardada si la hay, opciones).
2. **Modo de juego + mapa, en la misma pantalla**: a la izquierda (horizontal) o arriba (vertical) el modo (solitario, con un amigo, aprender con la etiqueta "Pronto"); a la derecha o abajo el mapa, que ya viene escogido (el último usado; la primera vez, Volkus 1) y se cambia tocando otra tarjeta. Cada tarjeta muestra una vista cenital esquemática y el peso de descarga (≈59 MB Volkus, ≈17 MB Gallowdark; ver §1). "Continuar" acepta lo que esté marcado, así que quien no quiera decidir pasa con un toque.
3. **Facción**: carrusel con retrato, descripción y datos (ver §3).
4. **Formación de equipo** (ver §4): aquí se hace **todo** lo del equipo, con cuatro pestañas: *Equipos* (los 3 recomendados, los guardados, "Armar uno propio"), *Agentes* (quién va y con qué arma), *Habilidades* (las elecciones propias de la facción) y *Equipo* (universal y de facción). Al terminar con "Listo" viene el **aviso de entrada** ("Vas a entrar a la zona de aniquilación") con la pregunta "¿Quieres guardar este equipo?" y el nombre; después, el juego principal (despliegue, iniciativa... como hoy).

En línea y contra la computadora: el rival se elige igual (facción y formación), con la computadora usando un equipo recomendado al azar. Las pantallas actuales de `inicio.js` (`faccion0`, `tacticas0`, `saurios0`, `equipo0`, `granadas0`, `elegir0`) dejan de ser pasos del flujo: su lógica y sus textos pasan a las pestañas de la formación (§4), y el código viejo queda detrás del interruptor temporal hasta cerrar las tandas.

## 3. Retratos antes de elegir

Meta: ver una imagen de cada facción en el carrusel sin descargar equipos enteros.

Estrategia:

1. **Un solo modelo por facción**, el más ligero y reconocible (idealmente el líder). Se fija en un archivo de datos con solo el **nombre del modelo** (sin enlaces ni imágenes): `src/data/faccion-insignia.js`, `{ [idComando]: "Nombre del modelo" }`. Los enlaces ya están en `tts-teams.js`. Con los pesos medidos, uno por facción cuesta de 1 a 4,5 MB (Orkomandos 1,6, Ángeles 1,0 con el más ligero o ~2,4 con un agente típico, Garra Némesis 3,3, Plaga 4,5, Saurios 2,1 con el Skink, Fellgor 3,0): **unos 15 a 25 MB para los 7 comandos**, y esos bytes **no se desperdician**, porque son los mismos archivos que usará la partida y quedan en la caché del navegador.
2. **Misma tubería de fichas 2D**: cargar el modelo con el cargador de `src/view3d/units.js`, renderizarlo fuera de pantalla con `renderizar()` de `src/view3d/retratos.js` (lienzo con fondo transparente), y guardar la imagen en IndexedDB (`skirmishtable.retratos3`, ya existe). Para el carrusel conviene un encuadre de cuerpo entero distinto al del busto de la ficha: nueva función `renderizarCuerpo()` o un parámetro `enc` propio (la API actual ya acepta `enc`). La clave de caché incluye el encuadre, así que no choca con las fichas.
3. **Carga perezosa y secuencial**: solo se baja el retrato de la facción visible y el de las dos vecinas (±1). Un solo modelo a la vez y se libera la textura (`dispose()`) justo después de renderizar, para no sostener 64 MB de textura 4096² en memoria. En la fila de miniaturas inferior se muestra la inicial/ícono del rol (el respaldo ya existente) hasta que llegue el retrato.
4. **Respeto al ahorro de datos**: si `navigator.connection.saveData` es verdadero, o `effectiveType` es `2g/3g`, no se precarga nada; el retrato se pide con un botón "Ver miniatura (≈3 MB)" y el carrusel funciona con el respaldo. En Wi-Fi se precarga la vecina tras 1 s en reposo (`requestIdleCallback`). La suma de lo ya en caché se calcula con `faltaDelMapa`-like (patrón ya existente en `models.js`) para mostrar el peso real que falta.
5. **Sin WebGL o sin red**: respaldo con iniciales y color de facción, como las fichas hoy. Si falla la descarga se anota el error una sola vez (`noteFailure`) y no se reintenta solo.
6. **Segunda visita**: los retratos salen de IndexedDB sin tocar la red (se pinta primero la imagen, luego, si hace falta, se baja el modelo para la partida).

Licencia: el repo solo guarda nombres de modelo, no imágenes ni enlaces nuevos; el navegador del jugador baja los archivos del CDN y la imagen resultante vive en su caché local. Nada de terceros sube al repo ni al sitio publicado. Las descripciones de facción se escriben con nuestras palabras en `src/i18n/es.js`.

Datos por facción para la tarjeta (escritos por nosotros, en `es.js`): nombre oficial en español, 2 a 3 líneas de descripción, dificultad (baja/media/alta), estilo ("disparo y psíquicos", "cuerpo a cuerpo"…), nº de agentes del comando.

## 4. Pantalla de formación de equipo

Inspiración de mecánica (no de arte): los agentes del comando se ven de pie sobre una plataforma; un menú a la derecha cambia entre equipos predefinidos y la escena se actualiza.

- **Escena**: plataforma circular/isométrica con los agentes en formación. Primera versión: **fichas 2D circulares con retrato** (las ya existentes) sobre una plataforma dibujada con CSS/canvas; versión posterior: mini mesa 3D con los modelos reales ya cargados. Esto evita sostener 6 modelos en 3D en el teléfono durante la selección.
- **Menú de equipos** (a la derecha en horizontal, tira horizontal bajo la escena en vertical): 3 tarjetas "Recomendado 1/2/3" con nombre y una línea, "Mis equipos guardados (n)" y "Armar uno propio". Tocar una tarjeta aplica el equipo completo (agentes, armas, elecciones de facción, equipo y tácticas ya escogidos) y la escena se actualiza.
- **Cambio puntual**: tocar un agente en la escena abre su mini ficha con "Cambiar arma" (si tiene más de una opción); el equipo pasa a "Personalizado" (la tarjeta activa se desmarca y el aviso final ofrece guardarlo).
- **Pestañas de la formación** (en horizontal, a la derecha; en vertical, bajo la escena):
  1. **Equipos**: las 3 tarjetas recomendadas, "Mis equipos guardados (n)" y "Armar uno propio" (que vacía la selección para escoger agente por agente).
  2. **Agentes**: lista con el contador "Selecciones n/máx" y los botones ＋ y ✕ de hoy (`elegir0`), con las reglas de `validarComando`; los agentes elegidos aparecen al instante en la plataforma. El arma de cada uno se cambia desde su mini ficha.
  3. **Habilidades**: **genérica para cualquier facción**; se pinta a partir de los datos del comando, no de código por facción:
     - `eleccionesDe(comando)` (`c.elecciones`): una tarjeta por agente y elección que le toca (veterano de los sargentos de Ángeles de la Muerte, dones de los hechiceros del Aquelarre, armas de campeón...), con sus opciones; si la elección es "única" (dones) las ya tomadas por otro agente salen deshabilitadas; los agentes del mismo tipo eligen juntos, como hoy en `porElegir`/`mismos`.
     - `c.tacticas`, si el comando las tiene (Ángeles de la Muerte): primaria y secundaria, distintas.
     - El plan de los Saurios (Asterismo y Formación) hoy es un caso especial (`saurios-plan.js`): se muestra como una sección más solo si el comando es ese. Para otra facción con un mecanismo propio se añade una sección con la misma forma (título, opciones, valor elegido).
     - Si el comando no tiene ninguna (Garra Némesis, Marines de Plaga), la pestaña no aparece.
     - Las opciones "pendientes" (sin efecto implementado) se pueden elegir y se marcan "aún no hace nada", igual que hoy.
  4. **Equipo**: dos secciones, "De facción" y "Universal", con tope de **4 opciones en total** (`MAX_EQUIPO`), sin repetir, y contador "n/4". Se apoya en `src/game/equipo.js`: `equipoDeFaccion(comando)` y `UNIVERSAL` (depósito, alambre, comunicaciones, minas, barricadas ligeras, barricada pesada, barricada portátil, escaleras, granadas especiales, granadas explosivas, carga de demolición), con `alternarEquipo`/`puedeElegir`. Las granadas especiales y explosivas abren un pequeño selector del reparto (la pantalla `granadas0` de hoy, `repartirGranadas`). Sin puntos ni costes: el equipo es solo elegir hasta 4.
- **Contador** "Selecciones 6/6" con marca; "Listo" se desactiva si el equipo no cumple las reglas de composición.
- **Equipos recomendados**: 3 por comando, fijos en código, en `src/data/teams/<comando>.js` bajo la clave `recomendados`, con exactamente la misma forma que un equipo guardado (§5). Hoy ya existen `ejemplos` (nombre, descripción, agentes) en cada comando; se amplían con las elecciones de facción, el equipo y las tácticas para que cada recomendado venga completo.

### 4b. Los 3 equipos recomendados por comando

Salen de los `ejemplos` actuales de `src/data/teams/`. Donde un comando tenía solo 2 (Marines de Plaga, Orkomandos, Expoliagores Impíos) se añadió un tercero marcado "(nuevo)". Cada uno trae también las elecciones de facción (armas, dones), el equipo (4 opciones, sin repetir, como en `puedeElegir` de `src/game/equipo.js`) y las tácticas o el plan donde el comando los tiene. **Se validaron los 21 equipos** con `validarComando` (composición, tope de selecciones, requeridos, repetibles), comprobando además que cada elección de facción exista y no esté "pendiente", que las "únicas" (dones) no se repitan, que el equipo sea elegible y que las tácticas sean dos distintas. Resultado: 21 de 21 válidos. La prueba se puede pasar a un test unitario cuando se creen los datos reales (tanda 1).

Claves de agente tal como en el catálogo (repetidos = "×n"). Abreviatura de equipo: Exp = granadas explosivas, Esp = granadas especiales.

| Comando | Recomendado | Agentes | Elecciones de facción | Equipo (4) | Tácticas / plan |
|---|---|---|---|---|---|
| Garra Némesis (6) | 1 Equilibrada | visionario, siembramiedos, tirador, tiradorPesado, aullador, robapieles | n/a | Exp, comunicaciones, escaleras, minas | n/a |
| | 2 Asalto | visionario, aullador, robapieles, ventrilokar, combatiente ×2 | n/a | Esp, barricadas ligeras, escaleras, carga de demolición | n/a |
| | 3 Fuego de apoyo | visionario, tirador, tiradorPesado, siembramiedos, combatiente, ventrilokar | n/a | Exp, barricada pesada, comunicaciones, alambre | n/a |
| Aquelarre Disforme (5) | 1 Aquelarre | hechiceroDestino, hechiceroFuego, tiradorRubrica, portaiconoRubrica, campeonTzaangor, combatienteTzaangor | dones: visión (Destino), bombardeo (Fuego); tirador: cañón; campeón: gran hacha; Tzaangor: armasTz | balas, túnicas, pergaminos, comunicaciones | n/a |
| | 2 Muro Rúbrica | hechiceroTempireo, tiradorRubrica, portaiconoRubrica, combatienteRubrica ×2 | don: vuelo (Tempireo); tirador: lanzallamas | balas, túnicas, barricada portátil, minas | n/a |
| | 3 Horda Tzaangor | hechiceroDestino, campeonTzaangor, portacuernoTzaangor, portaiconoTzaangor, combatienteTzaangor ×5 | don: maestro; campeón: espadón; Tzaangor: pistola y espada | fauces daemónicas, túnicas, pergaminos, alambre | n/a |
| Ángeles de la Muerte (6) | 1 Línea de bólteres | sargentoIntercesor, tiradorIntercesor, combatienteIntercesor ×2, tiradorPesado, francotirador | veterano: tiradores; sargento: rifle bólter + arma de energía; Intercesores: bólter | sellos, auspex, Exp, comunicaciones | tiradores, robustos |
| | 2 Asalto | sargentoAsalto, granaderoAsalto, combatienteAsalto ×3, tiradorIntercesor | veterano: agresivos; sargento: pistola bólter pesada + martillo trueno; tirador: automático | escudos, relicarios, Esp, escaleras | agresivos, móviles |
| | 3 Capitán | capitan, granaderoAsalto, combatienteAsalto, tiradorIntercesor, tiradorPesado, francotirador | tirador: silenciado | sellos, escudos, auspex, barricada portátil | duelistas, resueltos |
| Saurios de Lustria (7) | 1 Asalto equilibrado | saurioEscamadura, kroxigor, combatienteSaurio ×2, camaleon, combatienteEslizon ×3 | jabalina; lanza; escupedardos | puntas, escudos de estegadón, tambores, minas | plan: Itzl + Formación eterna |
| | 2 Doble Kroxigor | saurioEscamadura, kroxigor ×2, camaleon, sacerdoteEslizon, combatienteEslizon ×2 | estandarte; jabalinas | puntas, plumas, ídolo, tambores | plan: Tepok + Formación garra |
| | 3 Enjambre de Eslizones | saurioEscamadura, guardiaSaurio, camaleon, sacerdoteEslizon, combatienteEslizon ×8 | jabalina; escupedardos | plumas, ídolo, Esp, comunicaciones | plan: Sotek + Formación acechadora |
| Marines de Plaga (6) | 1 Equilibrada | campeon, bombardero, luchador, tiradorPesado, conjuraplagas, combatiente | n/a | campanas, granadas de plaga, munición de plaga, ventilación | n/a |
| | 2 Asalto | campeon, luchador, combatiente, portaicono, bombardero, conjuraplagas | n/a | campanas, ventilación, escaleras, Exp | n/a |
| | 3 Disparo (nuevo) | campeon, bombardero, tiradorPesado, conjuraplagas, combatiente, portaicono | n/a | munición de plaga, granadas de plaga, comunicaciones, barricada pesada | n/a |
| Orkomandos (10) | 1 Equilibrada | noble, orkorraso ×2, orkoriete, achicharrador, teleko, zueltadakka, chikoKobete, rajador, francotiradork | noble: gran rebanadora | rebanadoraz, dinamita, arpón, culata | n/a |
| | 2 Cuchillos en la sombra | noble, orkorraso ×3, orkoriete, rajador, teleko, zueltadakka, achicharrador, kanijo, garrapatoBomba | noble: garra de energía | rebanadoraz, dinamita, minas, alambre | n/a |
| | 3 Fuego pesado (nuevo) | noble, orkorraso ×2, orkoriete, achicharrador, francotiradork, chikoKobete, rajador, zueltadakka, teleko | noble: gran rebanadora | arpón, culata, Exp, comunicaciones | n/a |
| Expoliagores Impíos (10) | 1 Manada completa | cuernoferreo, penaDeMuerte, flujogrey, portalacras, cuernoentranas, domador, triturador, chaman, vandalo, combatiente | cuernoférreo: corrompida; combatiente: maza | adornos, marcas, sello del Caos, pintura | n/a |
| | 2 Furia a granel | cuernoferreo, triturador, vandalo, cuernoentranas, domador, chaman, combatiente ×4 | cuernoférreo: plasma; combatiente: cuchilla | marcas, pintura, escaleras, carga de demolición | n/a |
| | 3 Baluarte (nuevo) | cuernoferreo, flujogrey, penaDeMuerte, portalacras, cuernoentranas, putrecuerno, chaman, combatiente ×2, domador | cuernoférreo: corrompida; combatiente: maza | adornos, sello del Caos, barricada pesada, comunicaciones | n/a |

Nota: Garra Némesis y Marines de Plaga no tienen elecciones de facción; el Aquelarre usa medias selecciones para los Tzaangor y los Saurios cuentan doble al Kroxigor y medio a Eslizones y sacerdotes; por eso los totales de agentes no coinciden con el número de selecciones. Los ids de elección y de opción usados son los reales de `elecciones` en cada comando (p. ej. `dones`, `armasTirador`).

## 5. Equipos guardados: modelo de datos

- **Clave de localStorage**: `skirmishtable.equipos`.
- **Versión**: campo `v: 1` en el objeto raíz. Si `v` no es 1 o el JSON falla, se ignora (sin borrar) y se usa lista vacía; una migración futura convierte `v: 1` a `v: 2`.
- **Siempre con `try/catch`** al leer y escribir (modo privado, almacenamiento bloqueado o lleno): si falla, la app funciona igual y solo avisa "No se pudo guardar en este teléfono".

```json
{
  "v": 1,
  "equipos": [
    {
      "id": "e_lq3k9x",
      "nombre": "Garra Némesis · Equilibrado",
      "comando": "3352828814",
      "creado": 1764518400000,
      "base": "recomendado:gn-equilibrado",
      "agentes": ["visionario", "siembramiedos", "tirador", "tiradorPesado", "aullador", "robapieles"],
      "armas": { "2": "riflePlasmaS" },
      "faccion": { "0": { "doctrina": "x" } },
      "equipo": ["granadasEspeciales", "minas"],
      "granadas": { "esp": 2, "exp": 0 },
      "tacticas": ["id1", "id2"],
      "saurios": [null, null]
    }
  ]
}
```

- `id`: generado (texto corto aleatorio); `comando`: id del mod, igual que `comandoPorId`; `agentes`: claves de `c.agentes` en orden, igual que `eleccion.plantilla`; `faccion`: igual que `eleccion.faccion` (índice del agente en la lista → elecciones); `equipo`, `granadas`, `tacticas` y `saurios`: igual que `eleccion.equipo`, `granadas`, `tacticas`, `saurios` de `inicio.js`. `armas` solo anota las armas distintas de la primera (si no se cambia nada, va vacío).
- Los recomendados no se guardan en localStorage: viven en código con la misma forma (con `id` fijo `recomendado:...`). Un equipo guardado puede decir de cuál partió (`base`).
- Al **cargar** un equipo se valida con `validarComando`; si el catálogo cambió y deja de ser válido, se muestra atenuado con la nota "Este equipo ya no es válido" y se ofrece borrarlo.
- Límite: 20 equipos guardados; si se llena, pide borrar uno. Borrar y renombrar desde "Mis equipos guardados".
- El mismo formato se puede usar más adelante para compartir un equipo (JSON corto o texto base64) o en línea.

## 6. Pantallas de Stitch

Proyecto `12376261920113563893` (sistema "HUD Táctico Móvil - Estilo The Alchemist Code"; `list_design_systems` no devolvió el sistema, así que se pidió el mismo estilo por texto). Todas con "Spanish copy in neutral Latin American Spanish with tú, never voseo". Estilo propio, sin imitar arte ni iconos de otros juegos.

| Pantalla | Horizontal 844×390 | Vertical 390×844 |
|---|---|---|
| (a) Elegir tipo de juego (ya reemplazada por (e)) | `9db0b7cd53ff4fc0a4f3117bcbcd3120` | `d3a437a8757a4fe48e754302159e8b94` |
| (b) Carrusel de facciones | `3b2a21aa89684c358b52650b10d62b23` | `37ac8a858112445a9c881c1b06b0ea7c` |
| (c) Formación de equipo (versión 1, con menú de equipos) | `4234589db47b42bd8ed8f6f68f1d1224` | `36759c86263141e6a77d3f0d8cfad1ed` |
| (c2) Formación con pestañas (activa "Equipo universal") | `e9ea0b33e18a46699eadf51fb7a21e3d` | `769b21c19e6a4e63871e0238b0558d0e` |
| (d) Aviso de entrada y guardar equipo | `1732b5c46c40406e9bb5af2bebc5314a` | `520c85d2ef284f62ab9166e16843e74c` |
| (e) Modo de juego + mapa (misma pantalla) | `549bc3cde9984f4c87cf0eba2f0ca2d1` | `ee071e76f8b64f3db3d46c35bae674b6` (v2, con los pesos correctos) |

Notas:
- `list_screens` y `get_project` no muestran las pantallas nuevas; los IDs salen de la respuesta de cada generación. El modelo por defecto de Stitch dio timeout muchas veces; se logró con `GEMINI_3_5_FLASH_LITE`.
- Pantalla de inicio (1): no se ha diseñado en Stitch; puede partir del propio diseño existente.
- Hay una primera versión vertical de modo y mapa (`c24cca037340498abf7c177ff6b7c763`) con pesos inventados ("1.4 GB"); no usar, vale la v2.
- Lo que Stitch inventó y no hay que copiar: armas y estadísticas ("Bólter Psiónico, RNG 24"), nombres de mapa ("Sector Industrial Alfa"), "puntos" de carga (12/20 pts) y "1.4 GB" de descarga. La pantalla real usa los datos de `src/data/teams/`, los pesos de §1 y no tiene puntos.
- En (c2) las pestañas salen como "Equipos / Habilidades / Equipo universal / Equipo de facción" (horizontal) y "Equipos / Habilidades / Equipo universal / Facción" (vertical); en la versión real serán "Equipos / Agentes / Habilidades / Equipo" con la distinción universal/facción como dos secciones dentro de "Equipo". Stitch tampoco dibujó las pestañas "Agentes" ni el selector de granadas.

## 7. Plan de tandas

Cada tanda: rama propia, `npm run test:cambios`, y `npm run test:e2e:mobile` si toca la interfaz.

1. **Tanda 1: datos y equipos guardados (sin interfaz).**
   - Nuevo `src/game/equiposGuardados.js` (sin DOM): leer/escribir `skirmishtable.equipos` v1 con try/catch, validar, límite, id.
   - `src/data/teams/*.js`: añadir `recomendados` (3 por comando, completos); `index.js`: exportar `recomendadosDe(id)`.
   - Tests unitarios (sector `juego`/`comandos`) incluido el fallo de localStorage.
2. **Tanda 2: retratos de facción.**
   - Nuevo `src/data/faccion-insignia.js` (solo nombres de modelo).
   - `src/view3d/retratos.js`: encuadre de cuerpo entero y función `retratoDeFaccion()` que carga un solo modelo, renderiza, libera texturas y cachea; respeto de `saveData`/conexión lenta.
   - `src/view3d/units.js`: exponer una carga de un solo modelo sin mesa (si no existe ya).
2b. **Tanda 2b (puede ir primero): descartar Space Marine 2.** `src/data/teams/aquelarre-disforme.js` (quitar `3352921015` de `ids`), `src/i18n/nombres.js`, `scripts/tts-teams.mjs` (quitar el id de la lista) y regenerar `src/data/tts-teams.js` con `npm run tts:teams`; revisar tests que lo mencionen.
3. **Tanda 3: modo + mapa y carrusel de facciones.**
   - `src/ui/inicio.js`: los pasos `modo` y `mapa` se fusionan en uno (`modo`) con dos zonas; `opcionesMapa()` se reutiliza con tarjetas de vista cenital y el peso de descarga; el mapa por defecto se recuerda en localStorage (`skirmishtable.mapa`, con try/catch). Nuevo paso `faccion` (carrusel) en lugar de `comando0`.
   - Nuevo `src/ui/facciones.js` (carrusel), `src/i18n/es.js` (textos y descripciones con nuestras palabras), CSS del inicio y su variante apaisada en `src/ui/apaisado.js`.
4. **Tanda 4: formación de equipo (agentes y equipos).**
   - Nuevo `src/ui/formacion.js`: escena con fichas 2D, pestañas *Equipos* y *Agentes*, mini ficha y cambio de arma; reutiliza `src/ui/minis.js`, `src/ui/ficha.js` y `src/data/teams/index.js`.
   - `inicio.js`: la formación sustituye a `plantilla0`/`elegir0`/`comando1` (el rival sigue con la lógica de hoy hasta la tanda 6).
4b. **Tanda 4b: habilidades y equipo dentro de la formación.**
   - Pestaña *Habilidades* genérica (a partir de `eleccionesDe(comando)`, `c.tacticas` y la sección especial de los Saurios) y pestaña *Equipo* (de facción y universal, tope de 4, selector de granadas). Lógica reutilizada de `faccion0`, `tacticas0`, `saurios0`, `equipo0`, `granadas0` de `inicio.js`; textos de `T.faccion`, `T.tacticas`, `T.equipo` en `es.js`.
   - `src/ui/ardides.js`, `src/ui/plaga.js`, `src/ui/saurios-plan.js` y `src/game/equipo.js` no cambian: siguen siendo la fuente de datos. Estos pasos viejos se eliminan de `inicio.js` al cerrar la tanda.
5. **Tanda 5: aviso de entrada y guardar equipo.**
   - Paso `aviso` en `inicio.js` justo tras la formación: aviso, interruptor "guardar", nombre; guarda con `equiposGuardados.js`; "Mis equipos guardados" aparece en la pestaña *Equipos* junto a los recomendados; borrar y renombrar.
6. **Tanda 6: rival, en línea y pruebas.**
   - Rival: la computadora usa un recomendado al azar; en línea, el equipo viaja como hoy (`eleccion` serializado).
   - `tests/e2e/mobile.spec.js`: flujo completo en vertical y horizontal; `PASOS_GUARDABLES`/guardado de partida revisado para los pasos nuevos.

Riesgos: `inicio.js` es el archivo más grande del flujo (727 líneas; los pasos de facción, tácticas, equipo y granadas que migran a la formación son buena parte) y los tests e2e actuales recorren los pasos antiguos; conviene dejar un interruptor temporal (`?inicio=antiguo`) hasta cerrar la tanda 6.

## 8. Dudas abiertas

Decididas por el usuario (30/11/2026): el flujo queda en 4 pantallas, con modo y mapa en la misma pantalla y el mapa con valor por defecto (§2); en la formación se hace todo lo del equipo (§4); Aquelarre Disforme usa solo la versión clásica (la de Space Marine 2 se descarta del todo); los 3 recomendados salen de los `ejemplos` actuales (§4b).

Abiertas:
- Pantalla de inicio (1): sin diseño en Stitch.
- Saurios: la textura de 67,8 MB (PNG) conviene evitarla en el retrato; elegir un agente cuyo modelo no la use (el Skink pesa 2,1 MB).

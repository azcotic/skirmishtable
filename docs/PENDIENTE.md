# Pendiente

Lo que falta, por prioridad. El plan general está en `PLAN.md`. **Las secciones numeradas son de noviembre y diciembre y tienen partes
viejas** (p. ej. la Garra Némesis ya está hecha): comprobar en el código antes de fiarse.

## 0. Estado al 28/12/2026 (v1.29.0)

- [x] Diez comandos, equipo universal (10 de 11 objetos) y los dieciocho mapas de Volkus con orientación y sorteo.
- [x] Aguijones Alados Véspid (1.31.0), Mandrágoras (1.32.0) y Mántifex (1.33.0).
- [x] Mapas de Volkus de las Operaciones Aprobadas 2026 (1.30.0). Mapa 4: el escombro K, encima de la ruina C, cuenta en las reglas como si
  estuviera en el suelo (una sola altura por celda). Sus misiones nuevas no están en la app (se usa el mazo 2025).
- [ ] Candidatos siguientes: Legión de los Condenados (mods `3862324754`, `3852513134`) y Peña de Noblez (`3851844456`, dos modelos en
  formato AssetBundle). Sus reglas oficiales en español ya están publicadas.
- [x] Contrastados con sus PDF vigentes (28/12/2026) los comandos oficiales y el equipo universal. Ojo: «Erratas anteriores» puede ser más viejo que
  la carta; desempatan el PDF inglés y Wahapedia.
- [ ] Tormenta ejecutora (Exploradores Lobo) espera a Ponerse en guardia.
- [x] Reglas básicas menores (1.36.0): un dado se guarda una sola vez y Severa puede cambiar uno de Certera; perder LPA en plena activación quita PA y
  dura también la siguiente; los secundarios de Área heredan la cobertura mejorada; lo vertical se suma y se redondea una vez; saltar; Fortaleza
  compacta y guarnecida; Combatir en puerta con su texto vigente (no pide haberse movido); con orden de ocultarse se puede Combatir.
- [x] Zona de control con visibilidad (1.37.0): `src/engine/control.js` (`enControl`, `puntoEnControl`, `vistaDeZona`). Un muro en medio la corta entre
  agentes, marcadores y minas; las puertas y las partes de menos de 2″ de las Fortalezas no estorban. **No volver a comparar `opGap` con `CTRL`.**
- [x] Terreno (1.37.0): Techo ya funcionaba; la muralla de la Ruina grande da cobertura ligera; desde un escalón de tiro su Fortaleza no ofusca. La
  computadora Combate en puerta si ya toca una (no se mueve a propósito hasta ella).
- [ ] Las ventanas de los edificios cuentan como muro cerrado para la vista y la zona de control.
- [ ] Sin hacer: Reanimar e Hiperescudos se resuelven solos (Círculo Canóptico); la Brecha del Orkoriete vale para todos.
- [ ] La computadora no lleva equipo y casi no usa ardides.
- [ ] Cuatro pruebas e2e del teléfono fallan desde antes de la 1.12.0.

## 1. Ángeles de la Muerte (Angels of Death): el equipo base

Pasa a ser el equipo principal de la app. Modelos: los azules (Ultramarines, mod `2272196183`).

- [x] Fichas de los 9 agentes (`src/data/teams/angeles-muerte.js`), revisadas contra las fichas.
- [x] Composición: exactamente un líder y 5 agentes; cada uno una vez salvo los combatientes.
- [x] Opciones de arma de los Sargentos, el Tirador Intercesor y el Combatiente Intercesor.
- [x] Arma bólter y regla Astartes (dos Disparar con al menos un arma bólter; +1 PA con la misma arma pesada).
- [x] Ardides de estrategia: Doctrina de combate, Y no conocerán el miedo e Indomitus.
- [x] Tácticas de capítulo (primaria y secundaria, las 8) y Tácticas flexibles. Veterano del Capítulo de los Sargentos.
- [x] Reglas de ficha: Aura de hierro (se aplica sola con el primer dado normal), Guerra según las doctrinas, Capa de camuflaje.
- [x] Reglas de ficha: Líder heroico (Capitán), Granadero (`esGranadero` en `src/game/granadas.js`: frag y perforante sin gastar los usos del comando, +1 a Impactar) y la acción Óptica del Francotirador (`optica` en `UNICAS`; sus disparos ignoran la ofuscación hasta el inicio de su siguiente activación, `sinOfuscar` en `src/ui/unicas.js`).
  Supuestos: Líder heroico ahorra los PM solo, al primer ardid que cumpla en cada punto de inflexión (uno de tiroteo sobre el propio Capitán, o Ajustar doctrina); no se puede reservar para más tarde; Doctrina de combate al activar a un agente se ofrece en una ventana y cuesta su PM. "En la zona de aniquilación" = desplegado y en pie. `tray.heroicoTP` viaja en línea; el efecto de Óptica (`op.fx`) vive en el navegador de quien la usa, como el resto de acciones con efecto duradero.
- [x] Móviles: Cargar en zona de control, también saliendo de ella (`saleCargando`, como Evasión serpenteante).
- [x] Sigilosos y Aura de hierro preguntan al jugador (fuera de línea y contra la computadora); en línea se aplican solas. Las habilidades con ventana se declaran en los datos del agente (`habilidades`, ver `habilidadesDe` en `src/ui/ardides.js`).
- [x] Ardides de tiroteo del Aquelarre Disforme y de los Ángeles de la Muerte con ventana (`src/game/disparadores.js`, solo fuera de línea). Faltan los de la Garra Némesis (fotos).
- [x] Pantalla de elección de equipo (paso `equipo0/1` de inicio.js, `src/game/equipo.js`): hasta 4 opciones, facción y universal mezcladas, sin repetir. La computadora no lleva equipo. Pergaminos de hechicería listos. Del equipo universal solo se elige: falta darle efecto (granadas, marcadores, pasivos) y el equipo de la Garra Némesis.
- [ ] Color del capítulo: que cada jugador elija el color, girando el tono azul de las texturas.
- [ ] Validar en el teléfono que los modelos azules se vean bien.

## 2. Reglas generales

- [x] Ardides de estrategia del Aquelarre Disforme: descripción y efecto.
- [x] Ardides de tiroteo: salen en una ventana en su momento; el botón manual "Ardides" queda de respaldo.
- [ ] Ponerse en guardia y acciones psíquicas. Acciones de misión: hechas todas las de las críticas y tácticas, más Recoger / Dejar marcador.
- [x] Misiones, modo preliminar: operación de asesinato + crítica con 1D3 (Asegurar, Saquear, Transmisión), puntuación automática, mazo animado, botón «◎ Misión» y modo sencillo opcional (ver `PLAN-MISIONES.md`).
- [x] Misiones, aprobadas 2025: las 9 críticas, las 12 tácticas y la primaria se puntúan solas (etapas 2 a 7 de `PLAN-MISIONES.md`).
- [ ] Misiones: nombres en español **por confirmar** con el PDF oficial (no salen en las Reglas breves ni en el compendio de torneos):
  las 12 operaciones tácticas (Desbandada, Barrer y despejar, Dominación, Plantar estandarte, Mártires, Enviado, Plantar
  dispositivos, Robar inteligencia, Rastrear al enemigo, Flanco, Recuperación, Explorar movimientos del enemigo), los
  arquetipos (Buscar y destruir, Seguridad, Infiltración, Reconocimiento) y las acciones nuevas (Mover el orbe, Compilar
  datos, Enviar datos, Descargar, Reiniciar, Despejar, Plantar estandarte, Plantar dispositivo, Recuperar, Explorar,
  Recoger marcador, Dejar marcador).
- [ ] Misiones: arquetipos **por confirmar** en sus reglas de equipo: Aquelarre Disforme (puesto Buscar y destruir +
  Reconocimiento), Garra Némesis (Infiltración + Buscar y destruir).
- [x] Misiones: marcas y marcadores de misión en la **mesa 3D** (aro de control, transmisión, chapitas, marcadores sueltos,
  guía de territorio y lo que lleva cada agente); el objetivo cargado sigue al agente en 2D y en 3D.
- [ ] Células de energía: falta el límite de 6″ al recolocar a quien lleva un objetivo.
- [x] Misiones en línea: la táctica, la primaria y la elección de Reiniciar viajan como «?» hasta revelarse; cada navegador
  puntúa lo de su táctica oculta al recibir la jugada (`PLAN-MISIONES.md`).
- [ ] Misiones en línea: probarlo con dos navegadores de verdad (solo se probó la lógica en Node); los PV de la bandeja
  pueden tardar una jugada en reflejar la primaria del rival al final. Las cartas a mano del panel viejo (`mission.tac`,
  `mission.primary`) siguen viajando sin ocultar.
- [ ] Misiones: cartas de iniciativa (±N y repetir) y el mazo 2026.
- [ ] Vuelo inmaterial: no impedir atravesar una escotilla abierta.
- [x] Aquelarre Disforme: Apéndice mutante, Flujo temporal y Pergaminos de hechicería (este ya estaba: ventana al activarse un Hechicero, `src/ui/ardides.js`).
  Apéndice mutante (`src/game/aquelarre.js`, ganchos `descuentoMision` y `misionEnZona` de `src/game/unicas.js`): hace acciones de misión, Recoger y Dejar marcador aun con enemigos en su zona de control, y la primera de cada activación le cuesta 1 PA menos (no hay acción de "Colocar marcador" aparte de Dejar marcador). Flujo temporal: marcador nuevo `flujo` en `tray.marcadores` en el centro de la peana del amigo; al terminar su siguiente activación vuelve a él si cabe y está fuera de las zonas de control enemigas (si no, se queda y el marcador se retira igual); no se elige al propio Hechicero. El marcador viaja en línea con los demás.
- [ ] Cazadores de reliquias: no hay en la app ni en los datos del comando ninguna descripción de esta regla (no está entre los ardides ni el equipo del Aquelarre); falta su texto en las reglas de equipo en español para poder implementarla.
- [ ] Opciones de arma con límite por comando (por ejemplo, una pistola de llamas disformes en el Aquelarre Disforme).
- [ ] El modelo 3D según el arma elegida.
- [ ] `tests/unit/link.test.js` falla desde antes de estos cambios (ida y vuelta de un enlace de partida).

## 3. IA

- [x] Jugar la misión: va a los objetivos donde puede hacer la acción de su crítica o su táctica, recoge marcadores, entra
  en territorio rival, rastrea y valora las bajas de su táctica, sin leer los secretos del rival (`IA.md`, «Misiones»).
- [ ] Misión, lo que falta en la IA: Explorar movimientos (no busca blancos a más de 6″), Dejar marcador a propósito, elegir
  bien qué objetivo reclamar o reiniciar y pensar varias activaciones por delante (llegar en el PI 1 a donde actuará en el 2).
- [ ] Usar ardides, Retroceder, el doble disparo y combate de los Astartes, y el vuelo.
- [ ] Contar los blancos secundarios de Área y Ráfaga al elegir a quién disparar.
- [ ] Pensar sin congelar la pantalla (1 a 3 s hoy), con opción de un botón "Siguiente" para ir a su ritmo.

## 4. Partida en línea

- [ ] Sincronizar las pantallas de inicio: comando, configuración y elecciones de facción.
- [ ] Sincronizar la fase de estrategia (iniciativa, ardides) y el último bando que activó.
- [ ] Decisiones a mitad de tirada en línea (Repetición de mando, golpear o bloquear).
- [ ] Textos de red y de repeticiones que siguen en inglés.

## 5. Interfaz

- [ ] Elegir el encuadre y el **frente** de cada miniatura en `http://localhost:5173/#/encuadres` (solo con el servidor de desarrollo; guarda en `src/data/retrato-encuadres.js`) y subir el archivo. Falta hacerlo con los 3 comandos. Mientras no tengan frente, la mesa 3D supone +z.
- [x] Fichas 2D con la imagen de cada miniatura, generadas desde el modelo 3D (`src/view3d/retratos.js`; falta verlas en pantalla con modelos reales y en el teléfono).
- [x] Escritorio ancho (≥ 1100 px): izquierda info del agente con su retrato, centro el tablero, derecha acciones y menú (`src/ui/columnas.js`).
- [ ] Choque de tarjetas al combatir (tarjeta del atacante y del defensor con el pronóstico en el centro) y tarjeta mini del agente activo en teléfono.
- [ ] Modo aprendizaje.

- [ ] Al recargar en mitad del turno de la computadora, esta no retoma sola su jugada (el resto de la partida sí se conserva).

## 6. Tests y entrega

- [ ] Ejecutar una vez la suite completa (`npm test`) y los tests de navegador (`npm run test:e2e`).
- [ ] Traer `origin/main`, abrir el PR de la rama `ui/esqueleto`.

## 7. Garra Némesis (en pausa, prioridad baja)

- [ ] Reglas de facción y ardides. Faltan las fotos.
- [ ] Confirmar la composición. Hoy son 6 agentes con el Visionario obligatorio y solo el Combatiente repetible; está puesta de memoria, sin la hoja.
- [ ] Opciones de arma como elecciones de facción.
- [ ] Acción Envenenar objetivo del Siembramiedos (necesita marcadores de objetivo).
- [ ] Fichas del resto de los agentes revisadas contra la hoja (solo se revisó la del Siembramiedos).

## Marines de Plaga (`src/data/teams/marines-plaga.js`, `src/game/plaga.js`, `src/ui/plaga.js`)

- [x] Fichas de los 7 agentes, Astartes, Veneno (regla de arma y ficha), Tóxica, Asquerosamente resistentes, Fortaleza repugnante, Mayal giratorio, Miasma venenoso, Vitalidad pútrida, Bendición del Abuelo, los 8 ardides y el equipo de facción.
- [x] Portador del icono: su LPA cuenta 1 más para controlar marcadores (`aplExtraObjetivo` en `src/game/plaga.js`, como el Portaicono de la Garra Némesis).
- [x] Los ardides cuestan 1 PM: confirmado, es el coste de todo ardid que no diga otra cosa (Reglas básicas).
- [x] Contrastado con el PDF de octubre de 2026 (28/12/2026).
- Supuestos: la ficha de Veneno no se retira hasta que el agente queda incapacitado; el territorio rival (Icono del contagio) es la mitad de la mesa más cercana a la zona de descenso enemiga; Bendición del Abuelo no se aplica en línea; Final ponzoñoso se ofrece tras cualquier tirada o acción que incapacite a un Marine de Plaga (no hay ventana en línea ni para la computadora); Nube de moscas y Nurgletes no viajan en partidas en línea.

## Orkomandos (`src/data/teams/kommandos.js`, `src/game/kommandos.js`, `src/ui/kommandos.js`)

Fuente: reglas de equipo en español (junio de 2026). Comando de Steam `3348911404` ("Ork Kommandos"), nombre oficial: Orkomandos.

- [x] Fichas de los 11 agentes, composición (1 Noble + 9 selecciones, solo el Orkorraso se repite), opciones de arma del Noble.
- [x] Degolladorez, La hora de laz tortaz, Apoyo (¡Manoz a la obra! y Ezkuchadme), ¡Dakka a toda mecha!, Ezkurridizo, Eztúpido, Prescindible (solo operación de bajas), ¿Ez lo mejor ke zabez hazer?, Posición oculta, Ráfaga 0″ del Achicharrador.
- [x] Ardides: ¡Dakka! ¡Dakka! ¡Dakka!, ¡Waaagh!, Ezkondidoz, Zolo ez un razguño, Aztutoz pero brutoz y No te parez.
- [x] Equipo de facción: Rebanadoraz, Dinamita, Arpón y Culata plegable.
- [x] Garrapato Bomba: Explosiva* (`disparoAutoBlanco` en `src/game/acciones.js`: dispara aunque esté trabado, sin elegir blanco; él es el blanco principal sin cobertura ni ofuscado y el Área alcanza a quien esté a 1″, aunque él caiga con su propio disparo) y ¡Bum! (`bum` en `src/ui/panels.js`, dentro de `revisarFinal`). La computadora no usa las Explozivoz a propósito (solo estallan con ¡Bum!).
- [x] Kachivachez táktikoz (Orkorraso): siempre tiene las dos granadas especiales; una vez por punto de inflexión cada una (por bando) no gasta las del comando (`tray.kachivache`). Si el comando también tiene granadas, se usa primero la gratis.
- [x] Ardides ¡Sssshhhh! (desde la fase de estrategia: cada Orkomando que puede arrastra su Correr libre de 3″, uno tras otro; Esc lo salta; no en el primer punto de inflexión) y ¡Machakazloz! (ventana nueva `finTiroteo` al pulsar «Fin del PI»: elige un Orkomando con un enemigo en su zona de control y su blanco; Combatir libre).
- [x] Abrir brecha (Orkoriete): marcador `brecha` en `tray.marcadores`; `sincronizarBrechas` (llamada en `renderAll`) marca como accesibles (`G.acc`, como las puertas de Volkus) las celdas de terreno de 1″ de grosor o menos a 1″ del marcador y rehace las rutas; se deshace con el deshacer y viaja en línea con los marcadores.
- [x] Gancho pa' trepar (Kanijo): botón y luego toque en el terreno (modo `gancho`); se redespliega a 1″ o menos del punto (primero en un piso alto si cabe), fuera de zonas de control enemigas; cuenta como Reposicionarse.
- [x] No te parez: además de al activarse, se ofrece (fuera de línea) cuando un Orkomando queda aturdido; al usarlo recupera el LPA perdido (momento `cambioLPA`).
- [x] En línea: Apoyo (+1 LPA), Correr/Disparar libres (¡Dakka a toda mecha!), disparos de la batalla (Posición oculta), No te parez, ¡Bum! ya tirado, `op.usos` (Limitada, Dinamita, Arpón, granadas), las armas del equipo de facción de los Orkomandos, `tray.equipoFaccion` y `tray.kachivache` viajan en `src/net/protocol.js`.
- [x] Tengo un plan, chavalez (Teleko): la primera acción de misión de cada activación (también Recoger y Dejar marcador) cuesta 1 PA menos (`descuentoMision`, registrado en `src/ui/kommandos.js`). Supuesto: "Colocar marcador" = Dejar marcador (la app no tiene otra acción de colocar).
- [ ] Fichas de la guía (Explosivos, Dinamita, Arpón): no aportan nada visible por ahora.
- [x] Prescindible: no cuenta para la operación de asesinato ni para las tácticas que miran bajas (Mártires, Dominación, Desbandada, Robar inteligencia, Barrer y despejar), y no puede ser enviado.
- [ ] En línea siguen fuera: ¡Bum!, la ventana de No te parez al quedar aturdido, ¡Sssshhhh! y ¡Machakazloz! se ofrecen solo fuera de línea o al jugador local (sin ventana para el rival ni para la computadora).
- Supuestos de esta tanda: ¡Bum! tira siempre 2D6 (la regla deja elegir 1D6 o 2D6); el Área de ¡Bum! no incluye al propio Garrapato (ya está fuera). Brecha: lo accesible vale para todos los agentes, no solo para los que estén a 1″ del marcador; el grosor se mide en horizontal o vertical sobre la rejilla de 0,1″; el marcador se coloca solo en el punto de terreno más cercano a la peana; "durante Cargar o Reposicionarse" se aproxima a "si ya se reposicionó o cargó en esta activación cuesta 1 PA menos" (sin seguir moviendo después); radio del marcador 0,5″ (confirmar). Gancho: sobre un bloque de terreno solo se sube si es un piso (nivel) de la mesa. ¡Sssshhhh!: "no ser blanco válido" se mide desde donde está cada enemigo sin mirar el alcance de sus armas; los que están en zona de control enemiga no pueden (Correr no se permite ahí). ¡Machakazloz! se ofrece a cada bando por separado antes de puntuar el punto de inflexión. No te parez al quedar aturdido se pregunta una vez por agente y punto de inflexión.
- Confirmado con las reglas en español: Garrapato Bomba y Kanijo cuentan como media selección cada uno (marcados con * en la lista); orden de los tres perfiles del Akribillador pezado (oculto, inmóvil, barrido); el arma de puños se llama "Puñoz".
- Contrastado con el PDF de junio de 2026 (28/12/2026); los ardides cuestan 1 PM (Reglas básicas).
- Supuestos a confirmar: Degolladorez conserva la orden de ocultarse al Cargar (la app normalmente la cambia a trabarse); Ezkondidoz quita el dado más bajo de los tirados; el nombre en español del Kanijo es "Kanijo Komando" (nombre de la tarjeta; la lista de composición dice "Kanijo").

## Exploradores Lobo / Wolf Scouts (`src/data/teams/exploradores-lobo.js`, `src/game/lobos.js`, `src/ui/lobos.js`)

Fuente: reglas de equipo en español (diciembre de 2026, con las erratas de agosto de 2026). Comando de Steam `3604255424` ("Wolf scouts", otro autor, mismo formato que la serie Yellowscribed); retratos y logo de battlekit (`wolf-scout`, retratos 459-466).

- [x] Fichas de los 8 agentes (Jefe de Manada con 13 heridas por la errata; la tarjeta impresa dice 10), composición (1 Lobo Fenrisiano + 5, solo el Cazador se repite), recomendados.
- [x] Tormenta elemental: gambito gratis en la pantalla de ardides de estrategia (marcador `tormenta` de 6″); Cargar con orden de ocultarse terminando dentro de la Tormenta. Astartes a la caza: regla Astartes; el segundo disparo cuesta 1 PA más si los dos son con plasma (`astartesPlasma`).
- [x] Rudo veterano (`renaceSeguro` en dice.js), Cirugía espiritual, Temperamento fiero, Furia de la tempestad, Depredador instintivo, Lanzar las runas (3D6 al empezar: +1 PM y Repeticiones de mando gratis), Mina de disrupción y de proximidad.
- [x] Acciones únicas: Bálsamos curativos, Sentidos de cazador, Llamar a la tormenta (mover u ofuscar), Colocar mina y Recoger mina.
- [x] Ardides: Mordisco de la tormenta, Luchadores salvajes, Ocultos en la tormenta, Ira tempestuosa, Tocado por Lokyar, Fisiología transhumana, Sentidos aguzados.
- [x] Equipo de facción: Armas gélidas (Letal 5+ solo al filopuñal, como el PDF inglés vigente y Wahapedia; la carta en español dice 4+ y sus erratas anteriores, 5+ y 4+ al arma de energía del Jefe), Colgantes rúnicos (como el Sello del Caos), Collares de dientes de lobo (como los Sellos de pureza), Trofeos y talismanes (como el Asterismo Quetzl).
- [x] Astucia lupina: botón en la tirada de iniciativa (`tray.astucia`, una vez por batalla). Solo hay tirada en línea: fuera de línea y contra la computadora la iniciativa se elige sin dados, así que no aparece; como la tirada misma, no se sincroniza entre navegadores.
- [x] Sin parar: gambito en la pantalla de ardides de estrategia (`pedirSinParar`, `src/ui/lobos.js`); elegir Cargar / Reposicionarse (o Retroceder si está trabado) y arrastrarlo con la recolocación libre (`ganchos.recolocar`, nuevo `cargar` en `src/ui/input.js`). Hasta acabar su siguiente activación no puede hacer ninguna de las tres. Supuestos: el gambito solo se gasta al soltarlo; la ruta solo respeta las zonas de control (sin más reglas propias de cada acción). Fuera de línea: el −1 LPA no viaja en línea.
- [x] Devolver el ataque: ventana del ardid al terminar un jugador la activación de un enemigo (momento `finActivacion`) y tras cualquier Combatir enemigo (momento nuevo `trasCombatir` en `doFight`); Combatir libre de un Explorador Lobo en su zona de control contra él. Solo fuera de línea; contra la computadora, solo tras su Combatir (su fin de activación no abre ventanas).
- [ ] Tormenta ejecutora: no existe la acción Ponerse en guardia.
- [x] Rudo veterano descarta los dados que quedaban; la Mina corta el movimiento de quien la activa (`cortesMovimiento`) y cae junto al Trampero incapacitado que la llevaba; reaccionar cambiando de orden dentro de la Tormenta.
- [ ] En línea: la Mina y Lanzar las runas tiran dados locales; la Tormenta y la Mina viajan como marcadores.
- [ ] Sin probar en el navegador más allá del carrusel y la formación.
- Supuestos: Ocultos repite el fallo más bajo; Lokyar repite todos los fallos; la mina del Trampero caído queda en el sitio permitido más cercano a un enemigo; Bálsamos no puede curarse a sí mismo; peana del Lobo Fenrisiano redonda (medida en la miniatura).

## Aguijones Alados Véspid / Vespid Stingwings (`src/data/teams/aguijones-vespid.js`, `src/game/vespid.js`, `src/ui/vespid.js`)

Todas sus reglas tienen efecto. Supuestos y límites:

- Comunión: el enemigo más cercano a 8″ cuenta aunque ahora no sea un blanco válido (literal: entonces disparar a otro cuesta 1 punto). La
  repetición es una por secuencia de disparo (cada blanco secundario o de la antorcha tiene la suya).
- Combatiente: usa siempre Certera 1 si no pagó al elegir blanco; si luego repite un dado con Comunión, la pierde y tira ese dado.
- Antorcha celeste: quema a quien toque la franja (del ancho de la peana), amigos incluidos; en el mapa 3D la franja no se dibuja.
- Lluvia y fichas de Fragmento hacen daño con la primera acción de la activación (como los venenos). Los marcadores quedan toda la batalla.
- Entrar en comunión se elige al armar el comando. Sobrecarga de neutrones pide un crítico sin bloquear.
- En línea: la repetición de Comunión, Ocelos al elegir blanco, Sobrecarga y Veneno agresivo no se ofrecen; la Lluvia queda en el centro del blanco.
- La computadora no usa Guía aérea, Casco de comunión (orden), Asalto con antorcha celeste, Ocelos ni Vuelo raudo.

## Expoliagores Impíos / Fellgor Ravagers (`src/data/teams/fellgor.js`, `src/game/fellgor.js`, `src/ui/fellgor.js`)

- [x] Fichas de los 11 tipos de agente (Cuernoférreo y 10 más; Combatiente repetible), opciones de arma del Cuernoférreo y del Combatiente, composición de 10 selecciones, los 8 ardides, el equipo de facción y las reglas de arma Cazacabezas*, Cazador sensorial* y Golpes demoledores*.
- [x] Furia asesina en el motor (`resolverDisparo`, `danarVida`, `danarAgente`): ganar la ficha en lugar de caer, lesionado, sin ocultarse, sin acciones únicas (salvo Golpe circular), incapacitación por golpe crítico, segundo golpe normal, daño crítico al disparar, daño normal de 2 dados y al terminar su activación o reacción.
- [x] Reglas de ficha: Furia del guerrero, Dones tóxicos, A latigazos, Golpes demoledores, Cazador sensorial, Cazacabezas, Berserker (no dispara), Campeón (dos Combatir), Salvaje, Filos giratorios, Gong de guerra, Astuto, Tañido de gong, Golpe circular, Incitar furia, Rejuvenecimiento apoplético.
- [x] Ardides: Temperamento violento, Emboscada, Disparos desgarradores, Determinación temeraria, Rabia salvaje, Furia animal; equipo: Adornos de bronce, Marcas sangrantes, Sello del Caos, Pintura de guerra.
- [x] ¡Al ataque! (gambito del Cuernoférreo): botón en la pantalla de ardides de estrategia (como la Tormenta elemental). Se
  elige el agente y cada miembro del grupo hace su Correr libre arrastrándolo (`ganchos.recolocar`), en el orden que elija el
  jugador. SUPUESTOS: una vez por punto de inflexión; el propio Cuernoférreo puede ser el elegido; quien esté en zona de control
  enemiga no corre; el Correr libre no escala (como los demás movimientos libres). La computadora no lo usa. En línea se ven los
  movimientos, pero el «ya usado» (`tray.alAtaque`) es local.
- [x] Torbellino de cuchillas (Flujogrey): movimiento libre (`ganchos.recolocar` con `atraviesa` y `trepa`; `planRoute(..., sinZonas)`)
  de Movimiento + 2″ que cruza zonas de control enemigas sin terminar en ellas; al soltarlo gasta los 2 PA, cuenta como
  Reposicionarse y tira 1D3+1 para cada enemigo cuya zona tocó la ruta (`zonasAtravesadas`). SUPUESTOS: cuenta también la zona
  del enemigo en la que empezaba (el movimiento sale de ella, así que la atraviesa); no se puede en la misma activación que
  Cargar o Retroceder, ni empezando en zona de control (como cualquier acción única); Esc lo cancela sin gastar PA. En línea:
  la tirada es compartida (`rollFor`); el arrastre es local, como el resto de movimientos libres.
- [x] Ataque contundente (Portalacras): 1 PA; da un Combatir y un Disparar libres (`gratisCombatir` / `gratisDisparar`) que se hacen
  con los botones de siempre, en cualquier orden; con la pistola automática el Disparar libre vale en zona de control, solo contra un
  enemigo en ella (gancho `disparaEnZona` de `shots.js`, `blancoFueraDeZona` de `acciones.js`). Viaja en línea. SUPUESTOS: se
  puede usar en zona de control (si no, la parte del disparo no tendría sentido) y una vez por activación; las acciones libres
  cuentan como hechas (un Combatir normal después ya no se puede, como con ¡Dakka a toda mecha!); si el Combatir libre queda
  pendiente, el primer Combatir que haga es el libre.
- [x] Capa de oscuridad (Chamán): efecto duradero sobre el Chamán (`ponerEfecto`); el gancho `sinBlancoEnCobertura` de `shots.js`
  (que ahora acepta un código de motivo) deja de ver como blanco válido a los Expoliagores amigos a 3″ o menos, visibles para él,
  con orden de ocultarse y a cubierto; `firmaBlancos` renueva la memoria de `shotsFrom` al empezar o acabar. En línea viajan los
  efectos (`fx`) y las `activaciones` de cada agente. SUPUESTOS: el propio Chamán también cuenta; gana a Buscadora y al terreno
  aventajado (dice "no puede ser blanco válido"); no se puede en zona de control enemiga (como las demás acciones únicas).
- [x] Bomba de viruelas (Putrecuerno): tiene siempre la acción Granada aturdidora, que no gasta los usos del comando
  (`bombaViruelas`); cada enemigo que en el chequeo saca 3+ sufre la mitad del dado, hacia arriba (`danoViruelas`). SUPUESTOS:
  la tiene aunque el comando no haya elegido granadas especiales y sin límite de usos (como el Granadero); el daño solo afecta a
  enemigos (los amigos a 1″ del blanco también hacen el chequeo, pero no sufren el daño). Viaja en línea con la tirada compartida.
- [x] Portaicono (Pena de Muerte: +1 LPA y sin el límite de la Furia), LPA 1 de la Furia asesina para controlar marcadores
  (`aplExtraObjetivo` con `aplExtraMarcadores`; los marcadores de misión de `misionjuego.js` ahora también usan
  `aplExtraObjetivo` y `excluidoDeObjetivos`, lo que arregla de paso el Portaicono del Ventrilokar y Arrancadle la piel) y el
  sobrecosto del Berserker (`paExtraUnica`: +1 PA a todas las acciones de misión, Recoger marcador incluido). SUPUESTO: "Operar
  portillo" no existe en la app; con ficha la LPA cuenta 1 aunque estuviera incitada o aturdida.
- [x] Asalto despiadado: ventana nueva `trasCombatir` (al acabar un Combatir en `doFight`); da `gratisCargar` (Cargar libre de 3″
  como mucho, como Predisposición homicida). Impulso sangriento: ventana `incapacitado`; al terminar la activación del primero su
  bando vuelve a activar y solo puede activar al elegido (`tray.impulso`, `turno.js`). Solo fuera de línea, como las demás
  ventanas. SUPUESTOS: Asalto despiadado solo en la activación del agente (no al contraatacar); para Impulso, el enemigo cuenta
  como "en su zona de control" si estaba a 1″ o menos del que lo incapacitó al caer (también con un disparo); "decidir no
  activarlo" no existe: si no quieres, actívalo y termina su activación.
- [x] Para el rival, el Expoliagor con ficha cuenta como incapacitado en la operación de asesinato (`cuentaComoBaja` en
  `caidos` de `src/ui/ops.js`); al terminar la batalla (4.º PI o un bando sin agentes) los que tengan ficha quedan incapacitados.
  SUPUESTO: las operaciones tácticas que miran bajas (y lo que cuenta la pantalla final) siguen contando solo los que caen de
  verdad; se incapacitan después de puntuar la operación crítica del último PI.
- [ ] Todas las ventanas nuevas (Temperamento violento, Emboscada, Marcas sangrantes, Sello del Caos, Filos giratorios, Salvaje, Gong de guerra y las tiradas de Golpe circular, Rejuvenecimiento y Cazacabezas fuera de la tirada) son solo fuera de línea; en línea la Furia asesina sí viaja con el disparo y el combate.
- [ ] Modelo 3D del Combatiente: el mod de Steam (`3464059773`) no trae un modelo para él.
- Contrastado con el PDF de octubre de 2026 (28/12/2026); los ardides cuestan 1 PM (Reglas básicas).
- Supuestos a confirmar: con la ficha ganada, el agente queda con 1 herida (el texto no dice cuántas); Emboscada y Determinación temeraria siguen la carta vigente (las «erratas anteriores» del mismo PDF son más viejas); en Disparos desgarradores, "ese primer agente amigo" es el que dispara ahora; en la regla de facción la acción del Vándalo se llama "Golpe de barrido" y en su hoja "Golpe circular" (se usa el de la hoja); un golpe cuenta para el "segundo golpe normal" solo si hace daño; Cazador sensorial usa un crítico si te queda alguno; Filos giratorios se ofrece siempre antes del primer dado y con la computadora se usa solo; Incitar furia no afecta a Putrecuerno (ignora cambios de LPA).

## Caballeros Grises (comando casero v3.1, `src/data/teams/caballeros-grises.js`, `src/game/caballeros.js`, `src/ui/caballeros.js`)

Todas sus reglas tienen efecto. SUPUESTOS a revisar:
- Resguardo hexagrámico en combate: el rival pierde un éxito al empezar (un crítico si tiene).
- Maestría némesis: en su activación se activa antes de combatir; al defenderse o contraatacar, la app la ofrece al empezar el combate. Se aplica a su primer golpe (no a un bloqueo).
- Paso disforme al Reposicionarse o Retroceder, con el botón 🪽 del Vuelo inmaterial.
- Solo en la muerte termina el deber: el agente sigue incapacitado, así que el daño que reciba en ese tiempo se ignora (como en el ardid oficial de 2021); se retira al acabar la siguiente activación de su bando.
- Armadura de plata verdadera dura el punto de inflexión en que se elige.
- Los poderes y acciones psíquicas sí se pueden usar en la zona de control de un enemigo: sus reglas no lo prohíben.
- Encuadre del retrato de la facción (la miniatura sale de espaldas): ajustarlo con la herramienta de retratos.
- Sin probar en partida: solo se comprobó en Node la secuencia de combate (Hojas custodias, Maestría, Marea de Unidad).

## Mántifex / Raveners (`src/data/teams/mantifex.js`, `src/game/mantifex.js`, `src/ui/mantifex.js`, `src/ui/mantifex-mapa.js`, `src/ui/mantifex-ia.js`)

Todas sus reglas tienen efecto. Supuestos y límites:

- Bajo tierra (`op.bajoTierra`): el agente sigue vivo y se guarda lejos de la mesa; ninguna distancia lo alcanza y vista, amenazas y dibujo lo saltan.
- Marcadores de Túnel de 20 mm (en el ejemplo oficial miden la mitad de una peana de 40 mm); no pueden quedar sobre terreno.
- Veneno: basta con que el arma haga algún daño (PDF en español); el texto inglés de Wahapedia pide un crítico. Una ficha por agente como mucho.
- Muerte desde abajo: solo cuando el Mántifex ataca, no al contraatacar.
- Emboscada subterránea: en un movimiento doble (Reposicionarse y Correr) se ofrece al terminar; no salta con los movimientos libres de los
  ardides ni con quien se retira y se vuelve a colocar (volar, teletransportarse). Si la Guadaña termina sin atacar a quien la provocó, vuelve a estar como estaba (el PM de Golpe cavador no se devuelve).
- Sentidos agudizados repite el dado de iniciativa: en un mismo teléfono la iniciativa se elige sin tirar, así que solo sale en línea.
- En línea no hay ventanas a mitad de activación: ni Emboscada subterránea, ni Golpe cavador, ni Horror subterráneo, ni Frenesí de muerte. Emergencia
  entrelazada repite sola el fallo más repetido (en el túnel).
- La computadora despliega tres en la mesa y dos bajo tierra, y desde el 3.er punto de inflexión saca a todos.

## Peña de Noblez / Nobz Mob (`src/data/teams/pena-noblez.js`, `src/game/noblez.js`, `src/ui/noblez.js`, `src/ui/noblez-mapa.js`, `src/ui/noblez-ia.js`)

Fuente: reglas de equipo en español de diciembre de 2026 (y el PDF inglés para desempatar). Todas sus reglas tienen efecto. SUPUESTOS y límites:
- La ficha de Cabreado se gana sola (nunca perjudica). Pasar a trabarse se pregunta al reunir dados, no con el daño que no viene de una tirada
  (minas, veneno, Kortar); ese daño gasta la ficha solo si es de 3 o más, o si lo incapacitaría.
- En un disparo, el 1D6 de la ficha se resta de la suma de los dados normales que entran, no dado por dado.
- Kanijo zuertudo: la app elige el cambio (el peor fallo pasa a valer como el mejor dado). Al disparar solo mira sus propios dados, porque la
  defensa aún no se ha tirado.
- ¡Déjame probar ezo!: repite contra el blanco principal; con Quemar (que no tiene) no se ofrece.
- Área de Quemar: la franja del ancho del marcador entre él y el Jefe Kema. Una peana que la toca, arde.
- Pasos de una batalla en línea: la ficha se gasta sola, y no hay ¡Boom!, ardides de tiroteo, Amenaza verde, Luchador taimado, ¡Déjame probar
  ezo!, Garrapato pikón ni Ezpezial del Mekániko.
- Iconos propios: faltan (de momento usa el emblema y dos dibujos de los Orkomandos).

## Mandrágoras / Mandrakes (`src/data/teams/mandragoras.js`, `src/game/mandragoras.js`, `src/ui/mandragoras.js`, `src/ui/mandragoras-mapa.js`)

Fuente: reglas de equipo en español de diciembre de 2026, con su fe de erratas (sin la prohibición de sumar LPA de la Proyección
pareidólica, que se eliminó). Todas sus reglas tienen efecto. SUPUESTOS a revisar:
- Ensombrecido: en el suelo cuenta cualquier muro o elemento pesado a 1″ (también la barricada pesada del equipo); en un piso, solo lo
  que sobresale por encima de sus pies. Marcadores de Portal sombrío: 20 mm.
- Paso sombrío: no se puede dar al reaccionar (tendría que acabar a 2″). Si acaba junto al otro portal, no gasta el del comando.
- Susurros atormentadores y Persecución obsesiva se ofrecen la primera vez que se elige al agente que toca activar (como el Vocogrito).
- Persecución obsesiva: si la Fauces termina sin atacar a su presa, su activación se cancela: vuelve a donde estaba y sigue apostada.
- Cobrarse una parte y el Cepo de cadena se usan solos; el cepo se resuelve antes. El cepo solo se gasta si lo logra (fe de erratas).
- Pesadilla inescapable se resuelve como Equilibrada: si el arma ya tenía una repetición propia, no se suma otra.
- Oubliex: tira 1D6 por cada dado que hiere, empezando por el que más daño hace, hasta que ignora uno.
- No hay donde esconderse: el movimiento va en línea recta; subir o bajar de un piso cuesta lo de siempre.
- Gema de alma: se ofrece solo si hay alguien más a 1″ o menos del blanco.
- Cosecha de almas: +1 LPA una sola vez por agente (el total de cambios de LPA no puede pasar de +1).
- [ ] En línea no salen las ventanas (Susurros, Persecución, Glifo, Gema, oubliex, Cosecha, Festín, Mordisco, Desaparición sibilina y
  Horror reptante); Rompealmas, Entes umbríos, Mortaja, Pesadilla, Fuegoimpío y la Proyección sí valen.
- La computadora: marca a su presa, usa Mortaja, Horror reptante (desde el 2.º punto de inflexión) y Pesadilla, interrumpe con la
  Persecución si ya tiene a tiro a su presa, susurra, da el Paso sombrío hacia objetivos lejanos cuando no iba a atacar y usa las
  ventanas que le convienen. No usa Filo en la oscuridad, No hay donde esconderse ni sus acciones únicas.

## Círculo Canóptico / Canoptek Circle (`src/data/teams/circulo-canoptico.js`, `src/game/canoptico.js`, `src/ui/canoptico.js`)

Modelos: mod de Steam `3592724257` ("Canoptek Circle KT 25"; sus Combatientes gauss y tesla son los mismos escaneos).

- [x] Fichas de los 5 agentes con la fe de erratas de octubre de 2026; composición fija (1 + 2 + 1 + 1 + 3); opciones de arma
  por agente y como mucho un Aislador transdimensional (`max` en la opción; `agotadas` en `src/game/formacion.js`).
- [x] Nodos de obeliscos como marcadores de la mesa (tipo `nodo`), con su número; matriz dibujada en 2D y 3D.
- [x] Gambito: colocar los 3 nodos en el 1.er PI (en tu territorio) y moverlos hasta 3″ en los siguientes. Si nadie los coloca
  (o es la computadora), se colocan solos al pasar al tiroteo.
- [x] Matriz: Certera 1 y +1 LPA (hasta 3; se pone y se quita según dónde esté el agente); los nodos controlan marcadores de objetivo.
- [x] Ardides: Hiperescudos, Amplificación transdinámica, Drenaalmas, Estallido de escudos y Animar nodos de obeliscos.
- [x] Equipo: Ataúd de nanoescarabajos, Cambiafases y Nodos de obeliscos despiertos.
- [x] Acciones: Perturbación geomántica, Sobrecarga, Sobrecarga craneal, Haz de nanoescarabajos (con la alternativa de la matriz).
- [x] Reglas: Firmeza, Constructo prescindible, Defensa agresiva, Destierro dimensional.
- [x] Repulsión criptogravítica (SUPUESTO: se mira la línea recta hasta el destino), Respuesta nodal (botón Ardides en tu turno),
  Esclavo para el sacrificio (disparo y combate), Manipulador de matriz (acción de 0 PA), Control canóptico (el constructo y el
  Geomante comparten activación; una acción de 1 PA y 2″ como mucho), Brecha molecular (su siguiente movimiento va en línea
  recta), Reanimar (se usa solo, en disparos; luego Correr libre), Escabullirse incesantemente (gambito desde el 2.º PI) y
  Centinela armado.
- [x] Control de nodo de obeliscos: el Geomante puede hacer Asegurar, Saquear y Transmitir en un objetivo que su bando controla y
  que está a 1″ o menos de uno de sus nodos (gancho enRangoMision de src/engine/objetivos.js, usado en src/ui/ops.js).
- [ ] Control de nodo de obeliscos con Operar portillo (escotilla a 1″ o menos de un nodo): cuando exista esa acción.
- [x] Confirmado por el usuario (7-dic-2026): distancia entre nodos de borde a borde; "en la matriz" = la peana la toca;
  "interpuesta" = la línea de centro a centro la cruza; marcador de 1″; ardides de 1 PM.
- [x] Muros (preguntas y respuestas del equipo): la matriz no se mide a través de un muro (dos nodos con un muro entre ellos no
  se unen) y un nodo no se mueve atravesándolo. Solo en Gallowdark (terreno 'wall' con noclimb, sin escotillas). SUPUESTO: las
  escotillas no cortan la matriz.
- [x] La computadora: coloca y mueve sus nodos (cada uno hacia un objetivo distinto), usa Hiperescudos y Amplificación
  transdinámica (guarda 1 PM), Esclavo para el sacrificio y Estallido de escudos (si el golpe lo incapacita o le sobran PM),
  Reanimar y Escabullirse incesantemente. No usa Repulsión, Drenaalmas, Animar nodos ni Respuesta nodal.
- [x] En línea: Control canóptico (y el Rebaño mutante) transmiten el grupo y lo que el constructo recupera.
- [x] Movimientos libres (Reanimar y los de otros comandos) con toques en 2D y 3D; tocar otro agente los omite.
- [x] Probado en el navegador (7-dic-2026): Manipulador, Esclavo, Reanimar con su Correr, Repulsión, Respuesta nodal, Centinela
  armado y la computadora con el Círculo.

## Equipo universal (`src/game/objetos.js`, `src/ui/objetos.js`, `src/ui/objetos-dibujo.js`; 27/12/2026)

- [x] Barricadas ligeras, pesada y portátil, alambre, escaleras, mina, depósito y comunicaciones: colocación con sus reglas, terreno en el motor de rutas y efecto en la partida.
- [x] Todo lo que se coloca en el mapa se confirma o se deja sin gastar nada (`src/ui/colocar.js`).
- [ ] Carga de demolición: abarata la acción de Brecha de la Tumba necrona, que no está en la app.
- [ ] La computadora no lleva equipo ni esquiva minas a propósito. En línea: la Salvación de la portátil y el depósito no se han probado.
- SUPUESTOS: medidas de las piezas; junto a una escalera se escala por 1″ (sin el mínimo de 2″); la portátil solo la mueve su bando; la mina también explota a mitad del recorrido.
- Ponerse en guardia es solo de zonas de pasillos cerrados (Tumba necrona, Gallowdark) y del búnker del complejo Volkus: no hace falta en las mesas de Volkus.

## Zona de aniquilación Armageddon (`scripts/tts-armageddon.mjs`, `src/data/armageddon-*.js`; 01/01/2027)

Etapa A hecha: los seis mapas de 2026 (`a1` a `a6`) se ven y se juegan, **ocultos** (solo con `?mapas=todos`; no están en `MAPAS_OFRECIDOS`).
El búnker está cerrado: bloquea el paso y la vista, y a su techo se sube como a un piso (terreno aventajado, 2,5″). Falta:

- **Guarnecer el búnker**: entrar y salir, una ventana por agente (cuatro como mucho), medir y ver desde la ventana, la salvación por
  cobertura extra, contraatacar primero a través de la ventana y la acción Combatir en búnker.
- **Enrejado** (la ventana sobre el ventilador de la ruina grande): hoy es muro. Debería dejar ver a través a quien esté a 1″ o menos.
- **Foco** (la almena reforzada del búnker): hoy la almena solo es terreno pesado que sobresale del techo.
- Objetos del equipo y marcadores de despliegue: la prohibición de ponerlos a 2″ o menos de la entrada y las ventanas del búnker.
- Piezas pesadas de poca altura (bordes de los restos, tramos bajos de las ruinas pequeñas): son pesadas enteras, como dicen las reglas, así que
  desde el suelo tapan la vista aunque una miniatura asomaría por encima.
- Comparar los seis mapas con las cartas oficiales: no se encontró ninguna imagen de ellas, así que las posiciones son las del mod.
- Para ofrecerlos: sumarlos a `MAPAS_OFRECIDOS` y revisar los textos de «Mapa» que solo hablan de Volkus (`modoMapa` en `src/i18n/es.js`).

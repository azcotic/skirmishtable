# Pendiente

Lo que falta, por prioridad. Actualizado el 23/11/2026. El plan general está en `PLAN.md`.

## 1. Ángeles de la Muerte (Angels of Death): el equipo base

Pasa a ser el equipo principal de la app. Modelos: los azules (Ultramarines, mod `2272196183`).

- [x] Fichas de los 9 agentes (`src/data/teams/angeles-muerte.js`), revisadas contra las fichas.
- [x] Composición: exactamente un líder y 5 agentes; cada uno una vez salvo los combatientes.
- [x] Opciones de arma de los Sargentos, el Tirador Intercesor y el Combatiente Intercesor.
- [x] Arma bólter y regla Astartes (dos Disparar con al menos un arma bólter; +1 PA con la misma arma pesada).
- [x] Ardides de estrategia: Doctrina de combate, Y no conocerán el miedo e Indomitus.
- [x] Tácticas de capítulo (primaria y secundaria, las 8) y Tácticas flexibles. Veterano del Capítulo de los Sargentos.
- [x] Reglas de ficha: Aura de hierro (se aplica sola con el primer dado normal), Guerra según las doctrinas, Capa de camuflaje.
- [ ] Reglas de ficha sin efecto aún: Líder heroico (Capitán), Granadero (faltan las granadas del equipo universal) y la acción Óptica del Francotirador.
- [ ] Móviles: la acción Cargar ya se permite en zona de control, pero la ruta no sale de esa zona (movimiento).
- [x] Sigilosos y Aura de hierro preguntan al jugador (fuera de línea y contra la computadora); en línea se aplican solas. Las habilidades con ventana se declaran en los datos del agente (`habilidades`, ver `habilidadesDe` en `src/ui/ardides.js`).
- [x] Ardides de tiroteo del Aquelarre Disforme y de los Ángeles de la Muerte con ventana (`src/game/disparadores.js`, solo fuera de línea). Faltan los de la Garra Némesis (fotos).
- [x] Pantalla de elección de equipo (paso `equipo0/1` de inicio.js, `src/game/equipo.js`): hasta 4 opciones, facción y universal mezcladas, sin repetir. La computadora no lleva equipo. Pergaminos de hechicería listos. Del equipo universal solo se elige: falta darle efecto (granadas, marcadores, pasivos) y el equipo de la Garra Némesis.
- [ ] Color del capítulo: que cada jugador elija el color, girando el tono azul de las texturas.
- [ ] Validar en el teléfono que los modelos azules se vean bien.

## 2. Reglas generales

- [x] Ardides de estrategia del Aquelarre Disforme: descripción y efecto.
- [x] Ardides de tiroteo: salen en una ventana en su momento; el botón manual "Ardides" queda de respaldo.
- [ ] Ponerse en guardia, acciones psíquicas y acciones de misión.
- [ ] Misiones: operación crítica y táctica, y puntos por objetivos. Hoy solo puntúa sola la operación de bajas.
- [ ] Vuelo inmaterial: no impedir atravesar una escotilla abierta.
- [ ] Apéndice mutante y Cazadores de reliquias: sin efecto hasta tener acciones de misión y marcadores. Flujo temporal y Pergaminos de hechicería también pendientes.
- [ ] Opciones de arma con límite por comando (por ejemplo, una pistola de llamas disformes en el Aquelarre Disforme).
- [ ] El modelo 3D según el arma elegida.
- [ ] `tests/unit/link.test.js` falla desde antes de estos cambios (ida y vuelta de un enlace de partida).

## 3. IA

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
- [ ] Portador del icono: necesita marcadores en la mesa.
- [ ] Costo en PM de los ardides: las cartas no lo muestran; hay 1 PM para todos (`COSTE_ARDID_PLAGA`, "confirmar costo").
- Supuestos: la ficha de Veneno no se retira hasta que el agente queda incapacitado; el territorio rival (Icono del contagio) es la mitad de la mesa más cercana a la zona de descenso enemiga; Lentos y mortíferos cuenta "no se movió" como no haber hecho ninguna acción de movimiento; Bendición del Abuelo no se aplica en línea; Final ponzoñoso se ofrece tras cualquier tirada o acción que incapacite a un Marine de Plaga (no hay ventana en línea ni para la computadora); Nube de moscas y Nurgletes no viajan en partidas en línea.

## Orkomandos (`src/data/teams/kommandos.js`, `src/game/kommandos.js`, `src/ui/kommandos.js`)

Fuente: reglas de equipo en español (junio de 2026). Comando de Steam `3348911404` ("Ork Kommandos"), nombre oficial: Orkomandos.

- [x] Fichas de los 11 agentes, composición (1 Noble + 9 selecciones, solo el Orkorraso se repite), opciones de arma del Noble.
- [x] Degolladorez, La hora de laz tortaz, Apoyo (¡Manoz a la obra! y Ezkuchadme), ¡Dakka a toda mecha!, Ezkurridizo, Eztúpido, Prescindible (solo operación de bajas), ¿Ez lo mejor ke zabez hazer?, Posición oculta, Ráfaga 0″ del Achicharrador.
- [x] Ardides: ¡Dakka! ¡Dakka! ¡Dakka!, ¡Waaagh!, Ezkondidoz, Zolo ez un razguño, Aztutoz pero brutoz y No te parez.
- [x] Equipo de facción: Rebanadoraz, Dinamita, Arpón y Culata plegable.
- [ ] Marcadores de mesa (`src/game/marcadores.js` solo es el modelo): Abrir brecha (Orkoriete; marcador de Brecha), Tengo un plan, chavalez (Teleko), fichas de Explosivos, Dinamita y Arpón de la guía de fichas.
- [ ] Gancho pa' trepar (Kanijo): redesplegar junto a un punto visible de un elemento de terreno.
- [ ] Garrapato Bomba: Explosiva* (disparar en zona de control, siendo él mismo el blanco principal) y ¡Bum! (disparo libre al quedar incapacitado). Prescindible: falta su efecto en misiones y condiciones de victoria.
- [ ] Kachivachez táktikoz (Orkorraso): granadas de humo y aturdidora una vez por punto de inflexión sin contar para los límites del equipo.
- [ ] Ardides ¡Sssshhhh! (Correr libre fuera de activación) y ¡Machakazloz! (Combatir libre al final de la fase de tiroteo): se pueden elegir, no hacen nada aún (la descripción lo avisa).
- [ ] No te parez solo se ofrece al activarse, no cuando el LPA cambia a mitad de la activación de otro agente.
- [ ] En línea: Apoyo, ¡Dakka a toda mecha!, Posición oculta y el reparto de equipo de facción no viajan en el protocolo.
- Supuestos a confirmar: costo de los ardides, 1 PM (`COSTE_ARDID_KOMMANDOS`; las cartas no lo muestran); Garrapato Bomba y Kanijo cuentan como media selección cada uno (la nota de la tarjeta no dice cuáles); orden de los tres perfiles del Akribillador pezado (oculto, inmóvil, barrido); Degolladorez conserva la orden de ocultarse al Cargar (la app normalmente la cambia a trabarse); Ezkondidoz quita el dado más bajo de los tirados; el nombre en español del Kanijo es "Kanijo Komando" (nombre de la tarjeta; la lista de composición dice "Kanijo").

## Expoliagores Impíos / Fellgor Ravagers (`src/data/teams/fellgor.js`, `src/game/fellgor.js`, `src/ui/fellgor.js`)

- [x] Fichas de los 11 tipos de agente (Cuernoférreo y 10 más; Combatiente repetible), opciones de arma del Cuernoférreo y del Combatiente, composición de 10 selecciones, los 8 ardides, el equipo de facción y las reglas de arma Cazacabezas*, Cazador sensorial* y Golpes demoledores*.
- [x] Furia asesina en el motor (`resolverDisparo`, `danarVida`, `danarAgente`): ganar la ficha en lugar de caer, lesionado, sin ocultarse, sin acciones únicas (salvo Golpe circular), incapacitación por golpe crítico, segundo golpe normal, daño crítico al disparar, daño normal de 2 dados y al terminar su activación o reacción.
- [x] Reglas de ficha: Furia del guerrero, Dones tóxicos, A latigazos, Golpes demoledores, Cazador sensorial, Cazacabezas, Berserker (no dispara), Campeón (dos Combatir), Salvaje, Filos giratorios, Gong de guerra, Astuto, Tañido de gong, Golpe circular, Incitar furia, Rejuvenecimiento apoplético.
- [x] Ardides: Temperamento violento, Emboscada, Disparos desgarradores, Determinación temeraria, Rabia salvaje, Furia animal; equipo: Adornos de bronce, Marcas sangrantes, Sello del Caos, Pintura de guerra.
- [ ] ¡Al ataque! (gambito del Cuernoférreo): la app aún no tiene gambitos.
- [ ] Torbellino de cuchillas (Flujogrey): necesita mover atravesando zonas de control enemigas y dañar a quien se cruza.
- [ ] Ataque contundente (Portalacras): Combatir y Disparar gratis encadenados, con disparo en zona de control.
- [ ] Capa de oscuridad (Chamán): hay que poder cambiar quién es un blanco válido (`shots.js`).
- [ ] Bomba de viruelas (Putrecuerno): granadas aturdidoras sin gastar los usos del comando y daño extra con el chequeo de aturdimiento.
- [ ] Portaicono (Pena de Muerte), LPA 1 de la Furia asesina para controlar marcadores y el sobrecosto de PA del Berserker al recoger marcador o en acciones de misión: necesitan marcadores en la mesa.
- [ ] Asalto despiadado (Carga libre de hasta 3″) e Impulso sangriento (activar otro agente a continuación): aparecen en la lista de ardides pero sin efecto automático.
- [ ] Para el rival, el Expoliagor que gana una ficha cuenta como incapacitado (puntos de la operación de bajas): hoy la operación solo cuenta los que caen de verdad. Tampoco se incapacita a los que tengan ficha al terminar la batalla.
- [ ] Todas las ventanas nuevas (Temperamento violento, Emboscada, Marcas sangrantes, Sello del Caos, Filos giratorios, Salvaje, Gong de guerra y las tiradas de Golpe circular, Rejuvenecimiento y Cazacabezas fuera de la tirada) son solo fuera de línea; en línea la Furia asesina sí viaja con el disparo y el combate.
- [ ] Modelo 3D del Combatiente: el mod de Steam (`3464059773`) no trae un modelo para él.
- Costo en PM de los ardides: las cartas no lo muestran; hay 1 PM para todos (`COSTE_ARDID_FELLGOR`, "confirmar costo").
- Supuestos a confirmar: con la ficha ganada, el agente queda con 1 herida (el texto no dice cuántas); Emboscada y Determinación temeraria siguen la fe de erratas (la carta impresa es la versión anterior); en Disparos desgarradores, "ese primer agente amigo" es el que dispara ahora; en Gong de guerra no cuenta el propio Pena de Muerte; en la regla de facción la acción del Vándalo se llama "Golpe de barrido" y en su hoja "Golpe circular" (se usa el de la hoja); un golpe cuenta para el "segundo golpe normal" solo si hace daño; Cazador sensorial usa un crítico si te queda alguno; Filos giratorios se ofrece siempre antes del primer dado y con la computadora se usa solo; Incitar furia no afecta a Putrecuerno (ignora cambios de LPA).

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
- [ ] Pendientes: Repulsión criptogravítica (cobrar 1″ al entrar en la matriz), Respuesta nodal, Esclavo para el sacrificio,
  Manipulador de matriz, Control canóptico, Brecha molecular, Reanimar, Escabullirse incesantemente, Centinela armado y Control
  de nodo de obeliscos.
- [ ] Supuestos a confirmar: distancia entre nodos de borde a borde; "en la matriz" = la peana la toca; "interpuesta" = la línea
  de centro a centro la cruza; los muros aún no cortan la matriz; tamaño del marcador (1″); coste de los ardides (1 PM).
- [ ] La computadora no usa los ardides ni mueve los nodos.

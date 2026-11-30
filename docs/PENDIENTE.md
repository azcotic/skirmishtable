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

# Plan del modo «Aprender a jugar»

Escrito el 29/12/2026 a pedido del usuario. Estado: **aprobado; hechas la 1.46 (lecciones 1 a 4) y la 1.47 (5 a 11); hechas también las últimas (1.49)**. El bloque «La partida» quedó con seis: turnos y reaccionar, operación crítica, operación táctica, asesinato y primaria (las tres formas de puntuar, a pedido del usuario), dónde mirar la misión y las reglas, y la batalla final (`libre`: 3 contra 5, dos puntos de inflexión, contra la IA; se prueba aparte). La 1.48 añade catorce lecciones avanzadas pedidas por el usuario: seis con los Orkomandos (Degolladorez, armas Silenciosas, Garrapato Bomba y equipo universal: granadas, humo, depósito y mina) y cuatro con los Mántifex (Túnel, Muerte desde abajo, Emboscada subterránea y su equipo de facción) y cuatro con el Círculo Canóptico (matriz de nodos, escudos, Control canóptico y Reanimar). Objetivo del usuario: que se pueda probar cada facción; siguen los demás comandos, una lección por cada uno. No cuentan para dar por terminado el tutorial (`avanzada`). Para comprobarlas: `node scripts/recorrer-tutorial.mjs`. Sustituye a §2.5 de `PLAN-2.0.md`.

## Qué es

Un menú con 15 lecciones cortas. Cada una abre el mapa con una escena preparada, dice qué hacer paso a paso, **solo deja hacer eso**, celebra
al terminar y devuelve al menú. Siempre **Ángeles de la Muerte contra Orkomandos**. El orden es: primero mover y combatir, después los ardides,
luego disparar y al final la partida completa.

Reglas de diseño:
- **Una idea por lección**, de 3 a 7 pasos. Se aprende tocando: ningún paso es solo leer, salvo el cierre.
- **Mensajes de dos líneas como mucho**, con el término oficial resaltado la primera vez que sale.
- Se usan los botones y las pantallas **reales** del juego, no copias: lo aprendido sirve tal cual en la partida.
- Los dados de las lecciones están **preparados**, para que salga lo que se explica. La lección lo dice («dados preparados»).
- No se puede perder ni quedar atascado: siempre hay Repetir paso y Salir.

## Las 15 lecciones

| # | Lección | Escena | Qué hace el jugador | Qué aprende |
|---|---|---|---|---|
| | **1 · Mover y combatir** | | | |
| 1 | Tus primeros pasos | Un Intercesor de Asalto solo | Se mueve en tres turnos: dos a un punto marcado y el tercero a donde quiera dentro del azul | Seleccionar, Reposicionarse, confirmar, Fin, el alcance |
| 2 | Más lejos | El mismo, con un punto a más de 6″ | Se Reposiciona y Corre en un solo gesto, y lo Revierte | PA, coste de cada acción, deshacer un error |
| 3 | ¡A la carga! | Un Orkorraso cerca | Carga hasta quedar pegado | Cargar (2″ más), zona de control, quedar trabado |
| 4 | Espada en mano | Ya trabados | Combate y golpea hasta incapacitarlo | Dados de ataque, éxito, crítico, daño y heridas |
| 5 | Golpear o bloquear | Contra el Noble, que pega fuerte | Bloquea su crítico y luego golpea | El rival también golpea, bloquear, estar lesionado |
| | **2 · Los ardides** | | | |
| 6 | Tu primer ardid estratégico | Antes de una carga | Gasta 1 PM en **Doctrina de combate** (asalto) y repite un dado al combatir | PM, fase de estrategia, el efecto dura el punto de inflexión |
| 7 | Ardid de tiroteo | Una carga contra un orko sano | Usa **Asalto de choque** cuando la app lo ofrece | Se usan en el momento justo; diferencia con los estratégicos |
| | **3 · Disparar y cubrirse** | | | |
| 8 | Fuego a discreción | Un Intercesor y un orko al descubierto | Apunta y dispara | Blanco válido, línea de visión, ataque contra defensa |
| 9 | Que no te vean | Un muro y dos orkos que disparan | Elige ocultarse y prueba dos sitios: uno de lado y otro detrás | Órdenes, cobertura: el muro va **entre los dos** (usa el aviso «Te disparan…») |
| 10 | Busca el ángulo | Un orko oculto tras un muro | Se abre hacia un lado y dispara | Rodear anula la cobertura; es lo que hace el rival |
| 11 | Salvar el pellejo | Le disparan a un marine | Usa **Fisiología transhumana** y ve **Repetición de mando** | Ardides al defender, salvación, dado de cobertura |
| | **4 · La partida** | | | |
| 12 | Uno tú, uno yo | 2 contra 2 | Activa por turnos y usa una reacción | Activaciones alternas, apostado y usado, reaccionar |
| 13 | Ganar la batalla | Objetivos a la vista | Ocupa uno y disputa otro | Controlar objetivos, LPA, PV. No gana quien más mata |
| 14 | Piensa como un orko | Cambias de bando | Carga oculto con **Degolladorez** tras usar **¡Waaagh!** | Cada comando tiene sus reglas y dónde leerlas |
| 15 | Batalla final | 3 marines contra 5 orkos, 2 puntos de inflexión | Juega libre, con pistas si las pide | Todo junto. Al acabar: «Jugar una partida completa» |

Queda para una segunda tanda, si gusta: granadas y Área, alturas y saltos, puertas de Volkus, equipo, misiones y túnel de los Mántifex.

## Cómo se ve

**Menú (`Aprender`):** cuatro bloques con título, y cada lección como una placa grimdark con número, nombre, una línea y su sello: pendiente,
siguiente (dorada y con brillo) o superada (calavera dorada). Barra de progreso arriba. **Ninguna está bloqueada**: se puede saltar a la que se quiera.

**Dentro de la lección:**
- **Sin velo** (el usuario lo pidió tres veces: oscurecía el mapa). Una flecha dorada que rebota y un aro que late señalan lo que hay que tocar: ficha, punto del mapa o botón. Los botones que no se usan en el paso quedan en gris.
- **Mensaje** con el retrato del Sargento (del mismo origen que los demás retratos, con respaldo propio) y puntos de progreso. Se pone arriba o
  abajo, donde no tape el hueco.
- **Fantasma de dedo** solo cuando se puede tocar cualquier punto de una zona, si pasan 4 segundos sin tocar.
- Se oculta lo que esa lección no usa: marcador, registro, regla, menú, sombras de visión. Cada pieza aparece cuando se enseña y se queda.
- La cámara se acerca al trozo de mapa de la escena.
- Tocar fuera no hace nada malo: la flecha y el aro dan un salto y vibra corto.
- **Cierre:** «Lección superada», una frase con lo aprendido, y Siguiente / Menú / Repetir.

Siempre a la vista: Salir (✕) y Repetir paso. Vista 2D por defecto. Con movimiento reducido, sin latidos ni fantasma.

## Cómo se construye

| Pieza | Archivo | Qué hace |
|---|---|---|
| Lecciones | `src/tutorial/lecciones.js` | Solo datos: mapa, encuadre, agentes, dados y pasos `{ texto, foco, permite, hecho, dados }` |
| Guion | `src/tutorial/guion.js` | Monta la escena, avanza al cumplirse `hecho`, repite el paso desde una copia del estado, limpia al salir |
| Velo y mensaje | `src/ui/tutorial.js`, `src/tutorial.css` | Hueco iluminado, mensaje, fantasma, cierre |
| Menú | `src/ui/aprender.js` | Lista y progreso (`localStorage`) |
| Textos | `src/i18n/es.js`, `T.tutorial` | Todo lo que se lee |

Puntos delicados, por orden de riesgo:
1. **Permitir solo lo del paso.** Se filtran los toques antes de que lleguen al juego (fase de captura) y, en el mapa, solo vale cerca del punto
   marcado, que además se ajusta al sitio exacto. También hay que frenar teclado y gestos.
2. **Dados preparados.** Hoy `d6` sale de `src/engine/dice.js`, pero hay tiradas sueltas en otros archivos (`lobos.js`, `vespid.js`, objetos). Hace
   falta un único punto donde el guion ponga los valores, sin tocar el reparto justo de dados en línea.
3. **El rival guionizado.** El orko hace lo escrito (mover, disparar, golpear) sin pasar por la IA. Solo la lección 15 usa la IA real.
4. **No tocar la partida guardada.** Mientras dura una lección no se guarda, y al salir la partida anterior sigue ahí.
5. **Pantallas de fase, avisos y ofertas de ardides** que se abren solas: en cada lección solo salen las que pide el guion.
6. **Cambios futuros de la interfaz** pueden romper un paso. El foco apunta a nombres estables (`data-…`) y un script recorre las 15 lecciones solo.

No se añaden pruebas unitarias: se comprueba con ese recorrido automático y capturas a 412 y 360 px de pie y a 785×412 acostado.

## Entregas

| Versión | Trae | Se da por buena cuando |
|---|---|---|
| **1.46** | Menú, velo, guion y lecciones 1 a 4 | El usuario las hace en su teléfono y aprueba el estilo. **Aquí se corrige el rumbo** |
| **1.47** | Lecciones 5 a 11: bloquear, ardides, disparo y cobertura | Recorrido automático completo y visto bueno |
| **1.48** | Lecciones 12 a 15 e invitación en la portada la primera vez | Alguien que nunca ha jugado termina la lección 15 sin ayuda |

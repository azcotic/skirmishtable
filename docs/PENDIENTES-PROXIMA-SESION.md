# Pendientes para la próxima sesión

Estado al 2026-11-30. Todo lo hecho hasta aquí está en `main`. Lee también `docs/PENDIENTE.md` (Ángeles de la Muerte y notas anteriores) y `docs/PLAN.md`.

## Qué ya está hecho (para no repetirlo)

- Motor de disparadores y ventana de ardides (`src/game/disparadores.js`, `src/ui/tirada.js`), solo fuera de línea.
- Aquelarre Disforme: ardides de tiroteo, equipo de facción (balas, armas faucesdaemónicas, túnicas, pergaminos), Dones de Tzeentch, acciones únicas psíquicas y habilidades de los Rúbrica y Tzaangor.
- Ángeles de la Muerte: ardides de tiroteo y equipo de facción (sellos, relicarios, escudos, auspex).
- Pantalla de elección de equipo del comando (`src/game/equipo.js`, paso `equipo0/1` en `src/ui/inicio.js`): hasta 4 opciones, mezclando facción y universal, sin repetir.
- Selección con ratón en 2D al soltar el botón; aviso claro del sobrecoste del segundo disparo pesado de un Astartes.
- Pruebas e2e por grupos (`npm run test:e2e:<grupo>`).

## 1. Datos que faltan (necesito que los pases)

- [ ] **Garra Némesis:** fotos de sus 4 ardides de tiroteo y de su equipo de facción.
- [ ] **Aquelarre Disforme:** la hoja de equipo con las armas que elige cada Hechicero (pistola bólter infierno o de llamas, bastón o khopesh).
- [ ] **Equipo universal:** confirmar con el libro de reglas:
  - si la barricada pesada y la portátil son "una u otra" o opciones separadas (hoy están separadas);
  - si existe una quinta opción de equipo con la habilidad "Equip" (hoy no está implementada).

## 2. Equipo universal: darle efecto (hoy solo se puede elegir)

Texto de las 11 opciones en `src/i18n/es.js` (`T.equipo`), catálogo en `src/game/equipo.js` (todas con `pendiente: true`).

- [x] **Granadas** (hechas en `src/game/granadas.js`; perfiles y efectos de humo/aturdidora marcados como supuestos en ese archivo, confirmar con el libro):
  - Granadas especiales (2 a elegir entre humo y aturdidoras): acciones únicas de 1 PA; el comando solo las usa tantas veces como las elegidas.
  - Granadas explosivas (2 a elegir entre frag y perforantes): armas a distancia, con el mismo límite de usos.
  - Granadero (regla de ficha de los Ángeles): depende de estas granadas.
- [ ] **Marcadores en la mesa** (colocar antes de la batalla, controlar, quitar): depósito de munición, aparato de comunicaciones, minas, barricadas ligeras (2), barricada pesada, barricada portátil (con la acción Moverse con barricada), escaleras (2) y alambre de púas.
- [ ] **Reglas pasivas y sueltas:** carga de demolición (Brecha cuesta 1 PA menos, una vez por batalla).

## 3. Cosas que esperan a los marcadores o a las misiones

- [ ] Flujo temporal (acción única psíquica, hoy marcada como pendiente).
- [ ] Apéndice mutante (Don de Tzeentch): sus dos efectos son sobre marcadores y acciones de misión.
- [ ] Cazadores de reliquias y Portador del icono.
- [ ] Acciones de misión en general.

## 4. Límites actuales que conviene levantar

- [ ] **En línea:** ventanas de ardides y de equipo, y efectos que duran, no se sincronizan entre navegadores (el usuario dijo "luego vemos eso").
- [ ] **La computadora:** no recibe ventanas ni equipo, y no aplica Autómata hechizado en sus propias activaciones.
- [x] **Túnicas arcanas:** ya actúan en disparos y en combate (golpe crítico, también al contraatacar); confirmar el supuesto con las reglas.
- [ ] **Reglas de ficha sin efecto:** Líder heroico (Capitán de los Ángeles) y la acción Óptica del Francotirador.

## 5. Verificación que falta

- [ ] Revisar todo en el navegador (teléfono, tablet y escritorio): ventanas de ardides, pantalla de equipo, acciones únicas.
- [ ] Correr `npm run test:e2e` con todo mezclado.
- [ ] Confirmar con ratón que un clic ya selecciona la ficha en 2D.
- [ ] `tests/unit/link.test.js` falla desde antes de estos cambios (comparación de la partida compartida); arreglarlo.
- [ ] A veces fallan 3 tests de `tests/unit/unicas.test.js` solo cuando la máquina va cargada; pasan al repetirlos.

## Notas de trabajo

- Los textos en español neutro con tuteo, nunca voseo (ver `CLAUDE.md` global).
- Reglas escritas con nuestras palabras; no copiar texto de las cartas.
- Cuando algo esté listo, se une a `main` y se sube (el `CLAUDE.md` del proyecto lo permite cuando el usuario lo pide).

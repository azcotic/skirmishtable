# La campaña del Red Terror (contra el entorno)

Menú principal → Campaña del Red Terror. Tu comando contra ANJ (agentes no jugador) que se mueven con un mazo de cartas.
Fuente de las reglas: pack oficial de GW «Joint Ops: Terror on Devlan» (inglés, mayo de 2026). Historia, personajes y diálogos, propios.

| Archivo | Qué hay |
|---|---|
| `src/pve/datos.js` | Perfiles y armas de los ANJ, y qué hace cada carta en cada misión |
| `src/pve/anj.js` | Reglas sin DOM: mazo, comportamientos (cazar y acechar), dónde cabe y hacia dónde va, resultado |
| `src/pve/juego.js` | El turno de los ANJ, Escanear y Escapar, la misión a la vista y el final |
| `src/pve/dialogo.js`, `campana.js`, `campana.css` | Diálogos, carta, tarjeta final y menú de misiones |
| `src/pve/mapas.js` | Trazados de las misiones con las piezas de Volkus |
| `src/pve/modelos.js` | Enlaces a los modelos (Steam, mod 3409303706), con la textura reducida por el propio servidor |
| `T.campana` en `src/i18n/es.js` | Todos los textos |

El estado va en `tray.pve` (se guarda y se deshace con la partida). Los turnos: `turnoPropio` en `src/ui/turno.js`.

## Hecho
| Episodio | Misión oficial | Lo suyo |
|---|---|---|
| 1. Conoce a tu enemigo | 3 | Escanear, Escapar |
| 2. La guarida de la bestia | 4 | Buscar (mazo de Búsqueda), guaridas, Enjambre de Devoradores |
| 3. Al descubierto | 5 | Zonas con emboscada, fichas de Regeneración, Acorralado |

Las cartas que empiezan en otro mazo están en `pve.aparte`; al descartarse (`pve.fuera`) entran al barajar. Mientras ninguna despierte al Red Terror,
este cuenta como usado (si no, el punto de inflexión no acabaría).

**Dificultad** (`DIFICULTADES` en `datos.js`): Oficial, Difícil (la inicial) y Pesadilla. Usa las dos palancas del pack (más ANJ cada vez que se despliegan y
más heridas del Red Terror, de 5 en 5) y dos cosas propias: termagantes desde el principio en el episodio 1 y, en Pesadilla, armas Equilibradas y
el Red Terror no se retira tras hacer caer a alguien.

## Falta
- Misiones 1 y 2 (irían como prólogo), 6 a 9, y el orden de la campaña según ganes o pierdas (perder la 4 lleva a la 6; ganar la 5, a la 7).
- Jugarla entre dos (cooperativo).

## Simplificaciones
- Escapar es un botón que sale al llegar al borde, en vez de cruzarlo.
- Los escombros que el Red Terror aparta siguen dibujados debajo de él.
- Los Termagantes eligen el mejor sitio con la misma inteligencia de la computadora, limitada a su lista de acciones; se miran a fondo solo
  los tres que más prometen (en el teléfono, mirar a diez era lento).
- Episodio 2: la batalla termina sola al cumplirse la victoria, sin preguntar si quieres seguir.

## Episodio 4: La última cacería (misión oficial 7, 1.58.0)
Cierra la historia. El Red Terror sale cuando alguien queda a 2″ del foso; cada ficha de Regeneración le quita 1D6+4 heridas para siempre y deja sacar una carta ya jugada del mazo (nunca la 1 ni la 13); con la 13 tiene 1 PA más y combate dos veces. Al quedarse sin heridas máximas, muere y se gana. Quedan sin hacer las misiones oficiales 1, 2, 6, 8 y 9.

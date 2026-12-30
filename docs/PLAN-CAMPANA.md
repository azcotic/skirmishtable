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
Misión 3 (Conoce a tu enemigo), el Red Terror completo y los Termagantes.

## Falta
- Misiones 1, 2 y 4 a 9, y el orden de la campaña según ganes o pierdas. El Enjambre de Devoradores ya tiene perfil y modelo, pero sale
  desde la misión 2 y le falta su comportamiento.
- Jugarla entre dos (cooperativo) y dificultad (más o menos ANJ, heridas del Red Terror).

## Simplificaciones
- Escapar es un botón que sale al llegar al borde, en vez de cruzarlo.
- Los escombros que el Red Terror aparta siguen dibujados debajo de él.
- Los Termagantes eligen el mejor sitio con la misma inteligencia de la computadora, limitada a su lista de acciones.

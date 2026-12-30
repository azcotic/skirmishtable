# Guía para programar el juego (léela antes de tocar la interfaz, la mesa o las animaciones)

Hace las veces de «skill» del proyecto: lo que un desarrollador senior de juegos tácticos para el teléfono aplicaría aquí. Es
corta a propósito. Las reglas de licencia, idioma, git y pruebas están en `CLAUDE.md`; el plan actual, en `docs/PLAN-2.0.md`.

## 1. El teléfono manda
- Diseña y mide primero a 390×844, con el dedo y CPU lenta (`npm run rendimiento`). El escritorio viene después.
- Presupuesto: ≥ 30 fps al mover la cámara, 0 cuadros con la mesa quieta y ninguna tarea > 100 ms durante la partida.
- Nada se dibuja «por si acaso». La mesa 3D dibuja a demanda (`requestRender`); una animación pide cuadros solo mientras dura
  y luego se calla.
- Los números de calidad salen de `src/view3d/calidad.js` (Baja / Media / Alta). No inventes otros.
- El trabajo pesado (parsear modelos, reducir mallas o texturas, pensar la IA) va en un Web Worker incrustado
  (`?worker&inline`). **Nunca `import()` dinámico** en código de la app: en producción falla en silencio.
- Lo que se descarga o se calcula una vez se guarda (IndexedDB o Cache API) y no se vuelve a calcular.

## 2. Sensación de juego (game feel) en un táctico por turnos
Cada acción del jugador tiene **anticipación → acción → reacción**, corta (150–400 ms) y siempre saltable:
- **Seleccionar:** aro que pulsa en el agente, su alcance sombreado y vibración corta (`navigator.vibrate(10)`, desactivable).
- **Mover:** el agente recorre la ruta con aceleración y frenada (*ease-in-out*), nunca salta al destino; la cámara lo acompaña
  si sale de la pantalla.
- **Disparar o combatir:** fogonazo o golpe, trazado hasta el blanco, destello en el impactado y número de daño que sube y se
  desvanece. Sacudida de cámara pequeña **solo en los críticos**.
- **Incapacitado:** la ficha se apaga y la miniatura cae o se desvanece; nunca desaparece de golpe.
- **Dados:** breve suspense; críticos destacados en dorado y fallos atenuados; el resumen queda escrito en la tarjeta.
- **Recompensa:** los PV vuelan al marcador; un fin de punto de inflexión o de partida tiene su momento (resumen y «Jugar otra vez»).
- Mantén los efectos baratos: pocos objetos, sin sombras propias y reutilizados (un *pool*). En calidad Baja, versión simple
  (solo destello y número).

## 3. Interfaz que se entiende sin leer el manual
- El tablero ocupa la pantalla. Nada modal encima de la mesa: las decisiones van en la tarjeta junto al agente
  (`src/ui/tirada.js` y `anclaje.js`) y los avisos, en la pila del borde.
- Un toque elige y un segundo toque confirma. Antes de tirar, **vista previa** del resultado (probabilidad de impactar, daño
  esperado y si puede matarlo).
- Botones ≥ 44×44 px y alcanzables con el pulgar. Respeta `env(safe-area-inset-*)` y usa `100dvh`.
- **Jerarquía de botones** (`src/jerarquia.css`): oro macizo solo para lo que lleva adelante (Continuar, Elegir, Usar), uno por pantalla. La opción elegida va con borde de oro encendido y ✓, nunca en oro macizo; lo demás, en bronce oscuro.
- Un botón que no se puede usar dice **por qué** al tocarlo.
- La interfaz no contiene reglas: refleja lo que dicen `src/game` y `src/engine`. Para el estilo visual de HUD y menús, usa
  la skill `threejs-game-ui-designer` si está disponible.

## 4. Miniaturas normalizadas
- Las fichas 2D comparten encuadre y escala: la peana abajo, el cuerpo centrado, mirando al frente
  (`src/data/retrato-encuadres.js`). Si una sale de espaldas, se corrige con el giro de la facción, no con parches por agente.
- En 3D, el modelo se asienta en su peana (sin flotar ni hundirse) y mira hacia su frente.

## 5. Código que se pueda seguir
- `src/engine` (motor, sin DOM) ← `src/game` (reglas, sin DOM) ← `src/ui` y `src/view3d` (pantalla). Nunca al revés: el motor
  expone ganchos y la interfaz se engancha.
- Un archivo, una responsabilidad. Si pasa de ~600 líneas, divídelo por tema (`panels.js` es el ejemplo a no seguir).
- Redibuja solo lo que cambió y agrupa los cambios en un `requestAnimationFrame`, en lugar de llamar a `renderAll()` en todos lados.
- Todo texto visible va en `src/i18n/es.js`, en español neutro con tuteo.

## 6. Verificar como jugador
- Antes de dar algo por hecho: captura a 390×844 y a 1440×900 (Playwright), y **léela**. ¿Se entiende qué pasó y qué toca hacer?
- Mide el antes y el después con `npm run rendimiento` cuando toques la carga, la mesa o la IA.
- No añadas pruebas nuevas por defecto (ver `CLAUDE.md`).

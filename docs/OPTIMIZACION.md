# Optimización: menos cargas a la vista

Medido el 31/12/2026 sobre el build de la 1.56.0 (`npm run build` + `vite preview`), con Playwright y toques reales: 412×785, CPU ×4 más lenta,
4G simulado (9 Mbps, 150 ms), 4 s mirando la portada y menos de 1 s en «Modo de juego». Segunda visita = mismo perfil de navegador reabierto.
Los recorridos completos son de una pasada; el arranque es la mediana de 9 pasadas intercaladas y los toques, de 3.

## Antes y después

| Qué ve el jugador | Antes | Después |
|---|---|---|
| Insignias y retratos listos al abrir el menú de equipos, 1.ª visita | 0 de 20; el último a los 2,6 s | 20 de 20 en el primer cuadro |
| Lo mismo, 2.ª visita | 1 de 20; el resto a los 0,3 s | 20 de 20 en el primer cuadro |
| Tocar «Nueva partida» → pantalla de modo y mapa | 3,8 s con la pantalla congelada | 0,65 s |
| Miniatura 3D del comando del centro, 1.ª visita | 7,2 s después de abrir el menú | 4,9 s |
| Miniaturas 3D ya vistas (centro y vecinas), 2.ª visita | 0,45 s a 1,2 s | en el primer cuadro |
| Primer pintado / portada lista, 1.ª visita | 2,2 s / 3,6 s | 2,2 s / 3,5 s (igual, dentro del ruido) |
| Tocar «Partida rápida» → mapa 2D | 2,0 s | 1,8 s (igual, dentro del ruido) |
| Modelos de Steam guardados al activarse un service worker nuevo | se borraban todos | se conservan |

Si el jugador atraviesa la portada sin pausa, las insignias tardan 2,1 s desde que abre el menú (todavía se están bajando).

## Qué se descarga y cuándo (1.ª visita)

| Momento | Recursos |
|---|---|
| Portada | página 754 KB (2,4 MB sin comprimir), three.js 125 KB, fuentes 88 KB; **ahora también** 20 imágenes de battlekit (969 KB), después de cargar |
| Modo y mapa | nada propio; **ahora** empieza la miniatura 3D del comando del centro (3,7 MB) |
| Menú de equipos | antes, las 20 imágenes; siempre, las miniaturas 3D del centro y sus vecinas (2-4 MB cada una) |
| Formación | iconos del comando y comunes (unos 180 KB) y las miniaturas de los agentes (8 MB en la prueba) |
| Mesa | modelos del mapa y de los dos comandos, de fondo |

En la 2.ª visita no se pide a la red ni una imagen de battlekit: salen de la caché HTTP del navegador.

## Qué se cambió

- `src/ui/precarga.js`: `precargarMenu` baja y decodifica en ratos libres las insignias y retratos (de 4 en 4, prioridad baja, primero el comando
  del centro), dibuja los planos de los mapas y recupera las miniaturas ya guardadas. Sirve con cualquier diseño del menú: basta usar
  los mismos enlaces (`logoDe`, `retratoCirculoDe`). Se detiene al empezar una partida y no baja nada con ahorro de datos o red lenta.
  `precargarFigura` adelanta la miniatura 3D del centro, solo cuando el jugador ya entró a «Modo de juego» o a la campaña.
- `src/ui/miniatura-mapa.js`: los planos se calculan pieza a pieza y no mirando todas las piezas en cada punto. El dibujo es el mismo,
  salvo como mucho el 0,5 % de los puntos, justo en los bordes (redondeo).
- `public/sw.js`: al activarse borraba **todas** las cachés del sitio, también la de los modelos. Ahora solo sus versiones viejas.

**Lo que se probó y se descartó**

- Guardar los logos en el service worker: battlekit no da CORS, así que son respuestas opacas y Chrome cobró 180 MB de cuota por 20 imágenes
  que pesan 1 MB. Además falsearía el «espacio ocupado» de ⚙. La caché HTTP ya cumple, y si se vacía la precarga las repone de fondo.
- `preconnect` a las fuentes: sin mejora medible.

## Con el menú de estandartes (1.57.0)

El menú de equipos cambió a la vez que se hizo esto: mientras llega la miniatura 3D se ve el emblema del comando, así que la precarga baja solo los
emblemas (10 de battlekit; los demás son propios y van en la página) y ya no los retratos redondos. Las vecinas se bajan si el jugador se detiene 2,5 s. Con eso
quedan hechos los puntos 1 y 4 de abajo. Las cifras de arriba son del menú anterior y no se han vuelto a medir.

## Recomendado y no hecho (por beneficio y riesgo)

1. **Mostrar el retrato de battlekit mientras llega la miniatura 3D** en el menú de equipos, en vez de las iniciales y «Cargando miniatura…».
   Es la carga más visible que queda (4,9 s) y el retrato ya está en memoria. Riesgo bajo; toca el diseño del menú.
2. **Montar la mesa por partes al empezar.** «Partida rápida» congela la pantalla unos 2 s. Hay que perfilar `loadMap` y el primer
   `renderAll` como se hizo con los planos. Riesgo medio.
3. **Aligerar el arranque.** Leer y ejecutar la página ocupa una tarea de 1,4-1,6 s, y se repite en cada visita. Lo que más pesa sin comprimir: `ui`
   1.125 KB, textos 409 KB, catálogo de Steam 223 KB. Partir el código exige probarlo bien en Vercel (los trozos aparte ya dieron 404 una vez).
   Alternativa de menos riesgo: pasar los catálogos a JSON y leerlos con `JSON.parse` al usarlos. Ganancia sin medir.
4. **No bajar las miniaturas vecinas hasta que el jugador se detenga** en un comando: entre 2 y 7 MB menos si solo pasa de largo. Riesgo bajo.
5. **Servir three.js desde un solo CDN.** Hoy la portada espera a dos (cdnjs y unpkg); si uno va lento, la app no arranca. Riesgo bajo.

## Animaciones que no paran (1.58.1)
Medido con CPU ×4: las siluetas de la formación latían cambiando `fill`, y eso redibujaba la pantalla 60 veces por segundo mientras se cargaban las figuras (1.450 ms de trabajo cada 2,5 s; quietas, 20-120 ms). Regla: nada de `infinite` con `fill`, `box-shadow` o `filter`; si hace falta llamar la atención, 3 o 4 repeticiones y quieto, o `transform`/`opacity` en un elemento propio. El análisis del despliegue Automático se adelanta a ratos (`adelantarSitios`): el peor tirón de «Auto» pasó de 1.032 a 187 ms.

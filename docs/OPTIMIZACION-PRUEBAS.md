# Optimización de las pruebas unitarias

## Antes y después (equipo con disco duro, Windows, Vitest 5, 12 hilos lógicos, 4 workers)

| | Antes | Después |
|---|---|---|
| Duración de `npm test` | 48-55 s (tests 61 %, import 23 %, transform 15 %) | 11-15 s (tests ~90 %, import+transform ~10 %) |
| Con `VITEST_MAX_WORKERS=2` | no medido | 14,5 s |
| Archivos | 61 | 61 |
| Tests | 688 (3 omitidos: `import.test.js`, necesita guardados de TTS) | 688 |

Causa principal: cada archivo se ejecutaba aislado y volvía a importar y transformar el motor y los datos
(`world.js`, equipos, mapas). Con `isolate: false` (en `vite.config.js`) cada worker reutiliza los módulos ya
cargados. Las 688 pruebas pasan sin cambios, con 4 y con 2 workers, y también con `--pool=threads`
(`forks` por defecto es un poco más rápido).

### Tabla "antes" por archivo (ms de ejecución, con aislamiento; solo los que dominan)

movement 8659 (29 tests), ia-saurios 4216 (2), roster 2925 (13), engage 2269 (12), maps 2167 (16),
replay 1607 (5), link 1430 (5), levels 1371 (13), rules 1316 (12), shots 1247 (36), puertas-editor 1051 (7),
puertas 1046 (9), ia-objetivos 902 (9), threat 766 (9). Los otros 47 archivos suman menos de 5 s.
La mayor parte del tiempo real de esas pruebas es cálculo del motor (rutas, IA), no arranque.

## Qué se eliminó

Nada. Se buscaron duplicados exactos (mismo título repetido, mismas aserciones): los únicos títulos
repetidos (`las 4 opciones salen mezcladas...`, `los nombres de los modelos de Steam...`, `refuses junk...`)
están en archivos de facciones o de protocolos distintos y comprueban datos distintos, así que no son
redundantes. Con la mejora de configuración la meta de tiempo se cumple sin tocar cobertura; podar pruebas
por número sin criterio habría perdido reglas del juego. Los archivos no se fusionaron: con `isolate: false`
el coste por archivo es casi nulo y fusionarlos solo arriesgaba choques de nombres en los imports.

## Pendiente si se quiere recortar más

- `ia-saurios` (4 s, 2 tests): recorre todos los agentes con la IA; se podría limitar a una muestra.
- `movement` (8,6 s): la mayoría es una sola prueba (`v4`) de ~0,7 s y muchas pequeñas; son reglas de movimiento.

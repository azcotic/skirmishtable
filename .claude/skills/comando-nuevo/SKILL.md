---
name: comando-nuevo
description: Cómo añadir un comando (equipo de Kill Team) completo a esta app, o revisar las reglas de uno existente. Úsala al agregar una facción, sus reglas, modelos de Steam o iconos, y al comprobar una regla oficial.
---

# Añadir o revisar un comando

## 1. Reglas: siempre la fuente oficial, no la memoria
- **PDF vigentes de GW en español** (nombres oficiales, reglas y erratas). La lista sale de una consulta:
  `curl -A "<navegador>" -H "Content-Type: application/json" -X POST https://www.warhammer-community.com/api/search/downloads/ -d '{"index":"downloads_v2","searchTerm":"","gameSystem":"kill-team","language":"spanish","hitsPerPage":300}'`
  y cada archivo está en `https://assets.warhammer-community.com/<hits[].id.file>`. Con `"language":"english"` salen los ingleses.
  Las páginas `/es-es/downloads/` dan 404 y los buscadores no encuentran estos PDF: usar la consulta.
- Las **erratas del final del PDF** mandan sobre las cartas. Pueden contradecir la ficha de la primera página: comparar.
- **Wahapedia** (`https://wahapedia.ru/kill-team3/kill-teams/<equipo>/`, con `curl` y agente de navegador; el `fetch` de Node falla) sirve para
  desempatar dudas de redacción.
- Las reglas de ejemplo del usuario valen como pista, pero se comprueban: si no coinciden, se le explica con un ejemplo de mesa.
- Al repo solo van números y explicaciones con nuestras palabras. PDF, textos y capturas, solo en `cache/`.

## 2. Modelos de Steam
- `scripts/tts-teams.mjs`: los mods «Yellowscribed» se leen solos (TEAMS); los demás necesitan un MAPEOS. `npm run tts:teams` regenera el catálogo.
- Si un agente no aparece, puede compartir malla con otro (el script descarta duplicados): asignar la misma variante a los dos nombres.
- Poner las heridas vigentes, no las del mod. Los mods con archivos caídos se descartan solos.

## 3. Dónde se conecta un comando
`src/data/teams/<equipo>.js` (números, composición, recomendados) · `src/data/teams/index.js` · `src/game/<equipo>.js` (reglas sin DOM) ·
`src/ui/<equipo>.js` (ganchos sobre tiradas, ardides y equipo) · `src/game/unicas.js` · `src/game/equipo.js` · `src/ui/panels.js` ·
`src/i18n/nombres.js` y `es.js` · `src/ui/facciones.js` · `src/ui/inicio.js` (COMANDOS_PRUEBA) · `src/data/faccion-insignia.js` · `battlekit.js`.
Modelo más completo: Expoliagores Impíos (`git grep -n "fellgor\|3464059773"`).
Los módulos se importan en círculo: no ejecutar código de otro módulo al cargar; conectarse desde `main.js`, un `wire…` o una lista de ganchos.
En `facciones.js`: su orden (`FACCIONES`), su `TIPO` para las pestañas y su emblema. Si battlekit no tiene su logo (probar `faction_icons/<nombre>.svg`), uno propio en
`src/assets/ui/logo-<prefijo>.webp`: triángulo negro de trazo grueso con un dibujo original. En la campaña, su saludo (`llegan`) y su llegada (`cine.llegada`, `LLEGADA` en `src/pve/cine.js`).
Un nombre de ardid puede repetirse entre comandos («Desaparición Sibilina»): no usarlo como clave única.

Cada objeto de facción sale en la ficha de los agentes a los que sirve: si no es a todos, declararlo en AFECTA (src/game/equipo.js).

## 4. Cómo debe sentirse
- Lo que se coloca o mueve en el mapa se confirma con **Colocar / Volver** (`src/ui/colocar.js`) y no gasta PM ni PA hasta confirmar.
- Ninguna regla actúa en silencio: sello, sonido, vibración o aviso. Las repeticiones las decide el jugador viendo sus dados.
- Las armas de área hacen una secuencia completa por blanco y enseñan el área en el mapa.
- Nada de rayados ni líneas invasivas sobre el mapa. La computadora tiene que poder llevar el comando sin quedarse esperando.

## 5. Iconos
Siluetas blancas sobre negro en hojas de 3×3 (`scripts/siluetas/`), hechas con Stitch; `scripts/ardides-sprites.mjs` las corta y compone. Una habilidad
compartida usa el mismo dibujo. Pedidos cortos: Stitch rechaza los largos o con palabras violentas con un falso «The caller does not have
permission». **Con referencia visual sale mucho mejor:** subir la imagen con `POST https://stitch.googleapis.com/v1/projects/<id>/screens:batchCreate`
(cuerpo en el SDK oficial `@google/stitch-sdk`, upload-handler.js) y llamar a `edit_screens` con DOS pantallas elegidas: la referencia (anatomía) y una hoja
nuestra ya aprobada (acabado; si es floja, se copian sus fallos). La referencia es del usuario y solo guía: pedir poses y escenas nuevas, descartar
lo que salga calcado o con emblemas de GW, y no subirla al repo. El fondo es un patrón por facción (panal T'au, quitina tiránida, espinas drukhari)
con colores por equipo: `FACCIONES` y `RESERVADOS` en `scripts/ardides-sprites.mjs`. Pedirle siluetas rellenas, sin texto y con hueco entre dibujos, y mirar siempre la hoja antes de usarla.

**Armas:** cada arma lleva su dibujo, con la clave `w/Nombre` (sin el modo entre paréntesis) en `HOJAS`; `armas:` si la comparten varios comandos. El modo
(«concentrado», «pesado») lo separa `src/ui/armas.js` y lo enseña en un rótulo. Para el acabado, usar de referencia `scripts/siluetas/armas-1.webp`: armas toscas y
góticas, blanco puro sin grises ni letras, nunca con aire de arma moderna ni con alas o águilas.

## 6. Si se reparte entre agentes
- Un worktree nuevo puede nacer de una versión vieja: lo primero, `git fetch origin && git merge origin/main` y comprobar la versión.
- Dos agentes como mucho con trabajo pesado, cada uno con su puerto. Los iconos los hace uno solo (archivo compartido).
- Revisar capturas y tocar los botones de verdad antes de publicar: lo que un agente da por hecho se comprueba.

## 7. Equipos recomendados
Los comandos de élite se juegan casi siempre con **todos los especialistas**: los 3 recomendados llevan los agentes completos y se diferencian en el
equipo y las opciones. Combatientes repetidos, solo los que hagan falta para completar el número. Si hay varios, cada uno con su miniatura.

## 8. Despliegue Automático (obligatorio en cada comando nuevo)
La opción «Automático», el botón «Auto» del despliegue por turnos y la computadora colocan a los agentes con `src/game/despliegue-auto.js`.
**Ningún comando está terminado sin estos pasos:**
1. **Buscar en el PDF oficial** qué dice de desplegar: «despliega», «desplegar», «zona de descenso», «antes de la batalla», «paso de Desplegar agentes»,
   tanto en las reglas de facción como en la ficha de cada agente y en las erratas. Lo que redespliega DURANTE la batalla (volar, ganchos, portales,
   gambitos) no cambia el despliegue: solo se anota.
2. **Declarar la entrada** del comando en `REGLAS_DESPLIEGUE` (por su id de Steam), aunque sea `{}`:
   `fuera(op)` si un agente puede ir fuera de su zona; `bajo(lista)` si alguno se queda fuera de la mesa; `papel` si el que se deduce de sus armas
   (tirador, cuerpo a cuerpo, líder, normal) no es el bueno; `nota` con la regla y su fuente, en nuestras palabras. Una forma nueva de desplegar
   necesita también su comprobación de legalidad (como `dentroDeEmboscada` en `src/engine/deploy.js`) y que se pueda hacer a mano.
3. **Medir:** `node scripts/medir-despliegue.mjs --comando <nombre>`. Falla si falta la entrada o si alguien queda fuera de zona, encima de otro o
   sobre terreno. «Sin que le disparen» debe quedar muy por encima del reparto al azar, que sale al lado.
4. **Mirarlo:** una captura del resultado de Automático en un mapa de borde corto y otro de borde largo.

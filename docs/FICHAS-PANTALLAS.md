# Fichas de pantallas: selección de equipo

Acordadas con el usuario el 30-nov-2026. Sustituyen a §3 y §4 de `docs/SELECCION-EQUIPO.md` en lo que choquen.
**Regla:** ninguna pantalla se da por terminada sin capturas a 844×390 y a 1376×768, con miniaturas reales (red al CDN
de Steam), comparadas con la referencia del usuario.

## Principios comunes

- **Diseño principal: teléfono horizontal (844×390).** Tablet y PC (≈1376×768) se adaptan después, con el mismo diseño
  y más espacio.
- **Este estilo es el de TODA la app** (pedido del usuario el 30-nov: "si me gusta cómo queda la formación lo quiero en
  toda la app"): primero estas pantallas; después se extiende al HUD, menús y paneles de la partida.
- **Estilo de las referencias del usuario:** paneles oscuros azul-verdosos con marcos de metal oxidado, títulos dorados en
  mayúsculas, elemento seleccionado con borde dorado y brillo verde. Los marcos, calaveras, alas y águila son **nuestros** (pixel art de `scripts/ui-pixelart.mjs` y CSS); nada de
  arte de GW ni de terceros.
- **Nada inventado:** no hay "HP" ni "nivel" en Kill Team. Perfil real: **MOV · SALV · HERIDAS · LPA**. Los textos de
  reglas, con nuestras palabras.
- **Miniaturas:** las imágenes se sacan del modelo 3D de Steam en el navegador (cuerpo entero, fondo transparente) y se
  guardan solo en la caché del navegador. Mientras llegan, silueta gris con el nombre; sin red o con fallo, "Reintentar";
  con ahorro de datos, botón "Ver miniaturas (≈N MB)".
- **Molde "lista + detalle":** las pantallas Equipo y Reglas del comando comparten molde: pestañas y cuadrícula/lista a la
  izquierda; detalle con explicación y acción a la derecha.

## Mapa de pantallas

```
Modo + mapa → Facción (carrusel) → FORMACIÓN ─┬→ Equipo (lista + detalle)
                    │                          ├→ Reglas del comando (Facción · Estrategia · Tiroteo)
                    └→ Reglas del comando      └→ Confirmar → Aviso / guardar → Rival…
```

## 0. Requisito previo: miniaturas que de verdad se generen

Causas halladas (30-nov):
1. `src/i18n/nombres.js` traduce al español los nombres de los modelos al arrancar; `src/data/faccion-insignia.js` los busca
   en inglés → `modeloInsignia()` devuelve null en el navegador (en Node coincide, por eso las pruebas pasaban).
2. Forzando el modelo, la textura no llegó en 60 s y el render salió en blanco.
3. `src/ui/formacion.js` solo lee retratos ya cacheados; nunca baja modelos.

Hecho cuando: captura del retrato de cuerpo entero del Visionario, con textura, generado desde la pantalla de facción.

## 1. Facción (carrusel)

**Para qué:** elegir con qué comando juegas, viendo su miniatura.

```
┌────────────────────────────────────────────────────────────────────────┐
│ ← ELIGE TU FACCIÓN                                        ● ○ ○ ○ ○    │
│                                                                        │
│ ┌──────┐  ╔═════════════════════════════════════╗  ┌──────┐           │
│ │(mini │  ║  (MINIATURA)  │ GARRA NÉMESIS        ║  │(mini │           │
│ │ gris)│  ║   de pie      │ Asesinos de los ...  ║  │ gris)│           │
│ │      │  ║ ▄█████████▄   │ Dificultad · Media   ║  │      │           │
│ │Aquel.│  ║  pedestal     │ Estilo · Sigilo      ║  │Ángel.│           │
│ └──────┘  ║  iluminado    │ Agentes · 6          ║  └──────┘           │
│           ║               │ [📖 Reglas] [ELEGIR] ║                     │
│           ╚═════════════════════════════════════╝                     │
└────────────────────────────────────────────────────────────────────────┘
```

- Tarjeta central grande y seleccionada: miniatura de cuerpo entero sobre pedestal iluminado, nombre, descripción, datos,
  **Reglas del comando** y **Elegir**. Vecinas a los lados, más pequeñas y atenuadas, asomando.
- Deslizar o tocar una vecina la trae al centro (con transición). Flechas en PC.
- Carga: la central primero, luego las vecinas; la imagen entra con fundido. Ver principios para red/fallos.
- Teléfono vertical: la tarjeta central apila miniatura arriba y datos abajo; las vecinas asoman menos.
- Hecho cuando: capturas con miniaturas reales de al menos 3 facciones; vecinas visibles a ambos lados.

## 2. Formación

**Para qué:** armar el equipo (quién va, con qué) y confirmarlo.

```
┌────────────────────────────────────────────────────────────────────────┐
│← FORMACIÓN · Marines de Plaga   [Guardados ▾][Recomendados ▾]  6/6 ✓  │
├─────────────────────────────────────┬──────────────────────────────────┤
│        ▲        ▲        ▲          │ (busto) LUCHADOR · Marine de Plaga│
│      (mini)  (mini)   (mini)        │ MOV 5" │ SALV 3+ │ HER 14 │ LPA 3 │
│     ▄█████▄ ▄█████▄  ▄█████▄        │ ARMAS                            │
│    Campeón Bombard. Conjura.        │  🔫 Pistola bólter            ›  │
│   ▲        ★▲★        ▲             │  🗡 Mayal de corrupción       ›  │
│ (mini)   (LUCHADOR)  (mini)  [ + ]  │ HABILIDADES                      │
│ ▄█████▄  ▄███████▄  ▄█████▄  ▄───▄  │  ✦ Mayal giratorio            ›  │
│ Tirador  Luchador   Combat.  libre  │ ELECCIONES (si las tiene)        │
│                                     │ [📖 Reglas del comando]          │
├─────────────────────────────────────┴──────────────────────────────────┤
│ EQUIPO 3/4 · Sello · Granada de plaga · Estandarte  [Elegir equipo ›] [CONFIRMAR] │
└────────────────────────────────────────────────────────────────────────┘
```

- **Arriba:** desplegables *Equipos guardados* y *Equipos recomendados* (aplicar uno cambia todo); contador de selecciones.
- **Escena:** pedestales isométricos con cada agente de pie y su nombre; el seleccionado con pedestal iluminado y borde
  dorado. Pedestal vacío "+" abre la lista de agentes disponibles; el seleccionado tiene "Quitar". Comandos grandes
  (Orkomandos 10, Saurios hasta 12): pedestales más pequeños y desplazamiento lateral.
- **Panel del agente:** busto, nombre, tipo, perfil; **Armas** que lleva (tocar → detalle: A, Impactar, daño N/C y reglas
  explicadas); **Habilidades** propias (tocar → explicación); **Elecciones** solo si las tiene (único sitio con casillas
  o selección); botón **Reglas del comando**. El detalle se abre en hoja sobre el panel, con "×".
- **Abajo:** solo los nombres del equipo elegido ("Equipo 0/4 · Sin equipo" si nada), **Elegir equipo ›** y
  **Confirmar equipo** (desactivado si la composición no es válida, `validarComando`).
- Desaparecen las pestañas Equipos / Agentes / Habilidades / Equipo de la versión anterior.
- Hecho cuando: capturas con Marines de Plaga, Garra Némesis y Orkomandos (10 agentes) a 844×390 y 1376×768.

## 3. Equipo

**Para qué:** elegir hasta 4 objetos y leer qué hacen.

```
┌────────────────────────────────────────────────────────────────────────┐
│ ← EQUIPO · Marines de Plaga                        Llevas 3 de 4  ●●●○ │
├───────────────────────────────────────┬────────────────────────────────┤
│ [ De facción ] [ Universal ]          │ (icono) GRANADA DE PLAGA       │
│ ┌──────────┐┌──────────┐┌──────────┐  │ De facción                     │
│ │ Sello ✓  ││ Granada ✓││ Munición │  │ Qué hace (nuestras palabras)   │
│ └──────────┘└──────────┘└──────────┘  │ Reparto: ◀ 2 explosivas ▶      │
│                                       │ [   LLEVAR   ] / [  QUITAR  ]  │
├───────────────────────────────────────┴────────────────────────────────┤
│                                                     [ LISTO › ]        │
└────────────────────────────────────────────────────────────────────────┘
```

- Tocar una tarjeta la muestra a la derecha; **Llevar/Quitar** en el detalle. Tope 4, sin repetir; al llegar a 4:
  "Quita uno para llevar este". Reparto de granadas especiales/explosivas dentro del detalle. Lo no programado: "Aún no hace
  nada en la partida". Los cambios se guardan al momento; **Listo** y "←" vuelven a la formación.
- Faltan datos: equipo de facción de Marines de Plaga (explicación provisional).

## 4. Reglas del comando

**Para qué:** consultar las reglas de la facción y sus ardides; elegir solo lo que se elige antes de jugar.

- Mismo molde que Equipo, con 3 pestañas: **Facción** (reglas del comando; aquí se eligen las *tácticas* de los Ángeles de
  la Muerte y el *plan* de los Saurios), **Estrategia** y **Tiroteo** (ardides con su coste en PM, solo consulta, nota
  "Se usan durante la partida").
- Se abre desde la formación y desde la tarjeta central del carrusel (antes de elegir: sin selecciones, solo lectura).
- Faltan datos: ardides de Marines de Plaga; 4 ardides de tiroteo de Garra Némesis → "Aún no tenemos estos ardides".

## Pendiente de fichar

Modo + mapa, Aviso / guardar equipo, flujo del rival (computadora, mismo dispositivo, en línea).

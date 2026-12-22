# Trazo

Un editor vectorial que pinta como un rotulista. Cada línea es una pincelada con luz y sombra, las volutas crecen solas al dibujar y las letras tienen volumen, como en los letreros de las micros de Santiago y el fileteado.

## Qué hace

- **Volutas vivas.** Se arrastra una línea y salen el tallo, los rulos, las hojas y las perlas. Después se puede cambiar la cantidad de hojas, el grosor o la línea, y todo vuelve a crecer.
- **Un solo sol.** Al mover la luz se repintan los brillos y las sombras de todo el letrero.
- **Pinceladas de ancho variable.** Cuatro puntas de pincel, y el grosor se puede ajustar en cada punto de la línea.
- **Letras** en nueve tipografías, que se arquean, se inflan y llevan sombra sólida. También se pueden convertir en puntos editables.
- **Espejo y giro.** Lo que se dibuja se repite hasta 48 veces alrededor de un centro que se puede mover.
- **Lo que se espera de un editor:** capas con grupos, imán con guías y separaciones iguales, pluma, edición de puntos, unir y restar formas, alinear, repartir, deshacer, y exportar a SVG y PNG.
- **Ver cómo se pinta.** Cualquier letrero se puede repetir pincelada por pincelada.
- Los letreros se guardan solos en el navegador. Funciona con dedos en el celular y en inglés con `?lang=en`.

Teclado: `V` mover, `A` puntos, `F` voluta, `B` pincel, `P` pluma, `S` forma, `T` letras, `I` tomar pintura, espacio para desplazarse, `Ctrl+D` duplicar, `Ctrl+G` agrupar, `[` y `]` para el orden, `0` para ver todo.

## Cómo está hecho

| Parte | Dónde |
| --- | --- |
| Curvas de Bézier, ajuste de trazos a mano alzada (algoritmo de Schneider) y espirales de curvatura creciente | [`lib/geo.ts`](src/lib/geo.ts) |
| El pincel: contorno, brillo y sombra calculados como si cada trazo fuera un tubo iluminado | [`lib/brush.ts`](src/lib/brush.ts) |
| Crecimiento de las volutas | [`lib/vine.ts`](src/lib/vine.ts) |
| Sombra sólida de las letras, flores y cintas | [`lib/shapes.ts`](src/lib/shapes.ts) |
| Esmalte: WebGL2 usa el espesor de la pintura para los reflejos, sobre una plancha de zinc | [`lib/enamel.ts`](src/lib/enamel.ts) |
| Dibujo por partes: solo se repinta lo que cambió | [`lib/render.ts`](src/lib/render.ts) |
| Imán y separaciones iguales | [`lib/snap.ts`](src/lib/snap.ts) |
| Los cuatro letreros de muestra, hechos con las mismas herramientas | [`lib/samples.ts`](src/lib/samples.ts) |

El dibujo es Canvas 2D y el mismo cálculo sale como SVG. Las tipografías son de Google Fonts, con licencia OFL. Unir y restar formas usa Paper.js, y leer las tipografías, opentype.js.

## Usarlo

```bash
npm install
npm run dev
```

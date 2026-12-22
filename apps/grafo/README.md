# Grafo

Wikipedia como un móvil de alambre y metal pintado. Cada artículo es una placa que cuelga de sus enlaces, los temas se pintan solos y dos ideas cualquiera se unen con un alambre rojo.

## Qué hace

- **Explorar.** Busca un artículo y la pieza se arma con sus enlaces más importantes. Doble clic en una placa abre los suyos y la pieza vuelve a buscar su equilibrio.
- **Unir dos ideas.** Encuentra el camino de enlaces entre dos artículos, dice si existe otro más corto y muestra alternativas.
- **Leer.** El texto de la pared cuenta qué es el artículo elegido, y al pasar por una placa se ven solo sus conexiones.
- La dirección guarda lo que se ve: `?t=Pulpo`, `?de=Empanada&a=Isaac Newton`, `?lang=en`.

## Cómo está hecho

| Parte | Dónde |
| --- | --- |
| Camino entre artículos: búsqueda desde los dos extremos, exacta hasta dos pasos; con tres, cruza enlaces por lotes y empieza por los artículos más visitados | [`lib/path.ts`](src/lib/path.ts) |
| Peso de cada placa (PageRank) y colores por tema (comunidades de Louvain, con colores que se conservan al crecer) | [`lib/graph.ts`](src/lib/graph.ts) |
| Física propia de resortes y repulsión | [`lib/sim.ts`](src/lib/sim.ts) |
| Sala en WebGL2: placas y alambres instanciados, un solo arreglo de texturas para las fotos, y dos focos con sombras que se ablandan según la distancia a la pared | [`lib/room`](src/lib/room) |
| Cliente de la API de Wikipedia: tres pedidos a la vez, espera cuando se lo piden y no repite preguntas | [`lib/wiki.ts`](src/lib/wiki.ts) |

Las fotos se imprimen como serigrafía a una tinta: al cargarlas se ajusta su tono y el shader deja la pintura de la placa en las luces.

No hay servidor ni claves. La pieza inicial está guardada en `public/pieces` para que aparezca al instante; se rehace con `node scripts/pieces.mjs`.

## Usarlo

```bash
npm install
npm run dev
```

Textos e imágenes de Wikipedia, CC BY-SA.

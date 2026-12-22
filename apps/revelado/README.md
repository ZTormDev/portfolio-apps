# Revelado

Editor de fotos que corre completo en la GPU, con las herramientas de un cuarto oscuro. Las fotos nunca salen del equipo.

- **El lente:** los 18 ajustes son anillos de un objetivo. Se giran arrastrando, con la rueda o con el teclado.
- **Películas:** ocho emulsiones propias, cada una con su curva por canal, mezcla de capas, grano y halo. Cada cartucho muestra la foto actual revelada con esa película.
- **Zonas:** la cuña de grises de 0 a X (el sistema de zonas de Ansel Adams) reemplaza al editor de curvas. Se arrastra un gris para aclararlo u oscurecerlo, y al apuntarlo la foto muestra dónde está ese tono.
- **Tira de prueba:** la foto se divide en siete franjas con distintos valores de un ajuste, para elegir la mejor con un clic.
- **Tapar y quemar:** pincel para aclarar u oscurecer por partes, en pasos de luz, que respeta los bordes de la imagen.
- **Archivos RAW:** abre CR2, CR3, NEF, ARW, RAF, DNG y otros con LibRaw en WebAssembly, y los edita en 16 bits lineales.
- Encuadre con enderezado y proporciones, mezcla de ocho colores, comparación con el original, corrección automática, historial, copiar y pegar ajustes, y exportación a tamaño completo en JPG, PNG o WebP.
- Las ediciones se guardan en el navegador (IndexedDB). Versión en inglés con `?lang=en`.

El fondo de la página es gris 18 %, el neutro con el que se miden las fotos, para no alterar cómo se ven los colores.

## Cómo funciona

1. La foto se sube como textura lineal. Un filtro guiado calcula en baja resolución la base suave de la imagen y la neblina.
2. Un shader aplica balance de blancos (adaptación de Bradford), exposición, luces y sombras sobre la base, curva de tonos, mezcla de color en OKLCH y película.
3. Otro shader agrega enfoque, textura, halo, viñeta y grano medido en milímetros de película, así que se ve igual en la vista previa y en la copia exportada.
4. El histograma y las miniaturas se leen de la GPU de forma asíncrona, sin frenar la imagen.
5. La exportación se revela por partes, para que una foto grande quepa en cualquier GPU.

**Fotos de muestra:** Pablo García Saldaña, Loïc Mermilliod, Olga Stalska, Todd Diemer y Yan Viveros, publicadas como CC0 en [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Images_from_Unsplash).

**Stack:** Next.js 16 · TypeScript · WebGL2 y GLSL sin librerías · LibRaw (WebAssembly) · IndexedDB · Zustand · Tailwind

```bash
npm install
npm run dev
```

`scripts/copy-raw.mjs` copia el worker de LibRaw a `public/raw/` antes de `dev` y `build`. La tipografía grabada es [Routed Gothic](https://github.com/dse/routed-gothic) (OFL).

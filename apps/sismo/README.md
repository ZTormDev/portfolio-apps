# Sismo

Monitor sísmico global: todos los sismos de magnitud 2,5 o más de los últimos 30 días sobre un globo 3D, con repetición en el tiempo.

- **Globo con columnas 3D** (MapLibre GL): la altura crece de forma exponencial con la magnitud y el color indica la profundidad. También hay vista de puntos, mapa de densidad y proyección plana. Las columnas mantienen su tamaño en pantalla al acercarse.
- **Registro del mes** al estilo de un sismógrafo de tambor: cada sismo es una oscilación dibujada en canvas según su magnitud. Las 2.400 trazas se dibujan una sola vez en dos capas fuera de pantalla, así mover el cursor solo copia una porción.
- **Repetición:** reproduce el mes a 6, 24 o 72 horas por segundo, con ondas en los sismos recientes. Contador, estadísticas y lista avanzan junto con el mapa.
- **Ley de Gutenberg–Richter:** curva de frecuencia y magnitud con el valor *b* calculado por máxima verosimilitud (estimador de Aki, sobre M 4,5).
- **Ficha de cada sismo:** profundidad a escala, energía equivalente en TNT, sismos cercanos, reportes de personas y enlace al USGS.
- **En vivo:** consulta el feed cada minuto, incorpora sismos nuevos y magnitudes corregidas, y avisa cuando aparece uno.
- Filtros por magnitud y profundidad, límites de placas tectónicas, enlaces compartibles (`?id=`) y versión en inglés (`?lang=en`).

**Datos:** [USGS Earthquake Hazards Program](https://earthquake.usgs.gov). Placas: PB2002 (Bird, 2003) vía [fraxen/tectonicplates](https://github.com/fraxen/tectonicplates). Mapa base: OpenFreeMap, © OpenMapTiles, © OpenStreetMap. No hace falta API key.

**Stack:** Next.js 16 · TypeScript · MapLibre GL · Canvas 2D · SVG · Tailwind

```bash
npm install
npm run dev
```

`scripts/copy-worker.mjs` copia el worker de MapLibre a `public/` antes de `dev` y `build`.

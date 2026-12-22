# Cielo

Una ventana a cualquier ciudad del mundo: el cielo, las nubes, los cerros y la luz se calculan con el clima, la hora y el relieve reales del lugar.

- **Cielo físico:** dispersión de Rayleigh, Mie y ozono en GLSL. El sol, la luna (con su fase) y 2.557 estrellas están donde corresponde según la fecha y la ubicación, así que los atardeceres, la franja rosada opuesta al sol y la hora azul aparecen solos.
- **Nubes volumétricas:** ray marching sobre ruido 3D generado en la GPU, con acumulación temporal y resolución adaptativa. El umbral sale de la distribución del propio ruido, así que un 40 % de cobertura en el pronóstico cubre cerca de un 40 % del cielo.
- **Relieve real:** un worker descarga teselas de elevación, corrige sus errores (picos falsos, zonas desplazadas) y arma un panorama de 360° con distancia, altitud y normales. Sobre él van la nieve según la isoterma cero, el mar, las sombras de las nubes y las luces de la ciudad.
- **Nombres de los cerros:** solo se rotulan los que de verdad asoman en el horizonte desde ese punto.
- **10 días en una franja:** cada hora está pintada con el color que tendrá su cielo. Se puede arrastrar o reproducir.
- **Lluvia, nieve, niebla y tormentas** con la intensidad del pronóstico, y radar de precipitaciones animado de las últimas dos horas.
- Búsqueda de ciudades, ubicación actual, °C/°F, enlaces compartibles y versión en inglés (`?lang=en`).

**Datos:** [Open-Meteo](https://open-meteo.com) (pronóstico, calidad del aire y búsqueda), [Terrain Tiles en AWS](https://registry.opendata.aws/terrain-tiles/) (elevación), [Wikidata](https://www.wikidata.org) (cerros), [RainViewer](https://www.rainviewer.com) (radar), [d3-celestial](https://github.com/ofrohn/d3-celestial) (estrellas), OpenFreeMap y OpenStreetMap (mapa). No hace falta API key.

**Stack:** Next.js 16 · TypeScript · WebGL2 y GLSL sin librerías · Web Workers · MapLibre GL · Tailwind

```bash
npm install
npm run dev
```

`scripts/copy-worker.mjs` copia el worker de MapLibre a `public/` antes de `dev` y `build`.

# Órbita

Rastreador 3D de satélites en tiempo real: más de 15.000 objetos activos sobre un globo con iluminación real del Sol.

- **Propagación SGP4** de todo el catálogo en un Web Worker (satellite.js). El hilo principal solo interpola entre dos instantes en la GPU, así la escena se mantiene a 60 fps.
- **Globo con shaders propios:** mezcla día/noche según la posición real del Sol, luces de ciudades, reflejo especular en el océano y atmósfera. Los satélites que están en la sombra de la Tierra se ven atenuados.
- **Selección y telemetría en vivo:** altitud, velocidad, posición, periodo, inclinación, apogeo y perigeo. Se dibujan la órbita completa y la traza sobre el suelo, con cámara que sigue al satélite.
- **Pasos sobre tu ciudad:** predicción de las próximas 48 h con elevación máxima, dirección y si serán visibles a simple vista (satélite iluminado y cielo oscuro). Ciudad por búsqueda (Open-Meteo Geocoding) o geolocalización.
- **Control del tiempo:** pausa y aceleración ×10, ×60 y ×300.
- Búsqueda por nombre o número NORAD, filtros por constelación, enlaces compartibles (`?sat=25544`) y versión en inglés (`?lang=en`).

**Datos:** [CelesTrak](https://celestrak.org) (grupo *active*, formato TLE). CelesTrak bloquea a quien descarga el mismo archivo más de una vez cada 2 horas, así que la app lo pide a través de `/api/catalog`, una ruta con `use cache` que lo descarga una sola vez para todos los visitantes. Si falla, usa un respaldo incluido en `public/`. Texturas de la Tierra: NASA Blue Marble y Black Marble.

**Stack:** Next.js 16 · React Three Fiber · Three.js · GLSL · satellite.js · Web Workers · TypeScript · Tailwind

```bash
npm install
npm run dev
```

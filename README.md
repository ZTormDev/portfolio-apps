# portfolio-apps

Proyectos web de [Sebastián Soto](https://ztormdev.vercel.app). Cada carpeta en `apps/` es una app Next.js independiente, con su propio deploy en Vercel.

Todas usan APIs gratuitas y sin API key, así que las demos funcionan sin configurar nada.

| App | Qué es | Datos |
|---|---|---|
| [orbita](apps/orbita) | Rastreador 3D de satélites en tiempo real | CelesTrak |
| [vela](apps/vela) | Terminal de trading cripto en vivo con cuenta demo | Binance (datos públicos) |
| [sismo](apps/sismo) | Monitor sísmico global en 3D con repetición del último mes | USGS |
| [cielo](apps/cielo) | El clima como un cielo simulado en la GPU, con el relieve real de cada ciudad | Open-Meteo, AWS Terrain Tiles, Wikidata, RainViewer |
| [jaque](apps/jaque) | Ajedrez 3D contra Stockfish con análisis, aperturas y partidas célebres | Lichess |
| [revelado](apps/revelado) | Editor de fotos en la GPU con películas, zonas, tiras de prueba y archivos RAW | Fotos de muestra CC0 |
| [grafo](apps/grafo) | Wikipedia como un móvil de alambre y metal: explora temas y une dos ideas | Wikipedia |
| [pulso](apps/pulso) | Caja de ritmos que teje lo que suena, con sintetizadores propios | Sin datos externos |
| [trazo](apps/trazo) | Editor vectorial que pinta letreros a pulso, con volutas que crecen y luz propia | Sin datos externos |
| [deriva](apps/deriva) | Juego de derrapes en la verdadera Cuesta Caracoles, dibujado como un afiche de viajes | OpenStreetMap, AWS Terrain Tiles |

## Desarrollo

```bash
cd apps/<app>
npm install
npm run dev
```

## Deploy en Vercel

Crea un proyecto nuevo en Vercel por app, importa este repo y en **Root Directory** elige `apps/<app>`.

# Jaque

Ajedrez contra Stockfish en un tablero 3D, con planilla de papel, aperturas, partidas célebres y revisión jugada a jugada.

- **Tablero 3D:** las piezas están esculpidas por código (perfiles torneados y campos de distancia para el caballo, la torre y las cruces), con oclusión ambiental precalculada. El sol entra por una ventana y proyecta la sombra de las hojas sobre la mesa. Se juega arrastrando o con clics, y la cámara gira.
- **Tablero 2D accesible:** la misma partida se puede jugar solo con el teclado o con lector de pantalla.
- **Stockfish 19 en el navegador:** corre en un Web Worker, sin servidor. Tiene 7 niveles, de principiante a gran maestro, y otra instancia analiza la posición en paralelo.
- **Planilla con curva de evaluación:** la ventaja se dibuja en vertical, al lado de cada jugada.
- **Revisión:** precisión por jugador y marcas (!!, ?!, ?, ??) calculadas con la pérdida de probabilidad de victoria, más la jugada que era mejor.
- **Aperturas:** 3.864 posiciones con nombre y las jugadas más usadas por maestros.
- **Partidas célebres:** seis clásicos, de la Inmortal (1851) a Deep Blue (1997), que se reproducen solos.
- Importar y copiar PGN, enlaces compartibles y versión en inglés (`?lang=en`).

**Datos:** [Lichess Opening Explorer](https://lichess.org/api) (partidas de maestros) y [chess-openings](https://github.com/lichess-org/chess-openings) (nombres, CC0). No hace falta API key.

**Stack:** Next.js 16 · TypeScript · React Three Fiber · Stockfish WASM · chess.js · Zustand · Tailwind

```bash
npm install
npm run dev
```

## Scripts

- `scripts/copy-engine.mjs` copia Stockfish y su licencia a `public/engine/` antes de `dev` y `build`.
- `scripts/build-pieces.py` esculpe las piezas y escribe `public/pieces.bin`.
- `scripts/build-openings.mjs` genera `public/openings.json`.

## Licencias

[Stockfish](https://github.com/nmrugg/stockfish.js) se distribuye con licencia GPL-3.0. La app lo carga como un programa aparte, en su propio worker, y se comunica con él por UCI. El texto de la licencia se sirve en `/engine/`.

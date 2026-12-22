# Deriva

Derrapes de bajada en la verdadera Cuesta Caracoles, la ruta que cruza los Andes entre Chile y Argentina. El juego usa el relieve y el camino reales, tiene su propia física y dibuja todo como un afiche de viajes impreso en pocas tintas.

## Qué se puede hacer

- Bajar cuatro tramos del camino real, con 24 curvas cerradas y casi 500 metros de desnivel.
- Elegir la hora: tarde, mañana, noche con los focos encendidos, o nieve, donde el auto agarra mucho menos.
- Correr contra el piloto de la casa o contra tu mejor bajada, que aparece impresa en puntos.
- Mirar bajar al piloto, o pasarle el volante a mitad de camino con la tecla T.
- Ver la repetición filmada desde el borde del camino y descargar una lámina de 1800 × 2520 con tu mejor derrape.
- Jugar con teclado, con control o con los pulgares. La interfaz está en español y en inglés (`?lang=en`).

## Cómo está hecho

**El mundo.** `scripts/world.mjs` descarga una vez el trazado de la Ruta 60 CH desde OpenStreetMap y las alturas desde AWS Terrain Tiles, y los deja en 360 KB. Al abrir la página, `src/world/world.ts` interpola el relieve cercano a 2,5 metros, corta la ladera para asentar el camino y calcula el peralte y el ancho de cada curva.

**La luz.** El sol no se mueve durante una bajada, así que `src/world/bake.ts` calcula las sombras de las montañas una sola vez: recorre el terreno en la dirección del sol y arrastra la altura de la sombra de una fila a la siguiente. Para más de un millón de puntos tarda cerca de 80 ms. Lo cercano usa mapas de sombra (`src/draw/light.ts`): tres para el mundo, que solo se redibujan cuando el auto avanza unos metros, uno para cada auto y otro para los focos en la noche.

**El dibujo.** No hay texturas ni modelos descargados. Los shaders de `src/draw` reparten cada superficie en tres o cuatro tintas planas, con bordes nítidos a cualquier distancia. El pincel sigue la pendiente y crece con la lejanía, para que los trazos midan lo mismo en la página. El auto es una malla de paneles planos: ventanas, focos, puertas y franjas se dibujan en el shader.

**El rendimiento.** Cada vez que se le pide un dibujo a la tarjeta gráfica hay un costo fijo, y el mundo tiene cientos de piezas. `src/draw/herd.ts` las junta en unas pocas mallas grandes, elige las que ve la cámara y con qué detalle, y las pide todas en una sola orden con `WEBGL_multi_draw`. Un cuadro pasó de unas 500 órdenes a unas 30. En una RX 580, a 1920 × 1080, el juego mantiene los 180 cuadros por segundo del monitor. Si la tarjeta no alcanza, el juego baja la resolución de a poco y solo mientras ayude.

**La física.** `src/game/car.ts` mueve un cuerpo rígido sobre cuatro neumáticos que agarran, resbalan, patinan o se bloquean. Tiene motor con turbo, caja de cinco marchas y tracción trasera, y calcula las fuerzas 480 veces por segundo. El auto derrapa por las mismas causas que uno real: freno de mano, exceso de acelerador, frenar dentro de la curva o lanzarlo de un lado al otro. El volante busca solo el ángulo que sostiene el derrape, para que también se pueda jugar con teclado.

**La cámara.** `src/game/camera.ts` tiene peso. Se queda atrás cuando el auto acelera, se le acerca cuando frena y se inclina en las curvas. El lente se abre con la velocidad y da un salto cuando la cola se suelta. Si el sistema pide menos movimiento, los efectos bajan a un cuarto.

**El piloto.** `src/game/driver.ts` busca la trayectoria más abierta dentro del camino, calcula la velocidad que aguanta cada curva y controla el ángulo del derrape para seguirla. Usa el mismo auto y los mismos pedales que quien juega. Su estilo se ajustó con cientos de bajadas simuladas.

**El sonido.** Motor, neumáticos, viento y golpes se generan con Web Audio.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:3000
npm run world    # vuelve a descargar y preparar el terreno
npm run build
```

Next.js, React, TypeScript, Three.js, GLSL, Web Audio y Zustand.

## Datos

Camino: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL. Relieve: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) en AWS, que reúne SRTM y otras fuentes públicas. Los números de las curvas son propios del juego y no coinciden con los letreros de la ruta.

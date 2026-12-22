# Pulso

Una caja de ritmos que teje. Cada compás es una pasada de lanzadera, cada golpe es una figura de lana y la tela guarda la canción que sonó.

## Qué hace

- **Papel de ligamentos.** Los 16 pasos se pintan en papel cuadriculado, como los diseños para telar. Es la misma figura que después aparece tejida.
- **Nueve instrumentos** sintetizados desde cero: bombo, caja, palmas, dos platillos, conga, bajo, acordes y melodía. No hay ninguna grabación.
- **Melodías en la escala.** Al elegir bajo, acordes o melodía, su fila se abre con una línea por nota. Se dibujan arrastrando y siempre suenan afinadas.
- **Carretes de hilo como controles.** Mientras más hilo enrollado, más alto el valor. Hay fuerza, golpes repetidos y azar para cada punto.
- **Variar** cambia algunos puntos como lo haría un músico, y **Encadenar** toca los cuatro patrones seguidos.
- **Llevarse el resultado:** un enlace de unos 500 caracteres con toda la canción, un WAV o una imagen de la tela.
- Seis telas de muestra, con patrones originales. Versión en inglés con `?lang=en`.

Teclado: espacio para tejer o parar, `1` a `9` para elegir instrumento, `A` a `Ñ` para tocarlo, `Ctrl+Z` para deshacer.

## Cómo está hecho

| Parte | Dónde |
| --- | --- |
| Osciladores sin aliasing (polyBLEP), filtro de escalera, reverberación de ocho líneas y eco estéreo | [`engine/dsp.ts`](src/engine/dsp.ts) |
| Los nueve instrumentos | [`engine/voices.ts`](src/engine/voices.ts) |
| Reloj con precisión de muestra, mezcla, bombeo del bombo y salida. Es el mismo código en vivo y al exportar | [`engine/engine.ts`](src/engine/engine.ts) |
| Tela: cada píxel calcula qué hilos se cruzan debajo, cuál pasa por encima y cómo le da la luz | [`lib/cloth`](src/lib/cloth) |
| Figuras de cada instrumento | [`lib/motif.ts`](src/lib/motif.ts) |
| Canción comprimida bit a bit para el enlace | [`lib/share.ts`](src/lib/share.ts) |

El motor corre en un `AudioWorklet`. `npm run engine` lo compila a `public/engine.js`, y pasa solo antes de `dev` y `build`.

## Usarlo

```bash
npm install
npm run dev
```

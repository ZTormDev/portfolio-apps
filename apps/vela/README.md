# Vela

Terminal de trading de criptomonedas con datos de mercado en vivo y una cuenta demo para practicar sin dinero real.

- **Gráfico de velas** (lightweight-charts) con volumen, EMA 20/50, Bandas de Bollinger y RSI en un panel aparte. Intervalos de 1 minuto a 1 día. La vela actual se actualiza en vivo por WebSocket.
- **Libro de órdenes en tiempo real** (20 niveles, cada 100 ms) con barras de volumen acumulado, spread y presión compradora/vendedora. Al hacer clic en un precio se prepara una orden límite.
- **Gráfico de profundidad** dibujado en canvas con 500 niveles por lado y tooltip.
- **Operaciones en vivo:** el feed de `aggTrade` se agrupa y se dibuja unas 8 veces por segundo para no saturar React.
- **Paper trading:** órdenes a mercado y límite, comisión de 0,1 %, fondos bloqueados por órdenes abiertas y costo promedio. También muestra G/P no realizada. Las órdenes límite se ejecutan cuando el precio real las cruza. La cuenta se guarda en el navegador (zustand + localStorage).
- 12 pares con sparklines de 24 h, precios por WebSocket, enlaces compartibles (`?s=ETH&i=1h`) y versión en inglés (`?lang=en`).

**Datos:** endpoints públicos de Binance para datos de mercado (`data-api.binance.vision` y `data-stream.binance.vision`). No hace falta API key.

**Stack:** Next.js 16 · TypeScript · lightweight-charts · zustand · WebSockets · Canvas 2D · Tailwind

```bash
npm install
npm run dev
```

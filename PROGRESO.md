# Progreso

Publicado en https://willy4903.github.io/curva-brava/

## Estado: las tres entregas están publicadas y aprobadas

El plan original de siete fases se reagrupó en tres entregas a pedido del usuario:

1. Deportivo realista, conducción, turbo, sonido, tiempos y pista de Perú. Publicada.
2. Diez autos, cinco vueltas, combustible con recarga, mapa, resultados y tres dificultades. Aprobada.
3. Brasil, Italia, Islandia, Japón y Namibia; Quebracho V8 e Illapa R; garaje, campeonato y ayuda. Aprobada el 24/12/2026.

Pendiente:
- Mediciones en el iPhone 14 Pro (fps, calor, sonido, inclinación) para confirmar los presupuestos.
- Prueba en un Android real.

## Último resultado medido

| Dato | Meta | Medido | Dónde |
|---|---|---|---|
| Brava S: 0 a 100, máxima, frenado, lateral | 5,3 s; 265 km/h; 35 m; 1,05 g (± 10 %) | 4,87 s; 262 km/h; 33,3 m; 1,07 g | Node |
| Quebracho V8 | propio | 4,62 s; 287 km/h; 35,3 m; 1,02 g | Node |
| Illapa R | propio | 3,37 s; 284 km/h; 29,3 m; 1,26 g | Node |
| Draw calls, peor pista (Japón) | 150 | 147 | WebKit, 10 autos |
| Triángulos, peor pista (Islandia) | 300 000 | 282 120 | WebKit, 10 autos |
| Texturas tras recorrer las seis pistas dos veces | sin crecer | 19 y 19 | WebKit |
| Tamaño total | 15 MB | 13 MB | dist |
| Fps, p95 y CPU | ver CLAUDE.md | sin medir | iPhone 14 Pro |

## Deudas conocidas

- El Brava S se acerca al límite rápido de la tolerancia en 0 a 100 km/h.
- Los árboles son tarjetas cruzadas: muy cerca se nota que son planos.
- Los faros iluminan pista, muros y terreno, pero no a los otros autos.

# Progreso

Publicado en https://willy4903.github.io/curva-brava/

## Fase actual: entrega 2, carrera con rivales

El plan original de siete fases se reagrupó en tres entregas a pedido del usuario:

1. Deportivo realista, conducción, turbo, sonido, tiempos y pista de Perú. Publicada.
2. Diez autos, cinco vueltas, combustible con recarga, mapa con todos los autos, resultados y tres dificultades. En revisión.
3. Brasil, Italia, Islandia, Japón y Namibia; dos autos más, garaje y campeonato. Pendiente.

Pendiente de las entregas 1 y 2:
- Carreras manejadas por el usuario en su iPhone y su aprobación del manejo y de la dificultad.
- Mediciones en el iPhone 14 Pro para fijar los presupuestos.

## Último resultado medido

| Dato | Meta | Medido | Dónde |
|---|---|---|---|
| 0 a 100 km/h | 5,3 s ± 10 % | 4,87 s | Node |
| Velocidad máxima | 265 km/h ± 10 % | 262 km/h | Node |
| Frenado 100 a 0 km/h | 35 m ± 10 % | 33,3 m | Node |
| Aceleración lateral | 1,05 g ± 10 % | 1,07 g | Node |
| Física e IA de 10 autos por cuadro | 3 ms | 0,61 ms | Node, no es un iPhone |
| Draw calls, máximo en la vuelta | 150 | 147 | WebKit, 10 autos |
| Triángulos, máximo en la vuelta | 300 000 | 278 748 | WebKit, 10 autos |
| Mejor vuelta de rivales | separadas | 1:58,3 novato; 1:42,6 pro; 1:37,0 leyenda | Node |
| Fps, p95 y CPU | ver CLAUDE.md | sin medir | iPhone 14 Pro |

## Deudas conocidas

- El auto se acerca al límite rápido de la tolerancia en 0 a 100 km/h.
- En Leyenda hay pocos cambios de puesto entre rivales; conviene revisarlo cuando el usuario la pruebe.

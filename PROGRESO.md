# Progreso

Publicado en https://willy4903.github.io/curva-brava/

## Fase actual: entrega 1, un auto y la pista de Perú

El plan original de siete fases se reagrupó en tres entregas a pedido del usuario:

1. Deportivo realista, conducción, turbo, sonido, tiempos y pista de Perú. En revisión.
2. Cinco rivales, posiciones, resultados y tres dificultades. Pendiente.
3. Brasil, Italia, Islandia, Japón y Namibia; dos autos más, garaje y campeonato. Pendiente.

Pendiente de la entrega 1:
- Diez vueltas manejadas por el usuario en su iPhone y su aprobación del manejo.
- Mediciones en el iPhone 14 Pro para fijar los presupuestos.

## Último resultado medido

| Dato | Meta | Medido | Dónde |
|---|---|---|---|
| 0 a 100 km/h | 5,3 s ± 10 % | 4,87 s | Node |
| Velocidad máxima | 265 km/h ± 10 % | 262 km/h | Node |
| Frenado 100 a 0 km/h | 35 m ± 10 % | 33,3 m | Node |
| Aceleración lateral | 1,05 g ± 10 % | 1,07 g | Node |
| Física de 6 autos por cuadro | 3 ms | 0,38 ms | Node, no es un iPhone |
| Fps, p95 y CPU | ver CLAUDE.md | sin medir | iPhone 14 Pro |

## Deudas conocidas

- Con seis autos en pantalla se superan los 150 draw calls. Hay que unir materiales de los rivales en la entrega 2.
- El auto se acerca al límite rápido de la tolerancia en 0 a 100 km/h.

# Decisiones

| Fase | Decisión | Motivo | Alternativa descartada |
|---|---|---|---|
| 0 | Meta p95 ≤ 17,5 ms, menos de 1 % sobre 25 ms, CPU p95 ≤ 10 ms | A 60 Hz el intervalo ya es de 16,7 ms; pedir 16,7 falla por redondeo | p95 ≤ 16,7 ms |
| 0 | Dibujar a 60 fps también en pantallas de 120 Hz | La meta es estabilidad y menos calor | Usar los 120 Hz |
| 0 | Medir además el cuadro "forzado" con `readPixels` | Safari no expone tiempos de GPU y la sincronía oculta el margen | Solo fps |
| 0 | Densidad en cinco niveles de 1x a 2x; subir es un intento y cada fallo duplica la espera | Cambiar el tamaño del lienzo cuesta; así no oscila | Ajuste continuo |
| 0 | Carga de CPU artificial de 3 ms, rotulada | Reserva el lugar de la física, que recién existe en la fase 1 | Medir sin física |
| 0 | Mallas de sombra simplificadas en una capa propia | Los seis autos completos costarían 125 000 triángulos más | Sombras con la malla visible |
| 0 | Nueve mallas por auto | Imita la cantidad que tendrá un GLB real | Unir todo en una malla |
| 0 | Service worker propio | Son unas 50 líneas y controla cuándo se actualiza | vite-plugin-pwa |
| 0 | TypeScript 6.0.3 | typescript-eslint 8.77 admite versiones menores que 6.1 | TypeScript 7 sin lint con tipos |
| 0 | `PCFShadowMap` | Three.js 0.188 retiró `PCFSoftShadowMap` | VSM, que es más costoso |
| 0 | Mantener la pantalla encendida con Wake Lock | La prueba de 10 minutos no tiene toques y el iPhone se bloquearía | Pedir cambiar el bloqueo automático |
| 0 | El barrido repite la base al final | La diferencia con la primera medición revela calentamiento | Una sola medición |
| 0 | `noUncheckedIndexedAccess` desactivado | El código numérico usa arreglos tipados con índices ya acotados | Activarlo con aserciones en cada lectura |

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
| 1 | Pistas ambientadas en países, con trazados ficticios | Pedido del usuario; se mantiene la regla de no usar circuitos reales | Copiar circuitos existentes |
| 1 | Auto modelado por código y exportado a GLB | No hay modelos en `assets-src/`; el formato es el mismo que tendrá uno externo | Esperar un modelo con licencia |
| 1 | Turbo de cinco segundos que se recarga con curvas limpias | Premia conducir bien; es un aumento real de par, no una velocidad mágica | Turbo por tiempo o por objetos |
| 1 | Rueda con goma deformable y cuatro subpasos por paso de física | Quieta en parado y estable a fondo sin subir los 120 Hz | Deslizamiento instantáneo |
| 1 | Muro como semiespacio sobre el eje de la pista | No se puede atravesar a ninguna velocidad | Colisión contra triángulos |
| 1 | Sol, sombra y oclusión del terreno precalculados; sombra dinámica solo cerca del auto | Aspecto realista con pocos draw calls | Sombras dinámicas en todo el mapa |
| 1 | Montañas y cielo en un panorama calculado una vez | Detalle alto sin costo por cuadro | Relieve lejano en tiempo real |
| 1 | La medición de rendimiento usa la pista real con seis autos simulados | Mide lo que se va a jugar | Escena de carga artificial |
| 2 | Diez autos y cinco vueltas; el jugador larga último | Pedido del usuario: remontar como en los arcades clásicos, sin copiar contenido de ninguno | Cinco rivales |
| 2 | El tanque dura unas tres vueltas y media: hay que parar una vez | La recarga decide la carrera; en reserva el auto sigue a baja velocidad para no quedar varado | Quedarse detenido sin combustible |
| 2 | La dificultad cambia ritmo, errores y decisión de los rivales | Todos usan el mismo auto; nadie recibe potencia, agarre ni combustible extra | Rivales con ventajas ocultas |
| 2 | Rivales instanciados con un material único por vértice | Nueve autos cuestan seis draw calls en total | Una malla por pieza y por auto |
| 2 | Diferencias medidas con marcas de paso cada 20 m | Son segundos reales, no una estimación por velocidad | Distancia dividida entre velocidad |
| 3 | Un ambiente por pista en `datos/ambientes.ts`, compartido por el juego y los generadores | Una sola fuente para sol, bruma, noche y lluvia | Valores repetidos en cada archivo |
| 3 | Agarre por clima en los datos del circuito | La lluvia de Brasil cambia el manejo de todos por igual, no solo la imagen | Efecto solo visual |
| 3 | Faros y farolas calculados en el material, sin luces de Three.js | Cada luz real multiplicaría el costo de todos los materiales | Focos con sombra |
| 3 | Los rivales usan el mismo modelo que el jugador | Con autos distintos, unos correrían con ventaja | Parrilla mixta |
| 3 | Los tres autos comparten ejes, vía y ruedas; la carrocería se deforma con funciones | Tres siluetas distintas sin triplicar el generador | Tres modelos independientes |
| 3 | Todo desbloqueado desde el inicio | El jugador pidió variedad, no metas para obtenerla | Desbloquear con victorias |
| 3 | Al cambiar de pista se libera todo salvo el auto y las texturas comunes | Evita que iOS cierre el juego por memoria | Conservar las seis pistas cargadas |

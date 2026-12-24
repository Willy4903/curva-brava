# Curva Brava

Simulador de carreras 3D para Safari en iPhone 14 Pro, instalado en la pantalla de inicio. PC es secundaria.
Sitio estático en GitHub Pages. Todo el texto del proyecto va en español.

Estado y pendientes: PROGRESO.md. Motivo de cada elección: DECISIONES.md. Recursos externos: CREDITS.md.

## Prioridades, en orden

1. Manejo táctil. 2. 60 fps estables. 3. Autos realistas. 4. Física realista. 5. Cantidad de contenido.

## Comandos

| Comando | Uso |
|---|---|
| `npm run dev` | Desarrollo local, visible en la red |
| `npm run build` | Tipos y compilación en `dist/`, con `sw.js` generado |
| `npm run lint` / `npm test` | ESLint / Vitest en Node |
| `npm run e2e` | Playwright con WebKit a 852 x 393. Requiere `build` previo |
| `npm run verificar` | Todo lo anterior |
| `npm run auto` | Regenera los tres autos de `public/modelos` desde `herramientas/auto` (unos 3 min) |
| `npm run mundo` | Regenera las seis pistas (varios min). Una sola: `node herramientas/mundo/todo.mjs japon [terreno]` |
| `npm run iconos` | Regenera los PNG desde `herramientas/icono.svg` |

`npx playwright install --with-deps webkit` una vez por equipo. Con `URL_PUBLICADA=https://...` las pruebas
corren contra el sitio publicado. Las capturas quedan en `capturas/` (ignorada por Git).

## Arquitectura

| Carpeta | Contenido |
|---|---|
| `src/fisica` | Vehículo de cuatro ruedas a 120 Hz, atmósfera y suelos. Sin Three.js ni DOM |
| `src/circuito` | Pista cerrada: peralte, pianos, escapatorias y muros. Sin Three.js ni DOM |
| `src/carrera` | Sesión, reglas, cronómetro, combustible y turbo. Sin Three.js ni DOM |
| `src/ia` | Conductores rivales y dificultades; también mueven el auto del menú y de las mediciones |
| `src/datos` | Autos y circuitos en JSON con esquema validado |
| `src/audio` | Motor, gomas, viento y golpes generados con Web Audio |
| `src/rendimiento` | Estadísticas, resolución dinámica, barrido, resistencia y registro |
| `src/render` | Todo lo que usa Three.js |
| `src/entrada` | Punteros, controles táctiles, inclinación, teclado y mando |
| `src/interfaz` | Pantallas y estilos |
| `src/pwa` | Plantilla del service worker y avisos de versión |
| `src/nucleo` | Bucle de animación y azar con semilla |
| `src/principal.ts` | Une los módulos y maneja el ciclo de vida |

`src/guardado.ts` guarda ajustes y récords con versión de esquema.

## Reglas

- ESLint impide importar Three.js o usar el DOM en `fisica` y `circuito`, y prohíbe `Math.random`.
- No crear objetos dentro del bucle principal; reutilizar vectores y puntos.
- El render interpola entre pasos de física con `PasoFijo.alfa`.
- Las mallas que solo proyectan sombra van en `CAPA_SOMBRA`; la cámara principal no las dibuja.
- El service worker nunca se activa solo. La versión nueva se acepta desde la pantalla de inicio.
- Rutas relativas siempre: el sitio vive en una subcarpeta.
- Versiones exactas en `package.json`. No subir TypeScript a 7 hasta que typescript-eslint lo admita.
- La luz del relieve está precalculada: si cambian `sol`, `noche` o `farol` en `datos/ambientes.ts`, hay que regenerar esa pista.
- Si cambian los puntos o la zona de recarga de un circuito, hay que regenerar su terreno.
- Lienzos 2D pequeños con `willReadFrequently`: por GPU cerraban WebKit en las pruebas.
- `assets-src/` nunca se sube. Modelos solo con licencia CC0, CC BY o propia.
- Nunca debilitar, omitir ni borrar una prueba para que pase.
- WebKit de escritorio no equivale a Safari en iPhone: fps, audio, inclinación e instalación se validan en el teléfono.
- `?prueba=1` acorta las mediciones y expone `__curvaBrava`; es solo para Playwright.

## Metas de rendimiento

p95 de cuadro ≤ 17,5 ms, menos de 1 % de cuadros sobre 25 ms, CPU p95 ≤ 10 ms, 150 draw calls y 300 000 triángulos,
sombras incluidas. Provisionales hasta medir en el iPhone.

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const paquete = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

function commitActual(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'sin-commit';
  }
}

/** Genera dist/sw.js con la lista exacta de archivos publicados y una versión por contenido. */
function serviceWorker(): Plugin {
  let salida = 'dist';
  return {
    name: 'curva-brava-sw',
    apply: 'build',
    configResolved(config) {
      salida = config.build.outDir;
    },
    closeBundle() {
      const archivos = readdirSync(salida, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && e.name !== 'sw.js')
        .map((e) => relative(salida, join(e.parentPath, e.name)).split(sep).join('/'))
        .sort();
      const hash = createHash('sha256');
      for (const archivo of archivos) hash.update(archivo).update(readFileSync(join(salida, archivo)));
      const plantilla = readFileSync('src/pwa/sw.plantilla.js', 'utf8');
      hash.update(plantilla);
      writeFileSync(
        join(salida, 'sw.js'),
        plantilla
          .replace('__VERSION_CACHE__', hash.digest('hex').slice(0, 12))
          .replace("['__ARCHIVOS__']", JSON.stringify(archivos)),
      );
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __VERSION__: JSON.stringify(paquete.version),
    __COMMIT__: JSON.stringify(commitActual()),
  },
  build: { target: 'safari16.4', chunkSizeWarningLimit: 900 },
  plugins: [serviceWorker()],
});

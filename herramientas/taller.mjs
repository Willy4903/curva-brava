// Ejecuta un módulo de herramientas/ dentro de Chromium y guarda las imágenes que devuelve.
// Uso: node herramientas/taller.mjs <módulo> <carpeta de salida> [argumentos]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { transformWithOxc } from 'vite';
import { chromium } from '@playwright/test';

const [modulo, salida, ...args] = process.argv.slice(2);
const raiz = new URL('..', import.meta.url).pathname;
const servidor = createServer(async (q, r) => {
  const u = q.url.split('?')[0];
  try {
    if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end('<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>'); }
    r.setHeader('content-type', 'text/javascript');
    // Los módulos del juego están en TypeScript y se importan sin extensión.
    let ruta = raiz + u.slice(1);
    if (!existsSync(ruta) && existsSync(`${ruta}.ts`)) ruta += '.ts';
    const texto = readFileSync(ruta, 'utf8');
    if (ruta.endsWith('.json')) return r.end(`export default ${texto}`);
    if (ruta.endsWith('.ts')) return r.end((await transformWithOxc(texto, ruta)).code);
    return r.end(texto);
  } catch { return r.writeHead(404).end(); }
}).listen(0);
const navegador = await chromium.launch({ ...(process.env.RUTA_CHROMIUM ? { executablePath: process.env.RUTA_CHROMIUM } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pagina = await navegador.newPage();
pagina.setDefaultTimeout(0);
pagina.on('pageerror', (e) => console.log('ERROR', e.message));
pagina.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) console.log(m.text().slice(0, 600)); });
await pagina.goto(`http://localhost:${servidor.address().port}/`);
const inicio = Date.now();
const archivos = await pagina.evaluate(async ([m, a]) => (await import(`/herramientas/${m}`)).default(...a), [modulo, args]);
mkdirSync(salida, { recursive: true });
for (const [nombre, dato] of Object.entries(archivos)) { const b = Buffer.from(dato.slice(dato.indexOf(',') + 1), 'base64'); writeFileSync(`${salida}/${nombre}`, b); console.log(nombre, `${(b.length / 1024).toFixed(0)} KB`); }
console.log(`${((Date.now() - inicio) / 1000).toFixed(1)} s`);
await navegador.close();
servidor.close();

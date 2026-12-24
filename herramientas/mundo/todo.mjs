// Regenera las imágenes y el terreno de todas las pistas. Uso: npm run mundo, o node herramientas/mundo/todo.mjs <id> [terreno|texturas|panorama]
import { execFileSync } from 'node:child_process';

const [pista, parte] = process.argv.slice(2);
const taller = (...a) => execFileSync('node', ['herramientas/taller.mjs', ...a], { stdio: 'inherit' });
if (!pista) taller('mundo/texturas.js', 'public/mundo/comun', 'comun');
for (const id of pista ? [pista] : ['peru', 'brasil', 'italia', 'islandia', 'japon', 'namibia']) {
  const carpeta = `public/mundo/${id}`;
  if (!parte || parte === 'texturas') taller('mundo/texturas.js', carpeta, id);
  if (!parte || parte === 'terreno') taller('mundo/terreno.js', carpeta, id);
  if (!parte || parte === 'panorama') taller('mundo/panorama.js', carpeta, id, '4096');
}

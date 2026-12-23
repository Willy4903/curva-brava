// Convierte icono.svg en los PNG del manifest y de iOS. Uso: npm run iconos
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync(new URL('./icono.svg', import.meta.url), 'utf8');
const opciones = process.env.RUTA_CHROMIUM ? { executablePath: process.env.RUTA_CHROMIUM } : {};
const navegador = await chromium.launch(opciones);
for (const [nombre, lado] of [['apple-touch-icon', 180], ['icono-192', 192], ['icono-512', 512]]) {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado } });
  await pagina.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  await pagina.screenshot({ path: `public/iconos/${nombre}.png` });
  console.log(`${nombre}.png ${lado}x${lado}`);
}
await navegador.close();

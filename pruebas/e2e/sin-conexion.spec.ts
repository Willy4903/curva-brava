import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { expect, test } from '@playwright/test';
import { abrir, correr } from './ayudas';

// Imita GitHub Pages: sitio estático dentro de una subcarpeta y sin cabeceras propias.
const RUTA = '/curva-brava/';
const TIPOS: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
};

test.skip(!!process.env.URL_PUBLICADA, 'Usa su propio servidor local');

let carpeta: string;
let servidor: Server;
let url: string;

test.beforeEach(async () => {
  carpeta = mkdtempSync(join(tmpdir(), 'curva-brava-'));
  cpSync('dist', carpeta, { recursive: true });
  servidor = createServer((pedido, respuesta) => {
    const ruta = new URL(pedido.url ?? '/', 'http://x').pathname;
    const relativa = normalize(ruta.slice(RUTA.length) || 'index.html');
    try {
      if (!ruta.startsWith(RUTA) || relativa.startsWith('..')) throw new Error('fuera del sitio');
      const datos = readFileSync(join(carpeta, relativa));
      respuesta.writeHead(200, { 'content-type': TIPOS[extname(relativa)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
      respuesta.end(datos);
    } catch {
      respuesta.writeHead(404).end();
    }
  });
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
  url = `http://localhost:${(servidor.address() as AddressInfo).port}${RUTA}`;
});

function apagar(): Promise<void> {
  servidor.closeAllConnections();
  return new Promise((listo) => servidor.close(() => listo()));
}

test.afterEach(async () => {
  if (servidor.listening) await apagar();
  rmSync(carpeta, { recursive: true, force: true });
});

test('tras la primera carga se puede correr con el servidor apagado', async ({ page }) => {
  await page.goto(url);
  await expect(page.locator('#est-offline')).toHaveText('Listo', { timeout: 60_000 });
  await apagar();
  await abrir(page, `${url}?prueba=1`);
  // Una pista que no se había abierto también tiene que estar guardada.
  await page.locator('#b-pista-siguiente').tap();
  await expect(page.locator('#pista-nombre')).toHaveText('Brasil', { timeout: 40_000 });
  await correr(page, 'carrera');
  await expect.poll(() => page.evaluate(() => __curvaBrava.visor()?.drawCalls ?? 0), { timeout: 60_000 }).toBeGreaterThan(60);
});

test('avisa de una versión nueva y solo la aplica al aceptarla', async ({ page }) => {
  await page.goto(url);
  await expect(page.locator('#est-offline')).toHaveText('Listo', { timeout: 60_000 });
  await expect(page.locator('#actualizacion')).toBeHidden();

  writeFileSync(join(carpeta, 'index.html'), readFileSync(join(carpeta, 'index.html'), 'utf8').replace('>Pruebas técnicas</h2>', '>Versión nueva publicada</h2>'));
  writeFileSync(join(carpeta, 'sw.js'), readFileSync(join(carpeta, 'sw.js'), 'utf8').replace(/VERSION = '\w+'/, "VERSION = 'nueva'"));
  await page.reload();
  // La escena 3D carga a la vez y, sin GPU, ocupa el hilo principal varios segundos.
  await expect(page.locator('#actualizacion')).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: 'capturas/actualizacion.png' });
  await expect(page.locator('#tecnica h2')).toHaveText('Pruebas técnicas');

  await expect(page.locator('#carga')).toHaveCount(0, { timeout: 80_000 });
  await page.locator('#b-actualizar').tap();
  await expect(page.locator('#tecnica h2')).toHaveText('Versión nueva publicada');
  await expect(page.locator('#actualizacion')).toBeHidden();
});

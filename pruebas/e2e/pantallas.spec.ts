import { expect, test } from '@playwright/test';
import { abrir, abrirEscena, ocultarApp, puntero, vigilarErrores } from './ayudas';

const captura = (nombre: string) => ({ path: `capturas/${nombre}.png` });

test('inicio: botones de 48 px o más, dentro de la pantalla', async ({ page }) => {
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.screenshot(captura('inicio'));
  for (const boton of await page.locator('#inicio button:visible').all()) {
    const caja = (await boton.boundingBox())!;
    expect(caja.height).toBeGreaterThanOrEqual(48);
    expect(caja.x).toBeGreaterThanOrEqual(0);
    expect(caja.y).toBeGreaterThanOrEqual(0);
    expect(caja.x + caja.width).toBeLessThanOrEqual(852);
    expect(caja.y + caja.height).toBeLessThanOrEqual(393);
  }
  expect(errores).toEqual([]);
});

test('escena: dibuja los seis autos dentro del presupuesto', async ({ page }) => {
  const errores = vigilarErrores(page);
  await abrir(page);
  await abrirEscena(page);
  await page.locator('#b-panel').tap();
  await expect(page.locator('#panel')).toContainText('draw calls');
  await page.screenshot(captura('escena'));
  const datos = await page.evaluate(() => ({ llamadas: __curvaBrava.visor()!.drawCalls, triangulos: __curvaBrava.visor()!.triangulos }));
  test.info().annotations.push({ type: 'medido', description: JSON.stringify(datos) });
  console.log('Escena base:', datos);
  expect(datos.llamadas).toBeGreaterThan(60);
  expect(datos.llamadas).toBeLessThanOrEqual(150);
  expect(datos.triangulos).toBeGreaterThan(150_000);
  expect(datos.triangulos).toBeLessThanOrEqual(300_000);
  await page.locator('#b-salir').tap();
  await expect(page.locator('#inicio')).toBeVisible();
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(false);
  expect(errores).toEqual([]);
});

test('escena: el presupuesto se respeta en toda la vuelta', async ({ page }) => {
  await abrir(page);
  await abrirEscena(page);
  await ocultarApp(page, true);
  const vuelta = await page.evaluate(async () => {
    const v = __curvaBrava.visor()!;
    v.fijarDensidad(0.5);
    const maximo = { llamadas: 0, triangulos: 0, puntos: 0 };
    // 5 400 pasos son 45 s de recorrido: más de una vuelta completa.
    for (let punto = 0; punto < 36; punto++) {
      for (let i = 0; i < 150; i++) v.escena.paso();
      v.escena.reiniciarCamara();
      v.dibujar(1, 1 / 60);
      maximo.llamadas = Math.max(maximo.llamadas, v.drawCalls);
      maximo.triangulos = Math.max(maximo.triangulos, v.triangulos);
      maximo.puntos++;
      await new Promise((r) => setTimeout(r));
    }
    return maximo;
  });
  console.log('Máximos en la vuelta:', vuelta);
  expect(vuelta.llamadas).toBeLessThanOrEqual(150);
  expect(vuelta.triangulos).toBeLessThanOrEqual(300_000);
});

test('barrido: termina, guarda y muestra los 16 casos', async ({ page }) => {
  test.setTimeout(240_000);
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.locator('#b-barrido').tap();
  await aceptarLimiteSiAparece(page);
  await expect(page.locator('#resultados')).toBeVisible({ timeout: 220_000 });
  await expect(page.locator('#resultados tbody tr')).toHaveCount(16);
  await page.screenshot(captura('resultados'));
  // Sobrevive a cerrar y volver a abrir la app.
  await page.reload();
  await page.locator('#b-resultados').tap();
  await expect(page.locator('#resultados tbody tr')).toHaveCount(16);
  expect(errores).toEqual([]);
});

test('resistencia: registra tramos hasta completar el tiempo', async ({ page }) => {
  await abrir(page);
  await page.locator('#b-resistencia').tap();
  await aceptarLimiteSiAparece(page);
  await expect(page.locator('#resultados')).toBeVisible({ timeout: 80_000 });
  const r = await page.evaluate(() => __curvaBrava.registro.resistencia!);
  expect(r.completa).toBe(true);
  expect(r.tramos.length).toBeGreaterThan(0);
});

test('compartir entrega un archivo JSON válido', async ({ page }) => {
  await abrir(page);
  // WebKit de escritorio no comparte archivos: se comprueba la vía de descarga.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }));
  await page.locator('#b-resultados').tap();
  const descarga = page.waitForEvent('download');
  await page.locator('#b-compartir').tap();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toMatch(/^curva-brava-.*\.json$/);
});

test('táctil: varios dedos, cancelación y ningún dedo pegado', async ({ page }) => {
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.locator('#b-tactil').tap();
  await puntero(page, 'pointerdown', 11, 28, 28);
  await puntero(page, 'pointerdown', 12, 824, 365);
  await puntero(page, 'pointerdown', 13, 300, 200);
  await puntero(page, 'pointermove', 13, 340, 210);
  await expect(page.locator('.dedo:visible')).toHaveCount(3);
  await page.screenshot(captura('tactil'));
  await puntero(page, 'pointercancel', 12, 824, 365);
  await puntero(page, 'pointerup', 11, 28, 28);
  await expect(page.locator('.dedo:visible')).toHaveCount(1);
  // Bloquear el teléfono suelta lo que quede apoyado.
  await ocultarApp(page, true);
  await expect(page.locator('.dedo:visible')).toHaveCount(0);
  await ocultarApp(page, false);
  await page.getByRole('button', { name: 'Guardar y salir' }).tap();
  const t = await page.evaluate(() => __curvaBrava.registro.tactil!);
  expect(t.maximoSimultaneo).toBe(3);
  expect(t.cancelados).toHaveLength(2);
  expect(t.zonas.filter((z) => z.tocada)).toHaveLength(2);
  expect(errores).toEqual([]);
});

test('ciclo de vida: pausa al ocultar y continúa solo cuando se pide', async ({ page }) => {
  await abrir(page);
  await abrirEscena(page);
  await ocultarApp(page, true);
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(false);
  await ocultarApp(page, false);
  await expect(page.locator('#dialogo-titulo')).toHaveText('En pausa');
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(false);
  await page.getByRole('button', { name: 'Continuar' }).tap();
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(true);
});

test('vertical: muestra el aviso y pausa; en horizontal se puede continuar', async ({ page }) => {
  await abrir(page);
  await abrirEscena(page);
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(page.getByText('Gira tu iPhone')).toBeVisible();
  await expect.poll(() => page.evaluate(() => __curvaBrava.enPausa())).toBe(true);
  await page.screenshot(captura('vertical'));
  await page.setViewportSize({ width: 852, height: 393 });
  await expect(page.getByText('Gira tu iPhone')).toBeHidden();
  await page.getByRole('button', { name: 'Continuar' }).tap();
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(true);
});

test('WebGL: recupera el contexto perdido y vuelve a dibujar igual', async ({ page }) => {
  await abrir(page);
  await abrirEscena(page);
  await page.evaluate(() => __curvaBrava.visor()!.renderer.forceContextLoss());
  await expect(page.locator('#dialogo-titulo')).toHaveText('Recuperando los gráficos');
  await page.evaluate(() => __curvaBrava.visor()!.renderer.forceContextRestore());
  await expect(page.locator('#dialogo-titulo')).toHaveText('En pausa');
  await page.getByRole('button', { name: 'Continuar' }).tap();
  await expect.poll(() => page.evaluate(() => __curvaBrava.visor()!.drawCalls), { timeout: 60_000 }).toBeGreaterThan(60);
  await page.waitForTimeout(1500);
  await page.screenshot(captura('contexto-recuperado'));
});

async function aceptarLimiteSiAparece(page: import('@playwright/test').Page): Promise<void> {
  // El render por software puede ir a unos 30 fps y activar el aviso de bajo consumo.
  const boton = page.getByRole('button', { name: 'Medir igual' });
  await boton.waitFor({ timeout: 6_000 }).then(() => boton.tap(), () => undefined);
}

import { expect, type Page } from '@playwright/test';

export interface ControlPrueba {
  visor(): { drawCalls: number; triangulos: number; fijarDensidad(d: number): void; dibujar(alfa: number, dt: number): void; escena: { paso(): void; reiniciarCamara(): void; trazado: { longitud: number } }; renderer: { forceContextLoss(): void; forceContextRestore(): void } } | undefined;
  registro: { barrido?: { completo: boolean; casos: { drawCalls: number; triangulos: number }[] }; resistencia?: { completa: boolean; tramos: unknown[] }; tactil?: { maximoSimultaneo: number; cancelados: unknown[]; zonas: { tocada: boolean }[] } };
  activo(): boolean;
  enPausa(): boolean;
}

declare global {
  var __curvaBrava: ControlPrueba;
}

/** Junta errores de consola y de página; cada prueba comprueba al final que no hubo ninguno. */
export function vigilarErrores(page: Page): string[] {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errores.push(`${m.type()}: ${m.text()}`);
  });
  return errores;
}

export async function abrir(page: Page): Promise<void> {
  await page.goto('./?prueba=1');
  await expect(page.locator('h1')).toBeVisible();
}

export async function abrirEscena(page: Page): Promise<void> {
  await page.locator('#b-escena').tap();
  await expect.poll(() => page.evaluate(() => __curvaBrava.activo() && (__curvaBrava.visor()?.drawCalls ?? 0) > 0), { timeout: 60_000 }).toBe(true);
}

/** Envía un evento de puntero sintético, para simular varios dedos y cancelaciones. */
export async function puntero(page: Page, tipo: string, id: number, x: number, y: number): Promise<void> {
  await page.evaluate(
    ([tipo, id, x, y]) => {
      const destino = document.elementFromPoint(x, y) ?? document.body;
      destino.dispatchEvent(new PointerEvent(tipo, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
    },
    [tipo, id, x, y] as const,
  );
}

export async function ocultarApp(page: Page, oculta: boolean): Promise<void> {
  await page.evaluate((oculta) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (oculta ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, oculta);
}

import { expect, type Page } from '@playwright/test';
import type { Sesion } from '../../src/carrera/sesion';
import type { Controles } from '../../src/entrada/controles';
import type { Partida } from '../../src/guardado';
import type { Visor } from '../../src/render/visor';
import type { Registro } from '../../src/rendimiento/registro';

export interface ControlPrueba {
  visor(): Visor | undefined;
  sesion: Sesion;
  registro: Registro;
  partida: Partida;
  controles: Controles;
  activo(): boolean;
  enPausa(): boolean;
  modo(): string;
  pausar(): void;
  cambiar(nuevo: { pista?: string; auto?: string }): Promise<boolean>;
}

declare global {
  var __curvaBrava: ControlPrueba;
}

/** Junta errores de consola y de página; cada prueba comprueba al final que no hubo ninguno. */
export function vigilarErrores(page: Page): string[] {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => {
    // Aviso del dibujante por software de las pruebas; un teléfono tiene la extensión.
    if (m.text().includes('KHR_parallel_shader_compile') || m.text().includes('GPU stall')) return;
    if (m.type() === 'error' || m.type() === 'warning') errores.push(`${m.type()}: ${m.text()}`);
  });
  return errores;
}

export async function abrir(page: Page, url = './?prueba=1'): Promise<void> {
  await page.goto(url);
  await expect(page.locator('#carga')).toHaveCount(0, { timeout: 80_000 });
}

export async function correr(page: Page, tipo: 'carrera' | 'contrarreloj' = 'contrarreloj'): Promise<void> {
  await page.locator(tipo === 'carrera' ? '#b-correr' : '#b-contrarreloj').tap();
  await expect.poll(() => page.evaluate(() => __curvaBrava.modo() === 'carrera' && __curvaBrava.activo())).toBe(true);
}

export async function abrirTecnica(page: Page): Promise<void> {
  await page.locator('#b-ajustes').tap();
  await page.locator('#b-tecnica').tap();
}

/** Avanza la simulación sin depender de la velocidad del dibujo por software. */
export function simular(page: Page, segundos: number): Promise<{ v: number; lateral: number; x: number }> {
  return page.evaluate((segundos) => {
    const { sesion, controles } = __curvaBrava;
    const j = sesion.jugador;
    for (let i = 0; i < segundos * 120; i++) {
      controles.leer(j.mandos, 1 / 120);
      sesion.paso();
    }
    return { v: j.vehiculo.velocidad, lateral: j.vehiculo.ruedas[0].contacto.lateral, x: j.vehiculo.pos[0] };
  }, segundos);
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

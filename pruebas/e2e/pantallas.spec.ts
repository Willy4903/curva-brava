import { expect, type Page, test } from '@playwright/test';
import { abrir, abrirTecnica, correr, ocultarApp, puntero, simular, vigilarErrores } from './ayudas';

const captura = (nombre: string) => ({ path: `capturas/${nombre}.png` });

async function centro(page: Page, control: string): Promise<{ x: number; y: number }> {
  const c = (await page.locator(`[data-control="${control}"]`).boundingBox())!;
  return { x: c.x + c.width / 2, y: c.y + c.height / 2 };
}

test('inicio: carga, muestra el auto y todos los botones caben con 48 px o más', async ({ page }) => {
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.screenshot(captura('inicio'));
  for (const boton of await page.locator('#inicio button:visible').all()) {
    const c = (await boton.boundingBox())!;
    expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(48);
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(852);
    expect(c.y + c.height).toBeLessThanOrEqual(393);
  }
  expect(errores).toEqual([]);
});

test('conducción: volante, gas y freno a la vez; un toque cancelado no queda pegado', async ({ page }) => {
  const errores = vigilarErrores(page);
  await abrir(page);
  await correr(page);
  const gas = await centro(page, 'gas');
  const aro = await centro(page, 'volante');
  await page.evaluate(() => (__curvaBrava.sesion.cuenta = 0));
  await puntero(page, 'pointerdown', 21, gas.x, gas.y);
  await puntero(page, 'pointermove', 21, gas.x, gas.y - 60);
  expect((await simular(page, 2.5)).v).toBeGreaterThan(8);
  expect(await page.evaluate(() => __curvaBrava.sesion.jugador.mandos.acelerador)).toBe(1);
  await page.screenshot(captura('contrarreloj'));

  await puntero(page, 'pointerdown', 22, aro.x, aro.y);
  await puntero(page, 'pointermove', 22, aro.x + 60, aro.y);
  const antes = await page.evaluate(() => __curvaBrava.sesion.jugador.vehiculo.ruedas[0].contacto.lateral);
  const giro = await simular(page, 0.7);
  // Dedo a la derecha: el auto va a la derecha, que es lateral negativo.
  expect(giro.lateral).toBeLessThan(antes - 0.1);

  // iOS cancela los dos toques: el auto queda sin gas ni volante.
  await puntero(page, 'pointercancel', 21, gas.x, gas.y);
  await puntero(page, 'pointercancel', 22, aro.x, aro.y);
  await simular(page, 0.05);
  const m = await page.evaluate(() => ({ ...__curvaBrava.sesion.jugador.mandos }));
  expect(m.acelerador).toBe(0);
  expect(m.direccion).toBe(0);
  await expect(page.locator('[data-control].activo')).toHaveCount(0);

  const freno = await centro(page, 'freno');
  await puntero(page, 'pointerdown', 23, freno.x, freno.y);
  const v = (await simular(page, 0.6)).v;
  expect(v).toBeLessThan(giro.v - 2);
  expect(errores).toEqual([]);
});

for (const pista of ['peru', 'brasil', 'italia', 'islandia', 'japon', 'namibia']) test(`${pista}: el presupuesto de dibujo se respeta en toda la vuelta con diez autos`, async ({ page }) => {
  test.setTimeout(180_000);
  const errores = vigilarErrores(page);
  await page.addInitScript((pista) => localStorage.setItem('curva-brava.partida', JSON.stringify({ esquema: 1, pista, dificultad: 'pro' })), pista);
  await abrir(page);
  await correr(page, 'carrera');
  await ocultarApp(page, true);
  const vuelta = await page.evaluate(async () => {
    const { sesion } = __curvaBrava;
    const v = __curvaBrava.visor()!;
    v.fijarDensidad(0.4);
    sesion.cuenta = 0;
    sesion.jugador.automatico = true;
    const m = { llamadas: 0, triangulos: 0, puntos: 0, vueltas: 0 };
    for (let p = 0; p < 48; p++) {
      for (let i = 0; i < 360; i++) sesion.paso();
      v.escena.control.saltar();
      v.dibujar(1, 1 / 60);
      m.llamadas = Math.max(m.llamadas, v.drawCalls);
      m.triangulos = Math.max(m.triangulos, v.triangulos);
      m.puntos++;
      await new Promise((r) => setTimeout(r));
    }
    m.vueltas = sesion.cronometro.vueltas;
    return m;
  });
  await page.evaluate(() => {
    document.getElementById('dialogo')!.hidden = true;
    __curvaBrava.visor()!.fijarDensidad(2);
    __curvaBrava.visor()!.dibujar(1, 1 / 60);
  });
  await page.screenshot(captura(`pista-${pista}`));
  console.log(`Máximos en ${pista}:`, vuelta);
  expect(errores).toEqual([]);
  expect(vuelta.vueltas).toBeGreaterThanOrEqual(1);
  expect(vuelta.llamadas).toBeLessThanOrEqual(150);
  expect(vuelta.triangulos).toBeLessThanOrEqual(300_000);
});

test('pistas: recorre las seis desde el menú sin errores ni fugas de memoria gráfica', async ({ page }) => {
  test.setTimeout(240_000);
  const errores = vigilarErrores(page);
  await abrir(page);
  const memoria = () => page.evaluate(() => ({ ...__curvaBrava.visor()!.renderer.info.memory }));
  const vuelta = async () => {
    for (const pais of ['Brasil', 'Italia', 'Islandia', 'Japón', 'Namibia', 'Perú']) {
      await page.locator('#b-pista-siguiente').tap();
      await expect(page.locator('#pista-nombre')).toHaveText(pais, { timeout: 40_000 });
      await expect(page.locator('#cargando')).toBeHidden();
    }
  };
  await vuelta();
  await page.waitForTimeout(500);
  const una = await memoria();
  await vuelta();
  await page.waitForTimeout(500);
  const dos = await memoria();
  console.log('Memoria gráfica tras una y dos rondas:', una, dos);
  expect(dos.textures).toBeLessThanOrEqual(una.textures + 2);
  expect(dos.geometries).toBeLessThanOrEqual(una.geometries + 5);
  expect(errores).toEqual([]);
});

test('garaje: cambia de auto y de color, y lo recuerda', async ({ page }) => {
  test.setTimeout(120_000);
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.locator('#b-garaje').tap();
  await expect(page.locator('#auto-nombre')).toHaveText('Brava S');
  for (const nombre of ['Quebracho V8', 'Illapa R']) {
    await page.locator('#b-auto-siguiente').tap();
    await expect(page.locator('#auto-nombre')).toHaveText(nombre, { timeout: 40_000 });
    await page.getByRole('button', { name: 'Azul laguna' }).tap();
    await page.waitForTimeout(400);
    await page.screenshot(captura(`garaje-${nombre.split(' ')[0].toLowerCase()}`));
  }
  await expect(page.locator('#auto-datos')).toContainText('1 120 kg');
  await page.locator('#b-garaje-volver').tap();
  await abrir(page);
  expect(await page.evaluate(() => [__curvaBrava.partida.auto, __curvaBrava.partida.color, __curvaBrava.sesion.jugador.vehiculo.datos.masa])).toEqual(['illapa', 1, 1120]);
  expect(errores).toEqual([]);
});

test('campeonato: suma puntos, viaja a la pista siguiente y continúa tras cerrar el juego', async ({ page }) => {
  test.setTimeout(240_000);
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.locator('#b-campeonato').tap();
  await page.getByRole('button', { name: 'Empezar', exact: true }).tap();
  await expect.poll(() => page.evaluate(() => __curvaBrava.modo())).toBe('carrera');
  await page.evaluate(async () => {
    const { sesion: s } = __curvaBrava;
    s.cuenta = 0;
    s.jugador.automatico = true;
    for (let t = 0; t < 800 && s.autos.some((a) => a.final < 0); t++) {
      for (let i = 0; i < 120; i++) s.paso();
      if (t % 40 === 0) await new Promise((r) => setTimeout(r));
    }
    // La tabla aparece dos segundos de carrera después de la llegada del jugador.
    for (let i = 0; i < 260; i++) s.paso();
  });
  await expect(page.locator('#final')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#final-titulos')).toContainText('Puntos');
  await page.getByRole('button', { name: 'Ver campeonato' }).tap();
  await expect(page.locator('#final-titulo')).toHaveText('Campeonato, tras 1 de 6 carreras');
  await page.screenshot(captura('campeonato'));
  const puntos = await page.evaluate(() => __curvaBrava.partida.campeonato!.puntos);
  expect(puntos.reduce((a, b) => a + b)).toBe(101);
  await page.getByRole('button', { name: 'Ir a Brasil' }).tap();
  await expect.poll(() => page.evaluate(() => `${__curvaBrava.sesion.circuito.id} ${__curvaBrava.modo()}`), { timeout: 40_000 }).toBe('brasil carrera');
  await page.evaluate(() => __curvaBrava.pausar());
  await page.getByRole('button', { name: 'Salir' }).tap();
  await abrir(page);
  await page.locator('#b-campeonato').tap();
  await expect(page.locator('#dialogo-texto')).toContainText('carrera 2 de 6, en Brasil');
  expect(errores).toEqual([]);
});

test('carrera: diez autos, combustible, recarga, llegada y mejor puesto guardado', async ({ page }) => {
  test.setTimeout(240_000);
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.getByRole('button', { name: 'Pro', exact: true }).tap();
  await correr(page, 'carrera');
  await expect(page.locator('#t-puesto')).toHaveText('10');
  await expect(page.locator('#t-total')).toHaveText('/10');
  await expect(page.locator('#t-vuelta')).toHaveText('Vuelta 1 de 5');
  await expect(page.locator('#t-combustible')).toHaveText('100 %');
  await page.evaluate(() => {
    __curvaBrava.sesion.cuenta = 0;
    __curvaBrava.sesion.jugador.automatico = true;
  });
  /** Avanza por tandas hasta cumplir la condición, sin esperar al dibujo por software. */
  const avanzar = (hasta: 'recarga' | 'meta') =>
    page.evaluate(async (hasta) => {
      const { sesion: s } = __curvaBrava;
      const listo = () => (hasta === 'recarga' ? s.jugador.recargando : s.terminada);
      for (let t = 0; t < 700 && !listo(); t++) {
        for (let i = 0; i < 120 && !listo(); i++) s.paso();
        if (t % 40 === 0) await new Promise((r) => setTimeout(r));
      }
      return listo();
    }, hasta);
  await simular(page, 6);
  await page.screenshot(captura('carrera'));
  expect(await avanzar('recarga')).toBe(true);
  await expect(page.locator('#combustible')).toHaveClass('llenando');
  await expect(page.locator('#mensaje')).toContainText('Recargando');
  await page.screenshot(captura('recarga'));
  expect(await avanzar('meta')).toBe(true);
  await page.evaluate(() => {
    for (let i = 0; i < 260; i++) __curvaBrava.sesion.paso();
  });
  await expect(page.locator('#final')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#final-cuerpo tr')).toHaveCount(10);
  await page.evaluate(() => {
    for (let i = 0; i < 80 * 120; i++) __curvaBrava.sesion.paso();
  });
  await expect(page.locator('#final-cuerpo')).not.toContainText('en pista', { timeout: 30_000 });
  await page.screenshot(captura('llegada'));
  // La tabla entera cabe sin desplazarse.
  const ultima = (await page.locator('#final-cuerpo tr').last().boundingBox())!;
  expect(ultima.y + ultima.height).toBeLessThanOrEqual(393);
  const puesto = await page.evaluate(() => [__curvaBrava.partida.carreras['peru-pro'].puesto, __curvaBrava.sesion.jugador.puesto]);
  expect(puesto[0]).toBe(puesto[1]);
  await page.locator('#b-final-salir').tap();
  await expect(page.locator('#record')).toContainText(`Mejor puesto: ${puesto[0]} de 10`);
  expect(errores).toEqual([]);
});

test('tablero, mapa y menú caben sin taparse en cinco tamaños de celular', async ({ page }) => {
  test.setTimeout(120_000);
  const tamanos = [[852, 393], [734, 343], [800, 360], [667, 375], [915, 412]] as const;
  /** Elementos visibles que se salen de la pantalla o se pisan entre sí. */
  const problemas = (selectores: string[]) =>
    page.evaluate((selectores) => {
      const cajas = selectores.flatMap((s) => [...document.querySelectorAll(s)].map((e, i) => [`${s}[${i}]`, e.getBoundingClientRect()] as const)).filter(([, c]) => c.width > 0);
      const mal: string[] = [];
      cajas.forEach(([n, a], i) => {
        if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) mal.push(`${n} fuera`);
        for (const [m, b] of cajas.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) mal.push(`${n} sobre ${m}`);
      });
      return mal;
    }, selectores);
  await abrir(page);
  await ocultarApp(page, true);
  // Letra 8 % más ancha que la del equipo: cada teléfono trae la suya y el tablero debe aguantarlo.
  await page.addStyleTag({ content: '#tablero, #inicio, #garaje { letter-spacing: 0.045em !important; }' });
  for (const [width, height] of tamanos) {
    await page.setViewportSize({ width, height });
    expect(await problemas(['#inicio header', '#inicio button', '#pista-nombre']), `menú ${width} x ${height}`).toEqual([]);
  }
  await page.locator('#b-garaje').tap();
  for (const [width, height] of tamanos) {
    await page.setViewportSize({ width, height });
    expect(await problemas(['#garaje header > div', '#auto-datos', '#garaje button']), `garaje ${width} x ${height}`).toEqual([]);
  }
  await page.locator('#b-garaje-volver').tap();
  for (const tipo of ['carrera', 'contrarreloj'] as const) {
    await correr(page, tipo);
    await page.evaluate(() => __curvaBrava.pausar());
    for (const [width, height] of tamanos) {
      await page.setViewportSize({ width, height });
      expect(await problemas(['#tiempos', '#mapa', '#cuadrante', '#cerca', '#mandos button', '.aro', '[data-control="turbo"]', '[data-control="gas"]', '[data-control="freno"]', '[data-control="mano"]']), `${tipo} ${width} x ${height}`).toEqual([]);
    }
    await page.getByRole('button', { name: 'Salir' }).tap();
  }
});

test('vuelta completa: guarda el récord y lo recuerda al volver a abrir', async ({ page }) => {
  await abrir(page);
  await correr(page);
  await page.evaluate(() => {
    const { sesion } = __curvaBrava;
    sesion.cuenta = 0;
    sesion.jugador.automatico = true;
    for (let i = 0; i < 200 * 120 && sesion.evento !== 'vuelta'; i++) sesion.paso();
  });
  await expect(page.locator('#mensaje')).toContainText('Récord', { timeout: 20_000 });
  await page.screenshot(captura('record'));
  const tiempo = await page.evaluate(() => __curvaBrava.partida.records.peru.tiempo);
  expect(tiempo).toBeGreaterThan(60);
  await page.locator('#b-pausa').tap();
  await expect(page.locator('#dialogo')).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).tap();
  await expect(page.locator('#record')).toContainText('Récord');
  await abrir(page);
  await expect(page.locator('#record')).toContainText('Récord');
});

test('ajustes: se guardan, cambian el esquema y permiten mover los controles', async ({ page }) => {
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.locator('#b-ajustes').tap();
  await page.screenshot(captura('ajustes'));
  await page.getByRole('button', { name: 'Botones', exact: true }).tap();
  await page.getByRole('button', { name: 'Manual', exact: true }).tap();
  await page.getByRole('button', { name: 'Mover controles' }).tap();
  const a = await centro(page, 'gas');
  await puntero(page, 'pointerdown', 31, a.x, a.y);
  await puntero(page, 'pointermove', 31, a.x - 50, a.y - 30);
  await puntero(page, 'pointerup', 31, a.x - 50, a.y - 30);
  await page.screenshot(captura('mover-controles'));
  const b = await centro(page, 'gas');
  expect(b.x).toBeCloseTo(a.x - 50, 0);
  await page.locator('#b-listo').tap();
  await page.locator('#b-ajustes-volver').tap();
  await correr(page);
  await expect(page.locator('[data-control="izquierda"]')).toBeVisible();
  await expect(page.locator('[data-control="subir"]')).toBeVisible();
  await expect(page.locator('[data-control="volante"]')).toBeHidden();
  await abrir(page);
  expect(await page.evaluate(() => [__curvaBrava.partida.controles, __curvaBrava.partida.manual, __curvaBrava.partida.posiciones.gas?.x])).toEqual(['botones', true, -50]);
  expect(errores).toEqual([]);
});

test('ayuda: explica cada botón de la pista y vuelve al menú o a la pausa', async ({ page }) => {
  const errores = vigilarErrores(page);
  await abrir(page);
  await page.getByRole('button', { name: 'Ayuda' }).tap();
  await page.screenshot(captura('ayuda'));
  // Ningún botón de la carrera se queda sin explicación.
  const explicados = await page.locator('#ayuda-cuerpo li b').allTextContents();
  for (const n of ['Volante', 'Gas', 'Freno', 'Turbo', 'Freno de mano', 'Marchas', 'Cámara', 'Pausa', 'Combustible', 'Mapa']) expect(explicados).toContain(n);
  const ancho = await page.locator('#ayuda-cuerpo').evaluate((e) => e.scrollWidth - e.clientWidth);
  expect(ancho).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Entendido' }).tap();
  await expect(page.locator('#b-correr')).toBeVisible();

  await correr(page, 'carrera');
  await page.locator('#b-pausa').tap();
  await page.locator('#dialogo').getByRole('button', { name: 'Ayuda' }).tap();
  await expect(page.locator('#ayuda-cuerpo')).toBeVisible();
  await page.getByRole('button', { name: 'Entendido' }).tap();
  await expect(page.locator('#dialogo-titulo')).toHaveText('En pausa');
  await page.screenshot(captura('pausa'));
  await page.getByRole('button', { name: 'Continuar' }).tap();
  expect(await page.evaluate(() => __curvaBrava.activo() && __curvaBrava.modo() === 'carrera')).toBe(true);
  expect(errores).toEqual([]);
});

test('ciclo de vida: pausa al ocultar y al girar; continúa solo cuando se pide', async ({ page }) => {
  await abrir(page);
  await correr(page);
  await ocultarApp(page, true);
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(false);
  await ocultarApp(page, false);
  await expect(page.locator('#dialogo-titulo')).toHaveText('En pausa');
  await page.getByRole('button', { name: 'Continuar' }).tap();
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(true);
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(page.getByText('Gira tu celular')).toBeVisible();
  await expect.poll(() => page.evaluate(() => __curvaBrava.enPausa())).toBe(true);
  await page.setViewportSize({ width: 852, height: 393 });
  await expect(page.getByText('Gira tu celular')).toBeHidden();
  await page.getByRole('button', { name: 'Continuar' }).tap();
  expect(await page.evaluate(() => __curvaBrava.activo())).toBe(true);
});

test('WebGL: recupera el contexto perdido sin perder la carrera', async ({ page }) => {
  await abrir(page);
  await correr(page, 'carrera');
  await page.evaluate(() => (__curvaBrava.sesion.cuenta = 0));
  await simular(page, 3);
  const antes = await page.evaluate(() => __curvaBrava.sesion.cronometro.actual);
  await page.evaluate(() => __curvaBrava.visor()!.renderer.forceContextLoss());
  await expect(page.locator('#dialogo-titulo')).toHaveText('Recuperando los gráficos');
  await page.evaluate(() => __curvaBrava.visor()!.renderer.forceContextRestore());
  await expect(page.locator('#dialogo-titulo')).toHaveText('En pausa');
  await page.getByRole('button', { name: 'Continuar' }).tap();
  await expect.poll(() => page.evaluate(() => __curvaBrava.visor()!.drawCalls), { timeout: 60_000 }).toBeGreaterThan(60);
  expect(await page.evaluate(() => __curvaBrava.sesion.cronometro.actual)).toBeGreaterThanOrEqual(antes);
});

test('barrido: termina, guarda y muestra los 16 casos', async ({ page }) => {
  test.setTimeout(300_000);
  const errores = vigilarErrores(page);
  await abrir(page);
  await abrirTecnica(page);
  await page.screenshot(captura('tecnica'));
  await page.locator('#b-barrido').tap();
  // El dibujo por software puede ir a unos 30 fps y activar el aviso de bajo consumo.
  const medir = page.getByRole('button', { name: 'Medir igual' });
  await medir.waitFor({ timeout: 8_000 }).then(() => medir.tap(), () => undefined);
  await expect(page.locator('#resultados')).toBeVisible({ timeout: 270_000 });
  await expect(page.locator('#resultados tbody tr')).toHaveCount(16);
  await page.screenshot(captura('resultados'));
  expect(errores).toEqual([]);
});

test('táctil: varios dedos, cancelación y ningún dedo pegado', async ({ page }) => {
  await abrir(page);
  await abrirTecnica(page);
  await page.locator('#b-tactil').tap();
  await puntero(page, 'pointerdown', 11, 28, 28);
  await puntero(page, 'pointerdown', 12, 824, 365);
  await puntero(page, 'pointerdown', 13, 300, 200);
  await expect(page.locator('.dedo:visible')).toHaveCount(3);
  await puntero(page, 'pointercancel', 12, 824, 365);
  await puntero(page, 'pointerup', 11, 28, 28);
  await expect(page.locator('.dedo:visible')).toHaveCount(1);
  await ocultarApp(page, true);
  await expect(page.locator('.dedo:visible')).toHaveCount(0);
  await ocultarApp(page, false);
  await page.getByRole('button', { name: 'Guardar y salir' }).tap();
  const t = await page.evaluate(() => __curvaBrava.registro.tactil!);
  expect(t.maximoSimultaneo).toBe(3);
  expect(t.cancelados).toHaveLength(2);
  expect(t.zonas.filter((z) => z.tocada)).toHaveLength(2);
});

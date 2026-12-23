import { defineConfig, devices } from '@playwright/test';

const urlPublicada = process.env.URL_PUBLICADA;

export default defineConfig({
  testDir: 'pruebas/e2e',
  timeout: 90_000,
  // El render por software satura la CPU: más procesos en paralelo solo falsean los tiempos.
  workers: 2,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: urlPublicada ?? 'http://localhost:4173/' },
  projects: [
    {
      name: 'iphone-14-pro-webkit',
      use: {
        // Solo el agente: el campo `screen` del perfil congela la orientación emulada al girar.
        userAgent: devices['iPhone 14 Pro landscape'].userAgent,
        browserName: 'webkit',
        viewport: { width: 852, height: 393 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  ...(urlPublicada ? {} : { webServer: { command: 'npm run preview', port: 4173, reuseExistingServer: !process.env.CI } }),
});

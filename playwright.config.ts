import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const iPhone = devices['iPhone 14 Pro Max'];

export default defineConfig({
  testDir: 'tests/e2e',
  // CI runners render WebGL in software and are much slower than a dev machine.
  timeout: process.env.CI ? 120_000 : 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    // e2e always runs against the production build (plan 11). Building here keeps `npm run e2e`
    // self-contained locally; CI builds first and the build is cheap anyway.
    command: 'npm run build && npm run preview',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      // Required green project: Chromium with iPhone viewport/touch/DPR + software WebGL.
      name: 'mobile-chromium',
      use: {
        ...iPhone,
        browserName: 'chromium',
        defaultBrowserType: 'chromium',
        launchOptions: {
          args: [
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
    {
      // Real WebKit, best effort: tests skip (with a logged reason) if WebGL can't start headless.
      name: 'mobile-webkit',
      retries: 2,
      use: { ...iPhone, browserName: 'webkit' },
    },
  ],
});

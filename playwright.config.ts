import { defineConfig } from '@playwright/test';

/** Tests run against the production build. Software WebGL is slow, so most journeys use the flat sky; world.spec.ts turns 3D on. */
export default defineConfig({
  testDir: 'e2e', timeout: 45_000, fullyParallel: true, workers: process.env.CI ? 2 : 4, reporter: 'list', forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://localhost:4173', viewport: { width: 390, height: 844 }, serviceWorkers: 'block',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }) },
  },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: true },
});

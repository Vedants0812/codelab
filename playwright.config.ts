import { defineConfig, devices } from '@playwright/test';

// Tests the production build in real browsers. Set SITE to test a deployed copy instead.
const site = process.env.SITE;
const gl = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader'];

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 6,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  // Nothing plays by itself in this mode, so every step is one the test takes.
  use: { baseURL: site ?? 'http://localhost:3400', contextOptions: { reducedMotion: 'reduce' }, trace: 'retain-on-failure' },
  // slow.spec.ts starts Chromium with its own settings, which WebKit refuses to open with.
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 860 }, launchOptions: { args: gl } } },
    { name: 'android', testIgnore: /slow/, use: { ...devices['Pixel 7'], launchOptions: { args: gl } } },
    { name: 'iphone', testIgnore: /slow/, use: { ...devices['iPhone 15'] } },
  ],
  webServer: site ? undefined : { command: 'npx next start -p 3400', url: 'http://localhost:3400', reuseExistingServer: !process.env.CI },
});

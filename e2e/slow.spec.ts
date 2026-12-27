import { expect, test } from '@playwright/test';
import { tool } from './helpers';

// Draws the 3D view without a graphics card, as an old or locked-down computer does.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

for (const named of [true, false]) test(`stays quick to use without a graphics card, ${named ? 'known from the start' : 'noticed from slow drawing'}`, async ({ page, isMobile, browserName }) => {
  test.skip(isMobile || browserName !== 'chromium', 'about computers');
  if (!named) await page.addInitScript(() => {
    const real = WebGL2RenderingContext.prototype.getExtension as (name: string) => unknown;
    WebGL2RenderingContext.prototype.getExtension = function (this: WebGL2RenderingContext, name: string) { return name === 'WEBGL_debug_renderer_info' ? null : real.call(this, name); } as never;
  });
  await page.goto('/lab#average-bug');
  const world = page.locator('canvas.world');
  await expect(world).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await page.getByRole('slider', { name: 'Step' }).focus();
  // Drawing stops when nothing moves, so keep stepping.
  await expect(async () => {
    await page.keyboard.press('ArrowRight');
    expect(await world.evaluate((c: HTMLCanvasElement) => c.width / c.clientWidth)).toBeLessThan(0.7);
  }).toPass({ timeout: 60_000 });
  const began = Date.now();
  for (const name of ['Explain', 'Break it', 'Watch']) await tool(page, name);
  expect(Date.now() - began).toBeLessThan(6_000);
});

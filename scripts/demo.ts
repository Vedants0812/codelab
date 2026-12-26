// Films the README's demo from the real site: npm run build, npx next start -p 3400, then npx tsx scripts/demo.ts
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const SIZE = { width: 1280, height: 800 };

async function main() {
  const browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
  const page = await (await browser.newContext({ viewport: SIZE })).newPage();
  await page.goto('http://localhost:3400/lab#average-bug');
  await page.locator('.world[data-ready=true]').waitFor();
  await page.waitForTimeout(900);

  const frames: { image: Buffer; at: number }[] = [];
  let filming = true;
  const film = (async () => { while (filming) { const at = Date.now(); frames.push({ image: await page.screenshot({ type: 'jpeg', quality: 92 }), at }); await page.waitForTimeout(Math.max(0, 80 - (Date.now() - at))); } })();

  const tool = (name: string) => page.getByRole('group', { name: 'Choose a tool' }).getByRole('button', { name }).click();
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('fast');
  await page.locator('.run-side .crash').waitFor();
  await page.waitForTimeout(2200);
  await tool('Explain'); await page.waitForTimeout(2200);
  await tool('Break it'); await page.waitForTimeout(3000);
  await tool('Compare'); await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Compare them' }).click(); await page.waitForTimeout(3600);
  filming = false;
  await film;
  await browser.close();

  const small = await Promise.all(frames.map(f => sharp(f.image).resize(960).png().toBuffer()));
  const delay = frames.map((f, i) => (i + 1 < frames.length ? frames[i + 1].at - f.at : 1500));
  const info = await sharp(small, { join: { animated: true } }).webp({ quality: 62, effort: 4, loop: 0, delay }).toFile('.github/demo.webp');
  console.log(`${frames.length} frames, ${(delay.reduce((a, b) => a + b) / 1000).toFixed(1)} seconds, ${Math.round(info.size / 1024)} KB`);
  const pick = [0.12, 0.34, 0.5, 0.66, 0.8, 0.97].map(x => small[Math.floor(x * small.length)]);
  if (process.argv[2]) await sharp({ create: { width: 1440, height: 600, channels: 3, background: '#000' } })
    .composite(await Promise.all(pick.map(async (p, i) => ({ input: await sharp(p).resize(480).toBuffer(), left: (i % 3) * 480, top: Math.floor(i / 3) * 300 })))).jpeg().toFile(process.argv[2]);
}
main();

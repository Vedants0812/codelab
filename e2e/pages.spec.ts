import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { EXAMPLES } from '../engine/examples';
import { problems, toEnd, tool } from './helpers';

const audit = async (page: Page) => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze())
  .violations.flatMap(v => v.nodes.map(n => `${v.id}: ${n.target.join(' ')} (${n.failureSummary?.split('\n')[1]?.trim()})`));
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the homepage is accessible, fits the screen and has no errors', async ({ page }) => {
  const bad = problems(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('See exactly what your code does');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.locator('.examples li')).toHaveCount(EXAMPLES.length);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(await audit(page)).toEqual([]);
  expect(bad).toEqual([]);
});

test('the lab is accessible in every tool', async ({ page }) => {
  await page.goto('/lab');
  await expect(page.getByRole('textbox', { name: /^Your Python code/ })).toBeVisible();
  expect.soft(await audit(page), 'editor').toEqual([]);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.goto('/lab#pass-list');
  await toEnd(page);
  for (const name of ['Watch', 'Explain', 'Quiz me', 'Break it', 'Time it', 'Compare']) {
    await tool(page, name);
    await page.waitForTimeout(400);
    expect.soft(await audit(page), name).toEqual([]);
    expect.soft(await overflow(page), name).toBeLessThanOrEqual(0);
  }
});

test('every example opens and plays to its end', async ({ page }) => {
  const bad = problems(page);
  for (const e of EXAMPLES) {
    // From a blank page, so each one is a fresh visit and not a change of address on the same page.
    await page.goto('about:blank');
    await page.goto(`/lab#${e.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e.title);
    await toEnd(page);
    await expect(page.locator('.caption')).toContainText(/finished|crashes here/);
  }
  await page.goto(`/lab#${EXAMPLES[0].slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(EXAMPLES[0].title);
  expect(bad).toEqual([]);
});

test('works with only a keyboard, and the editor lets go of Tab', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no Tab key');
  await page.goto('/lab');
  await page.getByRole('textbox', { name: /^Your Python code/ }).focus();
  await page.keyboard.type('x = 2 + 3');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Run it' })).toBeFocused();
  await page.keyboard.press('Enter');
  await toEnd(page);
  await expect(page.locator('.memory')).toContainText('5');
});

test('old addresses and unknown pages lead somewhere useful', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/lab$/);
  expect((await page.goto('/nope'))!.status()).toBe(404);
  await expect(page.getByRole('main').getByRole('link').first()).toBeVisible();
});

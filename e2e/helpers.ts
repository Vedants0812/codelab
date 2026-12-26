import { expect, type Page } from '@playwright/test';

/** Puts code in the editor the way a person pastes it. */
export async function paste(page: Page, code: string, label = /^Your Python code/) {
  const editor = page.getByRole('textbox', { name: label });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await editor.evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, code);
}
export async function runCode(page: Page, code: string) {
  await page.goto('/lab');
  await paste(page, code);
  await page.getByRole('button', { name: 'Run it' }).click();
  await expect(page.locator('.run')).toBeVisible(PYTHON);
}
export const tool = (page: Page, name: string) => page.getByRole('group', { name: 'Choose a tool' }).getByRole('button', { name }).click();
/** Downloading Python and its libraries takes a while on a slow connection. */
export const PYTHON = { timeout: 60_000 };

/** Jumps to the last step. */
export async function toEnd(page: Page) {
  const slider = page.getByRole('slider', { name: 'Step' });
  await expect(slider).toBeVisible(PYTHON);
  await slider.focus();
  await page.keyboard.press('End');
}
/** Collects anything that goes wrong on the page while a test runs. */
export function problems(page: Page): string[] {
  const seen: string[] = [];
  page.on('pageerror', e => seen.push(e.message));
  page.on('console', m => { if (m.type() === 'error') seen.push(m.text()); });
  return seen;
}

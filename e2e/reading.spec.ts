import { expect, test } from '@playwright/test';
import { boot } from './gate';

const expected = [
  ['doi:10.1016/0022-0000(84)90070-9', 'https://doi.org/10.1016/0022-0000(84)90070-9'],
  ['doi:10.1145/103418.103474', 'https://doi.org/10.1145/103418.103474'],
  ['Official source (no DOI)', 'https://hdl.handle.net/1721.1/149499'],
  ['doi:10.1145/100216.100273', 'https://doi.org/10.1145/100216.100273'],
  ['doi:10.1137/0215025', 'https://doi.org/10.1137/0215025'],
  ['doi:10.1007/3-540-39568-7_23', 'https://doi.org/10.1007/3-540-39568-7_23'],
  ['doi:10.1137/0217013', 'https://doi.org/10.1137/0217013'],
  ['doi:10.1007/3-540-69710-1_12', 'https://doi.org/10.1007/3-540-69710-1_12'],
] as const;

test('Further reading is visible on initial load outside main in pinned order', async ({ page }) => {
  await boot(page);
  const section = page.locator('#further-reading');
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(page.locator('main #further-reading')).toHaveCount(0);
  const links = section.locator('a');
  await expect(links).toHaveCount(expected.length);
  for (let index = 0; index < expected.length; index += 1) {
    await expect(links.nth(index)).toHaveText(expected[index]![0]);
    await expect(links.nth(index)).toHaveAttribute('href', expected[index]![1]);
  }
});

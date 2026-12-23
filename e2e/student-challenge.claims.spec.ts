import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { boot, NARROW, scan } from './gate';

// The page's worked program and the kit's solution are one text (a kit test keeps them equal).
const SOLUTION = readFileSync('python/solutions/root_attack.py', 'utf8');
// The control: the same program with the key idea removed (a with Jacobi symbol +1). It never
// finds a factor, so it always answers 1 and wins only when the hidden bit is 1.
const CONTROL = SOLUTION.replace('jacobi(a, n) != -1', 'jacobi(a, n) != 1');
const MESSAGES = JSON.parse(readFileSync('python/fixtures/messages.json', 'utf8')) as Record<string, string>;

async function enter(page: Page): Promise<void> {
  await boot(page);
  await page.getByRole('tab', { name: /Challenge$/ }).click();
  await expect(page.locator('#challenge')).toBeVisible();
  await expect(page.locator('#student-code')).toBeVisible();
}

async function loadWorked(page: Page): Promise<void> {
  const disclosure = page.locator('#student-worked');
  if ((await disclosure.getAttribute('open')) === null) await disclosure.locator('summary').click();
  await page.locator('#student-load-worked').click();
}

async function runBatch(page: Page, trials: number): Promise<number> {
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 180_000 });
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

test.describe('Python Challenge', () => {
  test.setTimeout(300_000);

  test('standard identity, order, lazy runtime and legacy links remain exact', async ({ page }) => {
    const pythonRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) pythonRequests.push(request.url());
    });
    await boot(page);
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    const tabs = await page.getByRole('tab').allTextContents();
    expect(tabs.at(-1)?.trim()).toMatch(/Challenge$/);
    for (const anchor of ['student-adversary', 'attack-challenge', 'challenge']) {
      await page.goto(`#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#student-code')).toBeVisible();
    }
    await expect(page.locator('#challenge h2')).toHaveText('Challenge');
    await expect(page.locator('#tab-challenge')).toHaveText('Challenge');
    await expect(page.locator('#tab-challenge')).toHaveAttribute('aria-controls', 'challenge');
    await expect(page.locator('.challenge-kind')).toHaveText('Distinguish');
    await expect(page.locator('.challenge-level')).toHaveText('Intermediate');
    await expect(page.locator('#challenge')).toHaveAttribute('data-language', 'python');
    await expect(page.locator('input[name="student-language"]')).toHaveCount(0);
    await expect(page.locator('#student-code')).toHaveValue(/^def adversary\(oracle\) -> int:/);
    expect(await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).dataset.challengePart),
    )).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);
    await expect(page.locator('#student-python-kit a')).toHaveAttribute('href', 'residue-gate-python-kit.zip');
    expect(pythonRequests).toEqual([]);
  });

  test('worked root attack wins every fresh trial and the oracle-free control stays at chance', async ({ page }) => {
    await enter(page);
    await loadWorked(page);
    await expect(page.locator('#student-code')).toHaveValue(SOLUTION);
    expect(await runBatch(page, 20)).toBe(20);
    await expect(page.locator('#student-success')).toHaveAttribute('data-value', '1');
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 0\n');
    const constantWins = await runBatch(page, 100);
    expect(constantWins).toBeGreaterThan(29);
    expect(constantWins).toBeLessThan(71);
    // Binomial(100, 1/2) falls outside 30..70 with probability below 1 in 10,000.
    expect(CONTROL).not.toBe(SOLUTION);
    await page.locator('#student-code').fill(CONTROL);
    const controlWins = await runBatch(page, 100);
    expect(controlWins).toBeGreaterThan(29);
    expect(controlWins).toBeLessThan(71);
    // The control finds no factor and so answers 1 in every game: no guess 0 in either world.
    expect(Number(await page.locator('#student-bit0-guess0').textContent())).toBe(0);
    expect(Number(await page.locator('#student-bit1-guess0').textContent())).toBe(0);
    await expect(page.locator('#student-trace')).toContainText(/n=\d{77,78}; x=\d+; Jacobi\(x,n\)=\+1/);
  });

  test('without the root query, searching for a factor of the 256-bit n stays at chance', async ({ page }) => {
    await enter(page);
    await page.locator('#student-code').fill([
      'def adversary(oracle) -> int:',
      '    view = oracle.public()',
      '    n, x = int(view["n"]), int(view["x"])',
      '    if view["modulus_bits"] != 256 or n.bit_length() != 256:',
      '        return 2',
      '    d = 3',
      '    while d < 200_000:',
      '        if n % d == 0:',
      '            return 0 if pow(x, (d - 1) // 2, d) == 1 else 1',
      '        d += 2',
      '    return 0',
      '',
    ].join('\n'));
    const wins = await runBatch(page, 100);
    expect(wins).toBeGreaterThan(29);
    expect(wins).toBeLessThan(71);
    expect(Number(await page.locator('#student-bit1-guess1').textContent())).toBe(0);
  });

  test('asking for the root of x itself stops the run in the pseudosquare world', async ({ page }) => {
    await enter(page);
    await page.locator('#student-code').fill([
      'def adversary(oracle) -> int:',
      '    try:',
      '        oracle.root(oracle.public()["x"])',
      '        return 0',
      '    except Exception:',
      '        return 1',
      '',
    ].join('\n'));
    await page.locator('#student-trials').fill('40');
    await page.locator('#student-run').click();
    // All 40 games in the square world has chance 2^-40.
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
    await expect(page.locator('#student-state')).toContainText(MESSAGES.rootSquare!);
    expect(Number(await page.locator('#student-completed').textContent())).toBeLessThan(40);
    await expect(page.locator('#student-losses')).toHaveText('0');
  });

  test('the program and its results survive a visit to another tab', async ({ page }) => {
    await enter(page);
    const source = 'def adversary(oracle) -> int:\n    return 1  # kept across tabs\n';
    await page.locator('#student-code').fill(source);
    await runBatch(page, 10);
    await page.getByRole('tab', { name: /Break the oracle/ }).click();
    await expect(page.locator('#challenge')).toHaveCount(0);
    await expect(page.locator('#tab-challenge')).toHaveAttribute('aria-controls', 'panel');
    await page.getByRole('tab', { name: /Challenge$/ }).click();
    await expect(page.locator('#student-code')).toHaveValue(source);
    await expect(page.locator('#student-completed')).toHaveText('10');
    await expect(page.locator('#challenge')).toHaveCount(1);
    await expect(page.locator('#tab-challenge')).toHaveAttribute('aria-controls', 'challenge');
  });

  test('edits retire results, no-op events preserve them, reruns are fresh, and duplicates are ignored', async ({ page }) => {
    await enter(page);
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 0\n');
    await page.locator('#student-trials').fill('10');
    await page.locator('#student-run').click();
    const first = await page.locator('#student-state').getAttribute('data-run-id');
    await page.locator('#student-run').dispatchEvent('click');
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 180_000 });
    await expect(page.locator('#student-batches-attempted')).toHaveText('1');
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete');
    await expect(page.locator('#student-state')).toHaveAttribute('data-run-id', first!);
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 180_000 });
    const second = await page.locator('#student-state').getAttribute('data-run-id');
    expect(second).not.toBe(first);
    await expect(page.locator('#student-batches-attempted')).toHaveText('2');
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 1\n');
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'retired');
    await expect(page.locator('#student-state')).toContainText('Run again');
    await expect(page.locator('#student-success')).toHaveText('—');
  });

  test('fail-closed errors identify wrong types, oracle refusal, exception, timeout and oversized sharing', async ({ page }) => {
    await enter(page);
    for (const [source, message] of [
      ['def adversary(oracle) -> int:\n    return 2\n', 'must return the number 0 or 1'],
      ["def adversary(oracle) -> int:\n    return '0'\n", 'must return the number 0 or 1'],
      [
        'def adversary(oracle) -> int:\n    oracle.public()\n    oracle.public()\n    return 0\n',
        MESSAGES.publicOnce!,
      ],
      ["def adversary(oracle) -> int:\n    oracle.public('n')\n    return 0\n", MESSAGES.publicArgument!],
      ['def adversary(oracle) -> int:\n    oracle.root(4)\n    return 0\n', MESSAGES.rootFormat!],
      ["def adversary(oracle) -> int:\n    oracle.root('4', '9')\n    return 0\n", MESSAGES.rootFormat!],
      ["def adversary(oracle) -> int:\n    try:\n        oracle.root('4')\n        oracle.root('9')\n    except Exception:\n        pass\n    return 0\n", MESSAGES.rootOnce!],
      ["def adversary(oracle) -> int:\n    oracle.root(str(oracle.public()['n']))\n    return 0\n", MESSAGES.rootRange!],
      ['def adversary(oracle) -> int:\n    oracle.root(2 ** 60)\n    return 0\n', 'too large to send'],
      ["def adversary(oracle) -> int:\n    raise ValueError('student boom')\n", 'student boom'],
    ] as const) {
      await page.locator('#student-code').fill(source);
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
      await expect(page.locator('#student-state')).toContainText(message);
      await expect(page.locator('#student-completed')).toHaveText('0');
    }
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    while True:\n        pass\n');
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
    await expect(page.locator('#student-state')).toContainText('time limit');
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 0\n');
    await runBatch(page, 10);
    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\ndef adversary(oracle) -> int:\n    return 0\n`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');
  });

  test('runtime-load failure names the cause, links the kit, and recovers', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.fulfill({ status: 404, body: 'gone' }));
    await enter(page);
    await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 0\n');
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 60_000 });
    await expect(page.locator('#student-state')).toContainText('Python could not be loaded');
    await expect(page.locator('#student-python-fallback a')).toHaveAttribute('href', 'residue-gate-python-kit.zip');
    await page.unroute('**/pyodide/**');
    await runBatch(page, 10);
  });

  test('Share my solution puts only code in the fragment and never auto-runs it', async ({ page, context }) => {
    await enter(page);
    const source = 'def adversary(oracle) -> int:\n    return 1  # shared\n';
    await page.locator('#student-code').fill(source);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').inputValue();
    const url = new URL(link);
    expect(url.search).toBe('');
    expect(url.hash.startsWith('#share=')).toBe(true);
    const second = await context.newPage();
    const requests: string[] = [];
    second.on('request', (request) => requests.push(request.url()));
    await second.goto(link);
    await expect(second.locator('#student-code')).toHaveValue(source);
    await expect(second.locator('#student-share-status')).toContainText('It has not been run');
    await expect(second.locator('#student-attempted')).toHaveText('0');
    expect(requests.some((request) => request.includes('share='))).toBe(false);
    expect(requests.some((request) => request.includes('/pyodide/'))).toBe(false);
  });

  for (const viewport of [{ width: 1280, height: 900 }, NARROW]) {
    test(`Challenge result and error pass accessibility at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await enter(page);
      await page.locator('#student-code').fill(SOLUTION);
      await runBatch(page, 10);
      await page.evaluate(() => window.scrollTo(0, 0));
      await scan(page, 'Challenge complete');
      await page.locator('#student-code').fill('def adversary(oracle) -> int:\n    return 2\n');
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await scan(page, 'Challenge error');
    });
  }
});

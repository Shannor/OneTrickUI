import { type Page, expect, test } from '@playwright/test';

const HYDRATION_WARNING_RE =
  /hydration|did not match|tree hydrated|server rendered html/i;

function attachRuntimeGuards(page: Page) {
  const consoleErrors: string[] = [];
  const hydrationWarnings: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    const text = msg.text();
    if (HYDRATION_WARNING_RE.test(text)) {
      hydrationWarnings.push(`[${msg.type()}] ${text}`);
    }
    if (msg.type() === 'error') {
      consoleErrors.push(text);
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  page.on('response', (response) => {
    const url = response.url();
    if (url.startsWith('http://127.0.0.1') && response.status() >= 400) {
      failedRequests.push(`${response.status()} ${url}`);
    }
  });

  return {
    assertClean: async () => {
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Unexpected horizontal overflow (scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth})`,
      ).toBeLessThanOrEqual(overflow.innerWidth + 1);
      expect(pageErrors, 'Uncaught page errors').toEqual([]);
      expect(hydrationWarnings, 'React hydration warnings').toEqual([]);
      expect(consoleErrors, 'Console errors').toEqual([]);
      expect(failedRequests, 'Failed local HTTP responses').toEqual([]);
    },
  };
}

test.describe('SSR smoke journeys', () => {
  test('Landing page renders SSR content cleanly without hydration errors or overflow', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    const response = await page.goto('/', { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);

    await expect(
      page.getByText(/track active destiny 2 pvp sessions/i),
    ).toBeVisible();
    await expect(page.getByText('Friday Trials Card')).toBeVisible();

    await guards.assertClean();
  });

  test('Profile / Home route hydrates character layout, top loadouts, and sessions', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    const response = await page.goto('/profile/smoke-user/c/char-hunter', {
      waitUntil: 'networkidle',
    });
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole('heading', { name: 'Hunter', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Solar Rose Hunter' }),
    ).toBeVisible();
    await expect(page.getByText('Friday Trials Card')).toBeVisible();

    await page.getByRole('button', { name: 'Swap Guardian' }).click();
    await expect(page.getByText('Warlock')).toBeVisible();

    await guards.assertClean();
  });

  test('Session detail route renders matches and switches sub-tabs after hydration', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/sessions/sess-smoke-1',
      { waitUntil: 'networkidle' },
    );
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole('heading', { name: 'Friday Trials Card' }),
    ).toBeVisible();
    await expect(page.getByText('Javelin-4').first()).toBeVisible();

    await page.getByRole('tab', { name: /loadouts/i }).click();
    await expect(page).toHaveURL(/\/sessions\/sess-smoke-1\/loadouts$/);
    await expect(page.getByText('Solar Rose Hunter').first()).toBeVisible();

    await guards.assertClean();
  });

  test('Loadout detail route renders subclass, weapons, and armor set cleanly', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/loadouts/snap-smoke-1',
      { waitUntil: 'networkidle' },
    );
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole('heading', { name: 'Solar Rose Hunter' }),
    ).toBeVisible();
    await expect(page.getByText('Rose', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Matador 64').first()).toBeVisible();
    await expect(page.getByText('Wormhusk Crown').first()).toBeVisible();

    await guards.assertClean();
  });

  test('Character metrics route hydrates KPI tabs, trend panel, and map telemetry', async ({
    page,
  }) => {
    const guards = attachRuntimeGuards(page);

    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/metrics',
      { waitUntil: 'networkidle' },
    );
    expect(response?.status()).toBe(200);

    const efficiencyTab = page.getByRole('tab', { name: /eff(iciency)?/i });
    await expect(efficiencyTab).toBeVisible();
    await efficiencyTab.click();
    await expect(efficiencyTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Javelin-4').first()).toBeVisible();

    await guards.assertClean();
  });
});

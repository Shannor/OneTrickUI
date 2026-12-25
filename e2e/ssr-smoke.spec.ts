import { type Page, expect, test } from '@playwright/test';

const HYDRATION_WARNING_RE =
  /hydration|did not match|tree hydrated|server rendered html/i;

const KNOWN_EXTERNAL_IMAGE_HOSTS = new Set(['www.bungie.net', 'bungie.net']);
const KNOWN_EXTERNAL_FONT_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);
const KNOWN_EXTERNAL_ANALYTICS_HOSTS = new Set([
  'www.googletagmanager.com',
  'www.google-analytics.com',
  'region1.google-analytics.com',
  'cdn.logr-in.com',
]);

const PLACEHOLDER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>';

async function attachRuntimeGuards(page: Page) {
  const consoleErrors: string[] = [];
  const hydrationWarnings: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const unexpectedExternalRequests: string[] = [];

  await page.route('**/*', async (route) => {
    const rawUrl = route.request().url();
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
      await route.continue();
      return;
    }

    const parsed = new URL(rawUrl);
    if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
      await route.continue();
      return;
    }

    if (KNOWN_EXTERNAL_IMAGE_HOSTS.has(parsed.hostname)) {
      await route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: PLACEHOLDER_SVG,
      });
      return;
    }

    if (KNOWN_EXTERNAL_FONT_HOSTS.has(parsed.hostname)) {
      await route.fulfill({
        status: 200,
        contentType: 'text/css',
        body: '',
      });
      return;
    }

    if (KNOWN_EXTERNAL_ANALYTICS_HOSTS.has(parsed.hostname)) {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '',
      });
      return;
    }

    unexpectedExternalRequests.push(`${route.request().method()} ${rawUrl}`);
    await route.abort();
  });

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
      expect(
        unexpectedExternalRequests,
        'Unexpected third-party network requests',
      ).toEqual([]);
      expect(pageErrors, 'Uncaught page errors').toEqual([]);
      expect(hydrationWarnings, 'React hydration warnings').toEqual([]);
      expect(consoleErrors, 'Console errors').toEqual([]);
      expect(failedRequests, 'Failed local HTTP responses').toEqual([]);
    },
  };
}

test.describe('SSR smoke journeys', () => {
  test('Landing page renders SSR content and hydrates interactive chrome without errors or overflow', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);

    const response = await page.goto('/', { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);
    const ssrHtml = await response!.text();
    expect(ssrHtml).toContain('Track active Destiny 2 PvP sessions');
    expect(ssrHtml).toContain('Friday Trials Card');

    await expect(
      page.getByText(/track active destiny 2 pvp sessions/i),
    ).toBeVisible();
    await expect(page.getByText('Friday Trials Card')).toBeVisible();

    await page.getByRole('button', { name: "What's New" }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    await guards.assertClean();
  });

  test('Profile / Home route SSRs and hydrates character layout, top loadouts, and sessions', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);

    const response = await page.goto('/profile/smoke-user/c/char-hunter', {
      waitUntil: 'networkidle',
    });
    expect(response?.status()).toBe(200);
    const ssrHtml = await response!.text();
    expect(ssrHtml).toContain('Hunter');
    expect(ssrHtml).toContain('Friday Trials Card');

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

  test('Session detail route SSRs matches and switches sub-tabs after hydration', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);

    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/sessions/sess-smoke-1',
      { waitUntil: 'networkidle' },
    );
    expect(response?.status()).toBe(200);
    const ssrHtml = await response!.text();
    expect(ssrHtml).toContain('Friday Trials Card');
    expect(ssrHtml).toContain('Javelin-4');

    await expect(
      page.getByRole('heading', { name: 'Friday Trials Card' }),
    ).toBeVisible();
    await expect(page.getByText('Javelin-4').first()).toBeVisible();

    await page.getByRole('tab', { name: /loadouts/i }).click();
    await expect(page).toHaveURL(/\/sessions\/sess-smoke-1\/loadouts$/);
    await expect(page.getByText('Solar Rose Hunter').first()).toBeVisible();

    await guards.assertClean();
  });

  test('Loadout detail route SSRs subclass, weapons, and armor set and hydrates tab navigation', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);

    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/loadouts/snap-smoke-1',
      { waitUntil: 'networkidle' },
    );
    expect(response?.status()).toBe(200);
    const ssrHtml = await response!.text();
    expect(ssrHtml).toContain('Solar Rose Hunter');
    expect(ssrHtml).toContain('Matador 64');
    expect(ssrHtml).toContain('Wormhusk Crown');

    await expect(
      page.getByRole('heading', { name: 'Solar Rose Hunter' }),
    ).toBeVisible();
    await expect(page.getByText('Rose', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Matador 64').first()).toBeVisible();
    await expect(page.getByText('Wormhusk Crown').first()).toBeVisible();

    await page.getByRole('tab', { name: /metrics/i }).click();
    await expect(page).toHaveURL(/\/loadouts\/snap-smoke-1\/metrics$/);
    await expect(
      page.getByRole('tab', { name: /eff(iciency)?/i }),
    ).toBeVisible();

    await guards.assertClean();
  });

  test('Deleted loadout detail and metrics return a not-found page with HTTP 404', async ({
    request,
  }) => {
    const loadoutsPath = '/profile/smoke-user/c/char-hunter/loadouts';
    for (const suffix of ['', '/metrics']) {
      const response = await request.get(
        `${loadoutsPath}/snap-deleted${suffix}`,
      );

      expect(response.status()).toBe(404);
      const html = await response.text();
      expect(html).toContain('Loadout Not Found');
      const backLink = html.match(/<a\b[^>]*>Back to Loadouts<\/a>/)?.[0];
      expect(backLink).toContain(`href="${loadoutsPath}"`);
    }
  });

  test('Loadout metrics returns HTTP 404 when the snapshot loads but telemetry is missing', async ({
    request,
  }) => {
    const loadoutsPath = '/profile/smoke-user/c/char-hunter/loadouts';
    const snapshotPath = `${loadoutsPath}/snap-missing-telemetry`;
    const detail = await request.get(snapshotPath);

    expect(detail.status()).toBe(200);
    expect(await detail.text()).toContain('Loadout with Missing Telemetry');

    const metrics = await request.get(`${snapshotPath}/metrics`);

    expect(metrics.status()).toBe(404);
    const html = await metrics.text();
    expect(html).toContain('Loadout Not Found');
    const backLink = html.match(/<a\b[^>]*>Back to Loadouts<\/a>/)?.[0];
    expect(backLink).toContain(`href="${loadoutsPath}"`);
  });

  test('Loadouts searches and sorts the library, then applies a frame per slot', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);
    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/loadouts?minimum=0',
      {
        waitUntil: 'networkidle',
      },
    );
    expect(response?.status()).toBe(200);
    await expect(
      page.getByText('Control Adaptive Rose', { exact: true }),
    ).toBeVisible();

    await page
      .getByRole('searchbox', { name: 'Search loadouts' })
      .fill('Trials');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('search') === 'Trials',
    );
    await expect(
      page.getByText('Control Adaptive Rose', { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText('Trials Precision Scout', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Showing 2 of 3 loadouts')).toBeVisible();

    await page.getByRole('combobox', { name: 'Direction' }).click();
    await page.getByRole('option', { name: 'Ascending', exact: true }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('sortDir') === 'asc',
    );
    await expect(
      page.getByText(/^(Solar Rose Hunter|Trials Precision Scout)$/),
    ).toHaveText(['Solar Rose Hunter', 'Trials Precision Scout']);

    await page
      .getByRole('button', { name: 'Gear filters', exact: true })
      .click();
    const drawer = page.getByRole('dialog', { name: 'Gear filters' });
    await expect(
      drawer.getByRole('button', { name: 'Filter by Kinetic frame' }),
    ).toHaveCount(0);
    await drawer.getByRole('button', { name: 'Filter by Kinetic' }).click();
    await page.getByRole('option', { name: /Hand Cannon.*1 loadout/ }).click();
    await drawer.getByRole('button', { name: 'Filter by Energy' }).click();
    await page.getByRole('option', { name: /Shotgun.*2 loadouts/ }).click();
    await drawer.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('minimum') === '0' &&
        url.searchParams.get('kineticType') === 'Hand Cannon' &&
        url.searchParams.get('energyType') === 'Shotgun' &&
        url.searchParams.get('search') === 'Trials' &&
        url.searchParams.get('sortDir') === 'asc',
    );
    await expect(
      page.getByText('Solar Rose Hunter', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Trials Precision Scout', { exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText('Showing 1 of 3 loadouts')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Remove Kinetic Hand Cannon' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Remove Energy Shotgun' }),
    ).toBeVisible();

    await page
      .getByRole('searchbox', { name: 'Search loadouts' })
      .fill('NonexistentBuild');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('Showing 0 of 3 loadouts')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'No Loadouts Match Your Filters' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL(
      (url) =>
        !url.searchParams.has('search') &&
        !url.searchParams.has('kineticType') &&
        !url.searchParams.has('energyType') &&
        url.searchParams.get('sortDir') === 'asc',
    );
    await expect(
      page.getByText('Solar Rose Hunter', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Control Adaptive Rose', { exact: true }),
    ).toHaveCount(0);

    await guards.assertClean();
  });

  test('Character metrics keeps date and mode above the gear drawer and preserves them when resetting gear', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-20T18:00:00Z'));
    const guards = await attachRuntimeGuards(page);

    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/metrics',
      { waitUntil: 'networkidle' },
    );
    expect(response?.status()).toBe(200);
    const ssrHtml = await response!.text();
    expect(ssrHtml).toContain('Performance metric selector');
    expect(ssrHtml).toContain('Javelin-4');

    const efficiencyTab = page.getByRole('tab', { name: /eff(iciency)?/i });
    await expect(efficiencyTab).toBeVisible();
    await efficiencyTab.click();
    await expect(efficiencyTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Javelin-4').first()).toBeVisible();

    const filters = page.getByRole('group', { name: 'Gear filters' });
    const trigger = filters.getByRole('button', {
      name: /^Gear filters(?:, \d+ active)?$/,
    });
    const drawer = page.getByRole('dialog', { name: 'Gear filters' });
    await page.getByLabel('Search maps').fill('Javelin');
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('mapSearch') === 'Javelin',
    );

    await page.getByRole('button', { name: 'All Time', exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await page.getByRole('button', { name: 'This Month', exact: true }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('time') === 'one-month',
    );

    const mobileMode = page.getByRole('combobox', { name: 'Game Mode' });
    if (await mobileMode.isVisible()) {
      await mobileMode.click();
      await page.getByRole('option', { name: 'Trials', exact: true }).click();
    } else {
      await page.getByRole('button', { name: 'Trials', exact: true }).click();
    }
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('mode') === 'trials',
    );
    const timeModeAndMap = new URL(page.url()).search;

    await trigger.click();
    await expect(
      drawer.getByRole('button', { name: 'This Month', exact: true }),
    ).toHaveCount(0);
    await expect(
      drawer.getByRole('button', { name: 'Trials', exact: true }),
    ).toHaveCount(0);
    await expect(
      drawer.getByRole('combobox', { name: 'Game Mode' }),
    ).toHaveCount(0);
    await drawer.getByRole('button', { name: 'Filter by Kinetic' }).click();
    await page.getByRole('button', { name: 'Types (1)' }).click();
    await page.getByRole('option', { name: /Hand Cannon/ }).click();
    await drawer
      .getByRole('button', { name: 'Filter by Exotic Armor' })
      .click();
    await page.getByRole('option', { name: /Wormhusk Crown/ }).click();
    await drawer.getByRole('button', { name: 'Filter by Trait Perk' }).click();
    await page.getByRole('option', { name: /Slideshot/ }).click();
    await expect(drawer.getByRole('status')).toHaveText('3 of 4 matches');
    await expect(page).toHaveURL((url) => url.search === timeModeAndMap);

    await drawer.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('time') === 'one-month' &&
        url.searchParams.get('mode') === 'trials' &&
        url.searchParams.get('kineticType') === 'Hand Cannon' &&
        url.searchParams.get('exotic') === '4001' &&
        url.searchParams.get('perk') === 'Slideshot' &&
        url.searchParams.get('mapSearch') === 'Javelin',
    );
    await expect(filters.getByText('3 of 4 matches')).toBeVisible();

    await trigger.click();
    await drawer.getByRole('button', { name: 'Reset gear' }).click();
    await expect(drawer.getByRole('status')).toHaveText('3 of 4 matches');
    await drawer.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL((url) => url.search === timeModeAndMap);
    await expect(efficiencyTab).toHaveAttribute('aria-selected', 'true');

    await guards.assertClean();
  });

  test('The gear drawer switches between gear filters and weapon breakdown', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);
    const path = '/profile/smoke-user/c/char-warlock/metrics?mode=trials';
    await page.goto(path, { waitUntil: 'networkidle' });

    const gear = page.getByRole('group', { name: 'Gear filters' });
    const trigger = gear.getByRole('button', { name: /^Gear filters/ });
    const drawer = page.getByRole('dialog', { name: 'Gear filters' });
    const gearTab = drawer.getByRole('tab', { name: 'Gear', exact: true });
    const breakdownTab = drawer.getByRole('tab', { name: 'Weapon breakdown' });
    const breakdown = drawer.getByRole('region', {
      name: 'Weapon breakdown options',
    });
    const explorer = page.getByRole('region', {
      name: 'Weapon frame breakdown',
    });
    const apply = drawer.getByRole('button', { name: 'Apply filters' });
    const kineticPicker = drawer.getByRole('button', {
      name: 'Filter by Kinetic',
      exact: true,
    });
    const selectRose = async () => {
      await kineticPicker.click();
      await page.getByRole('option', { name: /Rose/ }).click();
    };
    const selectBreakdown = async (name: string, frame: string) => {
      await breakdownTab.click();
      await breakdown
        .getByRole('button', { name: 'Filter by Weapon type' })
        .click();
      await page
        .getByRole('listbox', { name: 'Weapon type' })
        .getByRole('option', { name: new RegExp(name) })
        .click();
      await breakdown
        .getByRole('button', { name: 'Filter by Breakdown frame' })
        .click();
      const choices = page.getByRole('listbox', { name: 'Breakdown frame' });
      await expect(
        choices.getByRole('option', { name: /Memento Mori/ }),
      ).toHaveCount(0);
      await choices.getByRole('option', { name: new RegExp(frame) }).click();
    };

    await expect(explorer).toHaveCount(0);
    await trigger.click();
    await expect(gearTab).toHaveAttribute('aria-selected', 'true');
    for (const slot of ['Kinetic', 'Energy', 'Power']) {
      const fields = drawer.getByRole('region', {
        name: `${slot} weapon filters`,
      });
      await expect(
        fields.getByRole('button', { name: `Filter by ${slot}`, exact: true }),
      ).toBeVisible();
      await expect(fields.getByRole('button', { name: /frame/i })).toHaveCount(
        0,
      );
    }
    await selectRose();
    await apply.click();
    await expect(gear.getByText('10 of 14 matches')).toBeVisible();

    await trigger.click();
    await selectBreakdown('Hand Cannon', 'Adaptive Frame');
    await expect(kineticPicker).toHaveCount(0);
    await expect(drawer.getByRole('status')).toHaveText('10 matches');
    await expect(page).toHaveURL((url) => url.searchParams.has('kinetic'));
    await drawer.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(explorer).toHaveCount(0);
    await expect(gear.getByText('10 of 14 matches')).toBeVisible();

    await trigger.click();
    await selectBreakdown('Hand Cannon', 'Adaptive Frame');
    await apply.click();
    await expect(
      explorer.getByText('Frame data for 13 of 14 matches.'),
    ).toBeVisible();
    await expect(
      explorer.getByRole('button', { name: /Adaptive Frame.*10 matches/ }),
    ).toHaveAttribute('aria-expanded', 'true');
    await expect(
      explorer.getByRole('button', { name: /Precision Frame/ }),
    ).toHaveCount(0);
    await expect(explorer.getByText('Rose', { exact: true })).toBeVisible();
    await expect(
      explorer.getByRole('region', { name: 'Energy pairings' }),
    ).toContainText('Matador 64');
    await expect(
      explorer.getByRole('region', { name: 'Power pairings' }),
    ).toContainText('Heavy Machine Gun');
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('mode') === 'trials' &&
        !url.searchParams.has('kinetic') &&
        url.searchParams.get('weaponType') === 'Hand Cannon' &&
        url.searchParams.get('weaponFrame') === 'Adaptive Frame',
    );
    await page.reload({ waitUntil: 'networkidle' });
    await trigger.click();
    await expect(breakdownTab).toHaveAttribute('aria-selected', 'true');
    await gearTab.click();
    await expect(breakdown).toHaveCount(0);
    await selectRose();
    await apply.click();
    await expect(explorer).toHaveCount(0);
    await expect(gear.getByText('10 of 14 matches')).toBeVisible();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.has('kinetic') &&
        !url.searchParams.has('weaponType') &&
        !url.searchParams.has('weaponFrame'),
    );

    await page.goto(
      path +
        '&kinetic=882778888&weaponType=Hand+Cannon&weaponFrame=Adaptive+Frame',
      { waitUntil: 'networkidle' },
    );
    await expect(explorer).toHaveCount(0);
    await expect(gear.getByText('10 of 14 matches')).toBeVisible();
    await guards.assertClean();
  });

  test('A weapon breakdown keeps its selection when the current window has no results', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-11T18:00:00Z'));
    const guards = await attachRuntimeGuards(page);
    const path = '/profile/smoke-user/c/char-warlock/metrics';
    await page.goto(
      `${path}?mode=trials&weaponType=Hand+Cannon&weaponFrame=Precision+Frame`,
      { waitUntil: 'networkidle' },
    );

    const breakdown = page.getByRole('region', {
      name: 'Weapon frame breakdown',
    });
    const frame = breakdown.getByRole('button', { name: /Precision Frame/ });
    await expect(frame).toHaveAttribute('aria-expanded', 'true');

    await page.getByRole('button', { name: 'All Time', exact: true }).click();
    await page.getByRole('button', { name: 'This Week', exact: true }).click();
    await expect(breakdown).toContainText(
      'No matches with Precision Frame in the selected date range and game mode.',
    );
    await expect(
      breakdown.getByRole('button', { name: /Adaptive Frame/ }),
    ).toHaveCount(0);
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('weaponFrame') === 'Precision Frame',
    );

    const trigger = page.getByRole('button', {
      name: 'Gear filters, 1 active',
    });
    const drawer = page.getByRole('dialog', { name: 'Gear filters' });
    await trigger.click();
    await expect(drawer.getByRole('status')).toHaveText('0 matches');
    await expect(
      drawer.getByRole('button', { name: 'Filter by Breakdown frame' }),
    ).toContainText('Precision Frame');
    await drawer.getByRole('button', { name: 'Close', exact: true }).click();

    await page.getByRole('button', { name: 'This Week', exact: true }).click();
    await page.getByRole('button', { name: 'All Time', exact: true }).click();
    await expect(frame).toHaveAttribute('aria-expanded', 'true');

    await page.goto(
      `${path}?mode=quickplay&weaponType=Hand+Cannon&weaponFrame=Precision+Frame`,
      { waitUntil: 'networkidle' },
    );
    await expect(breakdown).toContainText(
      'No matches with Hand Cannon in the selected date range and game mode.',
    );
    await trigger.click();
    await expect(
      drawer.getByRole('tab', { name: 'Weapon breakdown' }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(drawer.getByRole('status')).toHaveText('0 matches');
    await guards.assertClean();
  });

  test('Existing slot-frame links load and remain editable through their chips', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);
    const route = '/profile/smoke-user/c/char-warlock/metrics';
    const path = `${route}?mode=trials&kineticType=Hand+Cannon&kineticFrame=601&energyFrame=603&powerFrame=605`;
    const response = await page.goto(path, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);

    const gear = page.getByRole('group', { name: 'Gear filters' });
    const trigger = gear.getByRole('button', { name: /^Gear filters/ });
    const drawer = page.getByRole('dialog', { name: 'Gear filters' });
    const previewCount = drawer.getByRole('status');
    const appliedKinetic = gear.getByRole('button', {
      name: 'Remove Kinetic Hand Cannon · Adaptive Frame',
    });
    const appliedEnergy = gear.getByRole('button', {
      name: 'Remove Energy Aggressive Frame',
    });
    const appliedPower = gear.getByRole('button', {
      name: 'Remove Power Heavy Burst',
    });

    await expect(gear.getByText('5 of 14 matches')).toBeVisible();
    for (const chip of [appliedKinetic, appliedEnergy, appliedPower]) {
      await expect(chip).toBeVisible();
    }

    await trigger.click();
    await expect(previewCount).toHaveText('5 of 14 matches');
    await drawer.getByRole('button', { name: 'Reset gear' }).click();
    await expect(previewCount).toHaveText('14 of 14 matches');
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
    for (const chip of [appliedKinetic, appliedEnergy, appliedPower]) {
      await expect(chip).toBeVisible();
    }

    const insights = page.getByRole('region', { name: 'Anchor gear insights' });
    const comparison = insights.getByRole('group', {
      name: 'Frame comparison slot',
    });
    const energyComparison = comparison.getByRole('button', {
      name: 'Energy',
      exact: true,
    });
    const archetypePairings = insights.getByText('Archetype Pairings', {
      exact: true,
    });
    const filteredUrl = page.url();
    await expect(archetypePairings).toHaveCount(0);
    await expect(comparison.getByRole('button')).toHaveText([
      'Kinetic',
      'Energy',
      'Power',
    ]);
    await energyComparison.click();
    await expect(energyComparison).toHaveAttribute('aria-pressed', 'true');
    await expect(archetypePairings).toHaveCount(0);
    await expect(page).toHaveURL(filteredUrl);
    await expect(gear.getByText('5 of 14 matches')).toBeVisible();

    await appliedPower.click();
    await appliedEnergy.click();
    await expect(appliedKinetic).toBeVisible();
    await expect(gear.getByText('10 of 14 matches')).toBeVisible();
    const performance = page.getByRole('tablist', {
      name: 'Performance metric selector',
    });
    await expect(performance.getByText('0.80', { exact: true })).toBeVisible();

    await expect(comparison).toHaveCount(0);
    await expect(archetypePairings).toBeVisible();
    const energyPairings = insights.getByRole('region', {
      name: 'Energy frame pairings',
    });
    const powerPairings = insights.getByRole('region', {
      name: 'Power frame pairings',
    });
    await expect(energyPairings.getByText('Aggressive Frame')).toBeVisible();
    await expect(energyPairings.getByText('Lightweight Frame')).toBeVisible();
    await expect(powerPairings.getByText('Heavy Burst')).toBeVisible();
    await insights.getByRole('button', { name: 'Precision Frame' }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('kineticFrame') === '602',
    );
    await expect(gear.getByText('3 of 14 matches')).toBeVisible();
    await expect(performance.getByText('2.00', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('status', {
        name: 'Why anchor gear recommendations are hidden',
      }),
    ).toContainText('companion frames with 5+ matches each');

    await gear
      .getByRole('button', {
        name: 'Remove Kinetic Hand Cannon · Precision Frame',
      })
      .click();
    await expect(gear.getByText('14 of 14 matches')).toBeVisible();
    await expect(page).toHaveURL(
      (url) =>
        !url.searchParams.has('kineticType') &&
        !url.searchParams.has('kineticFrame'),
    );
    await guards.assertClean();
  });

  test('Metrics and Loadouts hand off shared filters in both directions', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);
    await page.goto('/profile/smoke-user/c/char-warlock/loadouts?minimum=0', {
      waitUntil: 'networkidle',
    });

    await page
      .getByRole('button', { name: 'Gear filters', exact: true })
      .click();
    const drawer = page.getByRole('dialog', { name: 'Gear filters' });
    await drawer.getByRole('tab', { name: 'Weapon breakdown' }).click();
    await drawer
      .getByRole('button', { name: 'Filter by Kinetic weapon type' })
      .click();
    await page.getByRole('option', { name: /Hand Cannon.*2 loadouts/ }).click();
    await drawer
      .getByRole('button', { name: 'Filter by Kinetic frame' })
      .click();
    await page
      .getByRole('option', { name: /Adaptive Frame.*2 loadouts/ })
      .click();
    await drawer.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('kineticType') === 'Hand Cannon' &&
        url.searchParams.get('kineticFrame') === '601',
    );
    await expect(
      page.getByRole('button', {
        name: 'Remove Kinetic Hand Cannon · Adaptive Frame',
      }),
    ).toBeVisible();
    await expect(
      page.getByText('Control Adaptive Rose', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Trials Precision Scout', { exact: true }),
    ).toHaveCount(0);

    const toMetrics = page.getByRole('link', {
      name: 'Analyze in Metrics',
    });
    await expect(toMetrics).toBeVisible();
    await toMetrics.click();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === '/profile/smoke-user/c/char-warlock/metrics' &&
        url.searchParams.get('kineticFrame') === '601',
    );
    await expect(
      page.getByRole('button', {
        name: 'Remove Kinetic Hand Cannon · Adaptive Frame',
      }),
    ).toBeVisible();

    const toLoadouts = page.getByRole('link', {
      name: 'View matching Loadouts',
    });
    await expect(toLoadouts).toBeVisible();
    await toLoadouts.click();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === '/profile/smoke-user/c/char-warlock/loadouts' &&
        url.searchParams.get('kineticFrame') === '601',
    );
    await expect(
      page.getByText('Control Adaptive Rose', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Trials Precision Scout', { exact: true }),
    ).toHaveCount(0);

    await page
      .getByRole('button', { name: 'Gear filters, 1 active' })
      .click();
    await drawer
      .getByRole('button', { name: 'Filter by Kinetic weapon type' })
      .click();
    await page.getByRole('option', { name: /Scout Rifle.*1 loadout/ }).click();
    await drawer.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('kineticType') === 'Scout Rifle' &&
        !url.searchParams.has('kineticFrame'),
    );
    await expect(
      page.getByText('Trials Precision Scout', { exact: true }),
    ).toBeVisible();
    await guards.assertClean();
  });

  test('Weapon breakdown round-trips between Metrics and Loadouts without losing low-match loadouts', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);
    await page.goto(
      '/profile/smoke-user/c/char-warlock/metrics?weaponType=Hand+Cannon&weaponFrame=Adaptive+Frame',
      { waitUntil: 'networkidle' },
    );
    await expect(
      page.getByRole('button', { name: 'Remove weapon breakdown' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'View matching Loadouts' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === '/profile/smoke-user/c/char-warlock/loadouts' &&
        url.searchParams.get('minimum') === '0' &&
        url.searchParams.get('weaponType') === 'Hand Cannon' &&
        url.searchParams.get('weaponFrame') === 'Adaptive Frame',
    );
    await expect(
      page.getByRole('button', { name: 'Remove weapon breakdown' }),
    ).toBeVisible();
    await expect(page.getByText('Showing 2 of 3 loadouts')).toBeVisible();
    await expect(
      page.getByText('Control Adaptive Rose', { exact: true }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Analyze in Metrics' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === '/profile/smoke-user/c/char-warlock/metrics' &&
        url.searchParams.get('weaponType') === 'Hand Cannon' &&
        url.searchParams.get('weaponFrame') === 'Adaptive Frame',
    );
    await expect(
      page.getByRole('button', { name: 'Remove weapon breakdown' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'View matching Loadouts' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('Showing 2 of 3 loadouts')).toBeVisible();
    await guards.assertClean();
  });
});

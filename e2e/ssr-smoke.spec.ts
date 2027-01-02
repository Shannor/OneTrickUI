import { type Page, expect, test } from '@playwright/test';

const HYDRATION_WARNING_RE =
  /hydration|did not match|tree hydrated|server rendered html/i;
const PREFETCH_OBSERVATION_MS = 500;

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

  test('Owner queues from Overview and My Loadouts, compares, and reads the release note', async ({
    page,
  }) => {
    const login = await page.request.get('/oauth?code=smoke-owner', {
      maxRedirects: 0,
    });
    expect(login.status()).toBe(302);
    const guards = await attachRuntimeGuards(page);
    const overviewPath = '/profile/smoke-user/c/char-hunter';
    await page.goto(overviewPath, { waitUntil: 'networkidle' });

    const topLoadouts = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Top Loadouts', exact: true }),
    });
    const add = topLoadouts.getByRole('button', {
      name: '+ Compare',
      exact: true,
    });
    await expect(add).toHaveCount(2);
    await add.first().click();

    const dock = page.getByRole('region', { name: 'Compare dock' });
    const navigateViaSidebar = async (name: string) => {
      if (page.viewportSize()?.width === 390) {
        await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
      }
      await page.getByRole('link', { name, exact: true }).first().click();
    };
    await navigateViaSidebar('Loadouts');
    await expect(page).toHaveURL(`${overviewPath}/loadouts`);
    await expect(
      page.getByRole('heading', { name: 'My Loadouts' }),
    ).toBeVisible();
    await expect(
      dock.getByRole('button', { name: 'Compare', exact: true }),
    ).toBeDisabled();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page
      .getByRole('heading', { name: 'Trials Precision Scout', exact: true })
      .locator('xpath=ancestor::*[@tabindex="0"][1]')
      .getByRole('button', { name: '+ Compare' })
      .click();

    await navigateViaSidebar('Overview');
    await expect(page).toHaveURL(overviewPath);
    await dock.getByRole('link', { name: 'Compare (2/3)' }).click();
    await expect(page).toHaveURL(/\/loadouts\/compare\?/);
    await expect(
      page.getByRole('heading', { name: 'Compare Loadouts', exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByText('Solar Rose Hunter', { exact: true })
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(
      page
        .getByText('Trials Precision Scout', { exact: true })
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(dock).toBeHidden();
    await guards.assertClean();

    await page.getByRole('link', { name: 'Back to Overview' }).click();
    await expect(page).toHaveURL(overviewPath);
    await expect(
      topLoadouts.getByRole('button', { name: 'In Compare', pressed: true }),
    ).toHaveCount(2);
    await expect(
      dock.getByRole('link', { name: 'Compare (2/3)' }),
    ).toBeVisible();

    await page.getByRole('button', { name: "What's New" }).click();
    const releaseNotes = page.getByRole('dialog', {
      name: "What's New in 1 Trick",
    });
    await expect(
      releaseNotes.getByRole('heading', {
        name: 'Compare Your Loadouts as You Browse',
      }),
    ).toBeVisible();
    await releaseNotes.getByRole('button', { name: 'Close' }).click();
    await expect(page).toHaveURL(overviewPath);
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

  test('Owner compares a session build with their scoreboard build and returns to the match', async ({
    page,
  }) => {
    const login = await page.request.get('/oauth?code=smoke-owner', {
      maxRedirects: 0,
    });
    expect(login.status()).toBe(302);
    const guards = await attachRuntimeGuards(page);
    const session = '/profile/smoke-user/c/char-hunter/sessions/sess-smoke-1';
    const match = `${session}/activities/inst-match-2`;
    await page.goto(session);
    await page.getByRole('tab', { name: 'Loadouts' }).click();
    await expect(page).toHaveURL(`${session}/loadouts`);
    await page
      .getByRole('heading', { name: 'Solar Rose Hunter', exact: true })
      .locator('../..')
      .getByRole('button', { name: '+ Compare' })
      .click();

    const dock = page.getByRole('region', { name: 'Compare dock' });
    await expect(
      dock.getByRole('button', { name: 'Compare', exact: true }),
    ).toBeDisabled();
    await page.getByRole('tab', { name: 'Games' }).click();
    await page
      .locator(`a[href="${match}"]`)
      .filter({ hasText: 'View Game Details' })
      .click();
    await expect(page).toHaveURL(match);

    await page
      .getByRole('button', { name: 'Inspect build for Smoke Guardian' })
      .click();
    const sheet = page.getByRole('dialog', { name: /Smoke Guardian/ });
    await expect(sheet).toBeVisible();
    await expect
      .poll(() =>
        dock.evaluate((node) => {
          const button = node.querySelector('button:disabled');
          if (!button) return false;
          const { left, top, width, height } = button.getBoundingClientRect();
          return !node.contains(
            document.elementFromPoint(left + width / 2, top + height / 2),
          );
        }),
      )
      .toBe(true);
    await sheet.getByRole('button', { name: '+ Compare' }).click();
    await expect(
      sheet.getByRole('button', { name: 'In Compare', pressed: true }),
    ).toBeVisible();
    await sheet.getByRole('button', { name: 'Close' }).click();

    await dock.getByRole('link', { name: 'Compare (2/3)' }).click();
    await expect(
      page.getByRole('heading', { name: 'Compare Loadouts' }),
    ).toBeVisible();
    for (const build of ['Solar Rose Hunter', 'Trials Precision Scout']) {
      await expect(
        page
          .getByText(build, { exact: true })
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
    }
    await page.getByRole('link', { name: 'Back to Match' }).click();
    await expect(page).toHaveURL(match);
    await expect(
      page.getByRole('heading', { name: 'Match Scoreboard' }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Inspect build for Smoke Guardian' })
      .click();
    await sheet.getByRole('link', { name: 'View Session' }).click();
    await expect(page).toHaveURL(session);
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

  test('Compare Dock carries detail and Similar picks through a head-to-head comparison', async ({
    page,
  }) => {
    const login = await page.request.get('/oauth?code=smoke-owner', {
      maxRedirects: 0,
    });
    expect(login.status()).toBe(302);
    const guards = await attachRuntimeGuards(page);
    const detail = '/profile/smoke-user/c/char-hunter/loadouts/snap-smoke-1';
    const compare = page.getByRole('button', { name: '+ Compare' });
    await page.goto(detail);
    await compare.click();

    for (const tab of [/^Metrics/, /^Sessions/, /^Similar/]) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(
        page.getByRole('button', { name: 'In Compare', pressed: true }),
      ).toBeVisible();
    }

    const variant = page.getByTestId('similar-candidate-snap-smoke-variant');
    await variant.getByRole('button', { name: '+ Compare' }).click();
    await expect(variant.getByRole('checkbox')).not.toBeChecked();
    const dock = page.getByRole('region', { name: 'Compare dock' });
    await dock.getByRole('link', { name: 'Compare (2/3)' }).click();
    await expect(
      page.getByRole('heading', { name: 'Compare Loadouts' }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Performance breakdown' }),
    ).toBeVisible();
    await page.getByText('Compare gear and class stats').click();
    await expect(
      page.getByText('Edge Transit', { exact: true }).filter({ visible: true }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Back to Similar Loadouts' }).click();
    await expect(page).toHaveURL(`${detail}/similar`);
    await expect(
      variant.getByRole('button', { name: 'In Compare', pressed: true }),
    ).toBeVisible();
    await expect(variant.getByRole('checkbox')).not.toBeChecked();
    await guards.assertClean();
  });

  test('Merged loads archived sources only when the owner activates the tab', async ({
    page,
  }) => {
    const login = await page.request.get('/oauth?code=smoke-owner', {
      maxRedirects: 0,
    });
    expect(login.status()).toBe(302);
    const guards = await attachRuntimeGuards(page);
    const detailPath =
      '/profile/smoke-user/c/char-hunter/loadouts/snap-smoke-1';
    const mergedPath = `${detailPath}/merged`;
    const mergedDataPath = `${mergedPath}.data`;
    const mergedRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === mergedDataPath) {
        mergedRequests.push(request.url());
      }
    });

    await page.goto(detailPath, { waitUntil: 'networkidle' });
    const mergedTab = page.getByRole('tab', { name: /Merged\s*2/ });
    await mergedTab.hover();
    await page.waitForTimeout(PREFETCH_OBSERVATION_MS);
    expect(mergedRequests, 'Merged data requests after hover').toEqual([]);
    await page.mouse.move(0, 0);

    await page.getByRole('tab', { name: 'Loadout', exact: true }).focus();
    await page.keyboard.press('End');
    await expect(mergedTab).toBeFocused();
    await page.waitForTimeout(PREFETCH_OBSERVATION_MS);
    expect(mergedRequests, 'Merged data requests after focus').toEqual([]);

    const mergedResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === mergedDataPath,
    );
    await page.keyboard.press('Enter');
    expect((await mergedResponse).ok()).toBe(true);
    await expect(page).toHaveURL(mergedPath);
    await expect(
      page.getByRole('button', { name: /Solar Hunter – Edge Transit/ }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Quiet Solar Hunter/ }),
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

    const toolbar = page.getByRole('region', { name: 'Loadout filters' });
    const modeTabs = toolbar.getByRole('group', {
      name: 'Filter by game mode',
    });
    const searchBox = toolbar.getByRole('searchbox');
    const gearButton = toolbar.getByRole('button', {
      name: 'Gear filters',
      exact: true,
    });
    const minimumControl = toolbar.getByRole('combobox', {
      name: 'Minimum Matches',
    });
    const sortControl = toolbar.getByRole('combobox', { name: 'Sort' });
    const [searchBoxY, gearButtonY, minimumY, sortY] = await Promise.all(
      [searchBox, gearButton, minimumControl, sortControl].map(
        async (control) => {
          const box = await control.boundingBox();
          expect(box).not.toBeNull();
          return box!.y;
        },
      ),
    );
    expect(searchBoxY).toBeCloseTo(gearButtonY);
    expect(minimumY).toBeCloseTo(sortY);
    if (page.viewportSize()?.width === 390) {
      await expect(gearButton).toHaveText('Filters', { useInnerText: true });
      expect(minimumY).toBeGreaterThan(searchBoxY);
    } else {
      await expect(gearButton).toHaveText('Gear filters', {
        useInnerText: true,
      });
      expect(minimumY).toBeCloseTo(searchBoxY);
      expect((await toolbar.boundingBox())?.height).toBeLessThanOrEqual(118);
    }

    const quickplay = modeTabs.getByRole('button', { name: 'Quickplay' });
    await quickplay.click();
    await expect(quickplay).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('mode') === 'quickplay',
    );

    await toolbar.getByRole('combobox', { name: 'Minimum Matches' }).click();
    await page.getByRole('option', { name: '10 games' }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('minimum') === '10' &&
        url.searchParams.get('mode') === 'quickplay',
    );
    await toolbar.getByRole('combobox', { name: 'Minimum Matches' }).click();
    await page.getByRole('option', { name: 'Off', exact: true }).click();
    await modeTabs.getByRole('button', { name: 'All', exact: true }).click();
    await expect(page).toHaveURL((url) => !url.searchParams.has('mode'));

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
    await expect(page.getByText('2 of 3 loadouts')).toBeVisible();

    const matchingLoadouts = page.getByText(
      /^(Solar Rose Hunter|Trials Precision Scout)$/,
    );
    await sortControl.click();
    await page
      .getByRole('option', { name: 'K/D · Ascending', exact: true })
      .click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('sortBy') === 'kd_ratio' &&
        url.searchParams.get('sortDir') === 'asc',
    );
    await sortControl.click();
    await page
      .getByRole('option', { name: 'Date created · Ascending', exact: true })
      .click();
    await expect(page).toHaveURL(
      (url) =>
        !url.searchParams.has('sortBy') &&
        url.searchParams.get('sortDir') === 'asc',
    );
    await expect(matchingLoadouts).toHaveText([
      'Solar Rose Hunter',
      'Trials Precision Scout',
    ]);

    await sortControl.click();
    await page
      .getByRole('option', { name: 'Date created · Descending', exact: true })
      .click();
    await expect(page).toHaveURL(
      (url) =>
        !url.searchParams.has('sortBy') && !url.searchParams.has('sortDir'),
    );
    await expect(matchingLoadouts).toHaveText([
      'Trials Precision Scout',
      'Solar Rose Hunter',
    ]);

    await sortControl.click();
    await page
      .getByRole('option', { name: 'Date created · Ascending', exact: true })
      .click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('sortDir') === 'asc',
    );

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
    await expect(page.getByText('1 of 3 loadouts')).toBeVisible();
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
    await expect(page.getByText('0 of 3 loadouts')).toBeVisible();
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

  test('Character metrics opens discovery launchpad, opts into baseline view, and preserves date and mode when clearing gear', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-20T18:00:00Z'));
    const login = await page.request.get('/oauth?code=smoke-owner', {
      maxRedirects: 0,
    });
    expect(login.status()).toBe(302);
    const guards = await attachRuntimeGuards(page);

    const response = await page.goto(
      '/profile/smoke-user/c/char-hunter/metrics',
      { waitUntil: 'networkidle' },
    );
    expect(response?.status()).toBe(200);
    const ssrHtml = await response!.text();
    expect(ssrHtml).toContain('Filter by known gear');

    const launchpad = page.getByRole('region', {
      name: 'Filter by known gear',
    });
    await expect(launchpad).toBeVisible();
    await page.getByRole('button', { name: 'All Time', exact: true }).click();
    await page.getByRole('button', { name: 'This Month', exact: true }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('time') === 'one-month',
    );

    await launchpad
      .getByRole('button', { name: /View all 4 matches/i })
      .click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('view') === 'all',
    );

    const efficiencyTab = page.getByRole('tab', { name: /eff(iciency)?/i });
    await expect(efficiencyTab).toBeVisible();
    await efficiencyTab.click();
    await expect(efficiencyTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Javelin-4').first()).toBeVisible();

    await page.getByLabel('Search maps').fill('Javelin');
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('mapSearch') === 'Javelin',
    );

    const modeTabs = page.getByRole('group', { name: 'Filter by game mode' });
    const trials = modeTabs.getByRole('button', { name: 'Trials' });
    await expect(
      modeTabs.getByRole('button', { name: 'All', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    if (page.viewportSize()?.width === 390) {
      await trials.tap();
    } else {
      await modeTabs.getByRole('button', { name: 'Competitive' }).focus();
      await page.keyboard.press('Tab');
      await expect(trials).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(trials).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('mode') === 'trials',
    );

    await page.getByRole('button', { name: 'Filter by Exotic Armor' }).click();
    await page.getByRole('option', { name: /Wormhusk Crown/ }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('time') === 'one-month' &&
        url.searchParams.get('mode') === 'trials' &&
        url.searchParams.get('exotic') === '4001' &&
        url.searchParams.get('mapSearch') === 'Javelin',
    );

    await page.getByRole('button', { name: 'Clear gear' }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('time') === 'one-month' &&
        url.searchParams.get('mode') === 'trials' &&
        url.searchParams.get('mapSearch') === 'Javelin' &&
        !url.searchParams.has('exotic'),
    );

    await guards.assertClean();
  });

  test('Weapon discovery funnel drills from Gun Type to Frame to Weapon into scoped Metrics without premature pairings', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);
    const path = '/profile/smoke-user/c/char-warlock/metrics?mode=trials';
    await page.goto(path, { waitUntil: 'networkidle' });

    const funnel = page.getByRole('region', {
      name: 'Weapon discovery funnel',
    });
    await expect(funnel).toBeVisible();
    await funnel.getByRole('button', { name: /Hand Cannon/ }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('weaponType') === 'Hand Cannon',
    );

    await funnel.getByRole('button', { name: /Adaptive Frame/ }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('weaponType') === 'Hand Cannon' &&
        url.searchParams.get('weaponFrame') === 'Adaptive Frame',
    );
    await expect(
      funnel.getByRole('region', { name: 'Energy pairings' }),
    ).toHaveCount(0);
    await expect(
      funnel.getByRole('region', { name: 'Power pairings' }),
    ).toHaveCount(0);

    await funnel.getByRole('button', { name: /Rose/ }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('mode') === 'trials' &&
        url.searchParams.get('kinetic') === '882778888' &&
        !url.searchParams.has('weaponType') &&
        !url.searchParams.has('weaponFrame'),
    );
    await expect(page.getByText('10 of 14 matches')).toBeVisible();

    await page.getByRole('button', { name: /Adaptive Frame guns/i }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.searchParams.get('weaponType') === 'Hand Cannon' &&
        url.searchParams.get('weaponFrame') === 'Adaptive Frame',
    );

    await guards.assertClean();
  });

  test('Metrics empty state offers recovery when a time window has zero matches', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-20T18:00:00Z'));
    const guards = await attachRuntimeGuards(page);
    await page.goto(
      '/profile/smoke-user/c/char-warlock/metrics?mode=quickplay&time=one-day',
      { waitUntil: 'networkidle' },
    );

    await expect(
      page.getByRole('heading', { name: 'No Matches in Selected Window' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Switch to All Modes' }).click();
    await expect(page).toHaveURL((url) => !url.searchParams.has('mode'));
    await page.getByRole('button', { name: 'Expand to All Time' }).click();
    await expect(page).toHaveURL((url) => !url.searchParams.has('time'));
    await expect(
      page.getByRole('region', { name: 'Filter by known gear' }),
    ).toBeVisible();
    await guards.assertClean();
  });

  test('Existing slot-frame links load directly into Step 2 Metrics', async ({
    page,
  }) => {
    const guards = await attachRuntimeGuards(page);
    const route = '/profile/smoke-user/c/char-warlock/metrics';
    const path = `${route}?mode=trials&kineticType=Hand+Cannon&kineticFrame=601&energyFrame=603&powerFrame=605`;
    const response = await page.goto(path, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);

    const gear = page.getByRole('group', { name: 'Gear filters' });
    await expect(gear.getByText('5 of 14 matches')).toBeVisible();
    const insights = page.getByRole('region', { name: 'Anchor gear insights' });
    const comparison = insights.getByRole('group', {
      name: 'Frame comparison slot',
    });
    const energyComparison = comparison.getByRole('button', {
      name: 'Energy',
      exact: true,
    });
    await expect(comparison.getByRole('button')).toHaveText([
      'Kinetic',
      'Energy',
      'Power',
    ]);
    await energyComparison.click();
    await expect(energyComparison).toHaveAttribute('aria-pressed', 'true');
    await expect(gear.getByText('5 of 14 matches')).toBeVisible();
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
      page.getByRole('button', { name: 'Filter by Kinetic' }),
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

    await page.getByRole('button', { name: 'Gear filters, 1 active' }).click();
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
      page.getByRole('region', { name: 'Weapon discovery funnel' }),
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
    await expect(page.getByText('2 of 3 loadouts')).toBeVisible();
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
      page.getByRole('region', { name: 'Weapon discovery funnel' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'View matching Loadouts' }).click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('2 of 3 loadouts')).toBeVisible();
    await guards.assertClean();
  });
});

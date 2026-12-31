import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  type ActionFunctionArgs,
  RouterProvider,
  createMemoryRouter,
} from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { action as mergeLoadoutAction } from '~/actions/merge-loadout';
import { type CharacterSnapshot, mergeSnapshots } from '~/api';
import { MergeLoadoutDialog } from '~/components/merge-loadout-dialog';
import {
  ENERGY_BUCKET,
  HELMET_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
} from '~/hooks/use-loadout';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeOneTrickError,
} from '~/test/api-helpers';
import {
  makeBaseItemInfo,
  makeSnapshot as makeBaseSnapshot,
  makeItemProperties,
  makeItemSnapshot,
  makeSimilarityGearComparison,
} from '~/test/loadout-fixtures';
import { makeActionArgs } from '~/test/router-helpers';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    mergeSnapshots: vi.fn(),
  };
});

const mockAuth = makeAuthResponse({
  refreshToken: 'refresh-token',
  refreshExpiresIn: 7776000,
  timestamp: new Date('2026-12-01T00:00:00Z'),
});

const mergeActionRoute = {
  path: '/action/merge-loadout',
  action: (args: ActionFunctionArgs) =>
    mergeLoadoutAction(
      makeActionArgs({
        request: args.request,
        pattern: '/action/merge-loadout',
      }),
    ),
};

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

function makeSnapshot({
  id,
  name,
  exoticArmorName,
  powerWeaponName,
  kineticInstanceId = '6917529000000000001',
  energyInstanceId = '6917529000000000002',
  subclassHash = 3284755031n,
}: {
  id: string;
  name: string;
  exoticArmorName?: string;
  powerWeaponName?: string;
  kineticInstanceId?: string;
  energyInstanceId?: string;
  subclassHash?: bigint;
}): CharacterSnapshot {
  const loadout: CharacterSnapshot['loadout'] = {
    [KINETIC_BUCKET]: makeItemSnapshot({
      itemHash: 111111n,
      instanceId: kineticInstanceId,
      bucketHash: BigInt(KINETIC_BUCKET),
      name: 'Rose',
    }),
    [ENERGY_BUCKET]: makeItemSnapshot({
      itemHash: 222222n,
      instanceId: energyInstanceId,
      bucketHash: BigInt(ENERGY_BUCKET),
      name: 'Matador 64',
    }),
    [SUBCLASS_BUCKET]: makeItemSnapshot({
      itemHash: subclassHash,
      instanceId: String(subclassHash),
      bucketHash: BigInt(SUBCLASS_BUCKET),
      name: 'Solar Hunter',
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: 'Solar Hunter',
          itemHash: subclassHash,
          instanceId: String(subclassHash),
          bucketHash: BigInt(SUBCLASS_BUCKET),
          tierType: 2,
          tierTypeName: 'Basic',
        }),
      }),
    }),
  };

  if (powerWeaponName) {
    loadout[POWER_BUCKET] = makeItemSnapshot({
      itemHash: 333333n,
      instanceId: `power-${id}`,
      bucketHash: BigInt(POWER_BUCKET),
      name: powerWeaponName,
    });
  }

  if (exoticArmorName) {
    loadout[HELMET_BUCKET] = makeItemSnapshot({
      itemHash: 444444n,
      instanceId: `exotic-${id}`,
      bucketHash: BigInt(HELMET_BUCKET),
      name: exoticArmorName,
      details: makeItemProperties({
        baseInfo: makeBaseItemInfo({
          name: exoticArmorName,
          itemHash: 444444n,
          instanceId: `exotic-${id}`,
          bucketHash: BigInt(HELMET_BUCKET),
          tierType: 6,
          tierTypeName: 'Exotic',
        }),
      }),
    });
  }

  return makeBaseSnapshot({
    id,
    name,
    hash: `hash-${id}`,
    loadout,
  });
}

async function selectCompatibleOption(
  user: ReturnType<typeof userEvent.setup>,
  optionTextMatch: RegExp,
) {
  const trigger = screen.getByRole('combobox');
  trigger.focus();
  await user.keyboard('{ArrowDown}');
  const option = screen.getByRole('option', { name: optionTextMatch });
  await user.click(option);
}

describe('MergeLoadoutDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuth).mockResolvedValue(mockAuth);
  });

  it.each([false, true])('merge flow (%s)', async (enabled) => {
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(apiOk(true));

    const snapA = makeSnapshot({
      id: 'snap-a',
      name: 'Solar Loadout',
      exoticArmorName: 'St0mp-EE5',
      powerWeaponName: 'Hammerhead',
    });
    const snapB = makeSnapshot({
      id: 'snap-b',
      name: 'Solar Loadout',
      exoticArmorName: 'Wormhusk Crown',
      powerWeaponName: 'Cataphract GL3',
    });

    const onOpenChange = vi.fn();

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <MergeLoadoutDialog
            isOpen={true}
            onOpenChange={onOpenChange}
            baseSnapshot={snapA}
            availableSnapshots={[snapA, snapB]}
            mergedBuildReviewEnabled={enabled}
          />
        ),
      },
      mergeActionRoute,
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Merge Session Loadouts')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByText(
        /St0mp-EE5/,
      ),
    ).toBeInTheDocument();

    const reviewBtn = screen.getByRole('button', { name: /review merge/i });
    expect(reviewBtn).toBeDisabled();

    // Open dropdown and verify diff subtitle differentiates same-named loadouts
    const trigger = screen.getByRole('combobox');
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    const option = screen.getByRole('option', {
      name: /Solar Loadout.*Exotic Armor: Wormhusk Crown.*Power Weapon: Cataphract GL3/i,
    });
    await user.click(option);

    // Side-by-side Differences table highlights what differs between Keep and Remove
    const diffTable = screen.getByTestId('merge-differences-summary');
    expect(diffTable).toHaveTextContent('Exotic Armor');
    expect(diffTable).toHaveTextContent('St0mp-EE5');
    expect(diffTable).toHaveTextContent('Wormhusk Crown');
    expect(diffTable).toHaveTextContent('Power Weapon');
    expect(diffTable).toHaveTextContent('Hammerhead');
    expect(diffTable).toHaveTextContent('Cataphract GL3');
    expect(diffTable).not.toHaveTextContent(/Kinetic Traits|Unavailable/);

    expect(reviewBtn).not.toBeDisabled();
    await user.click(reviewBtn);

    // Step 2: Review & Confirm
    expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();
    expect(screen.getByText('Review & Confirm Merge')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('review-kept-loadout')).getByText('St0mp-EE5'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('review-removed-loadout')).getByText(
        'Wormhusk Crown',
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('merge-direction-summary')).toHaveTextContent(
      /Removed.*Solar Loadout.*Kept \(Primary\).*Solar Loadout/i,
    );
    expect(screen.getByTestId('merge-warning-callout')).toHaveTextContent(
      enabled
        ? /restore archived sources.*change the primary.*Merged tab/i
        : /cannot be undone/i,
    );
    expect(screen.getByTestId('merge-warning-callout')).toHaveTextContent(
      /every session/i,
    );

    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(mergeSnapshots).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-a' },
        body: { sourceSnapshotIds: ['snap-b'] },
        headers: {
          Authorization: 'Bearer token-abc',
          'X-User-ID': 'user-1',
        },
      });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('shows preview gear diffs in both steps and submits the swapped direction', async () => {
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(apiOk(true));

    const snapA = makeSnapshot({
      id: 'snap-a',
      name: 'Loadout Alpha',
      exoticArmorName: 'St0mp-EE5',
    });
    const snapB = makeSnapshot({
      id: 'snap-b',
      name: 'Loadout Beta',
      exoticArmorName: 'Knucklehead Radar',
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <MergeLoadoutDialog
            isOpen={true}
            onOpenChange={vi.fn()}
            baseSnapshot={snapA}
            availableSnapshots={[snapA, snapB]}
            gearComparisons={
              new Map([[snapB.id, makeSimilarityGearComparison()]])
            }
          />
        ),
      },
      mergeActionRoute,
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    // Select Loadout Beta first, then swap direction
    await selectCompatibleOption(user, /Loadout Beta/i);
    const table = () => screen.getByTestId('merge-differences-summary');
    const rows = [
      ['Kinetic Traits', 'Slideshot', 'Perpetual Motion'],
      ['Energy Traits', 'Opening Shot', 'Killing Wind'],
      ['Active Set Bonuses', 'Iron Resolve (2pc)', 'None'],
      ['Armor Set Pieces', 'Iron Pledge (2pc)', 'Iron Pledge (1pc)'],
      ['Subclass Super', 'Golden Gun', 'Blade Barrage'],
      ['Aspects', 'Knock ’Em Down', 'On Your Mark'],
      ['Fragments', 'Unavailable', 'Unavailable'],
    ];
    const expectRows = (swapped: boolean) => {
      for (const [label, original, candidate] of rows) {
        const row = within(table()).getByText(label).parentElement;
        expect(row).toHaveTextContent(
          `${label}Keep${swapped ? candidate : original}Remove${swapped ? original : candidate}`,
        );
      }
    };
    expectRows(false);
    await user.click(screen.getByRole('button', { name: /swap direction/i }));
    expectRows(true);

    // Starting loadout (Alpha) is now in Remove section; Beta is selected in Keep section
    expect(
      within(screen.getByTestId('merge-step1-remove-section')).getByText(
        'Loadout Alpha',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByRole(
        'combobox',
      ),
    ).toHaveTextContent('Loadout Beta');
    expect(screen.getByTestId('merge-differences-summary')).toHaveTextContent(
      /Exotic Armor.*Knucklehead Radar.*St0mp-EE5/i,
    );

    await user.click(screen.getByRole('button', { name: /review merge/i }));
    expectRows(true);

    expect(
      within(screen.getByTestId('review-kept-loadout')).getByText(
        'Loadout Beta',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('review-removed-loadout')).getByText(
        'Loadout Alpha',
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('merge-direction-summary')).toHaveTextContent(
      /Removed.*Loadout Alpha.*Kept \(Primary\).*Loadout Beta/i,
    );

    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(mergeSnapshots).toHaveBeenCalledWith({
        path: { snapshotId: 'snap-b' },
        body: { sourceSnapshotIds: ['snap-a'] },
        headers: {
          Authorization: 'Bearer token-abc',
          'X-User-ID': 'user-1',
        },
      });
    });
  });

  it('preserves selection and swapped direction when clicking Back from the review step', async () => {
    const snapA = makeSnapshot({
      id: 'snap-a',
      name: 'Loadout Alpha',
      exoticArmorName: 'St0mp-EE5',
    });
    const snapB = makeSnapshot({
      id: 'snap-b',
      name: 'Loadout Beta',
      exoticArmorName: 'Dragon Shadow',
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <MergeLoadoutDialog
            isOpen={true}
            onOpenChange={vi.fn()}
            baseSnapshot={snapA}
            availableSnapshots={[snapA, snapB]}
          />
        ),
      },
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: /swap direction/i }));
    await selectCompatibleOption(user, /Loadout Beta/i);
    await user.click(screen.getByRole('button', { name: /review merge/i }));

    expect(screen.getByText('Review & Confirm Merge')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /back/i }));

    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('merge-step1-remove-section')).getByText(
        'Loadout Alpha',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByRole(
        'combobox',
      ),
    ).toHaveTextContent('Loadout Beta');
    expect(screen.getByTestId('merge-differences-summary')).toHaveTextContent(
      /Exotic Armor.*Dragon Shadow.*St0mp-EE5/i,
    );
    expect(
      screen.getByRole('button', { name: /review merge/i }),
    ).not.toBeDisabled();
  });

  it('keeps dialog open on Step 2 with error alert on failure and clears stale error after clicking Back', async () => {
    vi.mocked(mergeSnapshots).mockResolvedValueOnce(
      apiError(
        makeOneTrickError({
          message: 'Failed to merge: server rejected request',
        }),
      ),
    );

    const snapA = makeSnapshot({ id: 'snap-a', name: 'Loadout Alpha' });
    const snapB = makeSnapshot({ id: 'snap-b', name: 'Loadout Beta' });
    const onOpenChange = vi.fn();

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <MergeLoadoutDialog
            isOpen={true}
            onOpenChange={onOpenChange}
            baseSnapshot={snapA}
            availableSnapshots={[snapA, snapB]}
          />
        ),
      },
      mergeActionRoute,
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    await selectCompatibleOption(user, /Loadout Beta/i);
    await user.click(screen.getByRole('button', { name: /review merge/i }));
    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Failed to merge: server rejected request',
      );
    });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    await user.click(screen.getByRole('button', { name: /back/i }));
    await user.click(screen.getByRole('button', { name: /review merge/i }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('resets step, selection, and direction when closed and reopened for the same snapshot', async () => {
    const snapA = makeSnapshot({ id: 'snap-a', name: 'Loadout Alpha' });
    const snapB = makeSnapshot({ id: 'snap-b', name: 'Loadout Beta' });

    function Harness() {
      const [isOpen, setIsOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setIsOpen(true)}>
            Reopen Dialog
          </button>
          <MergeLoadoutDialog
            isOpen={isOpen}
            onOpenChange={setIsOpen}
            baseSnapshot={snapA}
            availableSnapshots={[snapA, snapB]}
          />
        </>
      );
    }

    const router = createMemoryRouter([{ path: '/', element: <Harness /> }]);
    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: /swap direction/i }));
    await selectCompatibleOption(user, /Loadout Beta/i);
    await user.click(screen.getByRole('button', { name: /review merge/i }));
    expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /back/i }));
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    await user.click(screen.getByRole('button', { name: 'Reopen Dialog' }));

    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByText(
        'Loadout Alpha',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /review merge/i }),
    ).toBeDisabled();
  });

  it('shows in-flight progress banner and blocks dismissal while merging', async () => {
    const snapA = makeSnapshot({ id: 'snap-a', name: 'Loadout Alpha' });
    const snapB = makeSnapshot({ id: 'snap-b', name: 'Loadout Beta' });
    const onOpenChange = vi.fn();

    let resolveMerge:
      ((value: ReturnType<typeof apiOk<boolean>>) => void) | undefined;
    vi.mocked(mergeSnapshots).mockImplementationOnce(
      () =>
        new Promise<ReturnType<typeof apiOk<boolean>>>((resolve) => {
          resolveMerge = resolve;
        }),
    );

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <MergeLoadoutDialog
            isOpen={true}
            onOpenChange={onOpenChange}
            baseSnapshot={snapA}
            availableSnapshots={[snapA, snapB]}
          />
        ),
      },
      mergeActionRoute,
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);

    await selectCompatibleOption(user, /Loadout Beta/i);
    await user.click(screen.getByRole('button', { name: /review merge/i }));
    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(screen.getByTestId('merge-progress-banner')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /back/i })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    resolveMerge?.(apiOk(true));

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('renders as a bottom sheet on mobile viewports and a centered dialog on desktop', () => {
    const snapA = makeSnapshot({ id: 'snap-a', name: 'Loadout Alpha' });
    const snapB = makeSnapshot({ id: 'snap-b', name: 'Loadout Beta' });
    const originalInnerWidth = window.innerWidth;

    try {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 390,
      });

      const mobileRouter = createMemoryRouter([
        {
          path: '/',
          element: (
            <MergeLoadoutDialog
              isOpen={true}
              onOpenChange={vi.fn()}
              baseSnapshot={snapA}
              availableSnapshots={[snapA, snapB]}
            />
          ),
        },
      ]);

      const { unmount } = render(<RouterProvider router={mobileRouter} />);
      expect(screen.getByRole('dialog')).toHaveAttribute(
        'data-presentation',
        'bottom-sheet',
      );
      unmount();

      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 1024,
      });

      const desktopRouter = createMemoryRouter([
        {
          path: '/',
          element: (
            <MergeLoadoutDialog
              isOpen={true}
              onOpenChange={vi.fn()}
              baseSnapshot={snapA}
              availableSnapshots={[snapA, snapB]}
            />
          ),
        },
      ]);

      render(<RouterProvider router={desktopRouter} />);
      expect(screen.getByRole('dialog')).toHaveAttribute(
        'data-presentation',
        'dialog',
      );
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
    }
  });
});

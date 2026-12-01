import '@testing-library/jest-dom';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { CharacterSnapshot } from '~/api';
import { MergeLoadoutDialog } from '~/components/merge-loadout-dialog';
import {
  ENERGY_BUCKET,
  HELMET_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
} from '~/hooks/use-loadout';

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
    [KINETIC_BUCKET]: {
      itemHash: 111111n,
      instanceId: kineticInstanceId,
      name: 'Rose',
      details: {
        baseInfo: {
          name: 'Rose',
          itemHash: 111111n,
          instanceId: kineticInstanceId,
          tierType: 5,
          tierTypeName: 'Legendary',
        },
        perks: [],
        stats: {},
      },
    } as any,
    [ENERGY_BUCKET]: {
      itemHash: 222222n,
      instanceId: energyInstanceId,
      name: 'Matador 64',
      details: {
        baseInfo: {
          name: 'Matador 64',
          itemHash: 222222n,
          instanceId: energyInstanceId,
          tierType: 5,
          tierTypeName: 'Legendary',
        },
        perks: [],
        stats: {},
      },
    } as any,
    [SUBCLASS_BUCKET]: {
      itemHash: subclassHash,
      instanceId: String(subclassHash),
      name: 'Solar Hunter',
      details: {
        baseInfo: {
          name: 'Solar Hunter',
          itemHash: subclassHash,
          instanceId: String(subclassHash),
          tierType: 2,
          tierTypeName: 'Basic',
        },
        perks: [],
        stats: {},
      },
    } as any,
  };

  if (powerWeaponName) {
    loadout[POWER_BUCKET] = {
      itemHash: 333333n,
      instanceId: `power-${id}`,
      name: powerWeaponName,
      details: {
        baseInfo: {
          name: powerWeaponName,
          itemHash: 333333n,
          instanceId: `power-${id}`,
          tierType: 5,
          tierTypeName: 'Legendary',
        },
        perks: [],
        stats: {},
      },
    } as any;
  }

  if (exoticArmorName) {
    loadout[HELMET_BUCKET] = {
      itemHash: 444444n,
      instanceId: `exotic-${id}`,
      name: exoticArmorName,
      details: {
        baseInfo: {
          name: exoticArmorName,
          itemHash: 444444n,
          instanceId: `exotic-${id}`,
          tierType: 6,
          tierTypeName: 'Exotic',
        },
        perks: [],
        stats: {},
      },
    } as any;
  }

  return {
    id,
    name,
    userId: 'user-1',
    characterId: 'char-1',
    hash: `hash-${id}`,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    loadout,
  };
}

function selectCompatibleOption(optionTextMatch: RegExp) {
  const trigger = screen.getByRole('combobox');
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  const option = screen.getByRole('option', { name: optionTextMatch });
  fireEvent.click(option);
}

describe('MergeLoadoutDialog', () => {
  it('shows directional roles, distinguishing option context, and submits default direction after review', async () => {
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

    const submittedPayloads: {
      baseLoadoutId: FormDataEntryValue | null;
      sourceSnapshotIds: FormDataEntryValue | null;
    }[] = [];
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
      {
        path: '/action/merge-loadout',
        action: async ({ request }) => {
          const formData = await request.formData();
          submittedPayloads.push({
            baseLoadoutId: formData.get('baseLoadoutId'),
            sourceSnapshotIds: formData.get('sourceSnapshotIds'),
          });
          return { ok: true };
        },
      },
    ]);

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
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    const option = screen.getByRole('option', {
      name: /Solar Loadout.*Exotic Armor: Wormhusk Crown.*Power Weapon: Cataphract GL3/i,
    });
    fireEvent.click(option);

    // Side-by-side Differences table highlights what differs between Keep and Remove
    const diffTable = screen.getByTestId('merge-differences-summary');
    expect(diffTable).toHaveTextContent('Exotic Armor');
    expect(diffTable).toHaveTextContent('St0mp-EE5');
    expect(diffTable).toHaveTextContent('Wormhusk Crown');
    expect(diffTable).toHaveTextContent('Power Weapon');
    expect(diffTable).toHaveTextContent('Hammerhead');
    expect(diffTable).toHaveTextContent('Cataphract GL3');

    expect(reviewBtn).not.toBeDisabled();
    fireEvent.click(reviewBtn);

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
      /cannot be undone/i,
    );
    expect(screen.getByTestId('merge-warning-callout')).toHaveTextContent(
      /every session/i,
    );

    fireEvent.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(submittedPayloads).toEqual([
        {
          baseLoadoutId: 'snap-a',
          sourceSnapshotIds: 'snap-b',
        },
      ]);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('swaps keep/remove direction inside the dialog and submits swapped baseLoadoutId and sourceSnapshotIds', async () => {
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

    const submittedPayloads: {
      baseLoadoutId: FormDataEntryValue | null;
      sourceSnapshotIds: FormDataEntryValue | null;
    }[] = [];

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
      {
        path: '/action/merge-loadout',
        action: async ({ request }) => {
          const formData = await request.formData();
          submittedPayloads.push({
            baseLoadoutId: formData.get('baseLoadoutId'),
            sourceSnapshotIds: formData.get('sourceSnapshotIds'),
          });
          return { ok: true };
        },
      },
    ]);

    render(<RouterProvider router={router} />);

    // Select Loadout Beta first, then swap direction
    selectCompatibleOption(/Loadout Beta/i);
    fireEvent.click(screen.getByRole('button', { name: /swap direction/i }));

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

    fireEvent.click(screen.getByRole('button', { name: /review merge/i }));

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

    fireEvent.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(submittedPayloads).toEqual([
        {
          baseLoadoutId: 'snap-b',
          sourceSnapshotIds: 'snap-a',
        },
      ]);
    });
  });

  it('preserves selection and swapped direction when clicking Back from the review step', () => {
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

    render(<RouterProvider router={router} />);

    fireEvent.click(screen.getByRole('button', { name: /swap direction/i }));
    selectCompatibleOption(/Loadout Beta/i);
    fireEvent.click(screen.getByRole('button', { name: /review merge/i }));

    expect(screen.getByText('Review & Confirm Merge')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /back/i }));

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
      {
        path: '/action/merge-loadout',
        action: async () => ({
          ok: false,
          error: 'Failed to merge: server rejected request',
        }),
      },
    ]);

    render(<RouterProvider router={router} />);

    selectCompatibleOption(/Loadout Beta/i);
    fireEvent.click(screen.getByRole('button', { name: /review merge/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Failed to merge: server rejected request',
      );
    });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    fireEvent.click(screen.getByRole('button', { name: /review merge/i }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('resets step, selection, and direction when closed and reopened for the same snapshot', () => {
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
    render(<RouterProvider router={router} />);

    fireEvent.click(screen.getByRole('button', { name: /swap direction/i }));
    selectCompatibleOption(/Loadout Beta/i);
    fireEvent.click(screen.getByRole('button', { name: /review merge/i }));
    expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Reopen Dialog' }));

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

    let resolveAction: ((value: { ok: boolean }) => void) | undefined;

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
      {
        path: '/action/merge-loadout',
        action: () =>
          new Promise<{ ok: boolean }>((resolve) => {
            resolveAction = resolve;
          }),
      },
    ]);

    render(<RouterProvider router={router} />);

    selectCompatibleOption(/Loadout Beta/i);
    fireEvent.click(screen.getByRole('button', { name: /review merge/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(screen.getByTestId('merge-progress-banner')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /back/i })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    resolveAction?.({ ok: true });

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
      const mobileDialog = screen.getByRole('dialog');
      expect(mobileDialog).toHaveClass('bottom-0', 'rounded-t-2xl');
      expect(mobileDialog).not.toHaveClass('top-[50%]');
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
      const desktopDialog = screen.getByRole('dialog');
      expect(desktopDialog).toHaveClass('top-[50%]');
      expect(desktopDialog).not.toHaveClass('rounded-t-2xl');
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      });
    }
  });
});

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { createRoutesStub, redirect } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { PreviewEnvironmentBadge } from './preview-environment-badge';

const branch = 'fix/ot-82-a-preview-branch-name-long-enough-to-truncate';
const previewEnv = {
  PREVIEW_BRANCH: 'ot-82',
  PREVIEW_BRANCH_REF: branch,
  PREVIEW_API_TARGET: 'onetrick-ot-82',
  FIRESTORE_DATABASE_ID: 'sbx-ot-82',
};

function renderBadge(
  env: ComponentProps<typeof PreviewEnvironmentBadge>['env'],
) {
  const Stub = createRoutesStub([
    { path: '/', Component: () => <PreviewEnvironmentBadge env={env} /> },
  ]);
  render(<Stub />);
}

describe('PreviewEnvironmentBadge', () => {
  it('opens deployment details on click and closes with the Close button', async () => {
    renderBadge(previewEnv);

    const badge = screen.getByRole('button', { name: `Preview ${branch}` });
    expect(badge).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => badge.click());

    const details = within(
      screen.getByRole('dialog', { name: 'Preview environment' }),
    );
    expect(details.getByText(branch)).toBeVisible();
    expect(details.getByText('onetrick-ot-82')).toBeVisible();
    expect(details.getByText('sbx-ot-82')).toBeVisible();

    act(() => details.getByRole('button', { name: 'Close' }).click());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(badge).toHaveFocus());
  });

  it('closes with Escape and restores focus', async () => {
    renderBadge(previewEnv);
    const badge = screen.getByRole('button', { name: `Preview ${branch}` });

    act(() => badge.click());
    expect(screen.getByRole('dialog')).toBeVisible();

    act(() => {
      screen
        .getByRole('dialog')
        .dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(badge).toHaveFocus());
  });

  it('uses the preview slug on deployments without a branch ref', () => {
    renderBadge({ PREVIEW_BRANCH: 'ot-82', FIRESTORE_DATABASE_ID: 'sandbox' });
    expect(screen.getByRole('button', { name: 'Preview ot-82' })).toBeVisible();
  });

  it('requires the existing preview branch configuration', () => {
    renderBadge({
      PREVIEW_BRANCH_REF: branch,
      FIRESTORE_DATABASE_ID: '(default)',
    });
    expect(screen.queryByRole('button', { name: /Preview/ })).toBeNull();
  });

  it('opens the selected profile after the popover closes during a switch', async () => {
    const user = userEvent.setup();
    const selectUser = vi.fn();
    let finishSwitch!: () => void;
    const pendingSwitch = new Promise<void>((resolve) => {
      finishSwitch = resolve;
    });
    const veteranPath = '/profile/preview-veteran/c/2305843009000000021';
    const Stub = createRoutesStub([
      {
        path: '/',
        Component: () => (
          <PreviewEnvironmentBadge
            env={previewEnv}
            activeUserId="preview-smoke-user"
          />
        ),
      },
      {
        path: '/action/switch-preview-user',
        action: async ({ request }) => {
          selectUser((await request.formData()).get('userId'));
          await pendingSwitch;
          return redirect(veteranPath);
        },
      },
      { path: veteranPath, Component: () => <h1>Preview Veteran profile</h1> },
    ]);
    render(<Stub />);

    await user.click(screen.getByRole('button', { name: `Preview ${branch}` }));
    await user.click(screen.getByRole('button', { name: 'Preview Veteran' }));
    await waitFor(() =>
      expect(selectUser).toHaveBeenCalledWith('preview-veteran'),
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    finishSwitch();
    expect(
      await screen.findByRole('heading', { name: 'Preview Veteran profile' }),
    ).toBeVisible();
  });
});

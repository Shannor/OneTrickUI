import { act, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PreviewEnvironmentBadge } from './preview-environment-badge';

const branch = 'fix/ot-82-a-preview-branch-name-long-enough-to-truncate';
const previewEnv = {
  PREVIEW_BRANCH: 'ot-82',
  PREVIEW_BRANCH_REF: branch,
  PREVIEW_API_TARGET: 'onetrick-ot-82',
  FIRESTORE_DATABASE_ID: 'sbx-ot-82',
};

describe('PreviewEnvironmentBadge', () => {
  it('opens deployment details on click and closes with the Close button', async () => {
    render(<PreviewEnvironmentBadge env={previewEnv} />);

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
    render(<PreviewEnvironmentBadge env={previewEnv} />);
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
    render(
      <PreviewEnvironmentBadge
        env={{ PREVIEW_BRANCH: 'ot-82', FIRESTORE_DATABASE_ID: 'sandbox' }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Preview ot-82' })).toBeVisible();
  });

  it('requires the existing preview branch configuration', () => {
    render(
      <PreviewEnvironmentBadge
        env={{ PREVIEW_BRANCH_REF: branch, FIRESTORE_DATABASE_ID: '(default)' }}
      />,
    );
    expect(screen.queryByRole('button', { name: /Preview/ })).toBeNull();
  });
});

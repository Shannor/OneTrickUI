import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PreviewEnvironmentBadge } from './preview-environment-badge';

describe('PreviewEnvironmentBadge', () => {
  it('shows the preview branch, backend and database', () => {
    render(
      <PreviewEnvironmentBadge
        env={{
          PREVIEW_BRANCH: 'ot-76',
          PREVIEW_API_TARGET: 'onetrick-ot-76',
          FIRESTORE_DATABASE_ID: 'sbx-ot-76',
        }}
      />,
    );

    const badge = within(
      screen.getByRole('complementary', { name: 'Preview environment' }),
    );
    expect(badge.getByText('ot-76')).toBeVisible();
    expect(badge.getByText('Backend onetrick-ot-76')).toBeVisible();
    expect(badge.getByText('Database sbx-ot-76')).toBeVisible();
  });

  it('is hidden without a preview branch', () => {
    render(
      <PreviewEnvironmentBadge env={{ FIRESTORE_DATABASE_ID: '(default)' }} />,
    );
    expect(
      screen.queryByRole('complementary', { name: 'Preview environment' }),
    ).toBeNull();
  });
});

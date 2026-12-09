import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRoutesStub, data } from 'react-router';
import { expect, it, vi } from 'vitest';

import { PreviewUserSwitcher } from './preview-user-switcher';

it('marks the current account, submits a selected fixture, and shows an unavailable account error', async () => {
  const selected = vi.fn();
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <PreviewUserSwitcher activeUserId="preview-smoke-user" />
      ),
    },
    {
      path: '/action/switch-preview-user',
      action: async ({ request }) => {
        selected((await request.formData()).get('userId'));
        return data(
          { error: 'This account is unavailable in this sandbox.' },
          { status: 503 },
        );
      },
    },
  ]);
  render(<Stub />);
  expect(
    screen.getByRole('button', { name: 'Preview Guardian (current)' }),
  ).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Preview Regular' })).toBeEnabled();
  await userEvent.click(
    screen.getByRole('button', { name: 'Preview Veteran' }),
  );
  await waitFor(() => expect(selected).toHaveBeenCalledWith('preview-veteran'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'unavailable in this sandbox',
  );
});

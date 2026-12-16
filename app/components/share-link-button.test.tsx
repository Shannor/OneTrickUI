import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShareLinkButton } from './share-link-button';

describe('ShareLinkButton', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('copies the current route path and query string to the clipboard', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/profile/u1/c/c1/metrics?time=one-week&mode=trials&kinetic=1001&mapSort=kd&mapDir=asc',
        ]}
      >
        <ShareLinkButton />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Share' }));

    expect(writeText).toHaveBeenCalledWith(
      'https://d2onetrick.com/profile/u1/c/c1/metrics?time=one-week&mode=trials&kinetic=1001&mapSort=kd&mapDir=asc',
    );
    expect(
      screen.getByRole('button', { name: 'Copied!' }),
    ).toBeInTheDocument();
  });

  it('handles clipboard failures gracefully without throwing', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard denied'));
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(
      <MemoryRouter initialEntries={['/profile/u1/c/c1/metrics?mode=trials']}>
        <ShareLinkButton />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Share' }));

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
  });
});

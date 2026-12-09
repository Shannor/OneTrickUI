import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter, data } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { TrackCompButton } from './track-comp-button';

describe('TrackCompButton', () => {
  it('submits the session, disables the button while busy, and allows retry after an error', async () => {
    let complete!: (result: { error: string }) => void;
    const result = new Promise<{ error: string }>((resolve) => {
      complete = resolve;
    });
    const action = vi.fn(async ({ request }: { request: Request }) => {
      expect((await request.formData()).get('sessionId')).toBe('session-1');
      return data(await result, { status: 503 });
    });
    const router = createMemoryRouter([
      { path: '/', element: <TrackCompButton sessionId="session-1" /> },
      { path: '/action/enable-comp-tracking', action },
    ]);
    render(<RouterProvider router={router} />);

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Track Comp' }));
    expect(
      screen.getByRole('button', { name: /enabling comp/i }),
    ).toBeDisabled();

    await act(async () => complete({ error: 'Try again.' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Try again.');
    expect(screen.getByRole('button', { name: 'Track Comp' })).toBeEnabled();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('shows mock confirmation after submitting the selected scenario', async () => {
    const action = vi.fn(async ({ request }: { request: Request }) => {
      expect((await request.formData()).get('mockScenario')).toBe('all-active');
      return { mockEnabled: true };
    });
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <TrackCompButton sessionId="session-1" mockScenario="all-active" />
        ),
      },
      { path: '/action/enable-comp-tracking', action },
    ]);
    render(<RouterProvider router={router} />);

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Track Comp' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Tracking Competitive',
    );
    expect(
      screen.queryByRole('button', { name: 'Track Comp' }),
    ).not.toBeInTheDocument();
  });
});

import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useSearchParamUpdater } from './use-search-param-updater';

function Harness() {
  const location = useLocation();
  const { updateSearchParams } = useSearchParamUpdater();

  return (
    <div>
      <output data-testid="search">{location.search}</output>
      <button
        type="button"
        onClick={() => updateSearchParams((next) => next.set('mode', 'trials'))}
      >
        Set Trials
      </button>
      <button
        type="button"
        onClick={() =>
          updateSearchParams((next) => next.set('time', 'one-week'))
        }
      >
        Set Week
      </button>
      <Link to="/metrics">Reset Link</Link>
    </div>
  );
}

describe('useSearchParamUpdater', () => {
  it('clears pending search ref after navigation so cleared params are not resurrected', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/metrics']}>
        <Harness />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Set Trials' }));
    expect(screen.getByTestId('search')).toHaveTextContent('?mode=trials');

    await user.click(screen.getByRole('link', { name: 'Reset Link' }));
    expect(screen.getByTestId('search')).toHaveTextContent('');

    await user.click(screen.getByRole('button', { name: 'Set Week' }));
    expect(screen.getByTestId('search')).toHaveTextContent('?time=one-week');
  });
});

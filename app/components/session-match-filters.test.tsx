import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useSearchParams } from 'react-router';
import { expect, it } from 'vitest';
import { makeSessionMatch } from '~/test/session-fixtures';

import { SessionMatchFilters } from './session-match-filters';

function SearchParams() {
  const [params] = useSearchParams();
  return <output>{params.toString()}</output>;
}

it('offers verified loadouts and mode names while preserving teammate selections', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/session?teammate=user-2']}>
      <SessionMatchFilters
        matches={[
          makeSessionMatch({
            mode: 'Control',
            snapshotId: 'solar',
            confidenceLevel: 'high',
          }),
          makeSessionMatch({
            mode: 'Clash',
            snapshotId: 'arc',
            confidenceLevel: 'noMatch',
          }),
        ]}
        loadouts={{
          solar: {
            id: 'solar',
            characterId: 'hunter',
            name: 'Solar',
            weapons: [],
            stats: [],
          },
          arc: {
            id: 'arc',
            characterId: 'hunter',
            name: 'Arc',
            weapons: [],
            stats: [],
          },
        }}
      />
      <SearchParams />
    </MemoryRouter>,
  );

  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  expect(screen.queryByRole('option', { name: 'Arc' })).not.toBeInTheDocument();
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Game mode' }),
    'Control',
  );
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Loadout' }),
    'solar',
  );
  expect(screen.getByRole('status')).toHaveTextContent(
    'teammate=user-2&mode=Control&loadout=solar',
  );
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Loadout' }),
    '',
  );
  expect(screen.getByRole('status')).toHaveTextContent(
    /^teammate=user-2&mode=Control$/,
  );
});

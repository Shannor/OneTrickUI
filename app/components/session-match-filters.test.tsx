import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useSearchParams } from 'react-router';
import { expect, it } from 'vitest';
import { useSessionCompanionFilter } from '~/hooks/use-session-companion-filter';
import { makeSessionMatch } from '~/test/session-fixtures';

import { SessionMatchFilters } from './session-match-filters';

function SearchParams() {
  const [params] = useSearchParams();
  return <output>{params.toString()}</output>;
}

const matches = [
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
];

const loadouts = {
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
};

function FilterPicker() {
  const { matchFilters } = useSessionCompanionFilter({ matches, loadouts });
  return <SessionMatchFilters filters={matchFilters} loadouts={loadouts} />;
}

it('uses validated match filters while preserving teammate selections', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter
      initialEntries={['/session?teammate=user-2&mode=Supremacy&loadout=arc']}
    >
      <FilterPicker />
      <SearchParams />
    </MemoryRouter>,
  );

  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  expect(screen.queryByRole('option', { name: 'Arc' })).not.toBeInTheDocument();
  const mode = screen.getByRole('combobox', { name: 'Game mode' });
  const loadout = screen.getByRole('combobox', { name: 'Loadout' });
  expect(mode).toHaveValue('');
  expect(loadout).toHaveValue('');
  await user.selectOptions(mode, 'Control');
  await user.selectOptions(loadout, 'solar');
  expect(mode).toHaveValue('Control');
  expect(loadout).toHaveValue('solar');
  expect(screen.getByRole('status')).toHaveTextContent(
    'teammate=user-2&mode=Control&loadout=solar',
  );
  await user.selectOptions(loadout, '');
  expect(screen.getByRole('status')).toHaveTextContent(
    /^teammate=user-2&mode=Control$/,
  );
});

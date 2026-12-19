import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  makeAuthResponse,
  makeCharacter,
  makeProfile,
} from '~/test/api-helpers';

import { CharacterLayout, buildCharacterSwitchHref } from './character-layout';

describe('buildCharacterSwitchHref', () => {
  it('preserves top-level loadouts, sessions, metrics, and fireteam sub-routes with search params', () => {
    expect(
      buildCharacterSwitchHref(
        'user-123',
        'char-1',
        'char-2',
        '/profile/user-123/c/char-1/loadouts',
        '?mode=trials&compare=first,second&compareMode=competitive',
      ),
    ).toBe('/profile/user-123/c/char-2/loadouts?mode=trials');

    expect(
      buildCharacterSwitchHref(
        'user-123',
        'char-1',
        'char-2',
        '/profile/user-123/c/char-1/sessions',
        '',
      ),
    ).toBe('/profile/user-123/c/char-2/sessions');

    expect(
      buildCharacterSwitchHref(
        'user-123',
        'char-1',
        'char-2',
        '/profile/user-123/c/char-1/metrics',
        '',
      ),
    ).toBe('/profile/user-123/c/char-2/metrics');
  });

  it('falls back to the character overview when switching from a nested detail page', () => {
    expect(
      buildCharacterSwitchHref(
        'user-123',
        'char-1',
        'char-2',
        '/profile/user-123/c/char-1/loadouts/loadout-99',
        '',
      ),
    ).toBe('/profile/user-123/c/char-2');
  });

  it('sanitizes malformed amp; query parameters when building character switch hrefs', () => {
    expect(
      buildCharacterSwitchHref(
        'user-123',
        'char-1',
        'char-2',
        '/profile/user-123/c/char-1/loadouts',
        '?minimum=1&amp;amp%3Bpage=2&amp;page=2',
      ),
    ).toBe('/profile/user-123/c/char-2/loadouts?minimum=1&page=2');
  });
});

describe('CharacterLayout', () => {
  it.each([
    ['profile owner', 'owner', 'user-123', false],
    ['signed-in viewer', 'viewer', 'another-user', true],
    ['signed-out visitor', 'viewer', undefined, false],
  ] as const)(
    'keeps the emblem inspection state for a %s after swapping Guardians',
    async (_label, type, viewerId, isInspected) => {
      const user = userEvent.setup();
      const router = createMemoryRouter(
        [
          {
            id: 'routes/profile-state',
            path: '/profile/:id/c/:characterId',
            element: <CharacterLayout />,
            HydrateFallback: () => null,
            loader: () => ({
              type,
              isSignedIn: Boolean(viewerId),
              auth: viewerId ? makeAuthResponse({ id: viewerId }) : undefined,
              profile: makeProfile({
                id: 'user-123',
                characters: [
                  makeCharacter(),
                  makeCharacter({
                    id: 'char-2',
                    class: 'Warlock',
                    light: 1995n,
                  }),
                ],
              }),
            }),
          },
        ],
        {
          initialEntries: ['/profile/user-123/c/char-1'],
        },
      );

      render(<RouterProvider router={router} />);

      const hunter = await screen.findByRole('heading', { name: 'Hunter' });
      expect(hunter.closest('[data-inspected]')).toHaveAttribute(
        'data-inspected',
        String(isInspected),
      );
      expect(
        screen.getByRole('link', { name: 'Switch to Warlock (1995)' }),
      ).toHaveAttribute('href', '/profile/user-123/c/char-2');

      await user.click(screen.getByRole('button', { name: 'Swap Guardian' }));
      await user.click(screen.getByRole('link', { name: /^Warlock/ }));

      const warlock = await screen.findByRole('heading', { name: 'Warlock' });
      expect(warlock.closest('[data-inspected]')).toHaveAttribute(
        'data-inspected',
        String(isInspected),
      );
    },
  );
});

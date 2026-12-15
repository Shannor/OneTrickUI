import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { createRoutesStub } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  makeAuthResponse,
  makeCharacter,
  makeProfile,
} from '~/test/api-helpers';

import { Landing } from './landing';

type LandingLoaderData = ComponentProps<typeof Landing>['loaderData'];

function renderLanding(overrides: Partial<LandingLoaderData> = {}) {
  const loaderData: LandingLoaderData = {
    activeCount: 0,
    activeSessions: [],
    recent: [],
    todayCount: 0,
    weekCount: 0,
    auth: undefined,
    profile: null,
    selectedCharacterId: null,
    recentProfiles: {},
    ...overrides,
  };

  const Stub = createRoutesStub([
    {
      id: 'landing',
      path: '/',
      Component: Landing,
    },
  ]);

  return render(
    <Stub
      initialEntries={['/']}
      hydrationData={{ loaderData: { landing: loaderData } }}
    />,
  );
}

describe('Landing Component', () => {
  it('renders "Start a Session" link when profile is null (signed out)', () => {
    renderLanding();

    const links = screen.getAllByRole('link', { name: /start a session/i });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', '/login');
  });

  it('renders "Continue to {displayName}" link when profile is provided (signed in)', () => {
    renderLanding({
      auth: makeAuthResponse({ id: '123' }),
      profile: makeProfile({
        id: '123',
        displayName: 'Guardian#1234',
        uniqueName: 'Guardian#1234',
        characters: [],
        membershipId: '456',
      }),
    });

    const link = screen.getByRole('link', {
      name: /continue to guardian#1234/i,
    });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/profile/123');
  });

  it('renders "Continue to {displayName}" link directly to Overview when character is selected', () => {
    renderLanding({
      auth: makeAuthResponse({ id: '123' }),
      profile: makeProfile({
        id: '123',
        displayName: 'Guardian#1234',
        uniqueName: 'Guardian#1234',
        characters: [makeCharacter({ id: 'char-456' })],
        membershipId: '456',
      }),
      selectedCharacterId: 'char-456',
    });

    const link = screen.getByRole('link', {
      name: /continue to guardian#1234/i,
    });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/profile/123/c/char-456');
  });

  it('renders primary CTA as a direct anchor element without a parent button wrapper', () => {
    renderLanding();

    const link = screen.getAllByRole('link', { name: /start a session/i })[0];
    expect(link.tagName).toBe('A');
    expect(link.closest('button')).toBeNull();
  });

  it('hoists JSX <title>, <meta>, and <link rel="canonical"> into document.head', () => {
    renderLanding();

    expect(document.title).toBe(
      '1 Trick — Destiny 2 PvP Loadout & Session Tracker',
    );
    expect(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute('content'),
    ).toContain('Track your Destiny 2 PvP performance');
    expect(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute('href'),
    ).toBe('https://d2onetrick.com/');
  });
});

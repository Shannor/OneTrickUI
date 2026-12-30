import {
  type RouteConfig,
  index,
  layout,
  route,
} from '@react-router/dev/routes';

export default [
  layout('layouts/sidebar.tsx', [
    index('routes/landing.tsx'),
    route('sessions', 'routes/community-sessions.tsx'),
    route('search', 'routes/search.tsx'),
    // Public Routes
    route('profile/:id', 'routes/profile-state.tsx', [
      index('routes/character-select.tsx'),
      route('c/:characterId', 'layouts/character-layout.tsx', [
        index('routes/home.tsx'),
        route('activities/:instanceId', 'routes/activity.tsx'),
        route('sessions', 'routes/sessions.tsx'),
        route(
          'sessions/:sessionId/activities/:instanceId',
          'routes/activity.tsx',
          { id: 'session-activity' },
        ),
        route('sessions/:sessionId', 'routes/session.tsx', [
          index('routes/session-games.tsx', { id: 'session-games' }),
          route('metrics', 'routes/session-metrics.tsx', {
            id: 'session-metrics',
          }),
          route('loadouts', 'routes/session-loadouts.tsx', {
            id: 'session-loadout',
          }),
        ]),
        route('loadouts', 'routes/loadouts.tsx'),
        route('loadouts/merged', 'routes/loadouts-merged.tsx'),
        route('loadouts/compare', 'routes/loadout-comparison.tsx'),
        route('loadouts/:snapshotId', 'routes/loadout.tsx', [
          index('routes/loadout-details.tsx', { id: 'loadout-details' }),
          route('metrics', 'routes/loadout-metrics.tsx', {
            id: 'loadout-metrics',
          }),
          route('sessions', 'routes/loadout-sessions.tsx', {
            id: 'loadout-sessions',
          }),
          route('similar', 'routes/loadout-similar.tsx', {
            id: 'loadout-similar',
          }),
        ]),
        route('metrics', 'routes/character-metrics.tsx', {
          id: 'character-metrics',
        }),
        route('fireteam', 'routes/fireteam.tsx'),
      ]),
    ]),
  ]),
  route(
    'resources/home/:userId/:characterId/:section',
    'routes/home-context.ts',
  ),
  route('resources/snapshots/:snapshotId', 'routes/snapshot-preview.ts'),
  route('login', 'routes/login.tsx'),
  route('oauth', 'routes/oauth.tsx'),
  // SEO / Crawlers
  route('robots.txt', 'routes/robots.txt.ts'),
  route('sitemap.xml', 'routes/sitemap.xml.ts'),
  route('og/session/:sessionId.png', 'routes/og.session.$sessionId.png.ts'),
  route('og/loadout/:snapshotId.png', 'routes/og.loadout.$snapshotId.png.ts'),
  // Favicon & Icons
  route('favicon.ico', 'routes/favicon.ico.ts', { id: 'favicon-ico' }),
  route('apple-touch-icon.png', 'routes/apple-touch-icon.png.ts', {
    id: 'apple-touch-icon',
  }),
  route('apple-touch-icon-precomposed.png', 'routes/apple-touch-icon.png.ts', {
    id: 'apple-touch-icon-precomposed',
  }),
  route('apple-touch-icon-120x120.png', 'routes/apple-touch-icon.png.ts', {
    id: 'apple-touch-icon-120x120',
  }),
  route(
    'apple-touch-icon-120x120-precomposed.png',
    'routes/apple-touch-icon.png.ts',
    { id: 'apple-touch-icon-120x120-precomposed' },
  ),
  route('apple-touch-icon-152x152.png', 'routes/apple-touch-icon.png.ts', {
    id: 'apple-touch-icon-152x152',
  }),
  route(
    'apple-touch-icon-152x152-precomposed.png',
    'routes/apple-touch-icon.png.ts',
    { id: 'apple-touch-icon-152x152-precomposed' },
  ),
  route('apple-touch-icon-180x180.png', 'routes/apple-touch-icon.png.ts', {
    id: 'apple-touch-icon-180x180',
  }),
  route(
    'apple-touch-icon-180x180-precomposed.png',
    'routes/apple-touch-icon.png.ts',
    { id: 'apple-touch-icon-180x180-precomposed' },
  ),
  // User Actions
  route('action/set-theme', 'actions/set-theme.ts'),
  route('action/set-preference', 'actions/set-preference.ts'),
  route('action/logout', 'actions/logout.ts'),
  route('action/start-session', 'actions/start-session.ts'),
  route('action/goals/:userId/:characterId', 'actions/create-player-goal.ts'),
  route(
    'action/goals/:userId/:characterId/:goalId',
    'actions/update-player-goal.ts',
  ),
  route('action/enable-comp-tracking', 'actions/enable-comp-tracking.ts'),
  route('action/start-fireteam-sessions', 'actions/start-fireteam-sessions.ts'),
  route('action/end-session', 'actions/end-session.ts'),
  route('action/merge-loadout', 'actions/merge-loadout.ts'),
  route('action/update-session', 'actions/update-session.ts'),
  route('action/update-loadout', 'actions/update-loadout.ts'),
  route('action/delete-session', 'actions/delete-session.ts'),
  route('action/delete-snapshot', 'actions/delete-snapshot.ts'),
  route('action/switch-preview-user', 'actions/switch-preview-user.ts'),
  route('action/dev-login', 'actions/dev-login.ts'),
] satisfies RouteConfig;

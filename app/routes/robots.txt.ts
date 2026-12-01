import { getRequestLogger } from '~/.server/logger';

import type { Route } from './+types/robots.txt';

export function loader({ request, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  log.set({ route: 'routes/robots.txt' });
  let origin = 'https://d2onetrick.com';
  try {
    const url = new URL(request.url);
    origin = `${url.protocol}//${url.host}`;
  } catch {
    // Fallback to default origin
  }

  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /*?*page=',
    'Disallow: /*?*minimum=',
    'Disallow: /*?*sortBy=',
    'Disallow: /*?*gameMode=',
    'Disallow: /*?*mode=',
    'Disallow: /*?*status=',
    'Disallow: /*?*teammate=',
    'Disallow: /*?*excludeTeammate=',
    'Disallow: /search?*',
    'Disallow: /*?*amp;',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

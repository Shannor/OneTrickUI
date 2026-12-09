import { clsx } from 'clsx';
import { useEffect } from 'react';
import {
  Links,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
} from 'react-router';
import type { ShouldRevalidateFunctionArgs } from 'react-router';
import {
  PreventFlashOnWrongTheme,
  type Theme,
  ThemeProvider,
  useTheme,
} from 'remix-themes';
import { getAuth, getCachedUser } from '~/.server/auth';
import { cacheControlMiddleware } from '~/.server/cache-control';
import { cloudRunAuthMiddleware } from '~/.server/cloud-run-auth';
import { evlogMiddleware, getRequestLogger } from '~/.server/logger';
import { prefetchGuardMiddleware } from '~/.server/prefetch-guard';
import { getPreviewConfig, isLocalDevLogin } from '~/.server/preview-config';
import { queryGuardMiddleware } from '~/.server/query-guard';
import { themeSessionResolver } from '~/.server/sessions';
import type { Character } from '~/api';
import { client } from '~/api/client.gen';
import { DevWorktreeBadge } from '~/components/dev-worktree-badge';
import { ErrorBoundaryContent } from '~/components/error-boundary-content';
import { GoogleAnalytics } from '~/components/google-analytics';
import { ModeToggle } from '~/components/mode-toggle';
import { PreviewEnvironmentBadge } from '~/components/preview-environment-badge';
import { Toaster } from '~/components/ui/sonner';
import { useToastNotification } from '~/hooks/use-toast-notification';
import { getDefaultBaseUrl } from '~/lib/api-config';
import type { PreviewFirebaseConfig } from '~/lib/firebaseConfig';
import { initTracking, trackUserSession } from '~/lib/tracking';

import type { Route } from './+types/root';
import stylesheet from './app.css?url';

export const middleware: Route.MiddlewareFunction[] = [
  prefetchGuardMiddleware,
  queryGuardMiddleware,
  cacheControlMiddleware,
  cloudRunAuthMiddleware,
  evlogMiddleware,
];

if (typeof window !== 'undefined') {
  initTracking();
}

client.setConfig({
  baseUrl: getDefaultBaseUrl(),
});

export const links: Route.LinksFunction = () => [
  // Favicon and app icons
  {
    rel: 'icon',
    type: 'image/x-icon',
    href: '/logo.ico',
    media: '(prefers-color-scheme: light)',
  },
  {
    rel: 'icon',
    type: 'image/x-icon',
    href: '/logo-white.ico',
    media: '(prefers-color-scheme: dark)',
  },
  {
    rel: 'apple-touch-icon',
    href: '/apple-touch-icon.png',
  },
  { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
  {
    rel: 'preconnect',
    href: 'https://fonts.gstatic.com',
    crossOrigin: 'anonymous',
  },
  {
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Iceland&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap',
  },
  { rel: 'stylesheet', href: stylesheet },
];
export type RootUser = {
  id: string;
  membershipId: string;
  primaryMembershipId: string;
  name?: string;
  displayName?: string;
  uniqueName?: string;
  characters?: Character[];
};

export type RootLoaderData = {
  ENV: {
    FIRESTORE_DATABASE_ID: string;
    PREVIEW_BRANCH?: string;
    PREVIEW_BRANCH_REF?: string;
    PREVIEW_API_TARGET?: string;
    PREVIEW_FIREBASE_CONFIG?: PreviewFirebaseConfig;
  };
  theme: Theme | null;
  user: RootUser | null;
  previewUserId?: string;
};

export const loader = async ({
  request,
  context,
}: Route.LoaderArgs): Promise<RootLoaderData> => {
  const log = getRequestLogger(context);
  log.set({ loader: 'root' });
  let theme: Theme | null = null;
  try {
    const { getTheme } = await themeSessionResolver(request);
    theme = getTheme();
  } catch (e) {
    log.error(e instanceof Error ? e : String(e), {
      step: 'resolve_theme_session',
    });
    theme = null;
  }

  let user: RootUser | null = null;
  try {
    const auth = await getAuth(request);
    if (auth?.id) {
      user = {
        id: auth.id,
        membershipId: auth.membershipId,
        primaryMembershipId: auth.primaryMembershipId,
      };
      log.set({ user: { id: auth.id, membershipId: auth.membershipId } });
      try {
        const { data: profile } = await getCachedUser(request, auth.id);
        if (profile?.displayName) {
          user = {
            ...user,
            name: profile.displayName,
            displayName: profile.displayName,
            uniqueName: profile.uniqueName,
            characters: profile.characters ?? [],
          };
          log.set({
            user: {
              id: auth.id,
              displayName: profile.displayName,
            },
          });
        }
      } catch (e) {
        log.error(e instanceof Error ? e : String(e), {
          step: 'fetch_user_profile',
        });
      }
    }
  } catch (e) {
    log.error(e instanceof Error ? e : String(e), {
      step: 'resolve_auth_session',
    });
    user = null;
  }

  const previewBranch = process.env.PREVIEW_BRANCH?.trim() || undefined;
  const projectId = process.env.PREVIEW_FIREBASE_PROJECT_ID?.trim();
  const apiKey = process.env.PREVIEW_FIREBASE_API_KEY?.trim();
  const appId = process.env.PREVIEW_FIREBASE_APP_ID?.trim();

  return {
    theme,
    user,
    previewUserId:
      !isLocalDevLogin() && getPreviewConfig() ? user?.id : undefined,
    ENV: {
      FIRESTORE_DATABASE_ID:
        process.env.FIRESTORE_DATABASE_ID?.trim() || '(default)',
      PREVIEW_BRANCH: previewBranch,
      ...(previewBranch && {
        PREVIEW_BRANCH_REF: process.env.PREVIEW_BRANCH_REF?.trim() || undefined,
      }),
      ...(previewBranch && projectId && apiKey && appId
        ? { PREVIEW_FIREBASE_CONFIG: { projectId, apiKey, appId } }
        : {}),
      PREVIEW_API_TARGET: process.env.PREVIEW_API_TARGET?.trim() || undefined,
    },
  };
};

// Built-in React Router route module export that controls when the root loader re-runs on navigation
export function shouldRevalidate({
  formMethod,
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod && formMethod !== 'GET') {
    return defaultShouldRevalidate;
  }
  if (
    currentUrl.pathname === '/oauth' ||
    nextUrl.pathname === '/oauth' ||
    currentUrl.pathname === '/login' ||
    nextUrl.pathname === '/login'
  ) {
    return defaultShouldRevalidate;
  }
  return false;
}

// Wrap your app with ThemeProvider.
// `specifiedTheme` is the stored theme in the session storage.
// `themeAction` is the action name that's used to change the theme in the session storage.
export default function AppWithProviders() {
  const data = useLoaderData<typeof loader>();
  return (
    <ThemeProvider specifiedTheme={data.theme} themeAction="/action/set-theme">
      <App />
    </ThemeProvider>
  );
}

export function App() {
  const data = useLoaderData<typeof loader>();
  const [theme] = useTheme();
  useToastNotification();

  useEffect(() => {
    trackUserSession(data.user);
  }, [data.user]);

  return (
    // Needed for setting the theme on the website
    <html lang="en" className={clsx(theme)} suppressHydrationWarning={true}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <GoogleAnalytics />
        <meta
          name="keywords"
          content="destiny, destiny 2, d2, one trick, tracker, destiny pvp, pvp, loadouts, sessions, stats, min-max"
        />
        <meta name="robots" content="index, follow" />
        <meta property="og:site_name" content="1 Trick" />
        <PreventFlashOnWrongTheme ssrTheme={Boolean(data.theme)} />
        <Links />
      </head>
      <body className="min-h-screen w-full max-w-full overflow-x-hidden bg-background font-sans text-foreground antialiased">
        <PreviewEnvironmentBadge
          env={data.ENV}
          activeUserId={data.previewUserId}
        />
        <Outlet />
        {import.meta.env.DEV && !data.ENV.PREVIEW_BRANCH ? (
          <DevWorktreeBadge />
        ) : null}
        <Toaster />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <ThemeProvider specifiedTheme={null} themeAction="/action/set-theme">
      <ErrorBoundaryWithTheme error={error} />
    </ThemeProvider>
  );
}

function ErrorBoundaryWithTheme({ error }: { error: unknown }) {
  const [theme] = useTheme();

  return (
    <html lang="en" className={clsx(theme)} suppressHydrationWarning={true}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <GoogleAnalytics />
        <title>Error — 1 Trick</title>
        <meta
          name="description"
          content="An error occurred while loading this page on 1 Trick."
        />
        <meta name="robots" content="noindex, follow" />
        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="1 Trick" />
        <meta property="og:title" content="Error — 1 Trick" />
        <meta
          property="og:description"
          content="An error occurred while loading this page on 1 Trick."
        />
        <meta
          property="og:image"
          content="https://d2onetrick.com/og-image.png"
        />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Error — 1 Trick" />
        <meta
          name="twitter:description"
          content="An error occurred while loading this page on 1 Trick."
        />
        <meta
          name="twitter:image"
          content="https://d2onetrick.com/twitter-image.png"
        />
        <PreventFlashOnWrongTheme ssrTheme={false} />
        <Links />
      </head>
      <body className="relative min-h-screen bg-background font-sans text-foreground antialiased">
        <div className="absolute right-4 top-4 z-50">
          <ModeToggle />
        </div>
        <ErrorBoundaryContent error={error} />
        <Scripts />
      </body>
    </html>
  );
}

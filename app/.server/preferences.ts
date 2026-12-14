import { createCookieSessionStorage } from 'react-router';
import { getRequestLogger } from '~/.server/logger';
import type { Character, Profile } from '~/api';
import { mergeFireteamCharacterPreferences } from '~/lib/fireteam-sessions';

type SessionData = {
  character?: Character;
  fireteam?: Record<string, string>;
  profile?: Omit<Profile, 'characters'>;
};

type SessionFlashData = {
  error: string;
};

const isProd = process.env.NODE_ENV === 'production';
const MAX_PREFERENCES_COOKIE_BYTES = 3800;

const { getSession, commitSession, destroySession } =
  createCookieSessionStorage<SessionData, SessionFlashData>({
    // a Cookie from `createCookie` or the CookieOptions to create one
    cookie: {
      name: '__preferences_session',
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secrets: ['s3cret1'],
      secure: isProd,
    },
  });

function sanitizeValue<T>(value: T): T {
  if (!value) {
    return value;
  }
  try {
    const jsonStr = JSON.stringify(value, (_, v) =>
      typeof v === 'bigint' ? Number(v) : (v as unknown),
    );
    // SAFETY: JSON parse recreates the shape of value with BigInts converted to Numbers
    return JSON.parse(jsonStr) as T;
  } catch {
    return value;
  }
}

async function getPreferences(request: Request): Promise<SessionData> {
  const log = getRequestLogger();
  const preferences = await getSession(request.headers.get('Cookie'));
  const character = preferences.get('character');
  const fireteam = preferences.get('fireteam');
  const profile = preferences.get('profile');
  log.set({
    fn: 'getPreferences',
    preferences: {
      hasCharacter: Boolean(character),
      hasProfile: Boolean(profile),
      fireteamCount: fireteam ? Object.keys(fireteam).length : 0,
    },
  });
  return {
    character: sanitizeValue(character),
    fireteam,
    profile: sanitizeValue(profile),
  };
}

async function setPreferences(request: Request, preferences: SessionData) {
  const log = getRequestLogger();
  log.set({
    fn: 'setPreferences',
    preferences: {
      characterId: preferences.character?.id,
      profileId: preferences.profile?.id,
      fireteamCount: preferences.fireteam
        ? Object.keys(preferences.fireteam).length
        : undefined,
    },
  });
  const session = await getSession(request.headers.get('Cookie'));
  if (preferences.character) {
    session.set('character', sanitizeValue(preferences.character));
  }
  if (preferences.profile) {
    session.set('profile', sanitizeValue(preferences.profile));
  }
  if (preferences.fireteam) {
    session.set(
      'fireteam',
      mergeFireteamCharacterPreferences(undefined, preferences.fireteam),
    );
  }

  const existingChar = session.get('character');
  if (existingChar) {
    session.set('character', sanitizeValue(existingChar));
  }

  const commitOptions = {
    secure: isProd,
    sameSite: 'lax' as const,
  };

  const tryCommitCookie = async (): Promise<string | undefined> => {
    try {
      const committed = await commitSession(session, commitOptions);
      return Buffer.byteLength(committed, 'utf8') <=
        MAX_PREFERENCES_COOKIE_BYTES
        ? committed
        : undefined;
    } catch {
      return undefined;
    }
  };

  let cookieHeader = await tryCommitCookie();
  while (!cookieHeader) {
    const currentFireteam = session.get('fireteam');
    const entries = currentFireteam ? Object.entries(currentFireteam) : [];
    if (entries.length === 0) {
      cookieHeader = await commitSession(session, commitOptions);
      break;
    }
    const nextCount = Math.floor(entries.length / 2);
    session.set(
      'fireteam',
      nextCount > 0 ? Object.fromEntries(entries.slice(-nextCount)) : {},
    );
    cookieHeader = await tryCommitCookie();
  }

  return {
    headers: {
      'Set-Cookie': cookieHeader,
    },
  };
}
export {
  MAX_PREFERENCES_COOKIE_BYTES,
  commitSession,
  destroySession,
  getPreferences,
  setPreferences,
};

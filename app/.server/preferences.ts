import { createCookieSessionStorage } from 'react-router';
import { getRequestLogger } from '~/.server/logger';
import type { Character, Profile } from '~/api';

type SessionData = {
  character?: Character;
  profile?: Omit<Profile, 'characters'>;
};

type SessionFlashData = {
  error: string;
};

const isProd = process.env.NODE_ENV === 'production';

const { getSession, commitSession, destroySession } =
  createCookieSessionStorage<SessionData, SessionFlashData>({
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
  const profile = preferences.get('profile');
  log.set({
    fn: 'getPreferences',
    preferences: {
      hasCharacter: Boolean(character),
      hasProfile: Boolean(profile),
    },
  });
  return {
    character: sanitizeValue(character),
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
    },
  });
  const session = await getSession(request.headers.get('Cookie'));
  if (preferences.character) {
    session.set('character', sanitizeValue(preferences.character));
  }
  if (preferences.profile) {
    session.set('profile', sanitizeValue(preferences.profile));
  }

  // Drop retired fireteam sticky preferences from existing cookies on next write.
  session.unset('fireteam' as keyof SessionData);

  const existingChar = session.get('character');
  if (existingChar) {
    session.set('character', sanitizeValue(existingChar));
  }

  const cookieHeader = await commitSession(session, {
    secure: isProd,
    sameSite: 'lax' as const,
  });

  return {
    headers: {
      'Set-Cookie': cookieHeader,
    },
  };
}
export { commitSession, destroySession, getPreferences, setPreferences };

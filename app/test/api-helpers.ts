import type {
  AuthResponse,
  Character,
  Color,
  FireteamMember,
  OneTrickError,
  Profile,
  User,
} from '~/api';

export function apiOk<TData>(
  data: TData,
  status = 200,
): {
  data: TData;
  error: undefined;
  request: Request;
  response: Response;
} {
  return {
    data,
    error: undefined,
    request: new Request('http://localhost/api'),
    response: new Response(null, { status }),
  };
}

export function apiError<TError = OneTrickError>(
  error: TError,
  status = 500,
  headers?: HeadersInit,
): {
  data: undefined;
  error: TError;
  request: Request;
  response: Response;
} {
  return {
    data: undefined,
    error,
    request: new Request('http://localhost/api'),
    response: new Response(null, { status, headers }),
  };
}

export function makeOneTrickError(
  overrides: Partial<OneTrickError> = {},
): OneTrickError {
  return {
    message: 'Internal error',
    status: 'InternalSystemDown',
    ...overrides,
  };
}

export function makeColor(overrides: Partial<Color> = {}): Color {
  return {
    red: 30,
    green: 30,
    blue: 35,
    alpha: 255,
    ...overrides,
  };
}

export function makeAuthResponse(
  overrides: Partial<AuthResponse> = {},
): AuthResponse {
  return {
    id: 'user-1',
    accessToken: 'token-abc',
    tokenType: 'Bearer',
    expiresIn: 3600,
    refreshToken: 'refresh-abc',
    refreshExpiresIn: 86400,
    membershipId: 'mem-1',
    primaryMembershipId: 'mem-1',
    timestamp: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

export function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'char-1',
    light: 2010n,
    emblemURL: '/emblem.png',
    emblemBackgroundURL: '/emblem-bg.png',
    currentTitle: 'Flawless',
    emblemColor: makeColor(),
    race: 'Awoken',
    class: 'Hunter',
    ...overrides,
  };
}

export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'user-1',
    membershipId: 'mem-1',
    displayName: 'Guardian',
    uniqueName: 'Guardian#1234',
    characters: [makeCharacter()],
    ...overrides,
  };
}

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    memberId: 'mem-1',
    primaryMembershipId: 'mem-1',
    uniqueName: 'Guardian#1234',
    displayName: 'Guardian',
    memberships: [{ id: 'mem-1', type: 3n, displayName: 'Guardian' }],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    characterIds: ['char-1'],
    ...overrides,
  };
}

export function makeFireteamMember(
  overrides: Partial<FireteamMember> = {},
): FireteamMember {
  return {
    id: 'member-1',
    membershipId: 'mem-member-1',
    displayName: 'Teammate',
    characters: [makeCharacter({ id: 'member-char-1' })],
    ...overrides,
  };
}

import type { Session } from '~/api';

export type SessionOgUrlInput = Partial<
  Pick<Session, 'id' | 'status' | 'aggregateIds' | 'name'>
>;

function hashSessionTitle(title: string): string {
  let hash = 2166136261;
  for (let i = 0; i < title.length; i += 1) {
    hash ^= title.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function buildSessionOgImageUrl(
  origin: string,
  session?: SessionOgUrlInput | null,
  aggregatesCount?: number,
): string {
  if (!session?.id) {
    return `${origin}/og-image.png`;
  }

  const status = session.status || 'unknown';
  const count = Math.max(
    session.aggregateIds?.length ?? 0,
    aggregatesCount ?? 0,
  );
  const trimmedName = session.name?.trim();
  const rawVersion = trimmedName
    ? `${status}-${count}-${hashSessionTitle(trimmedName)}`
    : `${status}-${count}`;

  return `${origin}/og/session/${session.id}.png?v=${encodeURIComponent(rawVersion)}`;
}

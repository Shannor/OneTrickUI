interface SessionOgUrlInput {
  id?: string | null;
  status?: string | null;
  aggregateIds?: readonly unknown[] | null;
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
  const version = encodeURIComponent(`${status}-${count}`);

  return `${origin}/og/session/${session.id}.png?v=${version}`;
}

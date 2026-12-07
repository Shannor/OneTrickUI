import type { RootLoaderData } from '~/root';

export function PreviewEnvironmentBadge({
  env,
}: {
  env: RootLoaderData['ENV'];
}) {
  if (!env.PREVIEW_BRANCH) {
    return null;
  }

  return (
    <aside
      aria-label="Preview environment"
      className="flex flex-wrap gap-x-3 gap-y-1 border-b bg-muted px-3 py-1.5 text-xs text-muted-foreground [overflow-wrap:anywhere]"
    >
      <span>
        <strong>Preview</strong> {env.PREVIEW_BRANCH}
      </span>
      <span>Backend {env.PREVIEW_API_TARGET ?? 'Unspecified'}</span>
      <span>Database {env.FIRESTORE_DATABASE_ID}</span>
    </aside>
  );
}

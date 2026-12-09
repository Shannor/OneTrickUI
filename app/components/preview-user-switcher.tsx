import type { FetcherWithComponents, SerializeFrom } from 'react-router';
import type { action } from '~/actions/switch-preview-user';
import { Button } from '~/components/ui/button';
import { previewFixtures } from '~/lib/preview-fixtures';

export function PreviewUserSwitcher({
  activeUserId,
  fetcher,
}: {
  activeUserId: string;
  fetcher: FetcherWithComponents<SerializeFrom<typeof action>>;
}) {
  return (
    <fetcher.Form
      method="post"
      action="/action/switch-preview-user"
      className="mt-3 border-t pt-3"
    >
      <fieldset disabled={fetcher.state !== 'idle'} className="space-y-1">
        <legend className="font-semibold">Test as</legend>
        {previewFixtures.map(({ id, name }) => (
          <Button
            key={id}
            type="submit"
            name="userId"
            value={id}
            variant="ghost"
            disabled={id === activeUserId}
            aria-label={id === activeUserId ? `${name} (current)` : undefined}
            className="h-auto min-h-11 w-full justify-between whitespace-normal px-2 text-left"
          >
            {name}
            {id === activeUserId && <span className="text-xs">Current</span>}
          </Button>
        ))}
      </fieldset>
      {fetcher.data?.error && (
        <p role="alert" className="mt-2">
          {fetcher.data.error}
        </p>
      )}
    </fetcher.Form>
  );
}

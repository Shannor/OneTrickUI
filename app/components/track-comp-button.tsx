import { SwordsIcon } from 'lucide-react';
import { useFetcher } from 'react-router';
import type { action } from '~/actions/enable-comp-tracking';
import { LoadingButton } from '~/components/loading-button';
import type { DevFireteamMockScenario } from '~/lib/fireteam-sessions';

export function TrackCompButton({
  sessionId,
  mockScenario,
}: {
  sessionId: string;
  mockScenario?: DevFireteamMockScenario;
}) {
  const fetcher = useFetcher<typeof action>();
  const isBusy = fetcher.state !== 'idle';

  if (mockScenario && fetcher.data && 'mockEnabled' in fetcher.data) {
    return (
      <p role="status" className="text-xs font-semibold text-primary">
        Tracking Competitive
      </p>
    );
  }

  return (
    <fetcher.Form method="post" action="/action/enable-comp-tracking">
      <input type="hidden" name="sessionId" value={sessionId} />
      {mockScenario && (
        <input type="hidden" name="mockScenario" value={mockScenario} />
      )}
      <LoadingButton
        type="submit"
        variant="outline"
        size="sm"
        className="min-h-11 touch-manipulation sm:min-h-9"
        isLoading={isBusy}
        loadingText="Enabling Comp…"
      >
        <SwordsIcon className="h-4 w-4" aria-hidden="true" />
        Track Comp
      </LoadingButton>
      {!isBusy && fetcher.data && 'error' in fetcher.data && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {fetcher.data.error}
        </p>
      )}
    </fetcher.Form>
  );
}

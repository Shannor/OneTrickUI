import { useFetcher, useRevalidator } from 'react-router';
import type { MergedLoadoutSource } from '~/api';
import { LoadingButton } from '~/components/loading-button';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import type { clientAction } from '~/routes/loadout-merged';

export function MergedLoadoutSiblings({
  sources,
  sourceId,
  remainingPrimaryName,
  restore,
}: {
  sources: MergedLoadoutSource[];
  sourceId: string;
  remainingPrimaryName: string;
  restore: boolean;
}) {
  const siblings = sources.filter(({ snapshot }) => snapshot.id !== sourceId);
  if (siblings.length === 0) {
    return restore ? (
      <p>This is the last archived source in the group.</p>
    ) : null;
  }

  return (
    <div>
      <p>
        Other archived sources will stay merged under {remainingPrimaryName}:
      </p>
      <ul className="list-disc pl-5">
        {siblings.map(({ snapshot }) => (
          <li key={snapshot.id}>{snapshot.name || 'Unnamed loadout'}</li>
        ))}
      </ul>
    </div>
  );
}

export function MergedLoadoutActionDialog({
  operation,
  sourceId,
  sourceName,
  primaryName,
  primaryFocused,
  sources,
  sourceMatches,
  totalMatches,
}: {
  operation: 'restore' | 'make-primary';
  sourceId: string;
  sourceName: string;
  primaryName: string;
  primaryFocused: boolean;
  sources: MergedLoadoutSource[];
  sourceMatches: number;
  totalMatches: number;
}) {
  const fetcher = useFetcher<typeof clientAction>();
  const revalidator = useRevalidator();
  const pending = fetcher.state !== 'idle';
  const refreshRequired =
    fetcher.data?.ok === false &&
    'refreshRequired' in fetcher.data &&
    fetcher.data.refreshRequired === true;
  const preventDismissal = pending || refreshRequired;
  const restore = operation === 'restore';
  const label = restore ? 'Restore Loadout' : 'Make Primary';

  async function refreshGroup() {
    await revalidator.revalidate();
    fetcher.reset();
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !preventDismissal) fetcher.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" type="button" className="min-h-11">
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent
        mobileSheet
        className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0"
        onEscapeKeyDown={(event) => {
          if (preventDismissal) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (preventDismissal) event.preventDefault();
        }}
        closeDisabled={preventDismissal}
      >
        <DialogHeader className="shrink-0 border-b px-4 pb-3 pr-12 pt-4 text-left sm:px-6 sm:pr-12">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {restore
              ? `${sourceName} will return to your Loadouts library as a separate active loadout.`
              : `${sourceName} will become the primary loadout. ${primaryName} will become an archived source under it.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 overflow-y-auto break-words px-4 py-4 text-sm sm:px-6">
          {restore ? (
            <p>
              <strong>{sourceMatches.toLocaleString('en-US')}</strong>{' '}
              {sourceMatches === 1 ? 'attributed match' : 'attributed matches'}{' '}
              will move from {primaryName} back to {sourceName}.
            </p>
          ) : (
            <p>
              The group will keep its combined history of{' '}
              <strong>{totalMatches.toLocaleString('en-US')}</strong>{' '}
              {totalMatches === 1 ? 'match' : 'matches'}.
            </p>
          )}
          <MergedLoadoutSiblings
            sources={sources}
            sourceId={sourceId}
            remainingPrimaryName={restore ? primaryName : sourceName}
            restore={restore}
          />
          {!restore && primaryFocused && (
            <p>
              Focus will move from {primaryName} to {sourceName}.
            </p>
          )}
          {fetcher.data && !fetcher.data.ok && !pending && (
            <div className="space-y-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive">
              <p role="alert">{fetcher.data.error}</p>
              {refreshRequired && (
                <LoadingButton
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  isLoading={revalidator.state !== 'idle'}
                  loadingText="Refreshing…"
                  onClick={() => void refreshGroup()}
                >
                  Refresh merged group
                </LoadingButton>
              )}
            </div>
          )}
        </div>

        <fetcher.Form
          method="post"
          onSubmit={(event) => {
            if (preventDismissal) event.preventDefault();
          }}
        >
          <input type="hidden" name="operation" value={operation} />
          <input type="hidden" name="sourceId" value={sourceId} />
          <DialogFooter className="flex-row justify-end gap-2 space-x-0 border-t px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={preventDismissal}
              >
                Cancel
              </Button>
            </DialogClose>
            <LoadingButton
              type="submit"
              className="min-h-11"
              disabled={refreshRequired}
              isLoading={pending}
              loadingText={restore ? 'Restoring…' : 'Updating primary…'}
            >
              {restore ? 'Confirm Restore' : 'Confirm Make Primary'}
            </LoadingButton>
          </DialogFooter>
        </fetcher.Form>
      </DialogContent>
    </Dialog>
  );
}

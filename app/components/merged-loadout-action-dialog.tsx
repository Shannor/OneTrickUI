import { useFetcher } from 'react-router';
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

export function MergedLoadoutActionDialog({
  operation,
  sourceId,
  sourceName,
  primaryName,
  primaryFocused,
  siblings,
  sourceMatches,
  totalMatches,
}: {
  operation: 'restore' | 'make-primary';
  sourceId: string;
  sourceName: string;
  primaryName: string;
  primaryFocused: boolean;
  siblings: { id: string; name?: string }[];
  sourceMatches: number;
  totalMatches: number;
}) {
  const fetcher = useFetcher<typeof clientAction>();
  const pending = fetcher.state !== 'idle';
  const restore = operation === 'restore';
  const label = restore ? 'Restore Loadout' : 'Make Primary';

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !pending) fetcher.reset();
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
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending) event.preventDefault();
        }}
        closeDisabled={pending}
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
          {siblings.length > 0 ? (
            <div>
              <p>
                Other archived sources will stay merged under{' '}
                {restore ? primaryName : sourceName}:
              </p>
              <ul className="list-disc pl-5">
                {siblings.map(({ id, name }) => (
                  <li key={id}>{name || 'Unnamed loadout'}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {restore && siblings.length === 0 && (
            <p>This is the last archived source in the group.</p>
          )}
          {!restore && primaryFocused && (
            <p>
              Focus will move from {primaryName} to {sourceName}.
            </p>
          )}
          {fetcher.data && !fetcher.data.ok && !pending && (
            <p
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive"
            >
              {fetcher.data.error}
            </p>
          )}
        </div>

        <fetcher.Form method="post">
          <input type="hidden" name="operation" value={operation} />
          <input type="hidden" name="sourceId" value={sourceId} />
          <DialogFooter className="flex-row justify-end gap-2 space-x-0 border-t px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={pending}
              >
                Cancel
              </Button>
            </DialogClose>
            <LoadingButton
              type="submit"
              className="min-h-11"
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

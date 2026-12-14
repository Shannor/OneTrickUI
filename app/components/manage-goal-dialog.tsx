import { useState } from 'react';
import { useFetcher, useRevalidator } from 'react-router';
import type { PlayerGoal } from '~/api';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';

export function ManageGoalDialog({
  action,
  goal,
  metric,
  formattedTarget,
}: {
  action: string;
  goal: PlayerGoal;
  metric: string;
  formattedTarget: string;
}) {
  const fetcher = useFetcher<{
    updated?: boolean;
    error?: string;
    refreshGoals?: boolean;
  }>();
  const revalidator = useRevalidator();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const pending = fetcher.state !== 'idle';
  const winRate = goal.type === 'rolling_win_rate';
  const target = winRate ? goal.target * 100 : goal.target;
  const submitLabel = confirming ? 'Confirm abandon' : 'Save target';
  const pendingLabel = confirming ? 'Abandoning…' : 'Saving…';

  return (
    <Dialog
      open={open && (pending || !fetcher.data?.updated)}
      onOpenChange={(nextOpen) => {
        if (pending) return;
        if (nextOpen) {
          fetcher.reset();
          setConfirming(false);
        }
        setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={revalidator.state !== 'idle'}
          aria-label={`Manage ${metric} goal at ${formattedTarget}`}
        >
          Manage goal
        </Button>
      </DialogTrigger>
      <DialogContent
        mobileSheet
        className="overflow-y-auto"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className="space-y-4 p-4 sm:p-0">
          <DialogHeader>
            <DialogTitle className="font-sans">
              {confirming ? 'Abandon goal?' : `Manage ${metric} goal`}
            </DialogTitle>
            <DialogDescription>
              {confirming
                ? 'This goal will stop tracking progress.'
                : `Set a new target for your ${goal.window}-match window.`}
            </DialogDescription>
          </DialogHeader>
          {fetcher.data?.error && (
            <p role="alert" className="text-sm text-destructive">
              {fetcher.data.error}
            </p>
          )}
          {fetcher.data?.refreshGoals ? (
            <Button
              type="button"
              className="min-h-11"
              onClick={() => {
                setOpen(false);
                void revalidator.revalidate();
              }}
            >
              Refresh goals
            </Button>
          ) : (
            <fetcher.Form method="post" action={action} className="grid gap-4">
              <input
                type="hidden"
                name="intent"
                value={confirming ? 'abandon' : 'edit'}
              />
              {!confirming && (
                <label className="grid gap-2 text-sm font-medium">
                  {winRate ? 'Target win rate (%)' : 'Target K/D'}
                  <Input
                    name="target"
                    type="number"
                    className="min-h-11"
                    min="0"
                    max={winRate ? 100 : undefined}
                    step="any"
                    defaultValue={
                      winRate ? Number(target.toPrecision(15)) : target
                    }
                    disabled={pending}
                    required
                  />
                </label>
              )}
              <div className="flex flex-wrap justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  disabled={pending}
                  onClick={() => {
                    fetcher.reset();
                    setConfirming(!confirming);
                  }}
                >
                  {confirming ? 'Back' : 'Abandon goal'}
                </Button>
                <Button
                  type="submit"
                  variant={confirming ? 'destructive' : 'default'}
                  className="min-h-11"
                  disabled={pending}
                >
                  {pending ? pendingLabel : submitLabel}
                </Button>
              </div>
            </fetcher.Form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

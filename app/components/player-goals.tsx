import {
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Plus,
  Trophy,
} from 'lucide-react';
import { type ReactNode, Suspense, useId, useState } from 'react';
import { Await, Link, useFetcher } from 'react-router';
import type { CharacterGoals, PlayerGoal, PlayerGoalType } from '~/api';
import { ManageGoalDialog } from '~/components/manage-goal-dialog';
import { DirectSessionStartForm } from '~/components/overview-pulse';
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

const METRICS = {
  rolling_kd: { title: 'Rolling K/D', label: 'rolling K/D', icon: Crosshair },
  rolling_win_rate: {
    title: 'Rolling win rate',
    label: 'rolling win rate',
    icon: Trophy,
  },
};

export function ActiveGoal({
  goal,
  actions,
}: {
  goal: PlayerGoal;
  actions?: ReactNode;
}) {
  const { title, icon: Icon } = METRICS[goal.type];
  const { matchesPlayed, value } = goal.progress;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(9rem,1fr)_minmax(12rem,1fr)_minmax(10rem,1fr)] lg:gap-4">
      <h3 className="flex items-center gap-2 font-sans text-sm font-semibold">
        <Icon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        {title}
      </h3>
      <dl className="flex items-center gap-2 sm:gap-4">
        <div className="flex min-w-[4rem] flex-col-reverse">
          <dt className="text-xs text-muted-foreground">Current</dt>
          <dd className="font-sans text-lg font-semibold tabular-nums">
            {value === undefined ? (
              <span aria-label="Awaiting eligible matches">—</span>
            ) : (
              formatMetric(goal.type, value)
            )}
          </dd>
        </div>
        <ArrowRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <div className="flex flex-col-reverse">
          <dt className="text-xs text-muted-foreground">Target</dt>
          <dd className="font-sans text-lg font-semibold tabular-nums">
            {formatMetric(goal.type, goal.target)}
          </dd>
        </div>
      </dl>
      <div className="col-span-2 space-y-1.5 lg:col-span-1">
        <p className="text-xs tabular-nums text-muted-foreground">
          {matchesPlayed} / {goal.window} tracked matches
        </p>
        <progress
          aria-label={`Match window for ${title}`}
          className="block h-1.5 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-foreground/70 [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-foreground/70"
          max={goal.window}
          value={matchesPlayed}
        />
      </div>
      {actions && <div className="col-span-full">{actions}</div>}
    </li>
  );
}

function formatMetric(type: PlayerGoalType, value: number) {
  return type === 'rolling_win_rate'
    ? new Intl.NumberFormat('en', {
        style: 'percent',
        maximumFractionDigits: 2,
      }).format(value)
    : value.toFixed(2);
}

export function CustomGoalDialog({
  action,
  disabled,
}: {
  action: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [metric, setMetric] = useState<PlayerGoalType>('rolling_kd');
  const fetcher = useFetcher<{ created?: boolean; error?: string }>();
  const submitting = fetcher.state !== 'idle';

  const winRate = metric === 'rolling_win_rate';

  return (
    <Dialog
      open={open && !(fetcher.state === 'idle' && fetcher.data?.created)}
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          if (nextOpen) {
            fetcher.reset();
            setMetric('rolling_kd');
          }
          setOpen(nextOpen);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11" disabled={disabled}>
          <Plus aria-hidden="true" className="size-4" />
          Create a goal
        </Button>
      </DialogTrigger>
      <DialogContent mobileSheet className="overflow-y-auto">
        <div className="space-y-4 p-4 sm:p-0">
          <DialogHeader>
            <DialogTitle className="font-sans">Create a goal</DialogTitle>
            <DialogDescription>
              Set a target for your recent tracked Crucible matches.
            </DialogDescription>
          </DialogHeader>
          <fetcher.Form method="post" action={action} className="grid gap-4">
            <input type="hidden" name="source" value="user" />
            <label className="grid gap-2 text-sm font-medium">
              Metric
              <select
                name="type"
                value={metric}
                onChange={(event) =>
                  setMetric(event.target.value as PlayerGoalType)
                }
                className="min-h-11 rounded-md border border-input bg-background px-3"
              >
                <option value="rolling_kd">Rolling K/D</option>
                <option value="rolling_win_rate">Rolling win rate</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              {winRate ? 'Target win rate (%)' : 'Target K/D'}
              <Input
                key={metric}
                name="target"
                className="min-h-11"
                type="number"
                min="0.01"
                max={winRate ? 100 : undefined}
                step="0.01"
                required
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              Match window
              <Input
                name="window"
                className="min-h-11"
                type="number"
                defaultValue={20}
                min={1}
                max={50}
                required
              />
            </label>
            {fetcher.data?.error && (
              <p role="alert" className="text-sm text-destructive">
                {fetcher.data.error}
              </p>
            )}
            <Button type="submit" className="min-h-11" disabled={submitting}>
              Save goal
            </Button>
          </fetcher.Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface PlayerGoalsProps {
  type: string;
  userId: string;
  characterId: string;
  activeSessionId?: string;
  goals?: Promise<CharacterGoals | null | undefined>;
  recap?: boolean;
  manageGoals?: boolean;
}

export function PlayerGoals({ type, goals, ...props }: PlayerGoalsProps) {
  if (type !== 'owner' || !goals) return null;

  return (
    <Suspense fallback={null}>
      <Await resolve={goals} errorElement={null}>
        {(result: CharacterGoals | null | undefined) =>
          result && <PlayerGoalList {...props} data={result} />
        }
      </Await>
    </Suspense>
  );
}

export function PlayerGoalList({
  data,
  userId,
  characterId,
  activeSessionId,
  recap,
  manageGoals,
}: Omit<PlayerGoalsProps, 'type' | 'goals'> & { data: CharacterGoals }) {
  const headingId = useId();
  const fetcher = useFetcher<{ created?: boolean; error?: string }>();
  const { goals, suggestions, needsTrackedMatches } = data;
  const active = goals.filter((goal) => goal.status === 'active').slice(0, 3);
  const completed = goals
    .filter((goal) => goal.status === 'completed')
    .sort(
      (a, b) =>
        Number(b.completedAt ?? b.updatedAt) -
        Number(a.completedAt ?? a.updatedAt),
    )
    .slice(0, 3);
  const starterGoals = suggestions.filter(
    (suggestion) =>
      !active.some(
        (goal) =>
          goal.type === suggestion.type &&
          goal.window === suggestion.window &&
          goal.target === suggestion.target,
      ),
  );
  const action = `/action/goals/${encodeURIComponent(userId)}/${encodeURIComponent(characterId)}`;
  const characterPath = `/profile/${userId}/c/${characterId}`;
  const canCreate = active.length < 3;
  const adopting = fetcher.state !== 'idle';

  if (recap && active.length === 0 && completed.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <h2
          id={headingId}
          className={
            recap
              ? 'text-2xl'
              : 'font-sans text-2xl font-semibold tracking-normal'
          }
        >
          {recap ? 'Current character goals' : 'Player Goals'}
        </h2>
        {recap ? (
          <Button asChild variant="outline" className="min-h-11">
            <Link to={characterPath}>View goals on Overview</Link>
          </Button>
        ) : (
          <CustomGoalDialog action={action} disabled={!canCreate || adopting} />
        )}
      </div>

      {recap && (
        <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-6">
          Rolling progress across this character’s tracked Crucible matches.
        </p>
      )}

      {active.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {active.map((goal) => (
            <ActiveGoal
              key={goal.id}
              goal={goal}
              actions={
                manageGoals && (
                  <ManageGoalDialog
                    action={`${action}/${encodeURIComponent(goal.id)}`}
                    goal={goal}
                    metric={METRICS[goal.type].label}
                    formattedTarget={formatMetric(goal.type, goal.target)}
                  />
                )
              }
            />
          ))}
        </ul>
      )}

      {!recap && (active.length > 0 || needsTrackedMatches) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/25 px-4 py-3 sm:px-6">
          {needsTrackedMatches && active.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Track Crucible matches to get starter targets based on your
              results.
            </p>
          )}
          {active.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {activeSessionId
                ? 'Your active session tracks matches toward these goals.'
                : 'Track progress in your next Crucible session.'}
            </p>
          )}
          {activeSessionId ? (
            <Button asChild className="min-h-11">
              <Link to={`${characterPath}/sessions/${activeSessionId}`}>
                Open active session
              </Link>
            </Button>
          ) : (
            <DirectSessionStartForm
              userId={userId}
              characterId={characterId}
              className="min-h-11"
            />
          )}
        </div>
      )}

      {!recap && canCreate && starterGoals.length > 0 && (
        <div className="space-y-2 border-t border-border px-4 py-4 sm:px-6">
          <h3 className="font-sans text-sm font-semibold">Starter goals</h3>
          <fetcher.Form
            method="post"
            action={action}
            className="[&>div+div]:border-t [&>div+div]:border-border"
          >
            <input type="hidden" name="source" value="system" />
            {starterGoals.map((suggestion) => {
              const { title, label } = METRICS[suggestion.type];
              const baseline = formatMetric(
                suggestion.type,
                suggestion.baselineValue,
              );
              const target = formatMetric(suggestion.type, suggestion.target);

              return (
                <div
                  key={suggestion.type}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2"
                >
                  <div>
                    <p className="text-sm font-medium">{title}</p>
                    <p className="flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                      {baseline} <span className="sr-only">to</span>
                      <ArrowRight
                        aria-hidden="true"
                        className="size-3.5"
                      />{' '}
                      <span className="font-medium text-foreground">
                        {target}
                      </span>{' '}
                      <span>over {suggestion.window} matches</span>
                    </p>
                  </div>
                  <Button
                    type="submit"
                    name="type"
                    value={suggestion.type}
                    variant="outline"
                    className="min-h-11"
                    aria-label={`Adopt ${target} ${label} goal`}
                    disabled={adopting}
                  >
                    Adopt goal
                  </Button>
                </div>
              );
            })}
          </fetcher.Form>
        </div>
      )}
      {fetcher.data?.error && (
        <p role="alert" className="px-4 py-3 text-sm text-destructive sm:px-6">
          {fetcher.data.error}
        </p>
      )}
      {!adopting && fetcher.data?.created && (
        <p
          role="status"
          className="px-4 py-3 text-sm text-muted-foreground sm:px-6"
        >
          Goal added.
        </p>
      )}
      {!recap && !canCreate && (
        <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground sm:px-6">
          All three active goal slots are in use.
        </p>
      )}

      {completed.length > 0 && (
        <div className="space-y-2 border-t border-border px-4 py-4 sm:px-6">
          <h3 className="font-sans text-sm font-semibold">
            Recently completed
          </h3>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {completed.map((goal) => (
              <li key={goal.id} className="flex items-center gap-2">
                <CheckCircle2
                  aria-hidden="true"
                  className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                />
                <span>
                  Reached{' '}
                  {formatMetric(goal.type, goal.progress.value ?? goal.target)}{' '}
                  {METRICS[goal.type].label} over {goal.window} matches
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

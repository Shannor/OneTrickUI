import type React from 'react';
import type { CharacterSnapshot } from '~/api';
import { cn } from '~/lib/utils';

import {
  type LoadoutDifferenceRow,
  type MergeStartingRole,
  getLoadoutIdentityDetails,
} from './merge-loadout-utils';

export interface LoadoutIdentitySummaryProps {
  snapshot: CharacterSnapshot;
  variant?: 'compact' | 'detailed';
}

export function LoadoutIdentitySummary({
  snapshot,
  variant = 'compact',
}: LoadoutIdentitySummaryProps) {
  const details = getLoadoutIdentityDetails(snapshot);
  const weapons = [details.kinetic, details.energy, details.power].filter(
    Boolean,
  );
  const compactMeta = [details.exoticArmor, details.power].filter(Boolean);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="break-words text-sm font-semibold leading-snug text-foreground sm:text-base">
        {details.name}
      </p>

      {variant === 'detailed' ? (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
          {details.subclass && (
            <div className="flex min-w-0 items-baseline gap-1.5">
              <dt className="shrink-0 text-muted-foreground">Subclass:</dt>
              <dd className="break-words font-medium text-foreground">
                {details.subclass}
              </dd>
            </div>
          )}
          <div className="flex min-w-0 items-baseline gap-1.5">
            <dt className="shrink-0 text-muted-foreground">Exotic Armor:</dt>
            <dd
              className={cn(
                'break-words',
                details.exoticArmor
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground',
              )}
            >
              {details.exoticArmor ?? 'None'}
            </dd>
          </div>
          {weapons.length > 0 && (
            <div className="flex min-w-0 items-baseline gap-1.5 sm:col-span-2">
              <dt className="shrink-0 text-muted-foreground">Weapons:</dt>
              <dd className="break-words font-medium text-foreground">
                {weapons.join(' · ')}
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p className="truncate text-xs text-muted-foreground">
          {compactMeta.length > 0
            ? compactMeta.join(' · ')
            : [weapons.join(' + '), details.subclass]
                .filter(Boolean)
                .join(' · ')}
        </p>
      )}
    </div>
  );
}

export interface MergeDifferencesTableProps {
  differences: LoadoutDifferenceRow[];
  similarityV2Enabled: boolean;
}

export function MergeDifferencesTable({
  differences,
  similarityV2Enabled,
}: MergeDifferencesTableProps) {
  if (differences.length === 0) {
    return (
      <div
        data-testid="merge-differences-summary"
        className="rounded-lg border border-border bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground"
      >
        <span className="font-medium text-foreground">Differences: </span>
        {similarityV2Enabled
          ? 'The compared gear and class stats match.'
          : 'Same Exotic Armor, Power Weapon, Set Bonuses, and Class Stats — only armor pieces, perks, or mods differ.'}
      </div>
    );
  }

  return (
    <div
      data-testid="merge-differences-summary"
      className={cn(
        'min-w-0 overflow-hidden rounded-lg border border-border bg-muted/20',
        similarityV2Enabled && 'shrink-0',
      )}
    >
      <div className="grid grid-cols-1 gap-2 border-b border-border/70 bg-muted/30 px-3.5 py-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <span>Differences</span>
        <span className="hidden sm:inline">Keep</span>
        <span className="hidden sm:inline">Remove</span>
      </div>
      <div className="divide-y divide-border/50">
        {differences.map((diff) => (
          <div
            key={diff.id}
            className="grid grid-cols-2 gap-x-3 gap-y-1.5 px-3.5 py-2.5 text-xs sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1fr)] sm:items-baseline sm:gap-2 sm:py-2"
          >
            <span className="col-span-2 font-medium text-muted-foreground sm:col-span-1 sm:font-normal">
              {diff.label}
            </span>
            <div className="min-w-0">
              <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
                Keep
              </span>
              <span
                className={cn(
                  'block break-words font-medium text-foreground',
                  diff.isNumeric && 'tabular-nums',
                )}
              >
                {diff.keptValue}
              </span>
            </div>
            <div className="min-w-0">
              <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
                Remove
              </span>
              <span
                className={cn(
                  'block break-words text-muted-foreground',
                  diff.isNumeric && 'tabular-nums',
                )}
              >
                {diff.removedValue}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface MergeRoleSectionProps {
  role: MergeStartingRole;
  subtitle: string;
  testId?: string;
  variant?: 'boxed' | 'row';
  children: React.ReactNode;
}

export function MergeRoleSection({
  role,
  subtitle,
  testId,
  variant = 'boxed',
  children,
}: MergeRoleSectionProps) {
  const isKeep = role === 'keep';

  return (
    <div
      data-testid={testId}
      className={cn(
        'flex flex-col gap-2',
        variant === 'boxed'
          ? 'rounded-lg border border-border bg-muted/20 p-3.5'
          : 'p-3.5',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span
          className={cn(
            'inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border bg-background px-2 py-0.5 text-xs font-medium',
            isKeep
              ? 'border-border text-foreground'
              : 'border-destructive/30 text-destructive',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              isKeep ? 'bg-primary' : 'bg-destructive',
            )}
          />
          {isKeep ? 'Keep (Primary)' : 'Remove (Merged)'}
        </span>
        <span className="text-xs text-muted-foreground">{subtitle}</span>
      </div>
      {children}
    </div>
  );
}

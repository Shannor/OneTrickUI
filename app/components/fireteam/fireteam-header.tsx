import { Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '~/components/ui/badge';

import { useFireteam } from './fireteam-context';

export interface FireteamPageHeaderProps {
  badges?: ReactNode;
}

export function FireteamPageHeader({ badges }: FireteamPageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="scroll-m-20 text-3xl font-normal tracking-wide sm:text-4xl">
          Fireteam Overview
        </h1>
        <p className="text-xs text-muted-foreground sm:text-sm">
          View your current 1 Trick fireteam, manage active Guardians, and
          monitor live tracking sessions.
        </p>
      </div>
      {badges && (
        <div className="flex flex-wrap items-center gap-2">{badges}</div>
      )}
    </div>
  );
}

export function FireteamHeader() {
  const { memberViews, activeHeaderCount } = useFireteam();
  const memberCount = memberViews.length;

  return (
    <FireteamPageHeader
      badges={
        <>
          {activeHeaderCount > 0 && (
            <Badge
              variant="outline"
              data-status="active"
              className="w-fit shrink-0 gap-1.5 border-primary/30 bg-primary/10 px-3 py-1 text-sm font-medium text-orange-700 dark:text-orange-400"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/75 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              {activeHeaderCount} Active
            </Badge>
          )}
          <Badge
            variant="secondary"
            className="w-fit shrink-0 gap-1.5 px-3 py-1 text-sm font-medium"
          >
            <Users className="h-4 w-4 text-primary" />
            {memberCount} {memberCount === 1 ? 'Teammate' : 'Teammates'}
          </Badge>
        </>
      }
    />
  );
}

import { UserPlus } from 'lucide-react';
import type { FireteamMember } from '~/api';
import { ShareSiteButton } from '~/components/share-site-button';
import { Badge } from '~/components/ui/badge';
import { getFireteamMemberDisplayName } from '~/lib/fireteam-sessions';

export interface UnregisteredMemberCardProps {
  member: FireteamMember;
}

export function UnregisteredMemberCard({
  member,
}: UnregisteredMemberCardProps) {
  const displayName = getFireteamMemberDisplayName(member);

  return (
    <div
      data-testid="unregistered-member-card"
      className="flex flex-col justify-between gap-5 rounded-xl border border-dashed border-border bg-card p-5 shadow-sm"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 border-b pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="truncate text-lg font-bold tracking-tight text-foreground">
              {displayName}
            </span>
          </div>

          <Badge variant="outline" className="shrink-0 text-[11px] font-medium">
            Not on 1 Trick
          </Badge>
        </div>

        <p className="text-sm text-muted-foreground">
          This Guardian needs to sign in to 1 Trick once before their sessions
          can be tracked.
        </p>
      </div>

      <div className="border-t border-border/70 pt-4">
        <ShareSiteButton playerName={displayName} className="w-full" />
      </div>
    </div>
  );
}

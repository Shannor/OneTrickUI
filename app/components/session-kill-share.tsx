import { Info } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import type { SessionLoadoutWeapon } from '~/api';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import { WeaponHeader } from '~/components/weapon-header';
import type { SessionKillBreakdown } from '~/lib/session-kill-share';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

interface SessionKillShareProps {
  breakdown?: SessionKillBreakdown;
  children: ReactNode;
}

export function SessionKillShare({
  breakdown,
  children,
}: SessionKillShareProps) {
  const [openBy, setOpenBy] = useState<'hover' | 'press' | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const wasPressed = useRef(false);
  const titleId = useId();

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (!breakdown || breakdown.totalKills <= 0) return children;

  const { totalKills, weapons, otherWeaponKills, abilityKills } = breakdown;

  function scheduleClose() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(
      () => setOpenBy((open) => (open === 'hover' ? null : open)),
      180,
    );
  }

  return (
    <Popover open={openBy !== null} onOpenChange={() => setOpenBy(null)}>
      <PopoverTrigger
        type="button"
        className="relative z-10 inline-flex min-h-8 max-w-full touch-manipulation items-center gap-1.5 rounded-sm text-start hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          clearTimeout(closeTimer.current);
          setOpenBy((open) => open ?? 'hover');
        }}
        onPointerLeave={scheduleClose}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          clearTimeout(closeTimer.current);
          if (openBy !== 'press') {
            wasPressed.current = true;
            contentRef.current?.focus({ preventScroll: true });
          }
          setOpenBy(openBy === 'press' ? null : 'press');
        }}
      >
        {children}
        <span className="sr-only">Weapon kill breakdown</span>
        <Info className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        aria-labelledby={titleId}
        collisionPadding={12}
        className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain p-3 font-sans sm:p-4"
        onOpenAutoFocus={(event) => {
          if (!wasPressed.current) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          if (!wasPressed.current) event.preventDefault();
          wasPressed.current = false;
        }}
        onPointerEnter={() => clearTimeout(closeTimer.current)}
        onPointerLeave={scheduleClose}
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id={titleId} className="text-sm font-semibold">
          Weapon kill breakdown
        </h3>
        <ul className="mt-2 divide-y divide-border text-sm">
          {weapons.map((weapon, index) => (
            <KillShareRow
              key={index}
              name={weapon.name || 'Unknown weapon'}
              icon={setBungieUrl(weapon.icon)}
              kills={weapon.kills ?? 0}
              totalKills={totalKills}
              precisionKills={weapon.precisionKills}
              nameClassName={getWeaponRarityClass(weapon)}
            />
          ))}
          {otherWeaponKills > 0 && (
            <KillShareRow
              name="Other Weapons"
              kills={otherWeaponKills}
              totalKills={totalKills}
            />
          )}
          {abilityKills != null && (
            <KillShareRow
              name="Abilities / Other"
              kills={abilityKills}
              totalKills={totalKills}
            />
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function KillShareRow({
  name,
  icon,
  kills,
  totalKills,
  precisionKills,
  nameClassName,
}: {
  name: string;
  icon?: string;
  kills: number;
  totalKills: number;
  precisionKills?: number;
  nameClassName?: string;
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-2 first:pt-1 last:pb-0">
      <span className="flex min-w-0 items-center gap-2">
        {icon && (
          <img
            src={icon}
            alt=""
            className="size-7 shrink-0 rounded object-cover"
          />
        )}
        <span
          className={cn(
            'min-w-0 break-words font-sans font-medium',
            nameClassName,
          )}
        >
          {name}
        </span>
      </span>
      <WeaponKillStats
        kills={kills}
        totalKills={totalKills}
        precisionKills={precisionKills || undefined}
        className="shrink-0 text-right"
      />
    </li>
  );
}

export function WeaponKillStats({
  kills,
  totalKills,
  precisionKills,
  className,
}: {
  kills: number;
  totalKills: number;
  precisionKills?: number;
  className?: string;
}) {
  return (
    <span className={cn('block text-xs tabular-nums', className)}>
      {totalKills > 0
        ? `${kills} of ${totalKills} kills (${Math.round((kills / totalKills) * 100)}%)`
        : '0 kills'}
      {kills > 0 && precisionKills != null && (
        <span className="block text-muted-foreground">
          {Math.round((precisionKills / kills) * 100)}% crit
        </span>
      )}
    </span>
  );
}

export function SessionLoadoutWeapons({
  weapons,
  breakdown,
  showHint = false,
}: {
  weapons: SessionLoadoutWeapon[];
  breakdown?: SessionKillBreakdown;
  showHint?: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex flex-wrap gap-4">
        {weapons.map((weapon) => {
          const tally = breakdown?.weapons.find(
            ({ itemHash }) => itemHash === String(weapon.itemHash),
          );
          return (
            <WeaponHeader
              key={String(weapon.bucketHash)}
              sessionWeapon={weapon}
              onlyIcon
              tooltipDetails={
                breakdown && (
                  <WeaponKillStats
                    kills={tally?.kills ?? 0}
                    totalKills={breakdown.totalKills}
                    precisionKills={tally?.precisionKills}
                  />
                )
              }
            />
          );
        })}
      </div>
      {showHint && (
        <p className="text-sm text-muted-foreground">
          Hover or tap a weapon icon for kill stats.
        </p>
      )}
    </div>
  );
}

import { ChevronDown, Swords } from 'lucide-react';
import { AnchorInsightCardFrame } from '~/components/metrics-anchor-insights/anchor-insight-card-frame';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '~/components/ui/collapsible';
import {
  GEAR_WEAPON_SLOTS,
  GEAR_WEAPON_SLOT_LABELS,
  formatGearCount,
} from '~/lib/gear-filters';
import { MIN_FRAME_PAIRING_MATCHES } from '~/lib/metrics-archetype-insights';
import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';
import type {
  WeaponFrameBreakdown,
  WeaponFrameGun,
  WeaponFramePerformance,
  WeaponTypeBreakdown,
} from '~/lib/metrics-weapon-frames';
import { setBungieUrl } from '~/lib/utils';

const winRate = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function Performance({ games, wins, kd }: WeaponFramePerformance) {
  return (
    <>
      <span>{formatGearCount(games, 'match')}</span>
      <span>{winRate.format(wins / games)} W</span>
      <span>{kd.toFixed(2)} K/D</span>
    </>
  );
}

function WeaponRows({
  guns,
  showSlot = false,
}: {
  guns: WeaponFrameGun[];
  showSlot?: boolean;
}) {
  return (
    <ul className="divide-y divide-border/60">
      {guns.map(({ name, slot, icon, ...stats }) => (
        <li
          key={`${slot}:${name}`}
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm"
        >
          <span className="flex min-w-0 items-center gap-2">
            {icon && (
              <img
                src={setBungieUrl(icon)}
                alt=""
                className="size-7 shrink-0 rounded"
                loading="lazy"
              />
            )}
            <span className="min-w-0 break-words font-medium">
              <span>{name}</span>
              {showSlot && (
                <span className="block text-xs font-normal text-muted-foreground">
                  {GEAR_WEAPON_SLOT_LABELS[slot]}
                </span>
              )}
            </span>
          </span>
          <span className="flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground">
            <Performance {...stats} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function FrameDetails({ frame }: { frame: WeaponFrameBreakdown }) {
  return (
    <CollapsibleContent className="space-y-4 border-t px-3 py-4 sm:px-4">
      <div>
        <h3 className="text-sm font-semibold">Guns in this frame</h3>
        <WeaponRows guns={frame.guns} showSlot />
      </div>
      <div>
        <h3 className="text-sm font-semibold">Weapon pairings</h3>
        <p className="text-xs text-muted-foreground">
          {frame.pairings.length
            ? `Companion weapons equipped in at least ${MIN_FRAME_PAIRING_MATCHES} of these matches.`
            : `No companion weapon reached ${MIN_FRAME_PAIRING_MATCHES} matches with this frame.`}
        </p>
        {frame.pairings.length > 0 && (
          <div className="mt-2 grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {GEAR_WEAPON_SLOTS.map((slot) => {
              const guns = frame.pairings.filter((gun) => gun.slot === slot);
              const label = GEAR_WEAPON_SLOT_LABELS[slot];
              return (
                guns.length > 0 && (
                  <section
                    key={slot}
                    aria-label={`${label} pairings`}
                    className="min-w-0 border-t pt-2"
                  >
                    <h4 className="text-sm font-medium">{label}</h4>
                    <WeaponRows guns={guns} />
                  </section>
                )
              );
            })}
          </div>
        )}
      </div>
    </CollapsibleContent>
  );
}

interface MetricsWeaponFramesProps {
  types: WeaponTypeBreakdown[];
  selection: MetricsWeaponFrameSelection;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
}

export function MetricsWeaponFrames({
  types,
  selection,
  onChange,
}: MetricsWeaponFramesProps) {
  const type = types.find(({ name }) => name === selection.weaponType);

  if (!type) return null;

  const subtitle =
    type.frameGames > 0
      ? `Frame data for ${type.frameGames} of ${formatGearCount(type.games, 'match')}.`
      : 'No frame data was recorded for this weapon type.';

  return (
    <section
      id="weapon-types-and-frames"
      aria-label="Weapon frame breakdown"
      className="scroll-mt-16"
    >
      <AnchorInsightCardFrame
        title={`${type.name} frames`}
        subtitle={subtitle}
        icon={Swords}
      >
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-2 text-sm font-medium tabular-nums">
          <Performance {...type} />
        </div>
        {type.frames.length > 0 && (
          <div className="divide-y divide-border/60">
            {type.frames.map((frame) => (
              <Collapsible
                key={frame.name}
                open={frame.name === selection.frame}
                onOpenChange={(open) =>
                  onChange({
                    weaponType: type.name,
                    frame: open ? frame.name : '',
                  })
                }
              >
                <CollapsibleTrigger className="group flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <span className="flex items-center gap-2 text-sm">
                    {frame.icon && (
                      <img
                        src={setBungieUrl(frame.icon)}
                        alt=""
                        className="size-6 rounded bg-zinc-900"
                        loading="lazy"
                      />
                    )}
                    <span>
                      <span className="block font-semibold">{frame.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {frame.guns.length}{' '}
                        {frame.guns.length === 1 ? 'gun' : 'guns'}
                      </span>
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 text-xs tabular-nums text-muted-foreground">
                    <Performance {...frame} />
                    <ChevronDown
                      className="size-4 group-data-[state=open]:rotate-180"
                      aria-hidden="true"
                    />
                  </span>
                </CollapsibleTrigger>
                <FrameDetails frame={frame} />
              </Collapsible>
            ))}
          </div>
        )}
        {type.frames.some(({ name }) => name === selection.frame) && (
          <p className="px-4 py-2 text-xs text-muted-foreground">
            Stats reflect the full match while the weapon was equipped. Weapon
            match counts can overlap.
          </p>
        )}
      </AnchorInsightCardFrame>
    </section>
  );
}

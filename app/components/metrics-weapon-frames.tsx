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
import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';
import type {
  WeaponFrameBreakdown,
  WeaponFrameGun,
  WeaponFramePerformance,
  WeaponTypeBreakdown,
} from '~/lib/metrics-weapon-frames';
import { DEFAULT_THRESHOLDS } from '~/lib/recommendations';
import { setBungieUrl } from '~/lib/utils';

const MIN_FRAME_PAIRING_MATCHES = DEFAULT_THRESHOLDS.minFramePairingGames;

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
          className="flex items-start gap-2 py-2 text-sm"
        >
          {icon && (
            <img
              src={setBungieUrl(icon)}
              alt=""
              className="size-7 shrink-0 rounded"
              loading="lazy"
            />
          )}
          <div className="min-w-0">
            <span className="block break-words font-medium">{name}</span>
            {showSlot && (
              <span className="block text-xs text-muted-foreground">
                {GEAR_WEAPON_SLOT_LABELS[slot]}
              </span>
            )}
            <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground">
              <Performance {...stats} />
            </div>
          </div>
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

function WeaponTypeResults({
  type,
  openFrame,
  onChange,
}: {
  type: WeaponTypeBreakdown;
  openFrame?: WeaponFrameBreakdown;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
}) {
  const frames = openFrame ? [openFrame] : type.frames;

  return (
    <>
      {!openFrame && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-2 text-sm font-medium tabular-nums">
          <Performance {...type} />
        </div>
      )}
      {frames.length > 0 && (
        <div className="divide-y divide-border/60">
          {frames.map((frame) => (
            <Collapsible
              key={frame.name}
              open={frame === openFrame}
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
      {openFrame && (
        <p className="px-4 py-2 text-xs text-muted-foreground">
          Stats reflect the full match while the weapon was equipped. Weapon
          match counts can overlap.
        </p>
      )}
    </>
  );
}

interface MetricsWeaponFramesProps {
  types: WeaponTypeBreakdown[];
  selection: MetricsWeaponFrameSelection;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
}

function getFrameCoverage(type: WeaponTypeBreakdown) {
  if (type.frameGames === 0)
    return 'No frame data was recorded for this weapon type.';
  return `Frame data for ${type.frameGames} of ${formatGearCount(type.games, 'match')}.`;
}

export function MetricsWeaponFrames({
  types,
  selection,
  onChange,
}: MetricsWeaponFramesProps) {
  if (!selection.weaponType) return null;

  const type = types.find(({ name }) => name === selection.weaponType);
  const openFrame = type?.frames.find(({ name }) => name === selection.frame);
  const unavailable = type
    ? !openFrame && selection.frame
    : selection.weaponType;

  return (
    <section
      id="weapon-types-and-frames"
      aria-label="Weapon frame breakdown"
      className="scroll-mt-16"
    >
      <AnchorInsightCardFrame
        title={`${selection.weaponType} frames`}
        subtitle={type ? getFrameCoverage(type) : undefined}
        icon={Swords}
      >
        {unavailable && (
          <p className="px-4 py-2 text-sm text-muted-foreground">
            No matches with {unavailable} in the selected date range and game
            mode.
          </p>
        )}
        {type && !unavailable && (
          <WeaponTypeResults
            type={type}
            openFrame={openFrame}
            onChange={onChange}
          />
        )}
      </AnchorInsightCardFrame>
    </section>
  );
}

import { ArrowLeft, ArrowRight, Swords } from 'lucide-react';
import { AnchorInsightCardFrame } from '~/components/metrics-anchor-insights/anchor-insight-card-frame';
import { Button } from '~/components/ui/button';
import { GEAR_WEAPON_SLOT_LABELS, formatGearCount } from '~/lib/gear-filters';
import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';
import type {
  WeaponFrameBreakdown,
  WeaponFrameGun,
  WeaponFramePerformance,
  WeaponTypeBreakdown,
} from '~/lib/metrics-weapon-frames';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

const winRateFormatter = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function formatCount(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatWinRate({ games, wins }: WeaponFramePerformance): string {
  return games > 0 ? winRateFormatter.format(wins / games) : '0%';
}

function getWinRateTone(games: number, wins: number): string {
  if (games === 0) return 'text-muted-foreground';
  const rate = wins / games;
  if (rate >= 0.55) return 'text-emerald-600 dark:text-emerald-400';
  if (rate < 0.45) return 'text-rose-600 dark:text-rose-400';
  return 'text-foreground';
}

function StatColumns({ games, wins, kd }: WeaponFramePerformance) {
  return (
    <div className="hidden items-center gap-6 tabular-nums sm:flex">
      <div className="w-16 text-right">
        <p className="text-sm font-semibold text-foreground">{games}</p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Matches
        </p>
      </div>
      <div className="w-16 text-right">
        <p className={cn('text-sm font-semibold', getWinRateTone(games, wins))}>
          {formatWinRate({ games, wins, kd })}
        </p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Win rate
        </p>
      </div>
      <div className="w-14 text-right">
        <p className="text-sm font-semibold text-foreground">{kd.toFixed(2)}</p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Net K/D
        </p>
      </div>
    </div>
  );
}

function CompactStats({ games, wins, kd }: WeaponFramePerformance) {
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums text-muted-foreground sm:hidden">
      <span>{games}m</span>
      <span aria-hidden="true">·</span>
      <span className={getWinRateTone(games, wins)}>
        {formatWinRate({ games, wins, kd })} W
      </span>
      <span aria-hidden="true">·</span>
      <span>{kd.toFixed(2)} K/D</span>
    </span>
  );
}

function FunnelSteps({
  selection,
  onChange,
}: {
  selection: MetricsWeaponFrameSelection;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
}) {
  const step = (() => {
    if (selection.weaponType && selection.frame) return 3;
    if (selection.weaponType) return 2;
    return 1;
  })();

  return (
    <nav
      aria-label="Weapon discovery steps"
      className="flex flex-wrap items-center gap-1.5 text-xs"
    >
      <button
        type="button"
        onClick={() => onChange({ weaponType: '', frame: '' })}
        className={cn(
          'rounded-full border px-2.5 py-1 font-medium transition-colors',
          step === 1
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border text-muted-foreground hover:text-foreground',
        )}
      >
        1. {selection.weaponType || 'Gun type'}
      </button>
      <span className="text-muted-foreground/60" aria-hidden="true">
        /
      </span>
      <button
        type="button"
        disabled={!selection.weaponType}
        onClick={() =>
          selection.weaponType &&
          onChange({ weaponType: selection.weaponType, frame: '' })
        }
        className={cn(
          'rounded-full border px-2.5 py-1 font-medium transition-colors disabled:opacity-50',
          step === 2
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border text-muted-foreground hover:enabled:text-foreground',
        )}
      >
        2. {selection.frame || 'Frame'}
      </button>
      <span className="text-muted-foreground/60" aria-hidden="true">
        /
      </span>
      <span
        className={cn(
          'rounded-full border px-2.5 py-1 font-medium',
          step === 3
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border text-muted-foreground/70',
        )}
      >
        3. Weapon
      </span>
    </nav>
  );
}

function GunTypeList({
  types,
  onSelectType,
}: {
  types: readonly WeaponTypeBreakdown[];
  onSelectType: (weaponType: string) => void;
}) {
  const sorted = [...types]
    .filter((type) => type.frames.length > 0)
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));

  return (
    <ul className="divide-y divide-border/60">
      {sorted.map((type) => {
        const gunNames = new Set(
          type.frames.flatMap((frame) =>
            frame.guns.map((gun) => `${gun.slot}:${gun.name.toLowerCase()}`),
          ),
        );
        const weaponCount = gunNames.size;

        return (
          <li key={type.name}>
            <button
              type="button"
              onClick={() => onSelectType(type.name)}
              className="group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <div className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground sm:text-base">
                  {type.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {formatCount(type.frames.length, 'frame')}
                  {weaponCount > 0 &&
                    ` · ${formatCount(weaponCount, 'weapon')} played`}
                </span>
                <CompactStats {...type} />
              </div>

              <StatColumns {...type} />

              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary sm:w-24 sm:justify-end">
                <span className="hidden sm:inline">Pick frame</span>
                <span className="sm:hidden">
                  {formatCount(type.frames.length, 'frame')}
                </span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function FrameList({
  type,
  onBack,
  onSelectFrame,
}: {
  type: WeaponTypeBreakdown;
  onBack: () => void;
  onSelectFrame: (frame: string) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/60 px-4 py-2.5 text-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          All gun types
        </button>
        <span className="text-muted-foreground/60" aria-hidden="true">
          /
        </span>
        <span className="font-semibold text-foreground">
          {type.name} ({formatGearCount(type.games, 'match')} ·{' '}
          {formatWinRate(type)} W · {type.kd.toFixed(2)} K/D)
        </span>
      </div>

      {type.frames.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          No intrinsic frame data was recorded for {type.name} in the selected
          date range and game mode.
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {type.frames.map((frame) => {
            const previewNames = frame.guns
              .slice(0, 3)
              .map((gun) => gun.name)
              .join(', ');
            const remaining = frame.guns.length - 3;

            return (
              <li key={frame.name}>
                <button
                  type="button"
                  onClick={() => onSelectFrame(frame.name)}
                  className="group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {frame.icon && (
                      <img
                        src={setBungieUrl(frame.icon)}
                        alt=""
                        className="size-8 shrink-0 rounded bg-zinc-900 p-0.5"
                        loading="lazy"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground sm:text-base">
                        {frame.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatCount(frame.guns.length, 'gun')} played
                        {previewNames &&
                          ` (${previewNames}${remaining > 0 ? `, +${remaining}` : ''})`}
                      </span>
                      <CompactStats {...frame} />
                    </div>
                  </div>

                  <StatColumns {...frame} />

                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary sm:w-24 sm:justify-end">
                    <span className="hidden sm:inline">
                      See {frame.guns.length}{' '}
                      {frame.guns.length === 1 ? 'gun' : 'guns'}
                    </span>
                    <span className="sm:hidden">Open</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FrameGunList({
  type,
  frame,
  onBackToTypes,
  onBackToFrames,
  onSelectGun,
}: {
  type: WeaponTypeBreakdown;
  frame: WeaponFrameBreakdown;
  onBackToTypes: () => void;
  onBackToFrames: () => void;
  onSelectGun: (gun: WeaponFrameGun) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/60 px-4 py-2.5 text-xs">
        <button
          type="button"
          onClick={onBackToTypes}
          className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          All gun types
        </button>
        <span className="text-muted-foreground/60" aria-hidden="true">
          /
        </span>
        <button
          type="button"
          onClick={onBackToFrames}
          className="font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {type.name} ({type.games})
        </button>
        <span className="text-muted-foreground/60" aria-hidden="true">
          /
        </span>
        <span className="font-semibold text-foreground">
          {frame.name} ({formatGearCount(frame.games, 'match')} ·{' '}
          {formatWinRate(frame)} W · {frame.kd.toFixed(2)} K/D)
        </span>
      </div>

      <ul className="divide-y divide-border/60">
        {frame.guns.map((gun) => {
          const slotLabel = GEAR_WEAPON_SLOT_LABELS[gun.slot];
          const canOpen = Boolean(gun.itemHash);
          return (
            <li key={`${gun.slot}:${gun.itemHash || gun.name}`}>
              <button
                type="button"
                disabled={!canOpen}
                onClick={() => onSelectGun(gun)}
                className="group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:enabled:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {gun.icon && (
                    <img
                      src={setBungieUrl(gun.icon)}
                      alt=""
                      className="size-8 shrink-0 rounded"
                      loading="lazy"
                    />
                  )}
                  <div className="min-w-0">
                    <span
                      className={cn(
                        'block truncate text-sm font-semibold sm:text-base',
                        getWeaponRarityClass({ tierType: gun.tierType }) ??
                          'text-foreground',
                      )}
                    >
                      {gun.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {slotLabel} {type.name} · Sets {slotLabel} filter and
                      opens Metrics
                    </span>
                    <CompactStats {...gun} />
                  </div>
                </div>

                <StatColumns {...gun} />

                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:enabled:text-primary sm:w-28 sm:justify-end">
                  <span className="hidden sm:inline">Open metrics</span>
                  <span className="sm:hidden">Open</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-4 py-3">
        <p className="text-xs text-muted-foreground">
          Stats reflect full matches while each weapon was equipped. Pairings,
          exotic synergy, and rolls unlock once a weapon is opened.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-9 gap-1.5"
          onClick={onBackToFrames}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to {type.name} frames
        </Button>
      </div>
    </div>
  );
}

export interface MetricsWeaponFunnelProps {
  types: readonly WeaponTypeBreakdown[];
  selection: MetricsWeaponFrameSelection;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
  onSelectGun: (
    gun: WeaponFrameGun,
    origin: MetricsWeaponFrameSelection,
  ) => void;
}

export function MetricsWeaponFunnel({
  types,
  selection,
  onChange,
  onSelectGun,
}: MetricsWeaponFunnelProps) {
  const typesWithFrames = types.filter((type) => type.frames.length > 0);
  if (typesWithFrames.length === 0 && !selection.weaponType) {
    return null;
  }

  const activeType = types.find(({ name }) => name === selection.weaponType);
  const activeFrame = activeType?.frames.find(
    ({ name }) => name === selection.frame,
  );

  const headerCopy = (() => {
    if (activeType && activeFrame) {
      return {
        title: `Choose a weapon in ${activeFrame.name}`,
        subtitle:
          'Tap a weapon to open its Metrics view and layer companion filters.',
      };
    }
    if (activeType) {
      return {
        title: `Choose a ${activeType.name} frame`,
        subtitle: `Frame data recorded for ${activeType.frameGames} of ${formatGearCount(activeType.games, 'match')}.`,
      };
    }
    return {
      title: 'Not sure what to view? Start with a gun type',
      subtitle:
        'Pick a Gun Type, then Frame, then Weapon to jump into scoped Metrics.',
    };
  })();

  return (
    <section
      id="weapon-types-and-frames"
      aria-label="Weapon discovery funnel"
      className="scroll-mt-16"
    >
      <AnchorInsightCardFrame
        title={headerCopy.title}
        subtitle={headerCopy.subtitle}
        icon={Swords}
        action={
          <FunnelSteps
            selection={{
              weaponType: activeType?.name ?? '',
              frame: activeFrame?.name ?? '',
            }}
            onChange={onChange}
          />
        }
      >
        {!activeType && (
          <GunTypeList
            types={types}
            onSelectType={(weaponType) => onChange({ weaponType, frame: '' })}
          />
        )}
        {activeType && !activeFrame && (
          <FrameList
            type={activeType}
            onBack={() => onChange({ weaponType: '', frame: '' })}
            onSelectFrame={(frame) =>
              onChange({ weaponType: activeType.name, frame })
            }
          />
        )}
        {activeType && activeFrame && (
          <FrameGunList
            type={activeType}
            frame={activeFrame}
            onBackToTypes={() => onChange({ weaponType: '', frame: '' })}
            onBackToFrames={() =>
              onChange({ weaponType: activeType.name, frame: '' })
            }
            onSelectGun={(gun) =>
              onSelectGun(gun, {
                weaponType: activeType.name,
                frame: activeFrame.name,
              })
            }
          />
        )}
      </AnchorInsightCardFrame>
    </section>
  );
}

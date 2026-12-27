import { Swords } from 'lucide-react';
import { AnchorInsightCardFrame } from '~/components/metrics-anchor-insights/anchor-insight-card-frame';
import { formatGearCount } from '~/lib/gear-filters';
import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';
import type {
  WeaponFrameBreakdown,
  WeaponFrameGun,
  WeaponTypeBreakdown,
} from '~/lib/metrics-weapon-frames';

import { FrameGunList } from './frame-gun-list';
import { FrameList } from './frame-list';
import { FunnelSteps } from './funnel-steps';
import { GunTypeList } from './gun-type-list';

export interface MetricsWeaponFunnelProps {
  types: readonly WeaponTypeBreakdown[];
  selection: MetricsWeaponFrameSelection;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
  onSelectGun: (
    gun: WeaponFrameGun,
    origin: MetricsWeaponFrameSelection,
  ) => void;
}

function getFunnelHeaderCopy(
  activeType: WeaponTypeBreakdown | undefined,
  activeFrame: WeaponFrameBreakdown | undefined,
): { title: string; subtitle: string } {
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
  const headerCopy = getFunnelHeaderCopy(activeType, activeFrame);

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

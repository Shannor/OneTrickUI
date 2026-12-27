import type { MetricsWeaponFrameSelection } from '~/lib/metrics-url-filters';
import { cn } from '~/lib/utils';

export interface FunnelStepsProps {
  selection: MetricsWeaponFrameSelection;
  onChange: (selection: MetricsWeaponFrameSelection) => void;
}

function getFunnelStep(selection: MetricsWeaponFrameSelection): 1 | 2 | 3 {
  if (selection.weaponType && selection.frame) return 3;
  if (selection.weaponType) return 2;
  return 1;
}

export function FunnelSteps({ selection, onChange }: FunnelStepsProps) {
  const step = getFunnelStep(selection);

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

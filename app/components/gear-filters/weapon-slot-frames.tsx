import { useState } from 'react';
import { Button } from '~/components/ui/button';
import {
  type GearCountUnit,
  type GearFacetItem,
  formatGearCount,
} from '~/lib/gear-filters';

const INITIAL_FRAME_COUNT = 6;

export function WeaponSlotFrames({
  slotLabel,
  frames,
  value,
  countUnit,
  onChange,
}: {
  slotLabel: string;
  frames: readonly GearFacetItem[];
  value: string;
  countUnit: GearCountUnit;
  onChange: (hash: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (frames.length === 0) return null;

  const visible = expanded
    ? frames
    : frames.filter(
        (item, index) => index < INITIAL_FRAME_COUNT || item.value === value,
      );
  const canExpand = frames.length > INITIAL_FRAME_COUNT;

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">Frame</p>
      <div
        role="group"
        aria-label={`${slotLabel} frames`}
        className="flex flex-wrap gap-1.5"
      >
        <Button
          variant={value ? 'outline' : 'secondary'}
          size="sm"
          type="button"
          aria-pressed={!value}
          onClick={() => onChange('')}
        >
          Any frame
        </Button>
        {visible.map((frame) => (
          <Button
            key={frame.value}
            type="button"
            variant={value === frame.value ? 'default' : 'outline'}
            size="sm"
            aria-pressed={value === frame.value}
            aria-description={formatGearCount(frame.count, countUnit)}
            title={frame.subtitle}
            onClick={() => onChange(frame.value)}
            className="h-auto min-h-9 whitespace-normal text-left"
          >
            {frame.label}
            <span aria-hidden="true" className="tabular-nums opacity-75">
              {frame.count}
            </span>
          </Button>
        ))}
        {canExpand && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Show fewer frames' : 'Show all frames'}
          </Button>
        )}
      </div>
    </div>
  );
}

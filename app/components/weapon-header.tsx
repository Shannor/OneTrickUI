import { Info } from 'lucide-react';
import React from 'react';
import type { SessionLoadoutWeapon, WeaponInstanceMetrics } from '~/api';
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { cn, getItemIconUrl, setBungieUrl } from '~/lib/utils';
import {
  getExoticCatalystState,
  isEnhancedWeapon,
} from '~/lib/weapon-enhancement';

interface Props extends WeaponInstanceMetrics {
  sessionWeapon?: SessionLoadoutWeapon;
  className?: string;
  onlyIcon?: boolean;
  tooltipDetails?: React.ReactNode;
}

export const WeaponHeader: React.FC<Props> = ({
  properties,
  sessionWeapon,
  display,
  className,
  onlyIcon,
  tooltipDetails,
}) => {
  const icon = sessionWeapon
    ? setBungieUrl(sessionWeapon.icon)
    : getItemIconUrl(properties, display?.icon);
  const name =
    sessionWeapon?.name ?? properties?.baseInfo?.name ?? display?.name;
  const enhanced = sessionWeapon?.isEnhanced ?? isEnhancedWeapon(properties);
  const catalystState =
    sessionWeapon?.catalystState ?? getExoticCatalystState(properties);
  const hasYellowBorder = enhanced || catalystState === 'active';

  return (
    <div
      data-enhanced={enhanced ? 'true' : undefined}
      data-catalyst={catalystState !== 'none' ? catalystState : undefined}
      className={cn('flex flex-col gap-3', className)}
    >
      {icon && name && (
        <Tooltip>
          <TooltipContent>
            <TooltipArrow />
            {tooltipDetails ? (
              <div className="flex flex-col gap-1">
                <span className="font-medium">{name}</span>
                {tooltipDetails}
              </div>
            ) : (
              name
            )}
          </TooltipContent>
          <TooltipTrigger
            aria-label={tooltipDetails ? `${name} kill stats` : undefined}
            className={cn(
              'inline-flex min-h-11 min-w-11 cursor-pointer touch-manipulation items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              tooltipDetails && 'relative hover:ring-2 hover:ring-primary/70',
            )}
          >
            <img
              alt={`${name} image`}
              src={icon}
              className={cn(
                'h-auto w-12 rounded-lg object-cover',
                hasYellowBorder &&
                  'border border-yellow-500 dark:border-yellow-400',
              )}
            />
            {tooltipDetails && (
              <span className="pointer-events-none absolute bottom-0 right-0 flex size-4 items-center justify-center rounded-full bg-background text-foreground shadow-sm ring-1 ring-border">
                <Info className="size-3" aria-hidden="true" />
              </span>
            )}
          </TooltipTrigger>
        </Tooltip>
      )}
      {onlyIcon && icon ? null : (
        <h3 className="text-xl font-semibold tracking-wide sm:text-2xl">
          {name ?? 'Unknown Gun'}
        </h3>
      )}
    </div>
  );
};

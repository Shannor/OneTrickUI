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
}

export const WeaponHeader: React.FC<Props> = ({
  properties,
  sessionWeapon,
  display,
  className,
  onlyIcon,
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
            {name}
          </TooltipContent>
          <TooltipTrigger className="inline-flex min-h-11 min-w-11 cursor-pointer touch-manipulation items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <img
              alt={`${name} image`}
              src={icon}
              className={cn(
                'h-auto w-12 rounded-lg object-cover',
                hasYellowBorder &&
                  'border border-yellow-500 dark:border-yellow-400',
              )}
            />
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

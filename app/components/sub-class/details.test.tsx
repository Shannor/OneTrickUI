import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CharacterSnapshot } from '~/api';
import { TooltipProvider } from '~/components/ui/tooltip';
import { SubClassProvider } from '~/providers/sub-class-provider';
import {
  makeBaseItemInfo,
  makeItemProperties,
  makeItemSnapshot,
  makeSnapshot,
  makeSocket,
} from '~/test/loadout-fixtures';

import { SubClassDetails } from './details';
import { SubClassHeader } from './header';

function makeSubClassSnapshot(hasSockets: boolean): CharacterSnapshot {
  return makeSnapshot({
    name: 'Solar Build',
    loadout: {
      3284755031: makeItemSnapshot({
        itemHash: 3284755031n,
        instanceId: '0',
        bucketHash: 3284755031n,
        name: 'Gunslinger',
        details: makeItemProperties({
          baseInfo: makeBaseItemInfo({
            name: 'Gunslinger',
            icon: '/solar.png',
            itemHash: 3284755031n,
            instanceId: '0',
            bucketHash: 3284755031n,
          }),
          sockets: hasSockets
            ? [
                makeSocket({
                  itemTypeDisplayName: 'Solar Super',
                  isVisible: true,
                  isEnabled: true,
                  name: 'Blade Barrage',
                  icon: '/super.png',
                  plugHash: 1,
                  description: 'Vault into the air.',
                }),
              ]
            : undefined,
        }),
      }),
    },
  });
}

describe('SubClassDetails', () => {
  it('renders No Sockets Found empty state when subclass sockets are missing while SubClassHeader still renders name', () => {
    const missingSocketsSnapshot = makeSubClassSnapshot(false);

    render(
      <TooltipProvider>
        <SubClassProvider snapshot={missingSocketsSnapshot}>
          <SubClassHeader />
          <SubClassDetails />
        </SubClassProvider>
      </TooltipProvider>,
    );

    expect(screen.getByText('Gunslinger')).toBeInTheDocument();
    expect(screen.getByText('No Sockets Found')).toBeInTheDocument();
  });

  it('renders resolved super and ability groups when subclass sockets exist', () => {
    const populatedSnapshot = makeSubClassSnapshot(true);

    render(
      <TooltipProvider>
        <SubClassProvider snapshot={populatedSnapshot}>
          <SubClassDetails />
        </SubClassProvider>
      </TooltipProvider>,
    );

    expect(screen.queryByText('No Sockets Found')).not.toBeInTheDocument();
    expect(screen.getByText('Gunslinger')).toBeInTheDocument();
  });
});

import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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

import { SubClassHeader } from './header';

describe('SubClassHeader', () => {
  const mockSnapshot: CharacterSnapshot = makeSnapshot({
    name: 'Solar Build',
    loadout: {
      3284755031: makeItemSnapshot({
        itemHash: 3284755031n,
        instanceId: '0',
        bucketHash: 3284755031n,
        name: 'Solar',
        details: makeItemProperties({
          baseInfo: makeBaseItemInfo({
            name: 'Solar',
            itemHash: 3284755031n,
            instanceId: '0',
            bucketHash: 3284755031n,
          }),
          sockets: [
            makeSocket({
              itemTypeDisplayName: 'Solar Super',
              isVisible: true,
              isEnabled: true,
              name: 'Blade Barrage',
              plugHash: 0,
              description: '',
            }),
          ],
        }),
      }),
    },
  });

  it('renders subclass name and toggle show more button', () => {
    const onToggle = vi.fn();
    render(
      <TooltipProvider>
        <SubClassProvider snapshot={mockSnapshot}>
          <SubClassHeader showMore={false} onToggleShowMore={onToggle} />
        </SubClassProvider>
      </TooltipProvider>,
    );

    expect(screen.getByText('Solar')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /show details/i }),
    ).toBeInTheDocument();
  });
});

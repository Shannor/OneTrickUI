import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CharacterSnapshot } from '~/api';
import { TooltipProvider } from '~/components/ui/tooltip';

import { SimilarLoadoutsPrimaryHeader } from './similar-loadouts-primary-header';

describe('SimilarLoadoutsPrimaryHeader', () => {
  it('renders primary target loadout title matching SessionCard typography scale', () => {
    const target: CharacterSnapshot = {
      id: 'target-1',
      name: 'Defensive Dominant',
      userId: 'user-1',
      characterId: 'char-1',
      hash: 'hash-target-1',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
      loadout: {},
    };

    render(
      <TooltipProvider>
        <SimilarLoadoutsPrimaryHeader
          target={target}
          individualStats={{
            matches: 20,
            winRateRatio: 0.75,
            winPercentage: 75,
            kd: 2.0,
          }}
          combinedStats={{
            matches: 30,
            winRateRatio: 0.7,
            winPercentage: 70,
            kd: 1.85,
          }}
          classStats={[]}
        />
      </TooltipProvider>,
    );

    const heading = screen.getByRole('heading', { name: 'Defensive Dominant' });
    expect(heading).toHaveClass(
      'text-lg',
      'font-bold',
      'tracking-tight',
      'sm:text-xl',
      'lg:text-2xl',
    );
    expect(heading).not.toHaveClass('text-2xl');
    expect(heading).not.toHaveClass('tracking-wide');
  });
});

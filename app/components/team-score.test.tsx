import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TeamScore } from './team-score';

describe('TeamScore', () => {
  it('renders Alpha and Bravo team scores using Inter tabular-nums typography', () => {
    render(
      <TeamScore
        teams={[
          { id: '18', score: '150', standing: 'Victory' },
          { id: '19', score: '124', standing: 'Defeat' },
        ]}
      />,
    );

    const alphaLabel = screen.getByText('Alpha');
    const bravoLabel = screen.getByText('Bravo');
    expect(alphaLabel).toHaveClass('font-bold', 'tracking-tight');
    expect(bravoLabel).toHaveClass('font-bold', 'tracking-tight');
    expect(alphaLabel).not.toHaveClass('font-heading');
    expect(bravoLabel).not.toHaveClass('font-heading');
    expect(alphaLabel).not.toHaveClass('uppercase');
    expect(bravoLabel).not.toHaveClass('uppercase');

    const alphaScore = screen.getByText('150');
    const bravoScore = screen.getByText('124');
    expect(alphaScore).toHaveClass('font-bold', 'tabular-nums');
    expect(bravoScore).toHaveClass('font-bold', 'tabular-nums');
    expect(alphaScore).not.toHaveClass('font-heading');
    expect(bravoScore).not.toHaveClass('font-heading');
  });

  it('renders empty container when teams is empty', () => {
    const { container } = render(<TeamScore teams={[]} />);
    expect(container.firstChild).toBeEmptyDOMElement();
  });
});

import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TeamScore } from './team-score';

describe('TeamScore', () => {
  it('labels the lower numeric team id as Alpha and the higher as Bravo regardless of array order', () => {
    render(
      <TeamScore
        teams={[
          { id: '19', score: '124', standing: 'Defeat' },
          { id: '18', score: '150', standing: 'Victory' },
        ]}
      />,
    );

    const alphaLabel = screen.getByText('Alpha');
    const bravoLabel = screen.getByText('Bravo');

    expect(alphaLabel).toHaveAttribute('data-result', '0');
    expect(bravoLabel).toHaveAttribute('data-result', '1');
    expect(alphaLabel.parentElement).toHaveTextContent('Alpha150');
    expect(bravoLabel.parentElement).toHaveTextContent('Bravo124');
  });

  it('renders empty container when teams is empty', () => {
    const { container } = render(<TeamScore teams={[]} />);
    expect(container.firstChild).toBeEmptyDOMElement();
  });
});

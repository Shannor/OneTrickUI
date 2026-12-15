import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Stat } from './stat';

describe('Stat', () => {
  it('renders the provided label and scalar value', () => {
    render(<Stat label="K/D" value="1.50" />);

    expect(screen.getByText('K/D')).toBeInTheDocument();
    expect(screen.getByText('1.50')).toBeInTheDocument();
  });

  it('renders custom ReactNode values and supports the lg size variant', () => {
    render(
      <Stat
        label="Win Rate"
        size="lg"
        value={<span data-testid="custom-stat-value">67%</span>}
      />,
    );

    expect(screen.getByText('Win Rate')).toBeInTheDocument();
    expect(screen.getByTestId('custom-stat-value')).toHaveTextContent('67%');
  });
});

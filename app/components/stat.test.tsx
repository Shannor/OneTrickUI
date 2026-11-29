import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Stat } from './stat';

describe('Stat', () => {
  it('renders label and Inter tabular-nums KPI value with canonical default typography', () => {
    render(<Stat label="K/D" value="1.50" />);

    const label = screen.getByText('K/D');
    const value = screen.getByText('1.50');

    expect(label).toHaveClass(
      'text-xs',
      'font-semibold',
      'uppercase',
      'tracking-wider',
      'text-muted-foreground',
    );
    expect(value).toHaveClass(
      'font-bold',
      'tabular-nums',
      'tracking-tight',
      'text-lg',
      'sm:text-xl',
    );
    expect(value).not.toHaveClass('font-heading');
    expect(value).not.toHaveClass('sm:text-2xl');
  });

  it('scales value to hero KPI size when size is lg', () => {
    render(
      <Stat
        label="Win Rate"
        value="67%"
        size="lg"
        valueClassName="text-emerald-600 dark:text-emerald-400"
      />,
    );

    expect(screen.getByText('Win Rate')).toHaveClass('text-xs');
    expect(screen.getByText('67%')).toHaveClass(
      'font-bold',
      'tabular-nums',
      'tracking-tight',
      'text-xl',
      'sm:text-2xl',
      'text-emerald-600',
    );
    expect(screen.getByText('67%')).not.toHaveClass('font-heading');
    expect(screen.getByText('67%')).not.toHaveClass('lg:text-3xl');
  });
});

import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DateRangePicker } from './date-range-picker';

const mockUseIsMobile = vi.fn();

vi.mock('~/hooks/use-mobile', () => ({
  useIsMobile: () => mockUseIsMobile(),
}));

describe('DateRangePicker', () => {
  beforeEach(() => {
    mockUseIsMobile.mockReset();
  });

  it('renders a single calendar month on mobile viewports to prevent overflow', () => {
    mockUseIsMobile.mockReturnValue(true);

    render(<DateRangePicker value="all-time" onValueChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /all time/i }));

    const grids = screen.getAllByRole('grid');
    expect(grids).toHaveLength(1);
  });

  it('renders two calendar months on desktop viewports', () => {
    mockUseIsMobile.mockReturnValue(false);

    render(<DateRangePicker value="all-time" onValueChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /all time/i }));

    const grids = screen.getAllByRole('grid');
    expect(grids).toHaveLength(2);
  });
});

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

  it('associates Start Time and End Time labels and guards against empty clears', () => {
    mockUseIsMobile.mockReturnValue(true);
    const onValueChange = vi.fn();
    const start = new Date(2026, 10, 18, 9, 30);

    render(
      <DateRangePicker
        value={{ start, end: undefined as unknown as Date }}
        onValueChange={onValueChange}
      />,
    );

    fireEvent.click(screen.getByRole('button'));

    const startInput = screen.getByLabelText('Start Time');
    const endInput = screen.getByLabelText('End Time');
    expect(startInput).toHaveValue('09:30');
    expect(endInput).toHaveValue('09:30');

    // Simulates tapping "Clear" on a native mobile time picker
    fireEvent.change(startInput, { target: { value: '' } });
    expect(onValueChange).not.toHaveBeenCalled();

    // Updating End Time when value.end is initially undefined falls back to start date
    fireEvent.change(endInput, { target: { value: '14:45' } });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    const updated = onValueChange.mock.calls[0][0];
    expect(updated.end.getHours()).toBe(14);
    expect(updated.end.getMinutes()).toBe(45);
  });
});

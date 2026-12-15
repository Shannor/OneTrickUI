import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it('renders a single calendar month on mobile viewports to prevent overflow', async () => {
    const user = userEvent.setup();
    mockUseIsMobile.mockReturnValue(true);

    render(<DateRangePicker value="all-time" onValueChange={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /all time/i }));

    const grids = screen.getAllByRole('grid');
    expect(grids).toHaveLength(1);
  });

  it('renders two calendar months on desktop viewports', async () => {
    const user = userEvent.setup();
    mockUseIsMobile.mockReturnValue(false);

    render(<DateRangePicker value="all-time" onValueChange={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /all time/i }));

    const grids = screen.getAllByRole('grid');
    expect(grids).toHaveLength(2);
  });

  it('associates Start Time and End Time labels and guards against empty clears', async () => {
    const user = userEvent.setup();
    mockUseIsMobile.mockReturnValue(true);
    const onValueChange = vi.fn();
    const start = new Date(2026, 10, 18, 9, 30);

    render(
      <DateRangePicker
        value={{ start, end: undefined as unknown as Date }}
        onValueChange={onValueChange}
      />,
    );

    await user.click(screen.getByRole('button'));

    const startInput = screen.getByLabelText('Start Time');
    const endInput = screen.getByLabelText('End Time');
    expect(startInput).toHaveValue('09:30');
    expect(endInput).toHaveValue('09:30');

    // Simulates tapping "Clear" on a native mobile time picker
    await user.clear(startInput);
    expect(onValueChange).not.toHaveBeenCalled();

    // Updating End Time when value.end is initially undefined falls back to start date
    await user.tripleClick(endInput);
    await user.paste('14:45');
    expect(onValueChange).toHaveBeenCalledTimes(1);
    const updated = onValueChange.mock.calls[0][0];
    expect(updated.end.getHours()).toBe(14);
    expect(updated.end.getMinutes()).toBe(45);
  });

  it('exposes Last 3 Months, Last 6 Months, and Last Year presets', async () => {
    const user = userEvent.setup();
    mockUseIsMobile.mockReturnValue(false);
    const onValueChange = vi.fn();

    render(<DateRangePicker value="all-time" onValueChange={onValueChange} />);

    await user.click(screen.getByRole('button', { name: /all time/i }));
    await user.click(screen.getByRole('button', { name: 'Last 3 Months' }));
    expect(onValueChange).toHaveBeenLastCalledWith('three-months');

    await user.click(screen.getByRole('button', { name: /all time/i }));
    await user.click(screen.getByRole('button', { name: 'Last 6 Months' }));
    expect(onValueChange).toHaveBeenLastCalledWith('six-months');

    await user.click(screen.getByRole('button', { name: /all time/i }));
    await user.click(screen.getByRole('button', { name: 'Last Year' }));
    expect(onValueChange).toHaveBeenLastCalledWith('one-year');
  });
});

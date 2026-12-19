import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { PaginationStepper } from './pagination-stepper';

describe('PaginationStepper', () => {
  it('renders disabled Previous and active Next link on the first page', () => {
    render(
      <MemoryRouter>
        <PaginationStepper
          ariaLabel="Sessions pagination"
          page={1}
          nextHref="/sessions?page=2"
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('navigation', { name: 'Sessions pagination' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled();
    expect(screen.getByText('Page 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /next/i })).toHaveAttribute(
      'href',
      '/sessions?page=2',
    );
  });

  it('renders active Previous link and disabled Next button on the last page', () => {
    render(
      <MemoryRouter>
        <PaginationStepper
          ariaLabel="Loadouts pagination"
          page={3}
          prevHref="/loadouts?page=2"
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /previous/i })).toHaveAttribute(
      'href',
      '/loadouts?page=2',
    );
    expect(screen.getByText('Page 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
  });

  it('supports callback mode with summary, totalPages, and custom aria labels', async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();

    render(
      <MemoryRouter>
        <PaginationStepper
          ariaLabel="Map telemetry pagination"
          page={1}
          totalPages={3}
          onNext={onNext}
          prevLabel="Prev"
          prevAriaLabel="Previous map page"
          nextAriaLabel="Next map page"
          compact
          summary={<span>Showing 1–10 of 25 maps</span>}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('navigation', { name: 'Map telemetry pagination' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Showing 1–10 of 25 maps')).toBeInTheDocument();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Previous map page' }),
    ).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next map page' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

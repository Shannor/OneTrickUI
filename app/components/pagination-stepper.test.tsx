import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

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
    expect(screen.getByText('Page 1')).toHaveClass('whitespace-nowrap');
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
});

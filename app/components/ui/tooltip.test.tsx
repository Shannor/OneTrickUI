import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from './tooltip';

describe('Tooltip mobile tap behavior', () => {
  it('opens on first tap, stops parent click propagation, and closes on second tap', async () => {
    const user = userEvent.setup();
    const onParentClick = vi.fn();

    render(
      <TooltipProvider>
        <div onClick={onParentClick}>
          <Tooltip>
            <TooltipTrigger>Inspect Perk</TooltipTrigger>
            <TooltipContent>Precision hits grant stability.</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>,
    );

    const trigger = screen.getByRole('button', { name: 'Inspect Perk' });
    expect(
      screen.queryByText('Precision hits grant stability.'),
    ).not.toBeInTheDocument();

    await user.click(trigger);

    expect(onParentClick).not.toHaveBeenCalled();
    expect(
      screen.getAllByText('Precision hits grant stability.').length,
    ).toBeGreaterThan(0);

    await user.click(trigger);

    expect(onParentClick).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Precision hits grant stability.'),
    ).not.toBeInTheDocument();

    await user.click(trigger);
    const tooltipContents = screen.getAllByText(
      'Precision hits grant stability.',
    );
    await user.click(tooltipContents[0]);
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it('passes clicks through without intercepting when disableTapTrigger is set', async () => {
    const user = userEvent.setup();
    const onActionClick = vi.fn();

    render(
      <TooltipProvider>
        <Tooltip disableTapTrigger>
          <TooltipTrigger asChild>
            <button type="button" onClick={onActionClick}>
              Share Loadout
            </button>
          </TooltipTrigger>
          <TooltipContent>Share loadout link</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const button = screen.getByRole('button', { name: 'Share Loadout' });
    await user.click(button);

    expect(onActionClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Share loadout link')).not.toBeInTheDocument();
  });

  it('closes an already open sibling tooltip when another trigger receives a synthetic click without pointerdown', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>First Perk</TooltipTrigger>
          <TooltipContent>First perk details</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger>Second Perk</TooltipTrigger>
          <TooltipContent>Second perk details</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const firstTrigger = screen.getByRole('button', { name: 'First Perk' });
    const secondTrigger = screen.getByRole('button', { name: 'Second Perk' });

    await user.click(firstTrigger);
    expect(screen.getAllByText('First perk details').length).toBeGreaterThan(0);
    expect(screen.queryByText('Second perk details')).not.toBeInTheDocument();

    act(() => {
      secondTrigger.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });
    expect(screen.queryByText('First perk details')).not.toBeInTheDocument();
    expect(screen.getAllByText('Second perk details').length).toBeGreaterThan(
      0,
    );
  });
});

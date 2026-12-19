import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '~/components/ui/button';
import { cn } from '~/lib/utils';

export interface PaginationStepperProps {
  ariaLabel: string;
  page: number;
  totalPages?: number;
  prevHref?: string;
  nextHref?: string;
  onPrev?: () => void;
  onNext?: () => void;
  prevLabel?: string;
  nextLabel?: string;
  prevAriaLabel?: string;
  nextAriaLabel?: string;
  summary?: ReactNode;
  compact?: boolean;
  className?: string;
}

interface PaginationControlProps {
  direction: 'prev' | 'next';
  label: string;
  ariaLabel?: string;
  href?: string;
  onClick?: () => void;
  compact?: boolean;
}

function PaginationControl({
  direction,
  label,
  ariaLabel,
  href,
  onClick,
  compact,
}: PaginationControlProps) {
  const Icon = direction === 'prev' ? ChevronLeft : ChevronRight;
  const sizeClasses = compact
    ? 'min-h-11 min-w-11 shrink-0 touch-manipulation gap-1 px-2.5 text-xs sm:min-h-8 sm:min-w-8'
    : 'min-h-11 shrink-0 touch-manipulation gap-1 px-4 text-sm sm:min-h-10';
  const labelClasses = compact ? 'hidden sm:inline' : undefined;
  const resolvedAriaLabel = ariaLabel ?? (compact ? label : undefined);

  const content =
    direction === 'prev' ? (
      <>
        <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
        <span className={labelClasses}>{label}</span>
      </>
    ) : (
      <>
        <span className={labelClasses}>{label}</span>
        <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
      </>
    );

  if (href) {
    return (
      <Button asChild variant="outline" size="sm" className={sizeClasses}>
        <Link to={href} aria-label={resolvedAriaLabel}>
          {content}
        </Link>
      </Button>
    );
  }

  if (onClick) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onClick}
        aria-label={resolvedAriaLabel}
        className={sizeClasses}
      >
        {content}
      </Button>
    );
  }

  return (
    <Button
      type="button"
      disabled
      variant="outline"
      size="sm"
      aria-label={resolvedAriaLabel}
      className={sizeClasses}
    >
      {content}
    </Button>
  );
}

export function PaginationStepper({
  ariaLabel,
  page,
  totalPages,
  prevHref,
  nextHref,
  onPrev,
  onNext,
  prevLabel = 'Previous',
  nextLabel = 'Next',
  prevAriaLabel,
  nextAriaLabel,
  summary,
  compact = false,
  className,
}: PaginationStepperProps) {
  const indicator = totalPages != null ? `${page} / ${totalPages}` : `Page ${page}`;

  if (summary != null) {
    return (
      <nav
        aria-label={ariaLabel}
        className={cn(
          'flex w-full items-center justify-between gap-3 border-t border-border/60 text-xs text-muted-foreground',
          compact ? 'px-4 py-3 xl:px-5' : 'pt-4',
          className,
        )}
      >
        <div className="min-w-0 whitespace-nowrap">{summary}</div>
        <div className="inline-flex shrink-0 items-center gap-1.5">
          <PaginationControl
            direction="prev"
            label={prevLabel}
            ariaLabel={prevAriaLabel}
            href={prevHref}
            onClick={onPrev}
            compact={compact}
          />
          <span className="min-w-[3.25rem] whitespace-nowrap text-center font-medium tabular-nums">
            {indicator}
          </span>
          <PaginationControl
            direction="next"
            label={nextLabel}
            ariaLabel={nextAriaLabel}
            href={nextHref}
            onClick={onNext}
            compact={compact}
          />
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'flex w-full flex-row items-center justify-between gap-3 border-t pt-4',
        className,
      )}
    >
      <PaginationControl
        direction="prev"
        label={prevLabel}
        ariaLabel={prevAriaLabel}
        href={prevHref}
        onClick={onPrev}
        compact={compact}
      />

      <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-muted-foreground">
        {indicator}
      </span>

      <PaginationControl
        direction="next"
        label={nextLabel}
        ariaLabel={nextAriaLabel}
        href={nextHref}
        onClick={onNext}
        compact={compact}
      />
    </nav>
  );
}

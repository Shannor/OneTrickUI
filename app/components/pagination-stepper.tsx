import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '~/components/ui/button';
import { cn } from '~/lib/utils';

export interface PaginationStepperProps {
  ariaLabel: string;
  page: number;
  prevHref?: string;
  nextHref?: string;
  className?: string;
}

export function PaginationStepper({
  ariaLabel,
  page,
  prevHref,
  nextHref,
  className,
}: PaginationStepperProps) {
  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'flex w-full flex-row items-center justify-between gap-3 border-t pt-4',
        className,
      )}
    >
      {prevHref ? (
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 touch-manipulation px-4 text-sm sm:min-h-10"
        >
          <Link to={prevHref}>
            <ChevronLeft className="mr-1 h-4 w-4" />
            <span>Previous</span>
          </Link>
        </Button>
      ) : (
        <Button
          disabled
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 px-4 text-sm sm:min-h-10"
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          <span>Previous</span>
        </Button>
      )}

      <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-muted-foreground">
        Page {page}
      </span>

      {nextHref ? (
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 touch-manipulation px-4 text-sm sm:min-h-10"
        >
          <Link to={nextHref}>
            <span>Next</span>
            <ChevronRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      ) : (
        <Button
          disabled
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 px-4 text-sm sm:min-h-10"
        >
          <span>Next</span>
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      )}
    </nav>
  );
}

import type React from 'react';

export interface SimilarLoadoutCandidateGroupProps {
  testId: string;
  title: string;
  description: string;
  count: number;
  actionButton?: React.ReactNode;
  children: React.ReactNode;
}

export function SimilarLoadoutCandidateGroup({
  testId,
  title,
  description,
  count,
  actionButton,
  children,
}: SimilarLoadoutCandidateGroupProps) {
  if (count === 0) return null;

  return (
    <div data-testid={testId} className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xl font-bold tracking-wide text-foreground sm:text-2xl">
            {title} ({count})
          </h4>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {description}
          </p>
        </div>
        {actionButton}
      </div>
      <div className="flex flex-col gap-2.5">{children}</div>
    </div>
  );
}

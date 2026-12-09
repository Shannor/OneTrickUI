import { Close } from '@radix-ui/react-popover';
import { ChevronUp, GitBranch } from 'lucide-react';
import { useFetcher } from 'react-router';
import type { action } from '~/actions/switch-preview-user';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import type { RootLoaderData } from '~/root';

import { floatingBadgeClasses } from './floating-badge-styles';
import { PreviewUserSwitcher } from './preview-user-switcher';

export function PreviewEnvironmentBadge({
  env,
  activeUserId,
}: {
  env: RootLoaderData['ENV'];
  activeUserId?: string;
}) {
  const switchUser = useFetcher<typeof action>();
  if (!env.PREVIEW_BRANCH) {
    return null;
  }

  const branch = env.PREVIEW_BRANCH_REF ?? env.PREVIEW_BRANCH;

  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={`Preview ${branch}`}
        className={`${floatingBadgeClasses} min-h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
      >
        <GitBranch
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
        />
        <strong>Preview</strong>
        <span className="truncate font-mono">{branch}</span>
        <ChevronUp aria-hidden="true" className="h-3 w-3 shrink-0" />
      </PopoverTrigger>
      <PopoverContent
        aria-label="Preview environment"
        align="end"
        side="top"
        sideOffset={8}
        className="max-h-[var(--radix-popover-content-available-height)] max-w-[var(--radix-popover-content-available-width)] overflow-auto text-xs [overflow-wrap:anywhere]"
      >
        <dl className="space-y-2">
          <div>
            <dt className="font-semibold">Branch</dt>
            <dd className="font-mono">{branch}</dd>
          </div>
          <div>
            <dt className="font-semibold">Backend</dt>
            <dd className="font-mono">
              {env.PREVIEW_API_TARGET ?? 'Unspecified'}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Database</dt>
            <dd className="font-mono">{env.FIRESTORE_DATABASE_ID}</dd>
          </div>
        </dl>
        {activeUserId && (
          <PreviewUserSwitcher
            activeUserId={activeUserId}
            fetcher={switchUser}
          />
        )}
        <Close className="mt-2 min-h-8 rounded px-2 font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Close
        </Close>
      </PopoverContent>
    </Popover>
  );
}

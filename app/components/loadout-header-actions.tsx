import { log } from 'evlog';
import { Copy, ExternalLink, Share2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Loadout } from '~/api';
import { DeleteSnapshotDialog } from '~/components/delete-snapshot-dialog';
import {
  type CompareSnapshot,
  LoadoutCompareToggle,
} from '~/components/loadout-compare-toggle';
import { Button } from '~/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { buildDimSearchQuery } from '~/hooks/use-loadout';
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import { useProfileData } from '~/hooks/use-route-loaders';
import { LOADOUT_COMPARE_PARAM } from '~/lib/query-params';

export interface LoadoutHeaderActionsProps {
  snapshotId: string;
  snapshotName?: string;
  compareSnapshot?: CompareSnapshot;
  characterId?: string;
  userId?: string;
  redirectTo?: string;
  shareUrl?: string;
  loadout?: Loadout;
  dimLoadoutUrl?: string | null;
}

export function LoadoutHeaderActions({
  snapshotId,
  snapshotName,
  compareSnapshot,
  characterId,
  userId,
  redirectTo,
  shareUrl,
  loadout,
  dimLoadoutUrl,
}: LoadoutHeaderActionsProps) {
  const { isOwner } = useProfileData();
  const tray = useLoadoutCompareTray();
  const [copyStatus, setCopyStatus] = useState('');
  const [dimCopyStatus, setDimCopyStatus] = useState('');
  const dimQuery = buildDimSearchQuery(loadout);
  let deleteRedirect = redirectTo;
  if (tray && redirectTo) {
    const [pathname, search] = redirectTo.split('?');
    const params = new URLSearchParams(search);
    if (params.has(LOADOUT_COMPARE_PARAM)) {
      params.set(
        LOADOUT_COMPARE_PARAM,
        tray.builds.map(({ id }) => id).join(','),
      );
      deleteRedirect = `${pathname}?${params}`;
    }
  }

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyStatus('Copied!');
    } catch (err) {
      setCopyStatus('Failed to copy!');
      log.error({
        action: 'loadout.copy_share_url',
        message: 'Failed to copy loadout share URL',
        error: err instanceof Error ? err.message : String(err),
      });
    }
    setTimeout(() => setCopyStatus(''), 2000);
  };

  const handleCopyDimQuery = async () => {
    if (!dimQuery) return;
    try {
      await navigator.clipboard.writeText(dimQuery);
      setDimCopyStatus('Copied DIM Query!');
    } catch (err) {
      setDimCopyStatus('Failed to copy!');
      log.error({
        action: 'loadout.copy_dim_query',
        message: 'Failed to copy loadout DIM query',
        error: err instanceof Error ? err.message : String(err),
      });
    }
    setTimeout(() => setDimCopyStatus(''), 2000);
  };

  if (!isOwner && !shareUrl && !dimLoadoutUrl) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {dimLoadoutUrl && (
        <Tooltip disableTapTrigger>
          <TooltipTrigger asChild>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="flex min-h-11 items-center gap-2 sm:min-h-9"
            >
              <a href={dimLoadoutUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
                <span>
                  {isOwner ? 'Open in DIM' : 'Open in DIM as Template'}
                </span>
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isOwner
              ? 'Open this build in DIM Loadout Drawer'
              : 'Recreate this build with your armor in DIM Loadout Optimizer'}
          </TooltipContent>
        </Tooltip>
      )}

      {isOwner && dimQuery && (
        <Tooltip disableTapTrigger open={dimCopyStatus ? true : undefined}>
          <TooltipTrigger asChild>
            <Button
              onClick={handleCopyDimQuery}
              variant="outline"
              size="sm"
              className="flex min-h-11 items-center gap-2 sm:min-h-9"
            >
              <Copy className="h-4 w-4" />
              <span>Copy DIM Query</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {dimCopyStatus || 'Paste in the search bar in DIM'}
          </TooltipContent>
        </Tooltip>
      )}

      {shareUrl && (
        <Tooltip disableTapTrigger open={copyStatus ? true : undefined}>
          <TooltipTrigger asChild>
            <Button
              onClick={handleCopy}
              variant="outline"
              size="sm"
              className="flex min-h-11 items-center gap-2 sm:min-h-9"
            >
              <Share2 className="h-4 w-4" />
              <span>Share</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{copyStatus || 'Share Loadout'}</TooltipContent>
        </Tooltip>
      )}

      {isOwner && compareSnapshot && (
        <LoadoutCompareToggle snapshot={compareSnapshot} />
      )}

      {isOwner && (
        <Tooltip disableTapTrigger>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <DeleteSnapshotDialog
                snapshotId={snapshotId}
                snapshotName={snapshotName}
                characterId={characterId}
                userId={userId}
                redirectTo={deleteRedirect}
                trigger={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 text-destructive hover:bg-destructive/10 hover:text-destructive sm:h-9 sm:w-9"
                    aria-label="Delete Loadout"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                }
              />
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <p>Delete Loadout</p>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

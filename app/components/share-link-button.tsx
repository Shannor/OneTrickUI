import { log } from 'evlog';
import { Check, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Button, type ButtonProps } from '~/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { cn, getSiteOrigin } from '~/lib/utils';

const COPY_STATUS_RESET_MS = 2000;

export interface ShareLinkButtonProps {
  shareUrl?: string;
  label?: string;
  tooltip?: string;
  actionName?: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
}

export function ShareLinkButton({
  shareUrl,
  label = 'Share',
  tooltip = 'Copy shareable link',
  actionName = 'metrics.copy_share_url',
  variant = 'outline',
  size = 'sm',
  className,
}: ShareLinkButtonProps) {
  const location = useLocation();
  const [copyStatus, setCopyStatus] = useState('');
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const scheduleStatusReset = () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(
      () => setCopyStatus(''),
      COPY_STATUS_RESET_MS,
    );
  };

  const handleCopy = async () => {
    const resolvedUrl =
      shareUrl ?? `${getSiteOrigin()}${location.pathname}${location.search}`;
    try {
      await navigator.clipboard.writeText(resolvedUrl);
      setCopyStatus('Copied!');
    } catch (err) {
      setCopyStatus('Failed to copy!');
      log.error({
        action: actionName,
        message: 'Failed to copy shareable link',
        error: err instanceof Error ? err.message : String(err),
      });
    }
    scheduleStatusReset();
  };

  const isCopied = copyStatus === 'Copied!';

  return (
    <TooltipProvider>
      <Tooltip disableTapTrigger open={copyStatus ? true : undefined}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            onClick={handleCopy}
            variant={variant}
            size={size}
            className={cn(
              'inline-flex min-h-11 touch-manipulation items-center gap-2 sm:min-h-9',
              className,
            )}
          >
            {isCopied ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{isCopied ? 'Copied!' : label}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{copyStatus || tooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

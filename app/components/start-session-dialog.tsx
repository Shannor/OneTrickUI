import { AlertCircleIcon, PlusIcon, SwordsIcon } from 'lucide-react';
import type React from 'react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useFetcher } from 'react-router';
import { LoadingButton } from '~/components/loading-button';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import { toast } from '~/components/ui/sonner';
import { cn } from '~/lib/utils';

export interface StartSessionDialogProps {
  characterId?: string;
  userId?: string;
  redirectTo?: string;
  triggerLabel?: string;
  triggerIcon?: React.ReactNode;
  triggerClassName?: string;
  trigger?: React.ReactNode;
  disabled?: boolean;
  isLoading?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const NOT_IN_FIRETEAM_RAW_ERROR = 'target user is not in your current fireteam';
const NOT_IN_FIRETEAM_USER_MESSAGE =
  'Teammate was not detected in your current Destiny 2 fireteam. If they are swapping Guardians or loading in, wait a moment and try again.';

function formatStartSessionMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (trimmed.toLowerCase() === NOT_IN_FIRETEAM_RAW_ERROR) {
    return NOT_IN_FIRETEAM_USER_MESSAGE;
  }
  return trimmed;
}

export function getStartSessionErrorMessage(error: unknown): string {
  if (typeof error === 'string' && error.trim().length > 0) {
    return formatStartSessionMessage(error);
  }
  if (error && typeof error === 'object') {
    if (
      'message' in error &&
      typeof error.message === 'string' &&
      error.message.trim().length > 0
    ) {
      return formatStartSessionMessage(error.message);
    }
    if (
      'error' in error &&
      typeof error.error === 'string' &&
      error.error.trim().length > 0
    ) {
      return formatStartSessionMessage(error.error);
    }
  }
  return 'Failed to start session. Please try again.';
}

export interface StartSessionFormFieldsProps {
  trackComp: boolean;
  onTrackCompChange: (trackComp: boolean) => void;
  errorMessage?: string;
  isSubmitting: boolean;
  isSubmitDisabled: boolean;
  children?: React.ReactNode;
}

export function StartSessionFormFields({
  trackComp,
  onTrackCompChange,
  errorMessage,
  isSubmitting,
  isSubmitDisabled,
  children,
}: StartSessionFormFieldsProps) {
  return (
    <>
      {children}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <label
        className={cn(
          'flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors',
          trackComp
            ? 'border-primary bg-primary/5'
            : 'border-border/70 bg-muted/20 hover:border-border',
          isSubmitting && 'cursor-not-allowed opacity-60',
        )}
      >
        <input
          type="checkbox"
          name="trackComp"
          value="true"
          checked={trackComp}
          disabled={isSubmitting}
          onChange={(e) => onTrackCompChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <SwordsIcon className="h-4 w-4 shrink-0 text-primary" />
            <span>Track Competitive Score</span>
          </span>
          <span className="text-xs leading-relaxed text-muted-foreground">
            1 Trick will snapshot your current Competitive Division rank and
            points now and calculate your gain or loss when the session ends.
          </span>
        </div>
      </label>

      <DialogFooter className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2">
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={isSubmitting}>
            Cancel
          </Button>
        </DialogClose>
        <LoadingButton
          type="submit"
          variant="default"
          disabled={isSubmitDisabled}
          isLoading={isSubmitting}
          className="gap-2"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Start Session</span>
        </LoadingButton>
      </DialogFooter>
    </>
  );
}

export interface StartSessionDialogShellControls {
  onSubmittingChange: (submitting: boolean) => void;
  onSuccess: () => void;
}

const StartSessionDialogShellContext =
  createContext<StartSessionDialogShellControls | null>(null);

export function useStartSessionDialogShell(): StartSessionDialogShellControls {
  const controls = useContext(StartSessionDialogShellContext);
  if (!controls) {
    throw new Error(
      'useStartSessionDialogShell must be used within StartSessionDialogShell',
    );
  }
  return controls;
}

export interface StartSessionDialogShellProps extends Omit<
  StartSessionDialogProps,
  'redirectTo'
> {
  children: React.ReactNode;
}

export function StartSessionDialogShell({
  characterId,
  userId,
  triggerLabel = 'Start Session',
  triggerIcon,
  triggerClassName,
  trigger,
  disabled = false,
  isLoading = false,
  isOpen: customIsOpen,
  onOpenChange: customOnOpenChange,
  children,
}: StartSessionDialogShellProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isSubmittingRef = useRef(false);

  const isControlled = customIsOpen !== undefined;
  const open = isControlled ? customIsOpen : internalOpen;

  const isTriggerDisabled = disabled || !characterId || !userId || isLoading;

  const handleSubmittingChange = useCallback((submitting: boolean) => {
    isSubmittingRef.current = submitting;
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if ((isSubmittingRef.current || isLoading) && !nextOpen) return;
      if (customOnOpenChange) {
        customOnOpenChange(nextOpen);
      }
      if (!isControlled) {
        setInternalOpen(nextOpen);
      }
    },
    [customOnOpenChange, isControlled, isLoading],
  );

  const handleSuccess = useCallback(() => {
    isSubmittingRef.current = false;
    handleOpenChange(false);
  }, [handleOpenChange]);

  const controls = useMemo<StartSessionDialogShellControls>(
    () => ({
      onSubmittingChange: handleSubmittingChange,
      onSuccess: handleSuccess,
    }),
    [handleSubmittingChange, handleSuccess],
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : (
        <DialogTrigger asChild>
          <LoadingButton
            type="button"
            variant="default"
            disabled={isTriggerDisabled}
            isLoading={isLoading}
            className={cn(
              'w-full justify-center gap-2 sm:w-auto',
              triggerClassName,
            )}
          >
            {triggerIcon ?? <PlusIcon className="h-4 w-4" />}
            <span>{triggerLabel}</span>
          </LoadingButton>
        </DialogTrigger>
      )}
      <DialogContent
        onEscapeKeyDown={(e) => {
          if (isSubmittingRef.current || isLoading) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (isSubmittingRef.current || isLoading) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Start Session</DialogTitle>
          <DialogDescription>
            Configure tracking options before queueing into the Crucible.
          </DialogDescription>
        </DialogHeader>
        <StartSessionDialogShellContext.Provider value={controls}>
          {children}
        </StartSessionDialogShellContext.Provider>
      </DialogContent>
    </Dialog>
  );
}

interface StartSessionDialogFormProps {
  characterId?: string;
  userId?: string;
  redirectTo?: string;
  disabled: boolean;
  isLoading: boolean;
}

function StartSessionDialogForm({
  characterId,
  userId,
  redirectTo,
  disabled,
  isLoading,
}: StartSessionDialogFormProps) {
  const { onSubmittingChange, onSuccess } = useStartSessionDialogShell();
  const { state, data, Form } = useFetcher<{ error?: unknown }>();
  const [trackComp, setTrackComp] = useState(false);
  const previousState = useRef(state);
  const notifiedErrorData = useRef<unknown>(undefined);

  const hasActionError = state !== 'submitting' && Boolean(data?.error);
  const isSubmitting = (state !== 'idle' && !hasActionError) || isLoading;
  const isSubmitDisabled = disabled || !characterId || !userId || isSubmitting;

  useEffect(() => {
    return () => {
      onSubmittingChange(false);
    };
  }, [onSubmittingChange]);

  useEffect(() => {
    if (
      state !== 'submitting' &&
      data?.error &&
      notifiedErrorData.current !== data
    ) {
      notifiedErrorData.current = data;
      onSubmittingChange(false);
      toast.error(getStartSessionErrorMessage(data.error));
    } else if (
      previousState.current !== 'idle' &&
      state === 'idle' &&
      !data?.error
    ) {
      onSubmittingChange(false);
      onSuccess();
    }
    previousState.current = state;
  }, [state, data, onSubmittingChange, onSuccess]);

  const errorMessage = hasActionError
    ? getStartSessionErrorMessage(data?.error)
    : undefined;

  return (
    <Form
      method="post"
      action="/action/start-session"
      onSubmit={() => onSubmittingChange(true)}
      className="flex flex-col gap-4"
    >
      <StartSessionFormFields
        trackComp={trackComp}
        onTrackCompChange={setTrackComp}
        errorMessage={errorMessage}
        isSubmitting={isSubmitting}
        isSubmitDisabled={isSubmitDisabled}
      >
        <input type="hidden" name="characterId" value={characterId ?? ''} />
        <input type="hidden" name="userId" value={userId ?? ''} />
        {redirectTo !== undefined && (
          <input type="hidden" name="redirectTo" value={redirectTo} />
        )}
      </StartSessionFormFields>
    </Form>
  );
}

export function StartSessionDialog({
  characterId,
  userId,
  redirectTo,
  disabled = false,
  isLoading = false,
  ...shellProps
}: StartSessionDialogProps) {
  return (
    <StartSessionDialogShell
      characterId={characterId}
      userId={userId}
      disabled={disabled}
      isLoading={isLoading}
      {...shellProps}
    >
      <StartSessionDialogForm
        characterId={characterId}
        userId={userId}
        redirectTo={redirectTo}
        disabled={disabled}
        isLoading={isLoading}
      />
    </StartSessionDialogShell>
  );
}

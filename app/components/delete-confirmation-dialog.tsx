import { Trash2 } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { useFetcher } from 'react-router';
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

export interface DeleteConfirmationDialogProps {
  title: string;
  description: string;
  action: string;
  hiddenFields?: Record<string, string | undefined>;
  confirmText?: string;
  triggerText?: string;
  trigger?: React.ReactNode;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function formatDeleteError(error: unknown): string | undefined {
  if (!error) return undefined;
  if (typeof error === 'string') return error;
  if (
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string' &&
    error.message.trim()
  ) {
    return error.message;
  }
  return 'Failed to delete. Please try again.';
}

export function DeleteConfirmationDialog({
  title,
  description,
  action,
  hiddenFields = {},
  confirmText = 'Delete',
  triggerText = 'Delete',
  trigger,
  isOpen: customIsOpen,
  onOpenChange: customOnOpenChange,
}: DeleteConfirmationDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [isErrorDismissed, setIsErrorDismissed] = useState(false);
  const fetcher = useFetcher<{ error?: unknown }>();
  const isSubmitting = fetcher.state !== 'idle';
  const errorMessage =
    !isErrorDismissed && !isSubmitting
      ? formatDeleteError(fetcher.data?.error)
      : undefined;

  const isControlled = customIsOpen !== undefined;
  const open = isControlled ? customIsOpen : internalOpen;
  const setOpen = (value: boolean) => {
    setIsErrorDismissed(true);
    if (fetcher.state === 'idle') {
      fetcher.reset();
    }
    if (customOnOpenChange) {
      customOnOpenChange(value);
    }
    if (!isControlled) {
      setInternalOpen(value);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : (
        <DialogTrigger asChild>
          <Button variant="destructive" className="w-full lg:w-auto">
            <Trash2 className="h-4 w-4" />
            {triggerText}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <fetcher.Form
          method="post"
          action={action}
          onSubmit={() => setIsErrorDismissed(false)}
        >
          {Object.entries(hiddenFields).map(
            ([name, value]) =>
              value !== undefined && (
                <input key={name} type="hidden" name={name} value={value} />
              ),
          )}
          {errorMessage && (
            <p
              role="alert"
              className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {errorMessage}
            </p>
          )}
          <DialogFooter className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isSubmitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {confirmText}
            </Button>
          </DialogFooter>
        </fetcher.Form>
      </DialogContent>
    </Dialog>
  );
}

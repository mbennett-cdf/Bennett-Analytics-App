import { Alert, AlertDescription, Button } from '@cognite/aura/components';

export function formatErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message.length > 0) return error.message;
  return 'Something went wrong';
}

export type ErrorStateProps = {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
  compact?: boolean;
};

export function ErrorState({ error, onRetry, title, className, compact = false }: ErrorStateProps) {
  const message = formatErrorMessage(error);

  if (compact) {
    return (
      <div className={className ?? 'px-4 py-3'} role="alert" aria-live="polite">
        <p className="text-sm text-destructive-foreground">{message}</p>
        {onRetry && (
          <button
            type="button"
            className="mt-2 text-sm font-medium text-foreground underline"
            onClick={onRetry}
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <Alert variant="destructive" className={className} role="alert" aria-live="polite">
      <AlertDescription className="flex flex-col gap-2">
        {title && <span className="font-medium">{title}</span>}
        <span>{message}</span>
        {onRetry && (
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={onRetry}>
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

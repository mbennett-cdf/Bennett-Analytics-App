export function formatErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message.length > 0) return error.message;
  return 'Something went wrong';
}

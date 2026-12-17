/** Node errors carry the actionable detail in non-standard fields. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const details = error as Error & {
    code?: string;
    syscall?: string;
    path?: string;
  };
  const parts = [details.code, details.syscall].filter(
    (part): part is string => typeof part === 'string' && part.length > 0,
  );
  const prefix = parts.length > 0 ? `${parts.join(' ')}: ` : '';
  return `${prefix}${details.message}${details.path ? ` (path: ${details.path})` : ''}`;
}

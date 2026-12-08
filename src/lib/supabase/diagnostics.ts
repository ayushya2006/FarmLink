type ErrorCause = { code?: unknown; errno?: unknown; syscall?: unknown; hostname?: unknown };

export function summarizeSupabaseError(error: unknown) {
  const value = error instanceof Error ? error : new Error(String(error));
  const cause = value.cause as ErrorCause | undefined;
  return {
    name: value.name,
    message: value.message.replace(/https?:\/\/[^\s]+/g, "[redacted-url]"),
    cause: cause ? {
      code: typeof cause.code === "string" ? cause.code : undefined,
      errno: typeof cause.errno === "string" || typeof cause.errno === "number" ? cause.errno : undefined,
      syscall: typeof cause.syscall === "string" ? cause.syscall : undefined,
      hostname: typeof cause.hostname === "string" ? cause.hostname : undefined,
    } : undefined,
  };
}

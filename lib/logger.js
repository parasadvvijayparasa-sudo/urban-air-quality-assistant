/**
 * Log a non-fatal warning with a consistent `[scope] message:` prefix.
 * Shared by API routes and client hooks so every warning looks the same.
 * @param {string} scope Where the warning came from, e.g. "POST /api/chat".
 * @param {string} message What went wrong, without a trailing colon.
 * @param {unknown} detail Error or extra context to print after the message.
 */
export function logWarn(scope, message, detail) {
  console.warn(`[${scope}] ${message}:`, detail);
}

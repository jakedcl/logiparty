import type { ErrorEvent } from "@sentry/nextjs";

/** Remove personal data and one-time links from any text sent to Sentry. */
export function scrubText(text: string): string {
  return (
    text
      // Drizzle appends the bound values (names, emails, hashes) to its message.
      .replace(/\nparams:[\s\S]*/, "\nparams: [removed]")
      // Postgres echoes the bad value back.
      .replace(/(invalid input (?:syntax|value) for [^:]+: )"[^"]*"/g, '$1"[removed]"')
      .replace(/[^\s"'<>()=:,/?&]+(?:@|%40)[^\s"'<>()=:,/?&]+\.[a-z]{2,}/gi, "[email]")
      // Invite and reset links carry a working token in the path.
      .replace(/\/(invite|reset-password)\/[^/?#\s"']+/g, "/$1/[token]")
      .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1")
      .replace(/^(\/[^\s?#]*)[?#]\S*$/, "$1")
  );
}

function scrubDeep<T>(value: T): T {
  if (typeof value === "string") return scrubText(value) as T;
  if (Array.isArray(value)) return value.map(scrubDeep) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, scrubDeep(inner)])
    ) as T;
  }
  return value;
}

/**
 * Last stop before an error leaves the app. Keeps the stack trace, route and
 * tags; drops the user, breadcrumbs (they repeat console output), extras,
 * headers, cookies and bodies whatever the SDK collected.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const { runtime, os, browser, nextjs, trace } = event.contexts ?? {};
  return {
    ...event,
    user: undefined,
    breadcrumbs: undefined,
    extra: undefined,
    server_name: undefined,
    message: scrubDeep(event.message),
    transaction: scrubDeep(event.transaction),
    exception: scrubDeep(event.exception),
    tags: scrubDeep(event.tags),
    contexts: scrubDeep({ runtime, os, browser, nextjs, trace }),
    request: event.request && {
      method: event.request.method,
      url: scrubDeep(event.request.url),
    },
  };
}

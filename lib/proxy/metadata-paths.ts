/**
 * Paths that must bypass auth / demo redirects in {@link proxy.ts}.
 * Kept in a small module so middleware behavior stays unit-testable.
 */
export function isStaticMetadataPath(pathname: string): boolean {
  if (
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/og.png" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/manifest.json" ||
    pathname === "/favicon.ico" ||
    pathname === "/favicon.svg"
  ) {
    return true;
  }
  if (pathname.startsWith("/brand/")) {
    return true;
  }
  return false;
}
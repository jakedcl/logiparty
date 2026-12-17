/** True when any `<a>` element contains another `<a>` (invalid HTML; breaks hydration). */
export function markupHasNestedAnchors(html: string): boolean {
  const anchorRe = /<a\b[^>]*>[\s\S]*?<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRe.exec(html)) !== null) {
    const inner = match[0].slice(match[0].indexOf(">") + 1, match[0].lastIndexOf("</a>"));
    if (/<a\b/i.test(inner)) return true;
  }
  return false;
}
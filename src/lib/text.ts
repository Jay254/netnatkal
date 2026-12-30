/** Names are typed in mixed styles ("STEPHEN CCHCHA", "david muturi"); show ALL-CAPS / all-lower names in Title Case. */
export function displayName(name?: string | null): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "";
  if (trimmed !== trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase()) return trimmed;
  return trimmed.toLowerCase().replace(/(^|[\s/(-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function initials(name?: string | null): string {
  // Skip "words" like "&" or "-" so "H & A Wholesalers" gives "HA", not "H&".
  const words = (name || "").trim().split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? "?").slice(0, 2).toUpperCase();
}

export const kes = (n: number) => `KES ${Math.round(Number(n || 0)).toLocaleString()}`;

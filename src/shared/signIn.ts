/* One sign-in page for everybody (/login). Customers and staff stay separate accounts on the server; this decides which one is meant. */
export type Side = "customer" | "staff";

/** A customer's PIN is always 6 numbers and a staff password is never under 8 characters (schemas.ts), so what was typed tells them apart.
    Null: numbers only, but too few or too many for a PIN and too few for a password. */
export function sideOf(identifier: string, secret: string): Side | null {
  if (identifier.includes("@")) return "staff";
  if (/^\d{6}$/.test(secret)) return "customer";
  return /^\d{1,7}$/.test(secret) ? null : "staff";
}

const isFarm = (path: string) => /^\/farm([/?#]|$)/.test(path);
/** The page they were on their way to, when it is on this site, on their own side and not itself a sign-in page. */
const isOpenTo = (side: Side, next: string) =>
  /^\/(?!\/)[^\s\\]*$/.test(next) && isFarm(next) === (side === "staff") && !/^\/(login|signin|signup|farm\/login|farm\/forgot-password)([/?#]|$)/.test(next);

/** Where somebody goes after signing in: the page they wanted, or their own first page. /farm shows each role its own dashboard. */
export const pageAfterSignIn = (side: Side, next: string | null) => (next && isOpenTo(side, next) ? next : side === "staff" ? "/farm" : "/orders");
export const signInPage = (next: string) => `/login?next=${encodeURIComponent(next)}`;
/** Whether somebody already signed in on this side can skip the page. A customer on the way to the farm still has to sign in as staff. */
export const canSkip = (side: Side, next: string | null) => !next || isFarm(next) === (side === "staff");

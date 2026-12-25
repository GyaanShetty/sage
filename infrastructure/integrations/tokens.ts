import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";

/**
 * When a sign-in has died, say so.
 *
 * A refresh that fails used to hand back the old access token and carry on.
 * Every call made with it came back 401, every caller treats that as "nothing
 * to show", and the row still said "active" — so Settings showed a green
 * Connected badge over a calendar that had been empty for seven weeks.
 *
 * The distinction that matters is between a provider having a bad minute and a
 * provider saying this grant no longer exists. Only the second is permanent,
 * and marking a connection dead over a timeout would be a worse bug than the
 * one this fixes.
 */
export function grantIsDead(status: number, body: string): boolean {
  return (status === 400 || status === 401) && /invalid_grant/i.test(body);
}

/**
 * Stop calling it connected.
 *
 * Matched on the token that failed, so a reconnect that lands while an old
 * request is still coming back cannot be undone by it.
 */
export async function markExpired(
  provider: string,
  token: { column: "refreshToken" | "accessToken"; value: string },
): Promise<void> {
  const { error } = await db.from("Integration")
    .update({ status: "expired" })
    .eq("userId", DEFAULT_USER_ID).eq("provider", provider).eq("status", "active")
    .eq(token.column, token.value);
  if (error) console.error(`[${provider}] could not be marked expired:`, error.message);
  else console.warn(`[${provider}] sign-in has expired — reconnect it in Settings`);
}

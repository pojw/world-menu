import { createClient } from "@supabase/supabase-js";
import { RequestError, api, type Item, type Profile } from "./api";
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;
export const supabase = url && key ? createClient(url, key) : null;
export const devMode = !supabase && import.meta.env.DEV;
export const localSession = "wm:dev";
export type Session = { token: string; userId: string };
export const guestKey = "wm:cart";
export function readLocalSession(): Session | null {
  try {
    const stored = JSON.parse(localStorage.getItem(localSession) || "null");
    return typeof stored?.token === "string" &&
      typeof stored?.userId === "string"
      ? stored
      : null;
  } catch {
    return null;
  }
}
export function readGuest(): Item[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(guestKey) || "[]");
    if (!Array.isArray(data)) return [];
    return data.filter(
      (item) =>
        typeof item?.dish_id === "string" &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0 &&
        item.quantity <= 99,
    );
  } catch {
    return [];
  }
}
const mergingOwner = "wm:merging-owner";

export function detachPendingGuest(userId: string) {
  // The original payload is durable in the account's pending receipt.
  if (localStorage.getItem(mergingOwner) === userId) {
    localStorage.removeItem(guestKey);
    localStorage.removeItem(mergingOwner);
  }
}

export async function loadProfile({ userId, token }: Session) {
  const pendingKey = "wm:pending:" + userId;
  const previous = localStorage.getItem(mergingOwner);
  if (previous && previous !== userId) detachPendingGuest(previous);

  // A replay after logout can be followed by a genuinely new guest cart.
  const stored = localStorage.getItem(pendingKey);
  const attached = previous === userId;
  const requests = [];
  if (stored) requests.push({ payload: JSON.parse(stored), attached });
  const guest = readGuest();
  if (guest.length && !attached) {
    requests.push({
      payload: { merge_id: crypto.randomUUID(), items: guest },
      attached: true,
    });
  }
  for (const request of requests) {
    const { payload, attached } = request;
    localStorage.setItem(pendingKey, JSON.stringify(payload));
    if (attached) localStorage.setItem(mergingOwner, userId);
    try {
      await api("/cart/merge", "POST", payload, token);
    } catch (err) {
      if (err instanceof RequestError && [409, 422].includes(err.status)) {
        // Detached data is private to the original account. Keep it available
        // for a later retry without overwriting a new browser cart.
        if (!attached) {
          const current = await api<Profile>("/me", "GET", undefined, token);
          return {
            ...current,
            mergeWarning:
              err.message +
              ". Earlier items are still pending. Adjust the account cart and reload to retry.",
          };
        }
        localStorage.removeItem(pendingKey);
        if (attached) localStorage.removeItem(mergingOwner);
        throw new RequestError(
          err.status,
          err.message + ". Sign out to adjust your guest cart, then try again.",
        );
      }
      throw err;
    }
    if (attached) detachPendingGuest(userId);
    localStorage.removeItem(pendingKey);
  }
  return api<Profile>("/me", "GET", undefined, token);
}

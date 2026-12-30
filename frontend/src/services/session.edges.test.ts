import { afterEach, expect, it, vi } from "vitest";
import {
  detachPendingGuest,
  guestKey,
  loadProfile,
  readGuest,
} from "./session";

afterEach(() => vi.unstubAllGlobals());

it.each([false, true])(
  "isolates uncertain merges across accounts, with an identical new guest cart: %s",
  async (newCart) => {
    const owner = { token: "first", userId: "a" };
    const other = { token: "second", userId: "b" };
    const items = [{ dish_id: "soba", quantity: 2 }];
    const store = new Map([[guestKey, JSON.stringify(items)]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    const merges: { account: string; body: string }[] = [];
    vi.stubGlobal("fetch", async (path: string, req: RequestInit) => {
      const account = new Headers(req.headers).get("Authorization")!;
      if (path === "/api/cart/merge") {
        merges.push({ account, body: String(req.body) });
        if (merges.length === 1) throw new Error("Lost response");
        return Response.json({ items });
      }
      return Response.json({
        username: account,
        items: [],
        preferred_currency: "USD",
      });
    });

    await expect(loadProfile(owner)).rejects.toThrow("Lost response");
    detachPendingGuest(owner.userId);
    expect(readGuest()).toEqual([]);
    await loadProfile(other);
    expect(merges).toHaveLength(1);
    if (newCart) localStorage.setItem(guestKey, JSON.stringify(items));
    await loadProfile(owner);
    expect(merges).toHaveLength(newCart ? 3 : 2);
    expect(merges[1]).toEqual(merges[0]);
    if (newCart) {
      const fresh = JSON.parse(merges[2].body);
      expect(merges[2].account).toBe(merges[0].account);
      expect(fresh.items).toEqual(items);
      expect(fresh.merge_id).not.toEqual(JSON.parse(merges[0].body).merge_id);
      expect(readGuest()).toEqual([]);
    }
  },
);

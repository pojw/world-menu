import { expect, it, vi, beforeEach, afterEach } from "vitest";
import { guestKey, loadProfile, readGuest } from "./session";
const session = { token: "example", userId: "user-a" };
const items = [{ dish_id: "soba", quantity: 2 }];
const profile = { username: "example", items, preferred_currency: "EUR" };
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k),
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  localStorage.setItem(guestKey, JSON.stringify(items));
});
afterEach(() => vi.unstubAllGlobals());

it("loads the saved account without submitting new guest items", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(profile));
  vi.stubGlobal("fetch", fetch);
  await expect(loadProfile(session)).resolves.toEqual(profile);
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(["/api/me"]);
  expect(readGuest()).toEqual(items);
});

function seedLegacyMerge() {
  localStorage.setItem(
    "wm:pending:user-a",
    JSON.stringify({ merge_id: "original", items }),
  );
  localStorage.setItem("wm:merging-owner", session.userId);
}

it("retains the same merge key after a lost response and clears pending data only on success", async () => {
  seedLegacyMerge();
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error("failed network"))
    .mockResolvedValueOnce(Response.json({ items }))
    .mockResolvedValueOnce(Response.json(profile));
  vi.stubGlobal("fetch", fetch);
  await expect(loadProfile(session)).rejects.toThrow("failed network");
  expect(readGuest()).toEqual(items);
  const request = JSON.parse(fetch.mock.calls[0][1].body);
  expect(request.merge_id).toBeTruthy();
  expect(JSON.parse(localStorage.getItem("wm:pending:user-a")!)).toEqual(
    request,
  );
  await expect(loadProfile(session)).resolves.toEqual(profile);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(request);
  expect(readGuest()).toEqual([]);
  expect(store.has("wm:pending:user-a")).toBe(false);
});
it("lets a guest edit an invalid cart after an explicit rejection", async () => {
  seedLegacyMerge();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(
        { detail: "Combined quantity exceeds 99" },
        { status: 409 },
      ),
    );
  vi.stubGlobal("fetch", fetch);
  await expect(loadProfile(session)).rejects.toThrow("adjust your guest cart");
  expect(readGuest()).toEqual(items);
  expect(store.has("wm:pending:user-a")).toBe(false);
});
it("retains a rejected detached cart without overwriting new guest items", async () => {
  const old = JSON.stringify({
    merge_id: "original",
    items: [{ dish_id: "gyoza", quantity: 2 }],
  });
  localStorage.setItem("wm:pending:user-a", old);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ detail: "Over limit" }, { status: 409 }),
    )
    .mockResolvedValueOnce(Response.json(profile));
  vi.stubGlobal("fetch", fetch);
  expect((await loadProfile(session)).mergeWarning).toContain("pending");
  expect(localStorage.getItem("wm:pending:user-a")).toBe(old);
  expect(readGuest()).toEqual(items);
});

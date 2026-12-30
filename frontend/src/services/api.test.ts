import { describe, it, expect } from "vitest";
import { addItems, change } from "./api";
describe("cart updates", () => {
  const cart = [
    { dish_id: "a", quantity: 1 },
    { dish_id: "b", quantity: 3 },
  ];
  it("combines overlaps while preserving the original", () => {
    const next = addItems(cart, [
      { dish_id: "b", quantity: 4 },
      { dish_id: "c", quantity: 2 },
    ]);
    expect(next.map((i) => i.quantity)).toEqual([1, 7, 2]);
    expect(cart.map((i) => i.quantity)).toEqual([1, 3]);
  });
  it("removes only the final serving", () =>
    expect(change(cart, "a", -1)).toEqual([cart[1]]));
  it("caps repeated servings at 99", () =>
    expect(addItems(cart, [{ dish_id: "a", quantity: 99 }])[0].quantity).toBe(
      99,
    ));
});

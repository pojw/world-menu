export type Item = { dish_id: string; quantity: number };
export type Dish = {
  id: string;
  name: string;
  native_name: string;
  description: string;
  cultural_significance: string;
  estimated_price: number | string;
  restaurants: { name: string; city: string; url: string }[];
};
export type Country = {
  code: string;
  name: string;
  currency: string;
  dishes: Dish[];
};
export type Menu = {
  id: string;
  name: string;
  description: string;
  visibility: "private" | "public" | "unlisted";
  is_anonymous: boolean;
  creator: string | null;
  items: Item[];
  share_token: string | null;
  hidden: boolean;
};
export type MenuPage = { menus: Menu[]; next_cursor: string | null };
export type Profile = {
  mergeWarning?: string;
  username: string;
  preferred_currency: string;
  items: Item[];
};
export type Quote = {
  currency: string;
  total: string;
  rate_date: string;
  stale: boolean;
  groups: {
    code: string;
    currency: string;
    rate: string;
    subtotal: string;
    converted: string;
    lines: (Item & { subtotal: string; converted: string })[];
  }[];
};
export const currencies = [
  "USD",
  "GBP",
  "EUR",
  "MXN",
  "RUB",
  "CNY",
  "JPY",
  "KRW",
  "BRL",
];
export const money = (amount: number | string, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  }).format(Number(amount));
/** Stands alone without a currency code, so pesos never read as US dollars. */
export const localPrice = (amount: number | string, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(Number(amount)) ? 0 : undefined,
  }).format(Number(amount));
export class RequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  token?: string,
): Promise<T> {
  const res = await fetch("/api" + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new RequestError(
      res.status,
      typeof data?.detail === "string"
        ? data.detail
        : data?.detail?.[0]?.msg ||
            "Request failed (" +
              res.status +
              "). Check your connection and retry.",
    );
  return data as T;
}
export function addItems(items: Item[], additions: Item[]) {
  const result = new Map(items.map((i) => [i.dish_id, i.quantity]));
  additions.forEach((i) =>
    result.set(
      i.dish_id,
      Math.min((result.get(i.dish_id) ?? 0) + i.quantity, 99),
    ),
  );
  return [...result].map(([dish_id, quantity]) => ({ dish_id, quantity }));
}
export function change(items: Item[], id: string, delta: number) {
  return items
    .map((i) =>
      i.dish_id === id
        ? { ...i, quantity: Math.min(i.quantity + delta, 99) }
        : i,
    )
    .filter((i) => i.quantity > 0);
}

import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Servings } from "../../components/Servings";
import {
  money,
  api,
  currencies,
  change,
  type Item,
  type Quote,
} from "../../services/api";
import { useStore } from "../../services/store";
import { Editor } from "../menus/Editor";
import { Failure } from "../../components/Failure";
import "../records.css";

export function Currency() {
  const { currency, choose, busy } = useStore();
  return (
    <label className="currency">
      Home currency
      <select
        value={currency}
        disabled={busy}
        onChange={(e) => choose(e.target.value)}
      >
        {currencies.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  );
}
export function Bill({
  items,
  edit,
}: {
  items: Item[];
  edit?: (items: Item[]) => void;
}) {
  const { countries, currency, busy } = useStore();
  const quantities = new Map(
    items.map((item) => [item.dish_id, item.quantity]),
  );
  const quote = useQuery({
    queryKey: ["quote", items, currency],
    queryFn: () => api<Quote>("/quote", "POST", { items, currency }),
    staleTime: 60_000,
    // Keep the focused stepper mounted during repricing. Only reuse the row
    // structure for the same dishes, never the previous amounts.
    placeholderData: (previous) => {
      const lines = previous?.groups.flatMap((group) => group.lines);
      if (
        lines?.length === items.length &&
        lines.every((line) => quantities.has(line.dish_id))
      )
        return previous;
    },
  });
  if (quote.error) {
    // An unavailable conversion provider must not lock people out of their cart.
    const dishes = countries.flatMap((country) => country.dishes);
    return (
      <>
        <Failure retry={quote.refetch} error={quote.error} />
        {items.map((item) => (
          <div className="edit-row" key={item.dish_id}>
            <span>
              {dishes.find((d) => d.id === item.dish_id)?.name || item.dish_id}{" "}
              × {item.quantity}
            </span>
            {edit && (
              <button
                className="textlink"
                disabled={busy}
                onClick={() =>
                  edit(items.filter((i) => i.dish_id !== item.dish_id))
                }
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </>
    );
  }
  if (!quote.data)
    return (
      <p className="estimate-status" role="status">
        Calculating estimates…
      </p>
    );
  const q = quote.data;
  const updating = quote.isPlaceholderData;
  return (
    <div className="bill">
      {q.groups.map((g) => {
        const country = countries.find((c) => c.code === g.code)!;
        const Heading = edit ? "h2" : "h3";
        return (
          <section className="bill-country" key={g.code}>
            <Heading className="country-heading">
              <span
                aria-hidden="true"
                className="stamp"
                data-country={country.code}
              />
              {country.name}
            </Heading>
            {g.lines.map((line) => {
              const d = country.dishes.find((d) => d.id === line.dish_id)!;
              const quantity = quantities.get(d.id)!;
              return (
                <div className="line" key={d.id}>
                  <img src={"/images/" + d.id + ".webp"} alt="" />
                  <strong>
                    {d.name}
                    {!edit && <span> × {quantity}</span>}
                  </strong>
                  {edit && (
                    <Servings
                      name={d.name}
                      quantity={quantity}
                      busy={busy}
                      onChange={(delta) => edit(change(items, d.id, delta))}
                    />
                  )}
                  <div className="cost" aria-busy={updating}>
                    {!updating && (
                      <>
                        <b>
                          {money(line.converted, q.currency)} {q.currency}
                        </b>
                        {g.currency !== q.currency && (
                          <small>
                            {money(line.subtotal, g.currency)} {g.currency}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <div className="subtotal">
              <span>Subtotal</span>
              {!updating && g.currency !== q.currency && (
                <span>
                  {money(g.subtotal, g.currency)} {g.currency}
                </span>
              )}
              {!updating && (
                <b>
                  {money(g.converted, q.currency)} {q.currency}
                </b>
              )}
            </div>
          </section>
        );
      })}
      <div
        className="total flex flex-wrap justify-between gap-x-4"
        aria-live="polite"
        aria-atomic="true"
      >
        <span>Estimated total</span>
        {updating ? (
          <span>Updating…</span>
        ) : (
          <b>
            {money(q.total, q.currency)} {q.currency}
          </b>
        )}
      </div>
      {!updating && (
        <p className="rates">
          {q.stale && <strong role="status">Using older rates. </strong>}
          Reference rates from <time dateTime={q.rate_date}>{q.rate_date}</time>
          . Restaurant prices may vary.
        </p>
      )}
    </div>
  );
}
export function Cart() {
  const { items, save, token, busy } = useStore();
  const [editing, set] = useState(false);
  return (
    <div className="sheet">
      <div className="record-title">
        <h1>Your cart</h1>
        <Currency />
      </div>
      {!items.length ? (
        <section className="empty-page">
          <img src="/images/gyoza.webp" alt="" />
          <h2>What would you like to try?</h2>
          <p>
            Add dishes from the journal to compare local prices and see the
            total in your home currency.
          </p>
          <Link to="/menu" className="action">
            Browse the menu
          </Link>
        </section>
      ) : (
        <>
          <Bill items={items} edit={save} />
          <div className="record-actions">
            {token ? (
              <button
                className="action"
                disabled={busy}
                onClick={() => set(true)}
              >
                Save as menu
              </button>
            ) : (
              <Link className="action" to="/login">
                Sign in to save a menu
              </Link>
            )}
            <Link to="/menu" className="textlink">
              Add more dishes
            </Link>
            <button
              className="textlink destructive"
              disabled={busy}
              onClick={() => confirm("Clear your cart?") && save([])}
            >
              Clear cart
            </button>
          </div>
          {editing && <Editor close={() => set(false)} />}
        </>
      )}
    </div>
  );
}

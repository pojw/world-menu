import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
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
export function Currency() {
  const { currency, choose, busy } = useStore();
  return (
    <label className="inline-flex items-center gap-3 whitespace-nowrap">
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
  const quote = useQuery({
    queryKey: ["quote", items, currency],
    queryFn: () => api<Quote>("/quote", "POST", { items, currency }),
    staleTime: 60_000,
  });
  if (quote.error) {
    // An unavailable conversion provider must not lock people out of their cart.
    const dishes = countries.flatMap((country) => country.dishes);
    return (
      <>
        <Failure retry={quote.refetch} error={quote.error} />
        {items.map((item) => (
          <div className="flex gap-4 my-3" key={item.dish_id}>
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
  if (!quote.data) return <p aria-busy="true">Calculating estimates…</p>;
  const q = quote.data;
  return (
    <div className="bill">
      {q.groups.map((g) => {
        const country = countries.find((c) => c.code === g.code)!;
        return (
          <div className="mb-6" key={g.code}>
            <h2>{country.name}</h2>
            {g.lines.map((line) => {
              const d = country.dishes.find((d) => d.id === line.dish_id)!;
              return (
                <div className="line" key={d.id}>
                  <img src={"/images/" + d.id + ".webp"} alt="" />
                  <strong>{d.name}</strong>
                  <div className="flex items-center gap-2 justify-end">
                    {edit && (
                      <button
                        className="round"
                        aria-label={"Decrease " + d.name}
                        disabled={busy}
                        onClick={() => edit(change(items, d.id, -1))}
                      >
                        {line.quantity === 1 ? (
                          <Trash2 size={14} />
                        ) : (
                          <Minus size={14} />
                        )}
                      </button>
                    )}
                    {line.quantity}
                    {edit && (
                      <button
                        className="round"
                        aria-label={"Increase " + d.name}
                        disabled={line.quantity >= 99 || busy}
                        onClick={() => edit(change(items, d.id, 1))}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </div>
                  <div className="text-right">
                    {money(line.converted, q.currency)}
                    <small className="block opacity-70">
                      {money(line.subtotal, g.currency)} {g.currency}
                    </small>
                  </div>
                </div>
              );
            })}
            <div className="flex justify-between text-sm mt-3">
              <span>
                {money(g.subtotal, g.currency)} {g.currency}
              </span>
              <b>
                {money(g.converted, q.currency)} {q.currency}
              </b>
            </div>
          </div>
        );
      })}
      <div className="total flex flex-wrap justify-between">
        <span>Estimated total</span>
        <b>
          {money(q.total, q.currency)} {q.currency}
        </b>
      </div>
      <small>
        {q.stale ? "Using older rates · " : ""}Reference rates as of{" "}
        {q.rate_date}. Restaurant prices may vary.
      </small>
    </div>
  );
}
export function Cart() {
  const { items, save, token, busy } = useStore();
  const [editing, set] = useState(false);
  return (
    <div className="sheet">
      <div className="flex flex-wrap items-center justify-between">
        <h1>Your cart</h1>
        <Currency />
      </div>
      {!items.length ? (
        <>
          <p>Your journey starts with a dish.</p>
          <Link to="/menu" className="action">
            Browse the menu
          </Link>
        </>
      ) : (
        <>
          <Bill items={items} edit={save} />
          <div className="flex flex-wrap gap-5 items-center mt-6">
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
            <button
              className="textlink"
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

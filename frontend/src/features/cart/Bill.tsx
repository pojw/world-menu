import { useQuery } from "@tanstack/react-query";
import { Servings } from "../../components/Servings";
import { money, api, change, type Item, type Quote } from "../../services/api";
import { useStore } from "../../services/store";
import { Failure } from "../../components/Failure";

const formatRate = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 5,
});

export function Bill({
  items,
  edit,
  draft = false,
}: {
  items: Item[];
  draft?: boolean;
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
      <p className="rates">
        {updating ? (
          "Updating estimates…"
        ) : (
          <>
            {q.stale && <strong role="status">Using older rates. </strong>}
            Rates as of{" "}
            <time dateTime={q.rate_date}>
              {new Date(q.rate_date).toLocaleDateString("en-US", {
                dateStyle: "medium",
                timeZone: "UTC",
              })}
            </time>
          </>
        )}
      </p>
      {q.groups.map((g) => {
        const country = countries.find((c) => c.code === g.code)!;
        const Heading = edit && !draft ? "h2" : "h3";
        return (
          <section className="bill-country" key={g.code}>
            <div className="country-line">
              <Heading className="country-heading">
                <span
                  aria-hidden="true"
                  className="stamp"
                  data-country={country.code}
                />
                {country.name}
              </Heading>
              {!updating && g.currency !== q.currency && g.rate && (
                <span className="country-rate">
                  1 {q.currency} ≈{" "}
                  <span>
                    {formatRate.format(Number(g.rate))} {g.currency}
                  </span>
                </span>
              )}
            </div>
            {g.lines.map((line) => {
              const d = country.dishes.find((d) => d.id === line.dish_id)!;
              const quantity = quantities.get(d.id)!;
              return (
                <div className={edit ? "line" : "line read-only"} key={d.id}>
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
    </div>
  );
}

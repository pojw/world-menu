import { useState, useRef, useEffect, type CSSProperties } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  ChevronsLeft,
  ChevronsRight,
  MapPin,
  X,
} from "lucide-react";
import { addItems, money, type Country, type Dish } from "../../services/api";
import { useStore } from "../../services/store";
const inks: Record<string, string> = {
  JP: "#ad3725",
  US: "#324f71",
  CN: "#952219",
  KR: "#385782",
  MX: "#13755c",
  RU: "#6d3553",
  BR: "#296738",
};
function Leaf({
  country,
  dishes,
  num,
}: {
  country: Country;
  dishes: Dish[];
  num: number;
}) {
  const [expanded, set] = useState(dishes[0]);
  const { items, save, busy, notify } = useStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const add = async (d: Dish) => {
    if (items.some((i) => i.dish_id === d.id && i.quantity === 99))
      return notify("Maximum of 99 per dish.");
    if (await save(addItems(items, [{ dish_id: d.id, quantity: 1 }])))
      notify(d.name + " added to cart");
  };
  return (
    <section
      className="leaf"
      style={{ "--ink": inks[country.code] } as CSSProperties}
    >
      <div className="flex justify-between items-center mb-3">
        <h2>{country.name}</h2>
        <span className="stamp">{country.code}</span>
      </div>
      {dishes.map((d) => (
        <div className={expanded === d ? "entry open" : "entry"} key={d.id}>
          <button aria-expanded={expanded === d} onClick={() => set(d)}>
            <img src={"/images/" + d.id + ".webp"} alt="" />
            <strong>{d.name}</strong>
            <span className="price">
              {money(d.estimated_price, country.currency)}
            </span>
          </button>
          <button
            disabled={busy}
            className="round"
            aria-label={"Add " + d.name + " to cart"}
            onClick={() => add(d)}
          >
            <Plus size={17} />
          </button>
          {expanded === d && (
            <div className="story">
              {d.native_name !== d.name && (
                <p className="font-semibold">{d.native_name}</p>
              )}
              <p>
                {d.description} {d.cultural_significance}
              </p>
              <button
                className="textlink"
                onClick={() => dialog.current?.showModal()}
              >
                <MapPin size={15} /> Where to try it
              </button>
            </div>
          )}
        </div>
      ))}
      <div className="label flex justify-between mt-3">
        <span>Estimates in {country.currency}</span>
        <span>— {num} —</span>
      </div>
      <dialog ref={dialog} aria-label="Where to try it">
        <button
          aria-label="Close"
          className="float-right round"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <p className="label">Where to try</p>
        <h2>{expanded.name}</h2>
        {expanded.restaurants.map((r) => (
          <p key={r.name} className="my-4">
            <a
              className="textlink"
              href={r.url}
              target="_blank"
              rel="noreferrer"
            >
              {r.name} ↗
            </a>{" "}
            · {r.city}
          </p>
        ))}
        <small>
          Prices are estimates. Check availability and prices directly with each
          restaurant.
        </small>
      </dialog>
    </section>
  );
}
export function Book() {
  const { countries } = useStore();
  const { country } = useParams();
  const [q] = useSearchParams();
  const nav = useNavigate();
  const media = "(min-width: 850px)";
  const [wide, setWide] = useState(matchMedia(media).matches);
  const [dir, direction] = useState(0);
  const touch = useRef({ x: 0, y: 0 });
  const pages = countries.flatMap((c) =>
    Array.from({ length: Math.ceil(c.dishes.length / 4) }, (_, i) => ({
      country: c,
      n: i + 1,
      dishes: c.dishes.slice(i * 4, i * 4 + 4),
    })),
  );
  const ci = Math.max(
    0,
    countries.findIndex((c) =>
      [c.code, c.name.replaceAll(" ", "-")].some(
        (x) => x.toLowerCase() === country?.toLowerCase(),
      ),
    ),
  );
  const requested = pages.findIndex(
    (p) => p.country === countries[ci] && p.n === Number(q.get("page")),
  );
  const actual =
    requested < 0
      ? pages.findIndex((p) => p.country === countries[ci])
      : requested;
  const step = wide ? 2 : 1;
  const start = Math.floor(actual / step) * step;
  function go(idx: number) {
    const p = pages[idx];
    if (!p) return;
    direction(idx < start ? -1 : 1);
    nav("/menu/" + p.country.code.toLowerCase() + "?page=" + p.n);
  }
  const jump = (n: number) =>
    go(pages.findIndex((p) => p.country === countries[n]));
  useEffect(() => {
    const m = matchMedia(media);
    const resize = () => setWide(m.matches);
    const keyboard = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight") go(start + step);
      if (e.key === "ArrowLeft") go(start - step);
    };
    m.addEventListener("change", resize);
    window.addEventListener("keydown", keyboard);
    return () => {
      m.removeEventListener("change", resize);
      window.removeEventListener("keydown", keyboard);
    };
  });
  return (
    <div className="bookcase">
      <div className="tabs">
        {countries.map((c, i) => (
          <button key={c.code} aria-pressed={ci === i} onClick={() => jump(i)}>
            {c.name}
          </button>
        ))}
      </div>
      <div
        className={
          "book " + (dir === 1 ? "forward" : dir === -1 ? "backward" : "")
        }
        key={start}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (document.querySelector("dialog[open]")) return;
          const t = e.changedTouches[0],
            dx = t.clientX - touch.current.x;
          if (
            Math.abs(dx) >
            Math.max(60, Math.abs(t.clientY - touch.current.y) * 1.6)
          )
            go(start + (dx < 0 ? step : -step));
        }}
      >
        {pages.slice(start, start + step).map((p, i) => (
          <Leaf key={start + i} {...p} num={start + i + 1} />
        ))}
      </div>
      <div className="flips flex items-center justify-between gap-2">
        <button
          aria-label="Previous country"
          disabled={!ci}
          onClick={() => jump(ci - 1)}
        >
          <ChevronsLeft /> <span>{countries[ci - 1]?.name || "Previous"}</span>
        </button>
        <button
          aria-label="Previous page"
          disabled={!start}
          onClick={() => go(start - step)}
          className="round"
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite" className="label">
          {start + 1}
          {wide && pages[start + 1] ? "–" + (start + 2) : ""} / {pages.length}
        </span>
        <button
          aria-label="Next page"
          disabled={start + step >= pages.length}
          onClick={() => go(start + step)}
          className="round"
        >
          <ChevronRight />
        </button>
        <button
          aria-label="Next country"
          disabled={ci + 1 >= countries.length}
          onClick={() => jump(ci + 1)}
        >
          <span>{countries[ci + 1]?.name || "Next"}</span>
          <ChevronsRight />
        </button>
      </div>
    </div>
  );
}

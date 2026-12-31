import "./book.css";
import {
  useState,
  useRef,
  ViewTransition,
  startTransition,
  addTransitionType,
  useLayoutEffect,
} from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowLeft,
  ArrowRight,
  MapPin,
  X,
} from "lucide-react";
import {
  addItems,
  localPrice,
  type Country,
  type Dish,
} from "../../services/api";
import { useStore } from "../../services/store";
function Leaf({
  country,
  dishes,
  num,
  selection,
  onSelect,
}: {
  country: Country;
  dishes: Dish[];
  num: number;
  selection?: string;
  onSelect: (id: string) => void;
}) {
  const expanded = dishes.find((d) => d.id === selection) ?? dishes[0];
  const { items, editCart, busy, notify } = useStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const add = (d: Dish) => {
    if (items.some((i) => i.dish_id === d.id && i.quantity === 99))
      return notify("Maximum of 99 per dish.");
    editCart(addItems(items, [{ dish_id: d.id, quantity: 1 }]));
    notify(d.name + " added to cart");
  };
  return (
    <section
      className="leaf"
      data-country={country.code}
      aria-label={country.name + ", page " + num}
    >
      <div className="chapter">
        <h2>{country.name}</h2>
        <span className="stamp" aria-hidden="true" />
      </div>
      {dishes.map((d) => (
        <div className={expanded === d ? "entry open" : "entry"} key={d.id}>
          <button
            aria-expanded={expanded === d}
            onClick={(event) => {
              const target = event.currentTarget;
              onSelect(d.id);
              requestAnimationFrame(() => {
                if (target.getBoundingClientRect().top < 0)
                  target.scrollIntoView({ block: "start" });
              });
            }}
          >
            <img className="thumb" src={"/images/" + d.id + ".webp"} alt="" />
            <img className="plate" src={"/images/" + d.id + ".webp"} alt="" />
            <strong>{d.name}</strong>
            <span className="price">
              {localPrice(d.estimated_price, country.currency)}
            </span>
          </button>
          <button
            disabled={busy}
            className="round"
            aria-label={"Add " + d.name + " to cart"}
            onClick={() => add(d)}
          >
            <Plus size={21} />
          </button>
          <div
            className="details"
            aria-hidden={expanded !== d}
            inert={expanded !== d}
          >
            <div className="story">
              {d.native_name !== d.name && (
                <p className="font-semibold">{d.native_name}</p>
              )}
              <p>
                <b>Description:</b> {d.description}
              </p>
              <p className="fieldnote">
                <b>Fun fact:</b> {d.cultural_significance}
              </p>
              <button
                className="venues"
                onClick={() => dialog.current?.showModal()}
              >
                <MapPin size={18} /> Find restaurants
              </button>
            </div>
          </div>
        </div>
      ))}
      <div className="folio">
        <span>— {num} —</span>
      </div>
      <dialog key={num} ref={dialog} aria-label="Find restaurants">
        <button
          aria-label="Close"
          className="float-right round"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <p className="label">Restaurants serving</p>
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
  const media = "(min-width: 960px)";
  const [selections, select] = useState<Record<number, string>>({});
  const tabs = useRef<HTMLDivElement>(null);
  const book = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(matchMedia(media).matches);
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
  useLayoutEffect(() => {
    const rail = tabs.current;
    const active = rail?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!rail || !active) return;
    const center = () => {
      rail.scrollTop =
        active.offsetTop - (rail.clientHeight - active.clientHeight) / 2;
      rail.scrollLeft =
        active.offsetLeft - (rail.clientWidth - active.clientWidth) / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [ci, wide]);
  function go(idx: number) {
    const p = pages[idx];
    // Turning to the open page would only replay the animation.
    if (!p || Math.floor(idx / step) * step === start) return;
    if (book.current && book.current.getBoundingClientRect().top < -60) {
      book.current.scrollIntoView({ block: "start" });
    }
    const path = "/menu/" + p.country.code.toLowerCase() + "?page=" + p.n;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      nav(path);
      return;
    }
    startTransition(() => {
      addTransitionType(idx < start ? "backward" : "forward");
      nav(path);
    });
  }
  const jump = (n: number) =>
    go(pages.findIndex((p) => p.country === countries[n]));
  // A second key can arrive before the previous page animation finishes.
  useLayoutEffect(() => {
    const m = matchMedia(media);
    const resize = () => setWide(m.matches);
    const keyboard = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        go(start + (e.key === "ArrowRight" ? step : -step));
      }
    };
    m.addEventListener("change", resize);
    window.addEventListener("keydown", keyboard);
    return () => {
      m.removeEventListener("change", resize);
      window.removeEventListener("keydown", keyboard);
    };
  });
  return (
    <div className="bookcase" ref={book}>
      <h1 className="sr-only">World Menu</h1>
      <div className="chapter-controls">
        <button
          aria-label="Previous country"
          title={countries[ci - 1]?.name}
          disabled={!ci}
          onClick={() => jump(ci - 1)}
        >
          <ArrowLeft />
        </button>
        <div className="tabs" role="group" aria-label="Countries" ref={tabs}>
          {countries.map((c, i) => (
            <button
              key={c.code}
              data-country={c.code}
              aria-pressed={ci === i}
              aria-disabled={ci === i}
              onClick={() => ci !== i && jump(i)}
            >
              {c.name}
            </button>
          ))}
        </div>
        <button
          aria-label="Next country"
          title={countries[ci + 1]?.name}
          disabled={ci + 1 >= countries.length}
          onClick={() => jump(ci + 1)}
        >
          <ArrowRight />
        </button>
      </div>
      <div
        className="book"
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
          <ViewTransition
            key={i}
            name={i === 0 ? "verso" : "recto"}
            default="none"
            update={{
              default: "none",
              forward: "forward",
              backward: "backward",
            }}
          >
            <Leaf
              {...p}
              num={start + i + 1}
              selection={selections[start + i]}
              onSelect={(id) =>
                select((prev) => ({ ...prev, [start + i]: id }))
              }
            />
          </ViewTransition>
        ))}
      </div>
      <div className="flips">
        <button
          aria-label="Previous page"
          disabled={!start}
          onClick={() => go(start - step)}
          className="round"
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite" className="sr-only">
          {wide ? "Pages " : "Page "}
          {start + 1}
          {wide && pages[start + 1] ? "–" + (start + 2) : ""} of {pages.length}
        </span>
        <button
          aria-label="Next page"
          disabled={start + step >= pages.length}
          onClick={() => go(start + step)}
          className="round"
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

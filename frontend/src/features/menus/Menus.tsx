import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  ChevronDown,
  Copy,
  Globe2,
  Link2,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
} from "lucide-react";
import { api, addItems, type Menu } from "../../services/api";
import { useStore } from "../../services/store";
import { Bill } from "../cart/Bill";
import { Currency } from "../cart/Cart";
import { Editor } from "./Editor";
import { Failure } from "../../components/Failure";

const exploreFreshFor = 5 * 60 * 1000;

function Collection({
  menu,
  mine,
  shared,
}: {
  menu: Menu;
  mine: boolean;
  shared: boolean;
}) {
  const { token, editCart, items, busy, notify } = useStore();
  const queries = useQueryClient();
  const [editing, set] = useState(false);
  const [expanded, open] = useState(shared);
  const [deleting, setDeleting] = useState(false);
  const Visibility = { private: LockKeyhole, unlisted: Link2, public: Globe2 }[
    menu.visibility
  ];
  const link = location.origin + "/shared/" + menu.share_token;
  async function remove() {
    if (!confirm("Delete this menu and revoke its link?")) return;
    setDeleting(true);
    try {
      await api("/menus/" + menu.id, "DELETE", undefined, token);
      await queries.invalidateQueries({ queryKey: ["menus"] });
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }
  return (
    <article className="collection" aria-labelledby={"menu-" + menu.id}>
      <div className="menu-summary">
        <div>
          <p className="byline">
            {mine && <Visibility size={17} aria-hidden="true" />}
            {mine
              ? menu.visibility.charAt(0).toUpperCase() +
                menu.visibility.slice(1) +
                (menu.is_anonymous && menu.visibility !== "private"
                  ? " · Anonymous"
                  : "")
              : menu.creator
                ? "By " + menu.creator
                : "Anonymous"}
          </p>
          <h2 id={"menu-" + menu.id}>{menu.name}</h2>
          {menu.description && <p>{menu.description}</p>}
        </div>
        {!expanded && (
          <div className="plates">
            {menu.items.slice(0, 3).map((i) => (
              <img
                loading="lazy"
                key={i.dish_id}
                alt=""
                src={"/images/" + i.dish_id + ".webp"}
              />
            ))}
          </div>
        )}
      </div>
      <div className="record-actions">
        {!shared && (
          <button
            className="textlink"
            aria-expanded={expanded}
            aria-controls={"details-" + menu.id}
            onClick={() => open(!expanded)}
          >
            <ChevronDown size={18} aria-hidden="true" />
            {expanded ? "Close" : "View menu"}
          </button>
        )}
        <button
          disabled={busy}
          className={shared ? "action" : "textlink"}
          onClick={async () => {
            if (
              menu.items.some(
                (addition) =>
                  addition.quantity +
                    (items.find((i) => i.dish_id === addition.dish_id)
                      ?.quantity ?? 0) >
                  99,
              )
            ) {
              notify("Adding this menu would exceed 99 servings of one dish.");
              return;
            }
            editCart(addItems(items, menu.items));
            notify("Added to cart");
          }}
        >
          <Plus size={18} aria-hidden="true" /> Add to cart
        </button>
        {mine && (
          <>
            <button
              className="textlink"
              onClick={() => set(true)}
              disabled={deleting}
            >
              <Pencil size={17} aria-hidden="true" /> Edit
            </button>
            {menu.visibility !== "private" && menu.share_token && (
              <button
                className="textlink"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    notify("Link copied");
                  } catch {
                    prompt("Copy this link", link);
                  }
                }}
              >
                <Copy size={17} aria-hidden="true" /> Copy link
              </button>
            )}
            <button
              className="textlink destructive"
              onClick={remove}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </>
        )}
      </div>
      <div id={"details-" + menu.id} hidden={!expanded}>
        {expanded && <Bill items={menu.items} />}
      </div>
      {editing && <Editor menu={menu} close={() => set(false)} />}
    </article>
  );
}
export function Menus({ mode }: { mode: "mine" | "public" | "shared" }) {
  const { token, profile, items } = useStore();
  const share = useParams().token;
  const mine = mode === "mine",
    shared = mode === "shared";
  const explore = mode === "public";
  const menus = useQuery({
    queryKey: ["menus", mode, share, mine ? profile?.username : null],
    staleTime: explore ? exploreFreshFor : 0,
    gcTime: explore ? 3 * exploreFreshFor : 0,
    refetchOnWindowFocus: explore,
    enabled: !mine || !!token,
    queryFn: async () =>
      shared
        ? [await api<Menu>("/shared/" + share)]
        : api<Menu[]>(
            mine ? "/menus" : "/explore",
            "GET",
            undefined,
            mine ? token : undefined,
          ),
  });
  return (
    <div className="sheet">
      <div className="record-title">
        <h1>
          {mine ? "My menus" : shared ? "Shared menu" : "Community menus"}
        </h1>
        {explore ? (
          <div className="explore-controls">
            <button
              type="button"
              className="round"
              aria-label="Refresh"
              title="Refresh community menus"
              aria-busy={menus.isFetching}
              disabled={menus.isFetching}
              onClick={() => void menus.refetch()}
            >
              <RefreshCw
                size={18}
                aria-hidden="true"
                className={
                  menus.isFetching ? "motion-safe:animate-spin" : undefined
                }
              />
            </button>
            <Currency />
          </div>
        ) : (
          <Currency />
        )}
      </div>
      {explore && (
        <p className="explore-note">
          Try combinations of dishes from different countries. Add a shared menu
          to your cart and make it your own.
        </p>
      )}
      {explore && menus.isRefetchError && (
        <p className="estimate-status" role="status">
          Couldn’t refresh menus. Showing the last loaded results.
        </p>
      )}
      {mine && !token ? (
        <section className="empty-page">
          <img src="/images/tonkotsu-ramen.webp" alt="" />
          <h2>Keep a menu for later</h2>
          <p>
            Sign in to save a menu from your cart. It stays private until you
            choose to share it.
          </p>
          <Link className="action" to="/login">
            Sign in to view your menus
          </Link>
        </section>
      ) : menus.error && (!explore || menus.data === undefined) ? (
        <Failure error={menus.error} retry={menus.refetch} />
      ) : menus.data === undefined ? (
        <p className="estimate-status" role="status">
          Opening menus…
        </p>
      ) : !menus.data.length ? (
        <section className="empty-page">
          <img
            src={
              mine
                ? "/images/tonkotsu-ramen.webp"
                : "/images/tacos-al-pastor.webp"
            }
            alt=""
          />
          <h2>{mine ? "No saved menus yet" : "No published menus yet"}</h2>
          <p>
            {mine
              ? "Choose dishes in the journal, then save your first menu from your cart."
              : "Public menus will appear here. Browse the journal to start your own."}
          </p>
          <Link
            className="action"
            to={mine && items.length ? "/cart" : "/menu"}
          >
            {mine && items.length ? "Go to cart" : "Browse dishes"}
          </Link>
        </section>
      ) : (
        menus.data.map((menu) => (
          <Collection menu={menu} key={menu.id} mine={mine} shared={shared} />
        ))
      )}
    </div>
  );
}

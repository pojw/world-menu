import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api, addItems, type Menu } from "../../services/api";
import { useStore } from "../../services/store";
import { Bill, Currency } from "../cart/Cart";
import { Editor } from "./Editor";
import { Failure } from "../../components/Failure";
function Collection({
  menu,
  mine,
  shared,
}: {
  menu: Menu;
  mine: boolean;
  shared: boolean;
}) {
  const { token, save, items, busy, notify } = useStore();
  const queries = useQueryClient();
  const [editing, set] = useState(false);
  const [expanded, open] = useState(shared);
  const link = location.origin + "/shared/" + menu.share_token;
  async function remove() {
    if (!confirm("Delete this menu and revoke its link?")) return;
    try {
      await api("/menus/" + menu.id, "DELETE", undefined, token);
      await queries.invalidateQueries({ queryKey: ["menus"] });
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <article className="collection">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="label">
            {mine
              ? menu.visibility + (menu.is_anonymous ? " · Anonymous" : "")
              : menu.creator || "Anonymous"}
          </p>
          <h2>{menu.name}</h2>
          <p>{menu.description}</p>
        </div>
        <div className="flex">
          {menu.items.slice(0, 3).map((i) => (
            <img
              className="size-16"
              key={i.dish_id}
              alt=""
              src={"/images/" + i.dish_id + ".webp"}
            />
          ))}
        </div>
      </div>
      {expanded && <Bill items={menu.items} />}
      <div className="flex flex-wrap gap-4 mt-5">
        {!shared && (
          <button
            className="textlink"
            aria-expanded={expanded}
            onClick={() => open(!expanded)}
          >
            {expanded ? "Close" : "View menu"}
          </button>
        )}
        <button
          disabled={busy}
          className="textlink"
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
            if (await save(addItems(items, menu.items)))
              notify("Added to cart");
          }}
        >
          Add to cart
        </button>
        {mine && (
          <>
            <button className="textlink" onClick={() => set(true)}>
              Edit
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
                Copy link
              </button>
            )}
            <button className="textlink" onClick={remove}>
              Delete
            </button>
          </>
        )}
      </div>
      {editing && <Editor menu={menu} close={() => set(false)} />}
    </article>
  );
}
export function Menus({ mode }: { mode: "mine" | "public" | "shared" }) {
  const { token, profile } = useStore();
  const share = useParams().token;
  const mine = mode === "mine",
    shared = mode === "shared";
  const menus = useQuery({
    queryKey: ["menus", mode, share, mine ? profile?.username : null],
    staleTime: 0,
    gcTime: 0,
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
      <div className="flex flex-wrap justify-between items-center">
        <h1>{mine ? "My menus" : shared ? "Shared menu" : "Explore menus"}</h1>
        <Currency />
      </div>
      {mine && !token ? (
        <Link className="action" to="/login">
          Sign in to view your menus
        </Link>
      ) : menus.error ? (
        <Failure error={menus.error} retry={menus.refetch} />
      ) : menus.isPending ? (
        <p>Opening menus…</p>
      ) : !menus.data.length ? (
        <>
          <p>
            {mine
              ? "Save a combination of dishes from your cart."
              : "No published menus yet."}
          </p>
          <Link className="action" to={mine ? "/cart" : "/menu"}>
            {mine ? "Go to cart" : "Browse dishes"}
          </Link>
        </>
      ) : (
        menus.data.map((menu) => (
          <Collection menu={menu} key={menu.id} mine={mine} shared={shared} />
        ))
      )}
    </div>
  );
}

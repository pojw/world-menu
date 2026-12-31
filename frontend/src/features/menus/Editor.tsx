import { useState, useEffect, useRef, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { Servings } from "../../components/Servings";
import { addItems, change, api, type Menu } from "../../services/api";
import { useStore } from "../../services/store";
export function Editor({ menu, close }: { menu?: Menu; close: () => void }) {
  const { countries, items: cart, token, notify } = useStore();
  const [items, setItems] = useState(menu?.items || cart);
  const [visibility, set] = useState(menu?.visibility || "private");
  const [anonymous, setAnonymous] = useState(menu?.is_anonymous ?? false);
  const [error, fail] = useState("");
  const [pending, wait] = useState(false);
  const dishes = countries.flatMap((c) => c.dishes);
  const dialog = useRef<HTMLDialogElement>(null);
  const queries = useQueryClient();
  const nav = useNavigate();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  function dismiss() {
    dialog.current?.close();
    close();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    fail("");
    wait(true);
    try {
      await api(
        menu ? "/menus/" + menu.id : "/menus",
        menu ? "PATCH" : "POST",
        {
          items,
          name: data.get("name"),
          description: data.get("description"),
          visibility,
          is_anonymous: anonymous,
        },
        token,
      );
      await queries.invalidateQueries({ queryKey: ["menus"] });
      dismiss();
      notify("Menu saved");
      nav("/my-menus");
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(event) => {
        if (pending) event.preventDefault();
        else dismiss();
      }}
      className="menu-editor"
      aria-label={menu ? "Edit menu" : "Save as menu"}
    >
      <div className="editor-title">
        <h2>{menu ? "Edit menu" : "Save as menu"}</h2>
        <button
          className="round"
          aria-label="Close"
          onClick={dismiss}
          disabled={pending}
        >
          <X />
        </button>
      </div>
      <form onSubmit={submit} aria-busy={pending}>
        <fieldset disabled={pending}>
          <label>
            Menu name
            <input
              autoFocus
              name="name"
              required
              pattern=".*\S.*"
              maxLength={100}
              defaultValue={menu?.name}
            />
          </label>
          <label>
            Description <span className="font-normal">(optional)</span>
            <textarea
              name="description"
              defaultValue={menu?.description}
              maxLength={1000}
            />
          </label>
          <label>
            Visibility
            <select
              aria-describedby="visibility-note"
              value={visibility}
              onChange={(e) => set(e.target.value as Menu["visibility"])}
            >
              <option value="private">Private</option>
              <option value="unlisted">Unlisted</option>
              <option value="public">Public</option>
            </select>
          </label>
          <small id="visibility-note" aria-live="polite">
            {visibility === "private"
              ? "Only you can see this menu."
              : visibility === "unlisted"
                ? "Anyone with the link can see this menu."
                : "Anyone can see this menu in Explore."}
            {menu &&
              menu.visibility !== "private" &&
              menu.visibility !== visibility &&
              " Saving will disable the previous link."}
          </small>
          {visibility !== "private" && (
            <label className="anonymity">
              <input
                type="checkbox"
                name="anonymous"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
              />{" "}
              Hide my username
            </label>
          )}
          {menu && (
            <>
              {items.map((i) => {
                const name =
                  dishes.find((d) => d.id === i.dish_id)?.name ?? i.dish_id;
                return (
                  <div className="edit-row" key={i.dish_id}>
                    <span>{name}</span>
                    <Servings
                      name={name}
                      quantity={i.quantity}
                      busy={pending}
                      onChange={(delta) =>
                        setItems(change(items, i.dish_id, delta))
                      }
                    />
                  </div>
                );
              })}
              {!items.length && (
                <small role="status">
                  Add at least one dish to save your menu.
                </small>
              )}
              <select
                aria-label="Add dish"
                value=""
                onChange={(e) =>
                  setItems(
                    addItems(items, [{ dish_id: e.target.value, quantity: 1 }]),
                  )
                }
              >
                <option disabled value="">
                  Add a dish
                </option>
                {dishes.map((d) => (
                  <option
                    key={d.id}
                    value={d.id}
                    disabled={items.some(
                      (item) => item.dish_id === d.id && item.quantity >= 99,
                    )}
                  >
                    {d.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button className="action" disabled={pending || !items.length}>
          {pending ? "Saving…" : "Save menu"}
        </button>
      </form>
    </dialog>
  );
}

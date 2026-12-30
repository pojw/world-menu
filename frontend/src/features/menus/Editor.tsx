import { useState, useEffect, useRef, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { addItems, change, api, type Menu } from "../../services/api";
import { useStore } from "../../services/store";
export function Editor({ menu, close }: { menu?: Menu; close: () => void }) {
  const { countries, items: cart, token, notify } = useStore();
  const [items, setItems] = useState(menu?.items || cart);
  const [visibility, set] = useState(menu?.visibility || "private");
  const [error, fail] = useState("");
  const [pending, wait] = useState(false);
  const dishes = countries.flatMap((c) => c.dishes);
  const dialog = useRef<HTMLDialogElement>(null);
  const queries = useQueryClient();
  const nav = useNavigate();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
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
          is_anonymous: data.has("anonymous"),
        },
        token,
      );
      await queries.invalidateQueries({ queryKey: ["menus"] });
      close();
      notify("Menu saved");
      nav("/my-menus");
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <dialog ref={dialog} onCancel={close} aria-label="Edit menu">
      <button className="round float-right" aria-label="Close" onClick={close}>
        <X />
      </button>
      <h2>{menu ? "Edit menu" : "Save as menu"}</h2>
      <form onSubmit={submit}>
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
          Description
          <textarea
            name="description"
            defaultValue={menu?.description}
            maxLength={1000}
          />
        </label>
        <label>
          Visibility
          <select
            value={visibility}
            onChange={(e) => set(e.target.value as Menu["visibility"])}
          >
            <option value="private">Private · only you</option>
            <option value="unlisted">Unlisted · anyone with the link</option>
            <option value="public">Public · visible in Explore</option>
          </select>
        </label>
        {visibility !== "private" && (
          <label>
            <input
              type="checkbox"
              name="anonymous"
              defaultChecked={menu?.is_anonymous}
            />{" "}
            Hide my username
          </label>
        )}
        {menu && (
          <>
            {items.map((i) => (
              <div className="flex gap-3 items-center" key={i.dish_id}>
                <span className="mr-auto">
                  {dishes.find((d) => d.id === i.dish_id)?.name}
                </span>
                <button
                  className="round"
                  type="button"
                  aria-label={"Decrease " + i.dish_id}
                  onClick={() => setItems(change(items, i.dish_id, -1))}
                >
                  −
                </button>
                {i.quantity}
                <button
                  className="round"
                  type="button"
                  aria-label={"Increase " + i.dish_id}
                  disabled={i.quantity >= 99}
                  onClick={() => setItems(change(items, i.dish_id, 1))}
                >
                  +
                </button>
              </div>
            ))}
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
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="action" disabled={pending || !items.length}>
          Save menu
        </button>
      </form>
    </dialog>
  );
}

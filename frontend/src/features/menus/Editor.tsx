import { useState, useEffect, useRef, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Plus, X } from "lucide-react";
import { Bill } from "../cart/Bill";
import { addItems, api, type Item, type Menu } from "../../services/api";
import { useStore } from "../../services/store";

function DishPicker({
  items,
  onAdd,
}: {
  items: Item[];
  onAdd: (items: Item[]) => void;
}) {
  const { countries } = useStore();
  const [country, setCountry] = useState("");
  const [dish, setDish] = useState("");
  const sorted = [...countries].sort((a, b) => a.name.localeCompare(b.name));
  const full = new Set(
    items.filter((i) => i.quantity >= 99).map((i) => i.dish_id),
  );
  return (
    <div className="dish-picker">
      <label>
        Country
        <select
          value={country}
          onChange={(event) => {
            setCountry(event.target.value);
            setDish("");
          }}
        >
          <option value="">All countries</option>
          {sorted.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Dish
        <select value={dish} onChange={(event) => setDish(event.target.value)}>
          <option disabled value="">
            Choose a dish
          </option>
          {sorted
            .filter((c) => !country || c.code === country)
            .map((c) => (
              <optgroup label={c.name} key={c.code}>
                {[...c.dishes]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((d) => (
                    <option key={d.id} value={d.id} disabled={full.has(d.id)}>
                      {d.name}
                    </option>
                  ))}
              </optgroup>
            ))}
        </select>
      </label>
      <button
        type="button"
        className="record-button"
        disabled={!dish || full.has(dish)}
        onClick={() => {
          onAdd(addItems(items, [{ dish_id: dish, quantity: 1 }]));
          setDish("");
        }}
      >
        <Plus size={18} aria-hidden="true" /> Add dish
      </button>
    </div>
  );
}

export function Editor({ menu, close }: { menu?: Menu; close: () => void }) {
  const { items: cart, token, notify } = useStore();
  const [items, setItems] = useState(menu?.items || cart);
  const [visibility, set] = useState(menu?.visibility || "private");
  const [anonymous, setAnonymous] = useState(menu?.is_anonymous ?? false);
  const [error, fail] = useState("");
  const [pending, wait] = useState(false);
  const [name, setName] = useState(menu?.name ?? "");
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
      className={menu ? "menu-editor edit-menu" : "menu-editor"}
      aria-label={menu ? "Edit menu" : "Save as menu"}
    >
      <div className="editor-title">
        <h2>{menu ? name.trim() || "Edit menu" : "Save as menu"}</h2>
        <button
          className="round"
          aria-label="Close"
          onClick={dismiss}
          disabled={pending}
        >
          <X />
        </button>
      </div>
      <div className="editor-body">
        <fieldset disabled={pending}>
          <details
            open={!menu}
            onInvalidCapture={(event) => {
              event.currentTarget.open = true;
            }}
          >
            <summary>
              Details and sharing
              <span>
                {visibility.charAt(0).toUpperCase() + visibility.slice(1)}
              </span>
            </summary>
            <form id="menu-settings" onSubmit={submit} aria-busy={pending}>
              <label>
                Menu name
                <input
                  autoFocus={!menu}
                  name="name"
                  required
                  pattern=".*\S.*"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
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
            </form>
          </details>
          {menu && (
            <>
              <DishPicker items={items} onAdd={setItems} />
              {items.length ? (
                <Bill items={items} edit={setItems} draft />
              ) : (
                <p role="status">Add at least one dish to save your menu.</p>
              )}
            </>
          )}
        </fieldset>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="editor-actions">
        <button className="textlink" disabled={pending} onClick={dismiss}>
          Cancel
        </button>
        <button
          className="action"
          form="menu-settings"
          disabled={pending || !items.length}
        >
          {pending ? "Saving…" : "Save menu"}
        </button>
      </div>
    </dialog>
  );
}

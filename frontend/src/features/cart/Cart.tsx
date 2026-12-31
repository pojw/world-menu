import { Link } from "react-router-dom";
import { useState } from "react";
import { BookOpen, Bookmark, Trash2 } from "lucide-react";
import { currencies } from "../../services/api";
import { useStore } from "../../services/store";
import { Editor } from "../menus/Editor";
import { Bill } from "./Bill";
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
export function Cart() {
  const { items, editCart, saveCart, cartChanged, token, busy } = useStore();
  const [editing, set] = useState(false);
  return (
    <div className="sheet">
      <div className="record-title">
        <h1>Your cart</h1>
        <Currency />
      </div>
      {token && (
        <div className="record-actions cart-changes">
          <button
            className="record-button"
            disabled={busy || !cartChanged}
            onClick={saveCart}
          >
            Save cart
          </button>
          {cartChanged && <span>Unsaved changes</span>}
        </div>
      )}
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
          <Bill items={items} edit={editCart} />
          <div className="cart-actions">
            <button
              className="textlink destructive"
              disabled={busy}
              onClick={() => confirm("Clear your cart?") && editCart([])}
            >
              <Trash2 size={18} aria-hidden="true" />
              Clear cart
            </button>
            <Link to="/menu" className="record-button">
              <BookOpen size={19} aria-hidden="true" /> Add more dishes
            </Link>
            {token ? (
              <button
                className="action"
                disabled={busy}
                onClick={() => set(true)}
              >
                <Bookmark size={18} aria-hidden="true" />
                Save as menu
              </button>
            ) : (
              <Link className="action" to="/login">
                Sign in to save cart
              </Link>
            )}
          </div>
          {editing && <Editor close={() => set(false)} />}
        </>
      )}
    </div>
  );
}

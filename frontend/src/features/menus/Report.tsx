import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { api, type Menu } from "../../services/api";
import { useStore } from "../../services/store";

export function Report({ menu, close }: { menu: Menu; close: () => void }) {
  const { token, notify } = useStore();
  const [error, fail] = useState("");
  const [pending, wait] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    // Opening a dialog focuses its first control, which is Close.
    dialog.current?.querySelector("textarea")?.focus();
  }, []);
  function dismiss() {
    dialog.current?.close();
    close();
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = new FormData(e.currentTarget).get("reason");
    fail("");
    wait(true);
    try {
      await api("/menus/" + menu.id + "/report", "POST", { reason }, token);
      dismiss();
      notify("Report sent");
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
      aria-label="Report menu"
    >
      <div className="editor-title">
        <h2>Report {menu.name}</h2>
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
        <form id="report-menu" onSubmit={submit} aria-busy={pending}>
          <label>
            What is wrong with this menu?
            <textarea name="reason" required maxLength={500} />
          </label>
        </form>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="editor-actions">
        <button className="textlink" disabled={pending} onClick={dismiss}>
          Cancel
        </button>
        <button className="action" form="report-menu" disabled={pending}>
          {pending ? "Sending…" : "Send report"}
        </button>
      </div>
    </dialog>
  );
}

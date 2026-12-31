import { Minus, Plus, Trash2 } from "lucide-react";

export function Servings({
  name,
  quantity,
  busy = false,
  onChange,
}: {
  name: string;
  quantity: number;
  busy?: boolean;
  onChange: (delta: number) => void;
}) {
  const remove = quantity === 1;
  const atLimit = quantity >= 99;
  return (
    <div className="servings" role="group" aria-label={name + " servings"}>
      <button
        type="button"
        className="round"
        aria-label={(remove ? "Remove " : "Decrease ") + name}
        aria-disabled={busy}
        onClick={() => !busy && onChange(-1)}
      >
        {remove ? <Trash2 size={18} /> : <Minus size={18} />}
      </button>
      <output aria-label={name + " quantity"}>{quantity}</output>
      <button
        type="button"
        className="round"
        aria-label={"Increase " + name}
        aria-disabled={busy || atLimit}
        onClick={() => !busy && !atLimit && onChange(1)}
      >
        <Plus size={18} />
      </button>
    </div>
  );
}

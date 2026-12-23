import { TRAP_FIELD } from "@/lib/trap";

/**
 * A field people never see, hear or reach with the keyboard. Programs that fill in every field give themselves away.
 * The checkout form has its own, which answers with a visible message, so a real order is never lost silently.
 */
export function Trap() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
      <label>
        Leave this empty
        <input name={TRAP_FIELD} tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

/** Name of the hidden field in src/components/store/trap.tsx. */
export const TRAP_FIELD = "subject";

/** True when a program filled in the field that people can't see. */
export const trapped = (form: FormData) => String(form.get(TRAP_FIELD) ?? "") !== "";

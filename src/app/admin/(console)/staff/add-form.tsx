"use client";
import { Answer } from "@/components/admin/action-form";
import { useSend } from "@/components/admin/use-send";
import { Button } from "@/components/ui/button";
import { addStaff, updateStaff } from "./actions";

export function AddStaffForm({ roles }: { roles: { key: string; name: string }[] }) {
  const { state, pending, form } = useSend(addStaff, { empty: true });
  return (
    <form {...form} className="flex flex-wrap items-end gap-2 text-sm">
      <label className="grid gap-1">
        Email
        <input
          name="email"
          type="email"
          required
          className="h-9 w-64 rounded-md border border-input bg-background px-3"
        />
      </label>
      <label className="grid gap-1">
        Role
        <select name="role" className="h-9 rounded-md border border-input bg-background px-2">
          {roles.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        Add staff member
      </Button>
      <Answer state={state} />
    </form>
  );
}

/** The role of one colleague. */
export function RoleForm({
  userId,
  email,
  role,
  roles,
}: {
  userId: string;
  email: string;
  role: string;
  roles: { key: string; name: string }[];
}) {
  const { state, pending, form } = useSend(updateStaff);
  return (
    <form {...form} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={role}
        aria-label={`Role for ${email}`}
        className="h-8 rounded-md border border-input bg-background px-2"
      >
        {roles.map((r) => (
          <option key={r.key} value={r.key}>
            {r.name}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Saving…" : "Change"}
      </Button>
      <Answer state={state} />
    </form>
  );
}

"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { addStaff, type StaffState } from "./actions";

export function AddStaffForm({ roles }: { roles: { key: string; name: string }[] }) {
  const [s, action, pending] = useActionState<StaffState, FormData>(addStaff, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 text-sm">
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
      {s.error ? (
        <span role="alert" className="text-destructive">
          {s.error}
        </span>
      ) : s.ok ? (
        <span role="status" className="text-success">
          {s.ok}
        </span>
      ) : null}
    </form>
  );
}

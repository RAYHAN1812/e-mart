"use client";
import { useState } from "react";
import { field } from "./action-form";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Name and link of a category or brand. For a new one the link follows the name until it is changed by hand. */
export function NameAndSlug({ name, slug: saved }: { name?: string; slug?: string }) {
  const [slug, setSlug] = useState(saved ?? "");
  const [own, setOwn] = useState(saved !== undefined);
  return (
    <>
      <label className="grid gap-1">
        Name
        <input
          name="name"
          defaultValue={name}
          onChange={(e) => !own && setSlug(slugify(e.target.value))}
          required
          maxLength={80}
          className={field}
        />
      </label>
      <label className="grid gap-1">
        Link name
        <input
          name="slug"
          value={slug}
          // Dashes at the ends are cut when the field is left, so they can be typed.
          onChange={(e) => {
            setOwn(true);
            setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
          }}
          onBlur={() => setSlug(slugify(slug))}
          required
          minLength={2}
          maxLength={80}
          placeholder="kitchen-tools"
          className={field}
        />
      </label>
    </>
  );
}

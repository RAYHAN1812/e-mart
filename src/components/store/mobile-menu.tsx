"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import type { Category } from "@/lib/catalog/types";
import { Modal } from "./modal";

export function MobileMenu({
  categories,
  brandName,
  links = [],
}: {
  categories: Category[];
  brandName: string;
  /** The shop's own menu links, above the categories. */
  links?: { label: string; url: string }[];
}) {
  const [open, setOpen] = useState(false);
  const roots = categories.filter((c) => !c.parent_id);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-10 place-items-center rounded-full hover:bg-current/10 lg:hidden"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Menu className="size-5" />
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        label="Menu"
        className="inset-y-0 left-0 flex w-[86vw] max-w-sm animate-in flex-col bg-background shadow-xl slide-in-from-left"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-display text-lg font-medium">{brandName}</p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid size-9 place-items-center rounded-full hover:bg-secondary"
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto overscroll-contain px-2 py-3" aria-label="Categories">
          {links.map((l, i) => (
            <Link
              key={i}
              href={l.url}
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-2 font-medium hover:bg-secondary"
            >
              {l.label}
            </Link>
          ))}
          {roots.map((root) => (
            <div key={root.id} className="py-1">
              <Link
                href={`/c/${root.slug}`}
                onClick={() => setOpen(false)}
                className="block rounded-md px-3 py-2 font-medium hover:bg-secondary"
              >
                {root.name}
              </Link>
              {categories
                .filter((c) => c.parent_id === root.id)
                .map((c) => (
                  <Link
                    key={c.id}
                    href={`/c/${c.slug}`}
                    onClick={() => setOpen(false)}
                    className="block rounded-md py-1.5 pr-3 pl-6 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    {c.name}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="grid grid-cols-2 gap-2 border-t p-3 text-sm">
          {[
            ["/track-order", "Track order"],
            ["/contact", "Help and contact"],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="rounded-md bg-secondary px-3 py-2.5 text-center"
            >
              {label}
            </Link>
          ))}
        </div>
      </Modal>
    </>
  );
}

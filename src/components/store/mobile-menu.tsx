"use client";
import Link from "next/link";
import { useState } from "react";
import { Dialog } from "radix-ui";
import { Menu, X } from "lucide-react";
import type { Category } from "@/lib/catalog/types";

export function MobileMenu({ categories, brandName }: { categories: Category[]; brandName: string }) {
  const [open, setOpen] = useState(false);
  const roots = categories.filter((c) => !c.parent_id);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="grid size-10 place-items-center rounded-full hover:bg-secondary lg:hidden"
        aria-label="মেনু খুলুন"
      >
        <Menu className="size-5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="theme-store fixed inset-y-0 left-0 z-50 flex w-[86vw] max-w-sm flex-col bg-background shadow-xl data-[state=open]:animate-in data-[state=open]:slide-in-from-left">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <Dialog.Title className="font-display text-lg font-medium">{brandName}</Dialog.Title>
            <Dialog.Close
              className="grid size-9 place-items-center rounded-full hover:bg-secondary"
              aria-label="মেনু বন্ধ করুন"
            >
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">ক্যাটাগরি ও অ্যাকাউন্টের পাতা</Dialog.Description>
          <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="ক্যাটাগরি">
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
              ["/account", "আমার অ্যাকাউন্ট"],
              ["/track-order", "অর্ডার ট্র্যাক"],
              ["/wishlist", "উইশলিস্ট"],
              ["/contact", "সহায়তা ও যোগাযোগ"],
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
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

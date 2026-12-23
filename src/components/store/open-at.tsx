"use client";
import { useEffect } from "react";

/**
 * Takes the visitor to this element when the address ends in its id (a link that loads the page afresh). Browsers do that
 * themselves, but on a slow phone the page's own scripts can start first, and then they forget it. Afterwards the id is
 * taken out of the address: with it, "back" from a product would stop at the top of the list instead of at that product.
 */
export function OpenAt({ id }: { id: string }) {
  useEffect(() => {
    if (location.hash !== `#${id}`) return;
    const go = () => {
      if (window.scrollY === 0) document.getElementById(id)?.scrollIntoView();
      history.replaceState(null, "", location.pathname + location.search);
    };
    if (document.readyState === "complete") return go();
    window.addEventListener("load", go, { once: true });
    return () => window.removeEventListener("load", go);
  }, [id]);
  return null;
}

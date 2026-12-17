import { permanentRedirect } from "next/navigation";

/** The old order page. There is one checkout now, so old links and bookmarks go there. */
export default function OrderPage() {
  permanentRedirect("/checkout");
}

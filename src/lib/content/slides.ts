import "server-only";
import type { Slide } from "@/components/store/banner-words";
import { mediaUrl } from "@/lib/media";
import { bannerRatio } from "./banner-ratio";
import type { Banner } from "./queries";

/** Banners in the form the slider and the popup show them. One without a picture is left out. */
export async function slidesOf(banners: Banner[]): Promise<Slide[]> {
  return Promise.all(
    banners
      .filter((b) => b.image_path)
      .map(async (b) => {
        const image = mediaUrl(b.image_path, "site-media") ?? "";
        const phoneImage = mediaUrl(b.mobile_image_path, "site-media");
        const [ratio, phoneRatio] = await Promise.all([
          bannerRatio(image),
          phoneImage ? bannerRatio(phoneImage) : null,
        ]);
        return {
          id: b.id,
          title: b.title,
          subtitle: b.subtitle,
          image,
          phoneImage,
          ratio,
          phoneRatio: phoneImage ? phoneRatio : ratio,
          alt: b.alt,
          words: b.text_position,
          href: b.link_url,
          cta: b.cta_label,
        };
      }),
  );
}

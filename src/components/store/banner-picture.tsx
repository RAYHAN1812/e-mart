import Image, { getImageProps } from "next/image";

const PHONE = "(max-width: 639.98px)";

/** A picture that fills its box. Phones get `phoneImage` when there is one: a browser only loads the one it shows. */
export function BannerPicture({
  image,
  phoneImage,
  alt,
  sizes,
  first = false,
  className,
  onLoad,
}: {
  image: string;
  phoneImage?: string | null;
  alt: string;
  sizes: string;
  /** The first large picture of a page: loaded before everything else. */
  first?: boolean;
  className?: string;
  onLoad?: React.ReactEventHandler<HTMLImageElement>;
}) {
  const picture = { src: image, fill: true, sizes, className, fetchPriority: first ? "high" : "auto" } as const;
  if (!phoneImage) return <Image {...picture} alt={alt} preload={first} onLoad={onLoad} />;
  // Only the browser knows which of the two it needs, so neither can be preloaded.
  const { props } = getImageProps({ ...picture, alt, loading: first ? "eager" : "lazy" });
  const phone = getImageProps({ src: phoneImage, alt: "", fill: true, sizes: "100vw" }).props;
  return (
    <picture>
      <source media={PHONE} srcSet={phone.srcSet} sizes="100vw" />
      <img {...props} alt={alt} onLoad={onLoad} />
    </picture>
  );
}

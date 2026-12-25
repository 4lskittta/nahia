import Image, { type StaticImageData } from "next/image";

/** A product screenshot in a plain frame. Used only on the public pages. */
export function Screenshot({
  src,
  alt,
  className = "",
  sizes,
  priority,
}: {
  src: StaticImageData;
  alt: string;
  className?: string;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      sizes={sizes}
      priority={priority}
      className={`h-auto rounded-2xl border border-stone-300 ${className}`}
    />
  );
}

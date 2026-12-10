import { useContext } from "react";
import { CreditsContext } from "../lib/credits";
import type { Photo as PhotoData } from "../types/trip";

type Props = {
  photo: PhotoData;
  /** `sizes` attribute: how wide the image is drawn at each breakpoint. */
  sizes: string;
  className?: string;
  /** Only the cover photo is eager; everything else loads lazily. */
  priority?: boolean;
  /** "" when the photo is decoration next to a name that already says what it shows. */
  alt?: string;
};

export function Photo({ photo, sizes, className, priority = false, alt }: Props) {
  const { sources, img } = photo.image;
  return (
    <picture>
      {Object.entries(sources).map(([format, srcSet]) => (
        <source key={format} type={`image/${format}`} srcSet={srcSet} sizes={sizes} />
      ))}
      <img
        src={img.src}
        width={img.w}
        height={img.h}
        alt={alt ?? photo.alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className={`bg-mist object-cover ${className ?? ""}`}
      />
    </picture>
  );
}

/** A photo with its credit right under it (the credit always sits beside its photo). */
export function CreditedPhoto({
  className,
  figureClassName,
  ...props
}: Props & { figureClassName?: string }) {
  return (
    <figure className={figureClassName}>
      <Photo {...props} className={className} />
      <figcaption>
        <PhotoCredit id={props.photo.credit} className="mt-1 text-right text-ink-2/70" />
      </figcaption>
    </figure>
  );
}

/**
 * 写真の出典。写真のそばに、目立たない小さな文字で出す（作者とライセンス。改変の有無は出さない＝ユーザーの指定）。
 * 作者名は元のページへ、ライセンス名はライセンスの本文へリンクする。下線は指を乗せたときだけ。
 */
export function PhotoCredit({ id, className }: { id: string; className?: string }) {
  const credit = useContext(CreditsContext).find((c) => c.id === id);
  if (!credit) return null;
  const link = "hit inline-block hover:underline hover:underline-offset-2";
  return (
    <p className={`num text-2xs tracking-normal ${className ?? ""}`}>
      <span aria-hidden>© </span>
      <span className="sr-only">写真 </span>
      <a
        href={credit.source}
        target="_blank"
        rel="noopener noreferrer"
        translate="no"
        className={link}
      >
        {credit.author}
      </a>
      <span className="ml-2">
        {credit.licenseUrl ? (
          <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" className={link}>
            {credit.license}
          </a>
        ) : (
          credit.license
        )}
      </span>
    </p>
  );
}

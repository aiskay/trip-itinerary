import { CATEGORY_OF, type Category, type StopKind } from "../lib/category";
import { EM, KIND_ICON } from "./kinds";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * 種類の札: グラデーションで塗った角丸の札に白いアイコン。色は `data-cat` が決める。
 * Decorative: the heading next to it says what the stop is.
 */
export function Tile({
  kind,
  size,
  icon,
  category,
}: {
  kind?: StopKind;
  size?: "sm" | "lg";
  /** An icon of its own, for tiles that are not a stop (a booking group, an info block). */
  icon?: LucideIcon;
  category?: Category;
}) {
  const Icon = icon ?? KIND_ICON[kind ?? "other"];
  const cat = category ?? CATEGORY_OF[kind ?? "other"];
  return (
    <span aria-hidden className={`tile ${size ?? ""}`} data-cat={cat}>
      <Icon size={EM} />
    </span>
  );
}

/**
 * A section's heading: its small tile, its name, and how many it holds. `unit` is read aloud
 * after the count (件, 済み).
 */
export function SectionHead({
  icon,
  category,
  title,
  id,
  lang,
  count,
  unit = "件",
}: {
  icon: LucideIcon;
  category?: Category;
  title: string;
  id?: string;
  /** "en" for the English names (Flights, Costs); place names stay Japanese. */
  lang?: "en";
  count: ReactNode;
  unit?: string;
}) {
  return (
    <div className="section-head" data-cat={category}>
      <Tile icon={icon} category={category} size="sm" />
      <h3 id={id} lang={lang}>
        {title}
      </h3>
      <span className="count">
        {count}
        <span className="sr-only">{unit}</span>
      </span>
    </div>
  );
}

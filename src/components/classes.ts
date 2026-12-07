/** Tailwind class strings shared by several components, so they stay in step. */

/** The reading column: padded on phones, centred on tablets, flush inside the PC grid. */
export const COLUMN = "px-4 md:mx-auto md:max-w-measure md:px-0";

/** Outer section of the 予約 and 情報 views. */
export const VIEW_SECTION = `${COLUMN} pt-8 pb-12 lg:max-w-[880px] lg:pt-12`;

/** Heading of a whole view (予約, 情報). */
export const VIEW_TITLE = "text-2xl font-bold";

/** Heading of a block inside a view. */
export const BLOCK_TITLE = "text-lg font-bold";

/**
 * A small action chip: マップ, 予約詳細, この日の地図. 32px to the eye, 44px to the finger
 * (`.hit` widens the hit area with a transparent ::before).
 */
export const ACTION =
  "hit inline-flex h-8 items-center gap-1 rounded-full bg-mist px-3 text-xs font-bold whitespace-nowrap text-ink hover:bg-mist-2";

/** Accent text link that is still a 44px tap target. */
export const TAP_LINK =
  "inline-flex min-h-tap items-center font-bold text-accent underline decoration-accent/40 decoration-1 underline-offset-[5px] hover:decoration-accent";

/** A round icon button beside a heading (マップ, 予約詳細). Named by aria-label; 44px to the finger. */
export const ICON_ACTION =
  "hit grid size-8 shrink-0 place-items-center rounded-full bg-mist text-ink-2 hover:bg-mist-2 hover:text-ink";

/** Tailwind class strings shared by several components, so they stay in step. */

/** The reading column: padded on phones, centred on tablets, flush inside the PC grid. */
export const COLUMN = "px-4 md:mx-auto md:max-w-measure md:px-0";

/** A guide's own page (one place, read as an article). */
export const VIEW_SECTION = `${COLUMN} pt-8 pb-12 lg:max-w-[880px] lg:pt-12`;

/** Column of the list views (予約, ガイド): centred on tablets, wider on PC for two columns of cards. */
const VIEW_BASE = "pb-12 md:mx-auto md:max-w-measure lg:pt-6";
export const VIEW = `${VIEW_BASE} lg:max-w-[880px]`;

/** 情報 is wider still on PC: its two columns hold the packing list and the costs table. */
export const VIEW_WIDE = `${VIEW_BASE} lg:max-w-[1040px]`;

/** Heading of a whole view (予約, ガイド, 情報, an area of the map). */
export const VIEW_TITLE = "text-2xl font-bold";

/** Heading of a block inside a view. */
export const BLOCK_TITLE = "text-lg font-bold";

/**
 * A small action chip: この日の地図, ガイドを読む, 公式サイト. 32px to the eye, 44px to the finger
 * (`.hit` widens the hit area with a transparent ::before).
 */
export const ACTION =
  "hit inline-flex h-8 items-center gap-1 rounded-full bg-mist px-3 text-xs font-bold whitespace-nowrap text-ink hover:bg-mist-2";

/** Accent text link that is still a 44px tap target. */
export const TAP_LINK =
  "inline-flex min-h-tap items-center font-bold text-accent underline decoration-accent/40 decoration-1 underline-offset-[5px] hover:decoration-accent";

/** A text box with its label: the label is the grey box, the input inside is bare. */
export const FIELD =
  "flex min-h-tap min-w-0 items-center rounded-md bg-mist px-3 focus-within:outline-2 focus-within:outline-accent";

/** The input inside a FIELD. */
export const FIELD_INPUT = "w-full min-w-0 bg-transparent py-2 outline-none placeholder:text-ink-2";

/** The form's 追加 button. */
export const SUBMIT =
  "inline-flex min-h-tap items-center gap-1 rounded-full bg-ink px-4 text-sm font-bold text-paper disabled:bg-mist disabled:text-ink-2";

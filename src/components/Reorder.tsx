import { GripVertical } from "lucide-react";
import type { KeyboardEvent, PointerEvent } from "react";

type HandleProps = {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  "data-reorder-handle": boolean;
};

/**
 * 並び替えのつまみ。押したまま上下に動かすか、フォーカスして ↑↓ キーで動かす。
 * つまみの上ではページをスクロールさせない（touch-action: none）。
 */
export function ReorderHandle({ label, props }: { label: string; props: HandleProps }) {
  return (
    <button
      type="button"
      {...props}
      aria-label={`「${label}」を並び替え（↑↓キーで移動）`}
      title="押したまま上下に動かして並び替え"
      className="hit grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-full text-ink-2 hover:bg-mist hover:text-ink active:cursor-grabbing print:hidden"
    >
      <GripVertical size={16} aria-hidden />
    </button>
  );
}

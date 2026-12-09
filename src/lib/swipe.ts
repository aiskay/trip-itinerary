import { useEffect, useRef, type RefObject } from "react";

/** 横に動かしたとみなす最小の距離（px）。縦のスクロールの揺れや、押し損ねと区別する。 */
const MIN_DISTANCE = 60;
/** iPhone の Safari は画面の端からのスワイプで前後のページに移るので、端から始めた操作は見ない。 */
const EDGE = 24;
/** これより長く指を置いた操作は、文字の選択やゆっくりした読み進めとみなす（ms）。 */
const MAX_DURATION = 800;
/** 指を動かす間に、これより縦にスクロールしたら日を替えない（px）。 */
const MAX_SCROLL = 8;

type Start = { x: number; y: number; time: number; scrollY: number };

/**
 * Calls `onSwipe(1)` when a finger moves left across the element (the next one) and
 * `onSwipe(-1)` when it moves right (the previous one). Listeners are passive, so the page
 * still scrolls as usual. Vertical or slow moves, two fingers, a zoomed-in page, a selection,
 * form fields and the screen edges are left to the browser.
 */
export function useSwipe(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  onSwipe: (step: 1 | -1) => void,
) {
  const latest = useRef(onSwipe);
  useEffect(() => {
    latest.current = onSwipe;
  });

  useEffect(() => {
    if (!enabled) return;
    let start: Start | null = null;

    // On the document, so the listener still works after the element is mounted again.
    const begin = (event: TouchEvent) => {
      start = null;
      const target = event.target instanceof Element ? event.target : null;
      if (event.touches.length !== 1 || !target || !ref.current?.contains(target)) return;
      const touch = event.touches[0];
      if (touch.clientX < EDGE || touch.clientX > window.innerWidth - EDGE) return;
      if ((window.visualViewport?.scale ?? 1) > 1.01) return;
      if (target.closest("input, textarea, select, [contenteditable], [data-no-swipe]")) return;
      start = {
        x: touch.clientX,
        y: touch.clientY,
        time: event.timeStamp,
        scrollY: window.scrollY,
      };
    };
    const move = (event: TouchEvent) => {
      if (event.touches.length !== 1) start = null;
    };
    const end = (event: TouchEvent) => {
      const from = start;
      start = null;
      if (!from || event.touches.length > 0) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dy) > Math.abs(dx) / 2) return;
      if (event.timeStamp - from.time > MAX_DURATION) return;
      if (Math.abs(window.scrollY - from.scrollY) > MAX_SCROLL) return;
      if (window.getSelection()?.toString()) return;
      latest.current(dx < 0 ? 1 : -1);
    };
    const cancel = () => {
      start = null;
    };

    const options = { passive: true } as const;
    document.addEventListener("touchstart", begin, options);
    document.addEventListener("touchmove", move, options);
    document.addEventListener("touchend", end, options);
    document.addEventListener("touchcancel", cancel, options);
    return () => {
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [ref, enabled]);
}

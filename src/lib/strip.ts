import { useEffect, type DependencyList, type RefObject } from "react";
import { prefersReducedMotion } from "./media";

/** Pixels the mouse must travel before a press on the strip becomes a drag. */
const DRAG = 6;

/**
 * 横に流れる帯（日付のタブ、地図の日のピル）を、マウスでも動かせるようにする。
 * スクロールバーを隠しているので、ホイールの縦の回転を横に送り、つかんで引けるようにする。
 * 指ではもともと動くので触らない。端まで来たらホイールはページのスクロールに戻す。
 * `deps`: the strip's element is re-created when these change (e.g. the PC list replaces it).
 */
export function useStripScroll(ref: RefObject<HTMLElement | null>, deps: DependencyList = []) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const max = () => el.scrollWidth - el.clientWidth;

    const onWheel = (event: WheelEvent) => {
      if (max() <= 0 || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const next = Math.min(Math.max(el.scrollLeft + event.deltaY, 0), max());
      if (Math.round(next) === Math.round(el.scrollLeft)) return;
      event.preventDefault();
      el.scrollLeft = next;
    };

    let press: { id: number; x: number; left: number } | undefined;
    let dragged = false;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || max() <= 0) return;
      press = { id: event.pointerId, x: event.clientX, left: el.scrollLeft };
      dragged = false;
    };
    const onMove = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      const dx = event.clientX - press.x;
      if (!dragged) {
        if (Math.abs(dx) < DRAG) return;
        dragged = true;
        el.setPointerCapture(event.pointerId);
        el.classList.add("is-dragging");
      }
      el.scrollLeft = press.left - dx;
    };
    const onUp = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return;
      press = undefined;
      el.classList.remove("is-dragging");
    };
    // A drag ends with a click on the tab under the pointer: that click is not a choice.
    const onClick = (event: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
    };
    // Links would otherwise start the browser's own drag of the URL.
    const onDragStart = (event: DragEvent) => event.preventDefault();

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    el.addEventListener("dragstart", onDragStart);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("dragstart", onDragStart);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, ...deps]);
}

/** Scrolls a strip so its child matching `selector` sits in the middle (the strip moves, not the page). */
export function centerIn(strip: HTMLElement | null, selector: string, smooth = true) {
  const item = strip?.querySelector<HTMLElement>(selector);
  if (!strip || !item) return;
  strip.scrollTo({
    left: item.offsetLeft - (strip.clientWidth - item.offsetWidth) / 2,
    behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto",
  });
}

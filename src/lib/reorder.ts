import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

/**
 * Items in the saved order. Items the order does not mention (new ones) follow in their own order.
 */
export function sortByOrder<T>(items: T[], id: (item: T) => string, order: string[] = []): T[] {
  const rank = new Map(order.map((key, i) => [key, i]));
  return items
    .map((item, i) => ({ item, rank: rank.get(id(item)) ?? order.length + i }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

function move(ids: string[], id: string, to: number) {
  const rest = ids.filter((x) => x !== id);
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
  return rest;
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

type Box = { top: number; height: number };
type Drag = {
  id: string;
  from: number;
  to: number;
  /** How far the lifted row has moved from where it was picked up. */
  dy: number;
  boxes: Map<string, Box>;
};

/** Long press on the row (not the handle) before it lifts. Moving earlier means scrolling. */
const LONG_PRESS = 350;
const SLOP = 8;

/**
 * Drag to reorder. The row lifts and follows the finger; the others slide out of the way, and
 * the new order is committed once, on release. Pick a row up by its handle (at once) or by a long
 * press anywhere on it. With the keyboard, focus the handle and use ↑↓.
 *
 * Rows stay where they are in the DOM during the drag (only transforms change), so pointer
 * capture and focus are kept; the order changes on release.
 */
export function useReorder(
  ids: string[],
  commit: (ids: string[], moved: string) => Promise<unknown> | void,
) {
  const [drag, setDrag] = useState<Drag | null>(null);
  // The new order, shown until saving finishes (the shared list answers after a round trip).
  const [pending, setPending] = useState<string[] | null>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const refocus = useRef<string | null>(null);

  const order = pending ?? ids;

  const save = (next: string[], id: string) => {
    setPending(next);
    void Promise.resolve(commit(next, id)).finally(() => setPending(null));
  };

  // A keyboard move re-renders the rows in a new order; keep focus on the handle that moved.
  useLayoutEffect(() => {
    const id = refocus.current;
    if (!id) return;
    refocus.current = null;
    rows.current.get(id)?.querySelector<HTMLElement>("[data-reorder-handle]")?.focus();
  }, [order]);

  const row = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) rows.current.set(id, el);
      else rows.current.delete(id);
    },
    [],
  );

  /** Follows one pointer from press to release. `immediate` lifts at once (the handle). */
  const follow = (id: string, event: PointerEvent<HTMLElement>, immediate: boolean) => {
    if (event.button !== 0 || drag) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const base = order;
    let current: Drag | null = null;
    let timer = 0;

    const lift = () => {
      const boxes = new Map<string, Box>();
      for (const key of base) {
        const box = rows.current.get(key)?.getBoundingClientRect();
        if (box) boxes.set(key, { top: box.top, height: box.height });
      }
      const from = base.indexOf(id);
      current = { id, from, to: from, dy: 0, boxes };
      setDrag(current);
      navigator.vibrate?.(10);
    };

    const onMove = (e: globalThis.PointerEvent) => {
      if (!current) {
        // Moved before the long press: the user is scrolling, not dragging.
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > SLOP) end();
        return;
      }
      const dy = e.clientY - startY;
      const box = current.boxes.get(id)!;
      const middle = box.top + box.height / 2 + dy;
      const to = base.filter((key) => {
        if (key === id) return false;
        const b = current!.boxes.get(key);
        return b ? b.top + b.height / 2 < middle : false;
      }).length;
      current = { ...current, dy, to };
      setDrag(current);
    };
    // While a row is lifted, a touch must not scroll the page.
    const onTouchMove = (e: TouchEvent) => {
      if (current) e.preventDefault();
    };
    const swallowClick = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };

    const end = (e?: globalThis.PointerEvent) => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("touchmove", onTouchMove);
      const done = current;
      current = null;
      if (!done) return;
      setDrag(null);
      // The release would also click what is under the finger (a checkbox): not this time.
      window.addEventListener("click", swallowClick, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallowClick, true), 50);
      const next = move(base, id, done.to);
      if (e?.type === "pointerup" && !same(next, base)) save(next, id);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    if (immediate) {
      event.preventDefault();
      lift();
    } else {
      timer = window.setTimeout(lift, LONG_PRESS);
    }
  };

  const key = (id: string, event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    event.preventDefault();
    const to = order.indexOf(id) + step;
    if (to < 0 || to >= order.length) return;
    refocus.current = id;
    save(move(order, id, to), id);
  };

  /** Where each row is drawn during a drag: the lifted one under the finger, the rest shifted. */
  const style = (id: string): CSSProperties | undefined => {
    if (!drag) return undefined;
    if (id === drag.id) {
      return {
        transform: `translateY(${drag.dy}px) scale(1.02)`,
        position: "relative",
        zIndex: 2,
        cursor: "grabbing",
      };
    }
    const i = order.indexOf(id);
    const lifted = drag.boxes.get(drag.id)?.height ?? 0;
    let shift = 0;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) shift = -lifted;
    if (drag.to < drag.from && i >= drag.to && i < drag.from) shift = lifted;
    return { transform: `translateY(${shift}px)`, transition: "transform 160ms ease-out" };
  };

  return {
    order,
    lifted: drag?.id,
    /** Spread on each row element: `<li {...reorder.rowProps(id)}>`. */
    rowProps: (id: string) => ({
      ref: row(id),
      style: style(id),
      "data-lifted": drag?.id === id ? true : undefined,
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if ((event.target as HTMLElement).closest("button, input, select, textarea, a")) return;
        follow(id, event, false);
      },
    }),
    handle: (id: string) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        event.stopPropagation();
        follow(id, event, true);
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => key(id, event),
      "data-reorder-handle": true,
    }),
  };
}

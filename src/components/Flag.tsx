import type { CSSProperties } from "react";
import type { Flag } from "../types/trip";

/** CSS background that draws the flag from its colour bands (see the `Flag` type). */
function background({ layout, colors }: Flag): string {
  const bands = (direction: string) => {
    const step = 100 / colors.length;
    const stops = colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(", ");
    return `linear-gradient(${direction}, ${stops})`;
  };
  switch (layout) {
    case "vertical":
      return bands("to right");
    case "horizontal":
      return bands("to bottom");
    case "disc":
      // A disc 3/5 of the flag's height across, as on the flag of Japan. A circle's radius can't be a
      // percentage, so size it against closest-side (half the height).
      return `radial-gradient(circle closest-side, ${colors[1]} 59%, transparent 61%), ${colors[0]}`;
    case "canton": {
      const stripe = 100 / 13;
      return `linear-gradient(${colors[2]}, ${colors[2]}) top left / 40% ${stripe * 7}% no-repeat, repeating-linear-gradient(to bottom, ${colors[0]} 0 ${stripe}%, ${colors[1]} ${stripe}% ${stripe * 2}%)`;
    }
  }
}

/** A small flag beside the country name. Decorative: the name next to it says the same. */
export function FlagMark({ flag }: { flag: Flag }) {
  const style: CSSProperties = { background: background(flag) };
  return (
    <span
      aria-hidden
      style={style}
      className="inline-block h-[14px] w-[21px] shrink-0 rounded-[3px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] [print-color-adjust:exact]"
    />
  );
}

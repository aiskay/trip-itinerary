import {
  BookOpen,
  CalendarDays,
  Info,
  Map as MapIcon,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { routeHref, type View } from "../lib/route";

const ITEMS: { view: View; label: string; icon: LucideIcon }[] = [
  // 旅程・地図・予約・ガイド・情報。スマートフォンでは 5 つを並べるため、アイコンの下に文字を置く。
  { view: "plan", label: "旅程", icon: CalendarDays },
  { view: "map", label: "地図", icon: MapIcon },
  { view: "bookings", label: "予約", icon: Ticket },
  { view: "guide", label: "ガイド", icon: BookOpen },
  { view: "info", label: "情報", icon: Info },
];

type Props = {
  current: View;
  planHref: string;
  /** float: スマートフォンの画面下に浮かぶ帯。bar: PC の上部バーの中。 */
  variant: "float" | "bar";
};

/**
 * 5 つの画面の切り替え。画面の切り替えなのでボタンではなくリンク（戻るボタンで戻れる）。
 * 2 つの形は表示幅で出し分ける（隠れた方は display: none なので読み上げにも出ない）。
 * 浮いた帯は、下へ読み進めると画面の下に隠れ、上へ戻すと出る（フォーカスが入ったときも出る）。
 */
export function ViewNav({ current, planHref, variant }: Props) {
  const float = variant === "float";
  const tucked = useTuckOnScroll(float);
  const index = ITEMS.findIndex((item) => item.view === current);
  return (
    <nav
      aria-label="画面の切り替え"
      data-print="hide"
      className={
        float
          ? `nav-float fixed inset-x-3 z-30 mx-auto max-w-[480px] rounded-xl bg-bar p-1 shadow-float lg:hidden ${tucked ? "is-tucked" : ""}`
          : "hidden lg:block"
      }
    >
      <ul className={float ? "relative grid grid-cols-5" : "flex gap-1"}>
        {/* The pill slides to the chosen view instead of jumping there. */}
        {float && index >= 0 && (
          <li
            aria-hidden
            className="absolute inset-y-0 left-0 w-1/5 rounded-lg bg-bar-pill transition-transform duration-300 ease-out"
            style={{ transform: `translateX(${index * 100}%)` }}
          />
        )}
        {ITEMS.map(({ view, label, icon: Icon }) => {
          const active = view === current;
          const href = view === "plan" ? planHref : routeHref({ view });
          return (
            <li key={view}>
              <a
                href={href}
                aria-current={active ? "page" : undefined}
                className={
                  float
                    ? `relative flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg text-xs leading-none font-bold transition-colors duration-300 focus-visible:outline-bar-pill ${
                        active ? "text-on-bar-pill" : "text-on-bar hover:text-bar-pill"
                      }`
                    : `flex min-h-tap items-center gap-2 rounded-full px-4 text-sm font-bold ${
                        active ? "bg-ink text-paper" : "text-ink-2 hover:bg-mist hover:text-ink"
                      }`
                }
              >
                <Icon size={float ? 20 : 18} aria-hidden />
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Distance (px) the page must move in one direction before the bar reacts, so small jitters don't toggle it. */
const STEP = 8;

/** True while the reader scrolls down; false near the top or bottom of the page, or after scrolling up. */
function useTuckOnScroll(enabled: boolean) {
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const delta = y - last;
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - STEP;
      if (y < 64 || atEnd) setTucked(false);
      else if (delta > STEP) setTucked(true);
      else if (delta < -STEP) setTucked(false);
      if (Math.abs(delta) > STEP) last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [enabled]);
  return tucked;
}

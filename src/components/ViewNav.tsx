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
  return (
    <nav
      aria-label="画面の切り替え"
      data-print="hide"
      className={
        float
          ? `tabbar nav-float mx-auto max-w-[480px] lg:hidden ${tucked ? "is-tucked" : ""}`
          : "hidden lg:block"
      }
    >
      <ul className={float ? undefined : "flex gap-1"}>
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
                    ? active
                      ? "is-cur"
                      : undefined
                    : `flex min-h-tap items-center gap-2 rounded-full px-4 text-sm font-bold ${
                        active
                          ? "bg-accent-wash text-accent"
                          : "text-ink-2 hover:bg-mist hover:text-ink"
                      }`
                }
              >
                <Icon size={float ? "1em" : 18} aria-hidden />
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

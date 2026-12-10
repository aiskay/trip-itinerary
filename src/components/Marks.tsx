import { CircleQuestionMark, Globe, MapPin, X } from "lucide-react";
import { mapUrl } from "../lib/maps";
import { ACTION, ICON_ACTION } from "./classes";

/** Shown wherever data has `unconfirmed: true`. Text, not color alone, carries the meaning. */
export function Unconfirmed() {
  return (
    <span className="inline-flex items-center gap-1 rounded-sm bg-caution-wash px-2 text-xs leading-6 font-bold whitespace-nowrap text-caution">
      <CircleQuestionMark size={14} aria-hidden />
      要確認
    </span>
  );
}

/** For data with `unconfirmed: true` that the traveller should check before leaving. */
export function UnconfirmedNote() {
  return (
    <>
      <Unconfirmed />
      <span className="text-xs text-ink-2">出発前に公式情報を確認</span>
    </>
  );
}

/**
 * Opens the place in the phone's map app: a round icon, named for screen readers and tooltips.
 * On paper the search words are printed instead: an encoded map URL is unreadable.
 */
export function MapLink({ query, name }: { query: string; name: string }) {
  const label = `${name}をマップで開く`;
  return (
    <>
      <a
        href={mapUrl(query)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        title={label}
        className={`${ICON_ACTION} print:hidden`}
      >
        <MapPin size={16} aria-hidden className="text-ink-2" />
      </a>
      <span className="hidden text-sm text-ink-2 print:inline">マップで検索: {query}</span>
    </>
  );
}

/** The official website of a place or airport, in a new tab. On paper the URL is printed. */
export function SiteLink({ href, name }: { href: string; name: string }) {
  return (
    <>
      <a href={href} target="_blank" rel="noopener noreferrer" className={`${ACTION} print:hidden`}>
        <Globe size={14} aria-hidden className="text-ink-2" />
        公式サイト<span className="sr-only">（{name}）</span>
      </a>
      <span className="hidden text-sm break-all text-ink-2 print:inline">公式サイト: {href}</span>
    </>
  );
}

/** The × that removes one row of an editable list (costs, packing, vouchers). */
export function RemoveButton({
  label,
  onClick,
  className = "",
}: {
  /** What is removed, e.g. the item's name. */
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`「${label}」を削除`}
      title="削除"
      className={`hit grid size-8 place-items-center rounded-full text-ink-2 hover:bg-mist hover:text-ink ${className}`}
    >
      <X size={16} aria-hidden />
    </button>
  );
}

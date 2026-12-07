import { CircleQuestionMark, Globe, MapPin } from "lucide-react";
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

/**
 * Opens the place in the phone's map app. As a chip it reads "マップ"; as an icon it is named
 * for screen readers and tooltips. On paper the search words are printed instead: an encoded
 * map URL is unreadable.
 */
export function MapLink({
  query,
  name,
  icon = false,
}: {
  query: string;
  name: string;
  icon?: boolean;
}) {
  const label = `${name}をマップで開く`;
  return (
    <>
      <a
        href={mapUrl(query)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={icon ? label : undefined}
        title={icon ? label : undefined}
        className={`${icon ? ICON_ACTION : ACTION} print:hidden`}
      >
        <MapPin size={icon ? 16 : 14} aria-hidden className="text-accent" />
        {!icon && (
          <>
            マップ<span className="sr-only">で{name}を開く</span>
          </>
        )}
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
        <Globe size={14} aria-hidden className="text-accent" />
        公式サイト<span className="sr-only">（{name}）</span>
      </a>
      <span className="hidden text-sm break-all text-ink-2 print:inline">公式サイト: {href}</span>
    </>
  );
}

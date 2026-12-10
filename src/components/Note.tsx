import { Hourglass, Info, Smartphone, Users, WifiOff, type LucideIcon } from "lucide-react";
import type { NoteContent, NoteKind } from "../lib/sync";
import { EM } from "./kinds";

const ICON: Record<NoteKind, LucideIcon> = {
  local: Smartphone,
  shared: Users,
  offline: WifiOff,
  loading: Hourglass,
  info: Info,
};

/**
 * How the page works (where edits are saved), set apart from the trip itself: a small
 * accent-tinted icon and a short line, never a sentence in gray alone.
 */
export function Note({ kind, text, sub, className = "" }: NoteContent & { className?: string }) {
  const Icon = ICON[kind];
  return (
    <p className={`note ${className}`}>
      <span aria-hidden className="note-icon">
        <Icon size={EM} strokeWidth={2.2} />
      </span>
      <span>
        <span className="note-text">{text}</span>
        {sub && <span className="note-sub">{sub}</span>}
      </span>
    </p>
  );
}

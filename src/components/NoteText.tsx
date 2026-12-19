import type { NoteText as NoteTextData } from "../types/trip";

/**
 * A note from the data: one short paragraph, or points with one fact each.
 * The points share the look of the highlights (a small dot), so a card reads as one list style.
 */
export function NoteText({ note, className = "" }: { note: NoteTextData; className?: string }) {
  if (typeof note === "string") return <p className={className}>{note}</p>;
  return (
    <ul className={`points ${className}`}>
      {note.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

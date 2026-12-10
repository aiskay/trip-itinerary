import type { Ref } from "react";

/**
 * The box a map draws in, with a note over it while the base map is offline. Without WebGL it
 * holds the `unsupported` note instead (supportsWebGL in ./shared.ts).
 */
export function MapFrame({
  mapRef,
  webgl,
  label,
  unsupported,
  offline,
  offlineNote,
  className = "",
  noteClassName = "",
}: {
  mapRef: Ref<HTMLDivElement>;
  webgl: boolean;
  /** Accessible name of the map region. */
  label: string;
  unsupported: string;
  offline: boolean;
  offlineNote: string;
  className?: string;
  noteClassName?: string;
}) {
  if (!webgl) {
    return (
      <div className={`grid place-items-center bg-mist p-6 text-center text-ink-2 ${className}`}>
        {unsupported}
      </div>
    );
  }
  return (
    <div className={`relative bg-mist ${className}`}>
      {/* size-full, not absolute: maplibre-gl.css (unlayered) sets position: relative on it. */}
      <div ref={mapRef} role="region" aria-label={label} className="size-full" />
      {offline && (
        <p
          className={`absolute inset-x-3 bottom-3 z-[2] rounded-md bg-night px-4 py-3 text-sm text-on-night shadow-float ${noteClassName}`}
        >
          {offlineNote}
        </p>
      )}
    </div>
  );
}

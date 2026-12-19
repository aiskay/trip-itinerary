import {
  Bus,
  ChevronRight,
  CircleAlert,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudSun,
  Info,
  Sun,
  TrainFront,
  type LucideIcon,
} from "lucide-react";
import type { Note, NoteIcon, NoteRoute } from "../types/trip";
import { EM } from "./kinds";
import { Tile } from "./Tile";

const ICON: Record<NoteIcon, LucideIcon> = {
  info: Info,
  bus: Bus,
  train: TrainFront,
  weather: CloudSun,
  rain: CloudRain,
  snow: CloudSnow,
  cloud: Cloud,
  sun: Sun,
  status: CircleAlert,
};

/**
 * One block of the info view. The title sits beside its picture; what follows runs the full width
 * of the card, so a table or a route has room on a phone. Order: a short lead, rows, routes,
 * points, links.
 */
export function InfoNote({ note }: { note: Note }) {
  const links = [
    ...(note.href ? [{ href: note.href, label: note.linkLabel ?? note.href }] : []),
    ...(note.links ?? []),
  ];
  return (
    <li className="card note-card">
      <div className="note-head">
        <Tile icon={ICON[note.icon ?? "info"]} />
        <h3>{note.title}</h3>
      </div>
      {note.body && <p className="note-lead">{note.body}</p>}
      {note.rows && note.rows.length > 0 && (
        <dl className="rows note-rows">
          {note.rows.map((row) => {
            const Icon = row.icon && ICON[row.icon];
            return (
              <div key={row.term}>
                <dt>{row.term}</dt>
                <dd>
                  <span className="note-value">
                    {Icon && <Icon size={EM} aria-hidden className="note-value-icon" />}
                    {row.value}
                  </span>
                  {row.sub && <small>{row.sub}</small>}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {note.routes && note.routes.length > 0 && <Routes routes={note.routes} />}
      {note.items && note.items.length > 0 && (
        <ul className="points">
          {note.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {links.length > 0 && (
        <ul className="note-links">
          {links.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                data-print-url={link.href}
                className="more hit"
              >
                {link.label}
                <ChevronRight size="1em" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * Ways to get somewhere, each drawn as times on a line: the time, a dot on the line, the place,
 * and under it how to ride on. The status is a word on a tag ("第一候補"), and its color only repeats it.
 */
function Routes({ routes }: { routes: NoteRoute[] }) {
  return (
    <ul className="routes">
      {routes.map((route) => (
        <li key={`${route.label}${route.title}`} className={`route is-${route.tone ?? "plain"}`}>
          <p className="route-head">
            <span className="route-tag">{route.label}</span>
            <span className="route-title">{route.title}</span>
          </p>
          <ol className="route-steps">
            {route.steps.map((step, i) => (
              <li
                key={`${step.time}${step.place}`}
                className={`${step.ride ? "has-ride" : ""} ${i === route.steps.length - 1 ? "is-last" : ""}`}
              >
                <span className="route-time num">{step.time}</span>
                <span aria-hidden className="route-dot" />
                <span className="route-place">{step.place}</span>
                {step.ride && <span className="route-ride">{step.ride}</span>}
              </li>
            ))}
          </ol>
          {route.note && <p className="route-note">{route.note}</p>}
        </li>
      ))}
    </ul>
  );
}

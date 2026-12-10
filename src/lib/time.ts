import type { ClockTime, Day, Trip } from "../types/trip";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function parts(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}

/** Epoch milliseconds of `date` (YYYY-MM-DD) at the given hour, UTC. */
function utc(date: string, hour = 0) {
  const { y, m, d } = parts(date);
  return Date.UTC(y, m - 1, d, hour);
}

function weekday(date: string) {
  return WEEKDAYS[new Date(utc(date)).getUTCDay()];
}

/** "4月24日（土）" */
export function formatDate(date: string) {
  const { m, d } = parts(date);
  return `${m}月${d}日（${weekday(date)}）`;
}

/** "2026年12月1日（火）" */
export function formatYearDate(date: string) {
  return `${parts(date).y}年${formatDate(date)}`;
}

/** "4/24" and "土" separately, for compact tabs. */
export function shortDate(date: string) {
  const { m, d } = parts(date);
  return { md: `${m}/${d}`, wd: weekday(date) };
}

/** "2027年4月22日（木）〜4月30日（金）" */
export function formatRange(start: string, end: string) {
  const sameYear = parts(start).y === parts(end).y;
  return `${formatYearDate(start)}〜${sameYear ? formatDate(end) : formatYearDate(end)}`;
}

/** Whole days from date a to date b (both YYYY-MM-DD). */
export function daysBetween(a: string, b: string) {
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

/** "3日目 4月24日（土）" */
export function dayLabel(dayNumber: number, date: string) {
  return `${dayNumber}日目 ${formatDate(date)}`;
}

/**
 * Formatters are slow to build and the page asks for the same few again on every render, so
 * each one is built once: `kind` names its options.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(kind: string, locale: string, options: Intl.DateTimeFormatOptions) {
  const key = `${kind}|${locale}|${options.timeZone}`;
  let format = formatters.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, format);
  }
  return format;
}

/** Today's date (YYYY-MM-DD) as seen in the given time zone. */
export function todayIn(timeZone: string, now: number) {
  return formatter("date", "en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toMinutes(time: ClockTime) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** "10:42" in the given time zone. */
export function clockIn(timeZone: string, now: number) {
  return formatter("clock", "en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now) as ClockTime;
}

/** Minutes since local midnight in the given time zone. */
function minutesIn(timeZone: string, now: number) {
  return toMinutes(clockIn(timeZone, now));
}

/** Zone names by zone, date, locale and style: fixed for a given date, so read once. */
const zoneNames = new Map<string, string | undefined>();

/** The zone's name on `date`, read at noon UTC (still `date` from UTC−11 to UTC+11). */
function intlZoneName(
  timeZone: string,
  date: string,
  locale: string,
  style: "long" | "longOffset",
) {
  const key = `${timeZone}|${date}|${locale}|${style}`;
  if (!zoneNames.has(key)) {
    const name = formatter(style, locale, { timeZone, timeZoneName: style })
      .formatToParts(utc(date, 12))
      .find((p) => p.type === "timeZoneName")?.value;
    zoneNames.set(key, name);
  }
  return zoneNames.get(key);
}

/** UTC offset of the zone on `date`, in minutes. */
function offsetMinutes(timeZone: string, date: string) {
  const name = intlZoneName(timeZone, date, "en-US", "longOffset");
  const match = name?.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

function hoursLabel(minutes: number) {
  const h = Math.abs(minutes) / 60;
  return Number.isInteger(h) ? `${h}` : h.toFixed(1);
}

/** "UTC−5" */
export function offsetLabel(timeZone: string, date: string) {
  const off = offsetMinutes(timeZone, date);
  if (off === 0) return "UTC";
  return `UTC${off < 0 ? "−" : "+"}${hoursLabel(off)}`;
}

/** "日本より14時間遅い" / null when the zones match. */
export function differenceFromHome(timeZone: string, home: string, date: string) {
  const diff = offsetMinutes(timeZone, date) - offsetMinutes(home, date);
  if (diff === 0) return null;
  return `日本より${hoursLabel(diff)}時間${diff < 0 ? "遅い" : "早い"}`;
}

/** "アメリカ中部夏時間" — used when a stop is in a different zone from its day. */
export function zoneName(timeZone: string, date: string) {
  return intlZoneName(timeZone, date, "ja-JP", "long") ?? timeZone;
}

/** "1時間40分" */
export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}分`;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

/** Minutes since the epoch for a local wall-clock time. */
function absoluteMinutes(date: string, time: ClockTime, timeZone: string) {
  return utc(date) / 60_000 + toMinutes(time) - offsetMinutes(timeZone, date);
}

/** Real elapsed minutes between two local times in possibly different zones. */
export function elapsedMinutes(
  from: { date: string; time: ClockTime; timeZone: string },
  to: { date: string; time: ClockTime; timeZone: string },
) {
  return (
    absoluteMinutes(to.date, to.time, to.timeZone) -
    absoluteMinutes(from.date, from.time, from.timeZone)
  );
}

export type TripStatus =
  | { phase: "before"; daysLeft: number }
  | { phase: "during"; dayIndex: number }
  | { phase: "after" };

/** Where the trip stands right now, judged in each day's own time zone. */
export function tripStatus(trip: Trip, now: number): TripStatus {
  const first = trip.days[0];
  const last = trip.days[trip.days.length - 1];
  const index = trip.days.findIndex((day) => todayIn(day.timeZone, now) === day.date);
  if (index >= 0) return { phase: "during", dayIndex: index };
  const today = todayIn(first.timeZone, now);
  if (today < first.date) return { phase: "before", daysLeft: daysBetween(today, first.date) };
  if (todayIn(last.timeZone, now) > last.date) return { phase: "after" };
  // Between two listed days (e.g. a gap): treat the nearest earlier day as today.
  const earlier = trip.days.findLastIndex((day) => day.date <= todayIn(day.timeZone, now));
  return { phase: "during", dayIndex: Math.max(earlier, 0) };
}

/**
 * Index of the first timed stop that has not started yet, for the "いま" marker.
 * Returns entries.length when every stop is past, -1 when the day is not today.
 */
export function nextEntryIndex(day: Day, now: number) {
  if (todayIn(day.timeZone, now) !== day.date) return -1;
  const index = day.entries.findIndex(
    (entry) =>
      entry.kind === "stop" &&
      entry.time !== undefined &&
      toMinutes(entry.time) > minutesIn(entry.timeZone ?? day.timeZone, now),
  );
  return index === -1 ? day.entries.length : index;
}

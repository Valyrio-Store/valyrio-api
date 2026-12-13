/**
 * Day boundaries in the store's own time zone (America/Managua by default).
 * Orders placed at 8 pm in Nicaragua are already "tomorrow" in UTC, so reports
 * and date filters must not use UTC days.
 */

const partsOf = (date: Date, timeZone: string): Record<string, number> => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const result: Record<string, number> = {};
  for (const part of parts) if (part.type !== "literal") result[part.type] = Number(part.value);
  return result;
};

/** Milliseconds the zone is ahead of UTC at the given instant (negative for the Americas). */
export function zoneOffsetMs(date: Date, timeZone: string): number {
  const p = partsOf(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Local calendar date as `YYYY-MM-DD`. */
export function localDateKey(date: Date, timeZone: string): string {
  const p = partsOf(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** The instant at which the local day containing `date` starts. */
export function startOfLocalDay(date: Date, timeZone: string): Date {
  const p = partsOf(date, timeZone);
  const localMidnightAsUtc = Date.UTC(p.year, p.month - 1, p.day);
  // Offsets are fixed in Nicaragua; for zones with DST this is right except in the hour of the switch.
  return new Date(localMidnightAsUtc - zoneOffsetMs(new Date(localMidnightAsUtc), timeZone));
}

/** Parses `YYYY-MM-DD` as the start of that day in the store's zone. */
export function parseLocalDate(value: string, timeZone: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return startOfLocalDay(new Date(Date.UTC(year, month - 1, day, 12)), timeZone);
}

export const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * 86_400_000);

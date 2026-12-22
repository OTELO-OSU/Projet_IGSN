const MINUTE = 60_000;

const GMT_OFFSET = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/;

const offsetMinutesAt = (instant: number, timeZone: string): number => {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  })
    .formatToParts(instant)
    .find(({ type }) => type === "timeZoneName")?.value;
  const [, sign, hours, minutes] = GMT_OFFSET.exec(name ?? "") ?? [];
  if (sign == null) return 0;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
};

const formatOffset = (offsetMinutes: number): string => {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absolute = Math.abs(offsetMinutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, "0");
  const minutes = String(absolute % 60).padStart(2, "0");
  return `${sign}${hours}:${minutes}`;
};

// A wall-clock time (YYYY-MM-DDThh:mm) read in its IANA time zone, written
// with the UTC offset that zone had on that date, summer time included.
export function toOffsetDateTime(
  localDateTime: string,
  timeZone: string,
): string {
  const wallClock = Date.parse(`${localDateTime}:00Z`);
  const instant = wallClock - offsetMinutesAt(wallClock, timeZone) * MINUTE;
  return `${localDateTime}${formatOffset(offsetMinutesAt(instant, timeZone))}`;
}

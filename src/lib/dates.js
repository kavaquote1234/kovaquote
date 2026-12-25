const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Hawaii is the last US time zone to finish a calendar day. When the owner has
// not chosen a zone, a valid-until date stays open until that day has ended
// there, so a business west of Eastern does not lose the last hours of the day.
export const UNSET_EXPIRY_TIME_ZONE = "Pacific/Honolulu";
export const DEFAULT_BUSINESS_TIME_ZONE = UNSET_EXPIRY_TIME_ZONE;

export const BUSINESS_TIME_ZONES = [
  ["America/New_York", "Eastern Time"],
  ["America/Chicago", "Central Time"],
  ["America/Denver", "Mountain Time"],
  ["America/Phoenix", "Arizona Time"],
  ["America/Los_Angeles", "Pacific Time"],
  ["America/Anchorage", "Alaska Time"],
  ["Pacific/Honolulu", "Hawaii Time"],
  ["America/Puerto_Rico", "Atlantic Time"],
  ["UTC", "UTC"],
];

export function isoDateParts(value) {
  const raw = String(value || "").trim();
  const match = raw.match(ISO_DATE);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return null;
  return { year, month, day, iso: `${match[1]}-${match[2]}-${match[3]}` };
}

export function isSupportedTimeZone(value) {
  const zone = String(value || "").trim();
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeZone(value) {
  const zone = String(value || "").trim();
  if (isSupportedTimeZone(zone)) return zone;
  return DEFAULT_BUSINESS_TIME_ZONE;
}

export function timeZoneLabel(value) {
  const zone = String(value || "").trim();
  return BUSINESS_TIME_ZONES.find(([id]) => id === zone)?.[1] || zone;
}

export function expiryTimeZone(source = {}) {
  if (!source?.timezone_confirmed) return UNSET_EXPIRY_TIME_ZONE;
  return normalizeTimeZone(source.timezone);
}

export function validUntilZoneNote(source = {}, { expired = false } = {}) {
  if (!source?.timezone_confirmed) {
    if (expired) {
      return "No time zone is set. This date ended after that day finished in every US time zone.";
    }
    return "No time zone is set, so this date stays open through the end of that day in every US time zone.";
  }
  return `Ends at midnight ${timeZoneLabel(normalizeTimeZone(source.timezone))}.`;
}

export function calendarDateInTimeZone(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const pick = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

export function addCalendarDays(isoDate, days) {
  const parts = isoDateParts(isoDate);
  if (!parts) return "";
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return shifted.toISOString().slice(0, 10);
}

// A valid-until value is a calendar date. It stays open through that date in the
// business time zone, and expires when the next calendar day starts there.
export function validUntilHasPassed(value, now = new Date(), timeZone = DEFAULT_BUSINESS_TIME_ZONE) {
  const parts = isoDateParts(value);
  if (!parts) return false;
  return calendarDateInTimeZone(timeZone, now) > parts.iso;
}

export function daysUntilValidUntil(value, now = new Date(), timeZone = DEFAULT_BUSINESS_TIME_ZONE) {
  const parts = isoDateParts(value);
  if (!parts) return null;
  const valid = Date.UTC(parts.year, parts.month - 1, parts.day);
  const todayParts = isoDateParts(calendarDateInTimeZone(timeZone, now));
  const today = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
  return Math.round((valid - today) / 86400000);
}

export function estimateApprovalOpen(estimate, now = new Date(), timeZone = expiryTimeZone(estimate)) {
  if (!estimate) return false;
  if (estimate.status !== "sent" && estimate.status !== "changes_requested") return false;
  return !validUntilHasPassed(estimate.valid_until, now, timeZone);
}

function zonedLocalToUtcMs(year, month, day, hour, minute, second, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const wanted = Date.UTC(year, month - 1, day, hour, minute, second);
  let ms = wanted;
  for (let i = 0; i < 4; i++) {
    const parts = formatter.formatToParts(new Date(ms));
    const pick = (type) => Number(parts.find((part) => part.type === type)?.value || 0);
    const got = Date.UTC(pick("year"), pick("month") - 1, pick("day"), pick("hour"), pick("minute"), pick("second"));
    const delta = wanted - got;
    if (delta === 0) break;
    ms += delta;
  }
  return ms;
}

// Free-plan months follow the confirmed business time zone. With no zone set,
// keep the historical UTC month boundary.
export function monthStartIso(source = {}, now = new Date()) {
  if (!source?.timezone_confirmed) {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  }
  const zone = normalizeTimeZone(source.timezone);
  const today = calendarDateInTimeZone(zone, now);
  const [year, month] = today.split("-").map(Number);
  return new Date(zonedLocalToUtcMs(year, month, 1, 0, 0, 0, zone)).toISOString();
}

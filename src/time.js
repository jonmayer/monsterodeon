/*
  Time-zone helpers for movie start times.

  A start time is stored as an absolute instant plus the IANA zone the
  user chose. Share and import use that instant so two people in different
  zones still start the movie at the same moment.
*/

/** Browser zone, or UTC when the browser does not report one. */
export function localTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Use a saved zone when it is valid; otherwise use this browser's local zone. */
export function defaultTimeZone(timeZone) {
  return isValidTimeZone(timeZone) ? timeZone : localTimeZone();
}

/** Local zone first, then the rest of the zones this browser knows. */
export function listTimeZones() {
  const local = localTimeZone();
  const zones = typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : ["UTC"];
  return [local, ...zones.filter((zone) => zone !== local)];
}

export function isValidTimeZone(timeZone) {
  try {
    Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return Boolean(timeZone);
  } catch {
    return false;
  }
}

function pad(value) {
  return String(value).padStart(2, "0");
}

/** Wall-clock parts for an instant in one IANA zone. */
export function utcMsToZonedParts(ms, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(value.year),
    month: Number(value.month),
    day: Number(value.day),
    hour: Number(value.hour),
    minute: Number(value.minute),
    second: Number(value.second),
  };
}

function partsMatch(parts, wanted) {
  return parts.year === wanted.year
    && parts.month === wanted.month
    && parts.day === wanted.day
    && parts.hour === wanted.hour
    && parts.minute === wanted.minute
    && parts.second === wanted.second;
}

/**
 * Convert a wall-clock time in an IANA zone to UTC milliseconds.
 * Returns null when that local time does not exist, such as a DST gap.
 */
export function zonedWallTimeToUtcMs(wanted, timeZone) {
  if (!isValidTimeZone(timeZone)) return null;
  const target = Date.UTC(
    wanted.year,
    wanted.month - 1,
    wanted.day,
    wanted.hour,
    wanted.minute,
    wanted.second,
  );
  let utc = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const shown = utcMsToZonedParts(utc, timeZone);
    const shownAsUtc = Date.UTC(
      shown.year,
      shown.month - 1,
      shown.day,
      shown.hour,
      shown.minute,
      shown.second,
    );
    const delta = target - shownAsUtc;
    if (delta === 0) break;
    utc += delta;
  }
  return partsMatch(utcMsToZonedParts(utc, timeZone), wanted) ? utc : null;
}

/** Format an instant as YYYY-MM-DD and HH:MM in one zone. */
export function formatZonedStart(ms, timeZone) {
  const parts = utcMsToZonedParts(ms, timeZone);
  return {
    date: `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`,
    time: `${pad(parts.hour)}:${pad(parts.minute)}`,
    hour: pad(parts.hour),
    minute: pad(parts.minute),
    second: pad(parts.second),
  };
}

/**
 * Parse a typed clock time. Accepts am/pm times such as "9:00pm" and
 * "9pm", and 24-hour times such as "2100" and "21:00".
 * Returns null when the text is not a usable hour and minute.
 */
export function parseClockTime(value) {
  const text = String(value || "").trim().toLowerCase().replace(/\./g, "");
  if (!text) return null;

  const ampm = text.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])m$/);
  if (ampm) {
    let hour = Number(ampm[1]);
    const minute = ampm[2] === undefined ? 0 : Number(ampm[2]);
    if (hour < 1 || hour > 12 || minute > 59) return null;
    if (ampm[3] === "a") hour = hour === 12 ? 0 : hour;
    else hour = hour === 12 ? 12 : hour + 12;
    return { hour, minute };
  }

  const colon = text.match(/^(\d{1,2}):(\d{2})$/);
  if (colon) {
    const hour = Number(colon[1]);
    const minute = Number(colon[2]);
    if (hour > 23 || minute > 59) return null;
    return { hour, minute };
  }

  const compact = text.match(/^(\d{3,4})$/);
  if (compact) {
    const digits = compact[1].padStart(4, "0");
    const hour = Number(digits.slice(0, 2));
    const minute = Number(digits.slice(2));
    if (hour > 23 || minute > 59) return null;
    return { hour, minute };
  }

  return null;
}

/** Show a clock time as "9:00 pm", matching the start-time field hint. */
export function formatClockTime(hour, minute) {
  const suffix = hour >= 12 ? "pm" : "am";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${pad(minute)} ${suffix}`;
}

/** Short offset label such as UTC-08:00 for the chosen zone and date. */
export function formatZoneOffset(ms, timeZone) {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(ms)).find((part) => part.type === "timeZoneName");
  return (name?.value || "").replace("GMT", "UTC");
}

/** Parse a stored or shared instant. Returns null when the value is unusable. */
export function parseStartAt(value) {
  const ms = Date.parse(String(value || ""));
  return Number.isFinite(ms) ? ms : null;
}

/** Accept only a UTC instant such as 2026-12-31T01:00:00.000Z. */
export function parseStrictIsoInstant(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fraction = match[7] || "0";
  const ms = Number(fraction.padEnd(3, "0"));
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second, ms));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second ||
    date.getUTCMilliseconds() !== ms
  ) {
    return null;
  }
  return date.getTime();
}

/**
 * Read startTime plus timeZone from a share.
 * startAt, when present, is the absolute instant and wins.
 * A shared startAt must be a strict UTC instant.
 */
export function parseSharedStart(fields) {
  const timeZone = String(fields.timeZone || "").trim();
  const rawStartAt = String(fields.startAt || "").trim();
  if (rawStartAt) {
    const startAt = parseStrictIsoInstant(rawStartAt);
    if (startAt === null) return { startAt: "", timeZone: "" };
    return {
      startAt: new Date(startAt).toISOString(),
      timeZone: isValidTimeZone(timeZone) ? timeZone : "UTC",
    };
  }

  const match = String(fields.startTime || "").trim().match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match || !isValidTimeZone(timeZone)) return { startAt: "", timeZone: "" };

  const ms = zonedWallTimeToUtcMs({
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] || 0),
  }, timeZone);
  if (ms === null) return { startAt: "", timeZone: "" };
  return { startAt: new Date(ms).toISOString(), timeZone };
}

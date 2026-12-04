const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse a YYYY-MM-DD string into a local Date at noon to avoid DST/UTC day-boundary shifts.
 */
export function parseLocalDate(dateStr: string): Date | null {
  if (!DATE_PATTERN.test(dateStr)) {
    return null;
  }
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/**
 * Format a YYYY-MM-DD date string accurately in the user's selected calendar day.
 */
export function formatLocalDate(
  dateStr: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }
): string {
  const date = parseLocalDate(dateStr);
  if (!date) {
    return "Select date";
  }
  return new Intl.DateTimeFormat("en-IN", options).format(date);
}

/**
 * Add days to a YYYY-MM-DD string and return a YYYY-MM-DD string without UTC drift.
 */
export function addDaysToDateString(dateStr: string, offsetDays: number): string {
  const date = parseLocalDate(dateStr);
  if (!date) {
    return dateStr;
  }
  const next = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + offsetDays,
    12,
    0,
    0,
    0
  );
  return formatToInputDate(next);
}

export function formatToInputDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateString(): string {
  return formatToInputDate(new Date());
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

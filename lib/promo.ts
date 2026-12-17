export function isPromoActive(now: Date = new Date()): boolean {
  const startDate = process.env.PROMO_START_DATE?.trim();
  const endDate = process.env.PROMO_END_DATE?.trim();

  if (!startDate || !endDate) return false;

  const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoDatePattern.test(startDate) || !isoDatePattern.test(endDate)) {
    return false;
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const today = `${values.year}-${values.month}-${values.day}`;

  return today >= startDate && today <= endDate;
}

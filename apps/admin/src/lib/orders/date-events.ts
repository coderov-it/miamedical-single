/**
 * Dates as superuser changes write them: days are `YYYY-MM-DD` (comma-joined when
 * the lines differ), a rental period is `start → end`, and a payment deadline is
 * `YYYY-MM-DD HH:MM` in Italian time.
 */
import { formatDate, formatDateTime, orDash } from '#lib/format.ts';

export const DATE_EVENT_FIELDS = ['rentalDates', 'paymentDeadline'];

export function formatDays(text: string): string {
  return text.split(', ').map(formatDate).join(', ');
}

export function dateEventValue(field: string, value: string | null): string {
  if (!value) return orDash(value);
  if (field === 'paymentDeadline') return formatDateTime(value);
  return value.split(' → ').map(formatDays).join(' – ');
}

import { isToday, subDays, startOfMonth, endOfMonth, parseISO } from 'date-fns';

export type DateRangeOption = 'all_time' | 'today' | 'last_7_days' | 'last_30_days' | 'this_month';

export const DATE_RANGE_OPTIONS: { value: DateRangeOption; label: string }[] = [
  { value: 'all_time', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
];

export function matchesDateRange(dateString: string | null | undefined, range: string): boolean {
  if (!range || range === 'all_time') return true;
  if (!dateString) return false;

  try {
    const date = typeof dateString === 'string' ? parseISO(dateString) : new Date(dateString);
    if (isNaN(date.getTime())) return true;
    const now = new Date();

    if (range === 'today') {
      return isToday(date);
    }
    if (range === 'last_7_days') {
      return date >= subDays(now, 7);
    }
    if (range === 'last_30_days') {
      return date >= subDays(now, 30);
    }
    if (range === 'this_month') {
      return date >= startOfMonth(now) && date <= endOfMonth(now);
    }
  } catch {
    return true;
  }

  return true;
}

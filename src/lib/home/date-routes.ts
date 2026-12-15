import { shiftDayKey } from '@/lib/home/model';

const INDEX_DAYS = 14;

export function isHomeDateKey(value: string): boolean {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function canShowHomeDate(date: string, today: string): boolean {
  return isHomeDateKey(date) && date <= shiftDayKey(today, INDEX_DAYS);
}

export function isHomeDateIndexable(date: string, today: string, hasFixtures: boolean): boolean {
  return (
    hasFixtures &&
    date !== today &&
    canShowHomeDate(date, today) &&
    date >= shiftDayKey(today, -INDEX_DAYS)
  );
}

export function homeDateHref(locale: string, date: string): string {
  return `/${locale}/matches/${date}`;
}

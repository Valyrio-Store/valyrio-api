export interface SalePoint {
  createdAt: Date;
  total: number;
}

export interface SalesBucket {
  period: string;
  total: number;
  orders: number;
}

export interface SalesSummary {
  daily: SalesBucket[];
  weekly: SalesBucket[];
  monthly: SalesBucket[];
  dailyTotal: number;
  weeklyTotal: number;
  monthlyTotal: number;
  allTimeTotal: number;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;
const pad = (value: number): string => String(value).padStart(2, "0");

export const dayKey = (date: Date): string => date.toISOString().slice(0, 10);
export const monthKey = (date: Date): string => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;

/** ISO 8601 week, e.g. `2026-W50`. */
export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNumber = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad(week)}`;
}

export function groupSales(points: SalePoint[], keyOf: (date: Date) => string): SalesBucket[] {
  const buckets = new Map<string, SalesBucket>();
  for (const point of points) {
    const period = keyOf(point.createdAt);
    const bucket = buckets.get(period) ?? { period, total: 0, orders: 0 };
    bucket.total += point.total;
    bucket.orders += 1;
    buckets.set(period, bucket);
  }
  return [...buckets.values()]
    .map((bucket) => ({ ...bucket, total: round2(bucket.total) }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

export const sumBuckets = (buckets: SalesBucket[]): number =>
  round2(buckets.reduce((sum, bucket) => sum + bucket.total, 0));

export const startOfUtcDay = (date: Date): Date =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

export const addUtcDays = (date: Date, days: number): Date => new Date(date.getTime() + days * 86_400_000);

import { round2 } from "../../../shared/domain/money";
import { localDateKey } from "../../../shared/domain/store-time";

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
  /** Every amount is in córdobas. */
  currency: "NIO";
  daily: SalesBucket[];
  weekly: SalesBucket[];
  monthly: SalesBucket[];
  dailyTotal: number;
  weeklyTotal: number;
  monthlyTotal: number;
  allTimeTotal: number;
}

/** Local day as `YYYY-MM-DD`. */
export const dayKey = (date: Date, timeZone: string): string => localDateKey(date, timeZone);

export const monthKey = (date: Date, timeZone: string): string => localDateKey(date, timeZone).slice(0, 7);

/** ISO 8601 week of the local day, e.g. `2026-W50`. */
export function isoWeekKey(date: Date, timeZone: string): string {
  const [year, month, day] = localDateKey(date, timeZone).split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  const dayNumber = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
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

export const sumBuckets = (buckets: SalesBucket[]): number => round2(buckets.reduce((sum, bucket) => sum + bucket.total, 0));

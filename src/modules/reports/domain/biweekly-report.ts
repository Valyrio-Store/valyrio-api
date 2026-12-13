import { round2 } from "../../../shared/domain/money";
import { addDays, startOfLocalDay } from "../../../shared/domain/store-time";
import { dayKey, SalePoint } from "./sales-stats";

export interface ReportOrderItem {
  productName: string;
  quantity: number;
  /** Share of the order total, in córdobas. */
  subtotalNio: number;
}

export interface ReportOrder extends SalePoint {
  items: ReportOrderItem[];
}

export interface ProductBreakdown {
  productName: string;
  quantitySold: number;
  totalAmount: number;
  percentage: number;
}

export interface DailySalesEntry {
  date: Date;
  totalSales: number;
}

export interface BiweeklyReport {
  id: number;
  code: string;
  currency: string;
  generatedAt: Date;
  from: Date;
  to: Date;
  totalSales: number;
  unitsSold: number;
  ordersProcessed: number;
  dailyAverage: number;
  dailySales: DailySalesEntry[];
  productBreakdown: ProductBreakdown[];
}

export type NewBiweeklyReport = Omit<BiweeklyReport, "id" | "generatedAt"> & { userId: number };

export const REPORT_DAYS = 15;

/** The report window: the last 15 days of the store's time zone, today included. */
export function reportWindow(now: Date, timeZone: string): { from: Date; to: Date; end: Date } {
  const to = startOfLocalDay(now, timeZone);
  return { from: addDays(to, -(REPORT_DAYS - 1)), to, end: addDays(to, 1) };
}

export function buildReport(
  orders: ReportOrder[],
  window: { from: Date; to: Date },
  code: string,
  userId: number,
  timeZone: string,
): NewBiweeklyReport {
  const totalSales = round2(orders.reduce((sum, order) => sum + order.total, 0));
  const unitsSold = orders.reduce((sum, order) => sum + order.items.reduce((s, item) => s + item.quantity, 0), 0);

  const daily = new Map<string, number>();
  for (const order of orders) {
    const key = dayKey(order.createdAt, timeZone);
    daily.set(key, (daily.get(key) ?? 0) + order.total);
  }

  const products = new Map<string, { quantity: number; amount: number }>();
  for (const order of orders) {
    for (const item of order.items) {
      const entry = products.get(item.productName) ?? { quantity: 0, amount: 0 };
      entry.quantity += item.quantity;
      entry.amount += item.subtotalNio;
      products.set(item.productName, entry);
    }
  }

  return {
    userId,
    code,
    currency: "NIO",
    from: window.from,
    to: window.to,
    totalSales,
    unitsSold,
    ordersProcessed: orders.length,
    dailyAverage: round2(totalSales / REPORT_DAYS),
    dailySales: [...daily.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, total]) => ({ date: new Date(date), totalSales: round2(total) })),
    productBreakdown: [...products.entries()]
      .map(([productName, { quantity, amount }]) => ({
        productName,
        quantitySold: quantity,
        totalAmount: round2(amount),
        percentage: unitsSold > 0 ? round2((quantity / unitsSold) * 100) : 0,
      }))
      .sort((a, b) => b.quantitySold - a.quantitySold),
  };
}

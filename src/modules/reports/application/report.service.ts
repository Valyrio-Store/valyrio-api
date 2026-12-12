import { buildReport, BiweeklyReport, reportWindow } from "../domain/biweekly-report";
import { ReportRepository } from "../domain/report.repository";
import {
  addUtcDays,
  dayKey,
  groupSales,
  isoWeekKey,
  monthKey,
  SalesSummary,
  startOfUtcDay,
  sumBuckets,
} from "../domain/sales-stats";

export class ReportService {
  constructor(
    private readonly reports: ReportRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async salesSummary(): Promise<SalesSummary> {
    const today = startOfUtcDay(this.now());
    const lastYear = new Date(today);
    lastYear.setUTCFullYear(lastYear.getUTCFullYear() - 1);

    const [yearSales, allTimeTotal] = await Promise.all([this.reports.listSalesSince(lastYear), this.reports.totalSales()]);

    const since = (days: number) => addUtcDays(today, -days);
    const daily = groupSales(
      yearSales.filter((sale) => sale.createdAt >= since(30)),
      dayKey,
    );
    const weekly = groupSales(
      yearSales.filter((sale) => sale.createdAt >= since(28)),
      isoWeekKey,
    );
    const monthly = groupSales(yearSales, monthKey);

    return {
      daily,
      weekly,
      monthly,
      dailyTotal: sumBuckets(daily),
      weeklyTotal: sumBuckets(weekly),
      monthlyTotal: sumBuckets(monthly),
      allTimeTotal,
    };
  }

  /** Generates the report for the last 15 days, or returns the one already generated today. */
  async generateBiweekly(userId: number): Promise<{ report: BiweeklyReport; created: boolean }> {
    const now = this.now();
    const window = reportWindow(now);

    const existing = await this.reports.findReport(window.from, window.to);
    if (existing) return { report: existing, created: false };

    const orders = await this.reports.listOrdersBetween(window.from, window.end);
    const report = await this.reports.saveReport(buildReport(orders, window, `RQ-${now.getTime()}`, userId));
    return { report, created: true };
  }
}

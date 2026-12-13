import { addDays, startOfLocalDay } from "../../../shared/domain/store-time";
import { buildReport, BiweeklyReport, reportWindow } from "../domain/biweekly-report";
import { ReportRepository } from "../domain/report.repository";
import { dayKey, groupSales, isoWeekKey, monthKey, SalesSummary, sumBuckets } from "../domain/sales-stats";

export class ReportService {
  constructor(
    private readonly reports: ReportRepository,
    private readonly timeZone: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Sales of paid, non-cancelled orders, in córdobas, by local day, week and month. */
  async salesSummary(): Promise<SalesSummary> {
    const tz = this.timeZone;
    const today = startOfLocalDay(this.now(), tz);
    const since = (days: number) => addDays(today, -days);

    const [yearSales, allTimeTotal] = await Promise.all([this.reports.listSalesSince(since(365)), this.reports.totalSales()]);

    const daily = groupSales(
      yearSales.filter((sale) => sale.createdAt >= since(30)),
      (date) => dayKey(date, tz),
    );
    const weekly = groupSales(
      yearSales.filter((sale) => sale.createdAt >= since(28)),
      (date) => isoWeekKey(date, tz),
    );
    const monthly = groupSales(yearSales, (date) => monthKey(date, tz));

    return {
      currency: "NIO",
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
    const window = reportWindow(now, this.timeZone);

    const existing = await this.reports.findReport(window.from, window.to);
    if (existing) return { report: existing, created: false };

    const orders = await this.reports.listOrdersBetween(window.from, window.end);
    const report = await this.reports.saveReport(buildReport(orders, window, `RQ-${now.getTime()}`, userId, this.timeZone));
    return { report, created: true };
  }
}

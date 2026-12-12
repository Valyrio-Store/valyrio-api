import { Prisma, PrismaClient } from "@prisma/client";
import { BiweeklyReport, NewBiweeklyReport, ReportOrder } from "../domain/biweekly-report";
import { ReportRepository } from "../domain/report.repository";
import { SalePoint } from "../domain/sales-stats";

const reportInclude = {
  dailySales: { orderBy: { date: "asc" } },
  productBreakdown: { orderBy: { quantitySold: "desc" } },
} satisfies Prisma.BiweeklyReportInclude;

type ReportRecord = Prisma.BiweeklyReportGetPayload<{ include: typeof reportInclude }>;

const toReport = (record: ReportRecord): BiweeklyReport => ({
  id: record.id,
  code: record.code,
  generatedAt: record.generatedAt,
  from: record.from,
  to: record.to,
  totalSales: record.totalSales,
  unitsSold: record.unitsSold,
  ordersProcessed: record.ordersProcessed,
  dailyAverage: record.dailyAverage,
  dailySales: record.dailySales.map((day) => ({ date: day.date, totalSales: day.totalSales })),
  productBreakdown: record.productBreakdown.map((product) => ({
    productName: product.productName,
    quantitySold: product.quantitySold,
    totalAmount: product.totalAmount,
    percentage: product.percentage,
  })),
});

export class PrismaReportRepository implements ReportRepository {
  constructor(private readonly db: PrismaClient) {}

  listSalesSince(since: Date): Promise<SalePoint[]> {
    return this.db.order.findMany({
      where: { createdAt: { gte: since } },
      select: { createdAt: true, total: true },
    });
  }

  async totalSales(): Promise<number> {
    const result = await this.db.order.aggregate({ _sum: { total: true } });
    return result._sum.total ?? 0;
  }

  async listOrdersBetween(start: Date, endExclusive: Date): Promise<ReportOrder[]> {
    const orders = await this.db.order.findMany({
      where: { createdAt: { gte: start, lt: endExclusive } },
      select: {
        createdAt: true,
        total: true,
        items: { select: { quantity: true, subtotalUsd: true, product: { select: { name: true } } } },
      },
    });
    return orders.map((order) => ({
      createdAt: order.createdAt,
      total: order.total,
      items: order.items.map((item) => ({
        productName: item.product.name,
        quantity: item.quantity,
        subtotalUsd: item.subtotalUsd,
      })),
    }));
  }

  async findReport(from: Date, to: Date): Promise<BiweeklyReport | null> {
    const record = await this.db.biweeklyReport.findFirst({ where: { from, to }, include: reportInclude });
    return record && toReport(record);
  }

  async saveReport(report: NewBiweeklyReport): Promise<BiweeklyReport> {
    const record = await this.db.biweeklyReport.create({
      data: {
        code: report.code,
        from: report.from,
        to: report.to,
        userId: report.userId,
        totalSales: report.totalSales,
        unitsSold: report.unitsSold,
        ordersProcessed: report.ordersProcessed,
        dailyAverage: report.dailyAverage,
        dailySales: { create: report.dailySales },
        productBreakdown: { create: report.productBreakdown },
      },
      include: reportInclude,
    });
    return toReport(record);
  }
}

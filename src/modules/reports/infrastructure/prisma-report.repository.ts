import { Prisma, PrismaClient } from "@prisma/client";
import { BiweeklyReport, NewBiweeklyReport, ReportOrder } from "../domain/biweekly-report";
import { ReportRepository } from "../domain/report.repository";
import { SalePoint } from "../domain/sales-stats";
import { PAID_STATUSES } from "../../orders/domain/order";

const reportInclude = {
  dailySales: { orderBy: { date: "asc" } },
  productBreakdown: { orderBy: { quantitySold: "desc" } },
} satisfies Prisma.BiweeklyReportInclude;

type ReportRecord = Prisma.BiweeklyReportGetPayload<{ include: typeof reportInclude }>;

const toReport = (record: ReportRecord): BiweeklyReport => ({
  id: record.id,
  code: record.code,
  currency: record.currency,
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

  async listSalesSince(since: Date): Promise<SalePoint[]> {
    const orders = await this.db.order.findMany({
      where: { status: { in: PAID_STATUSES }, paidAt: { gte: since } },
      select: { paidAt: true, totalNio: true },
    });
    return orders.map((order) => ({ createdAt: order.paidAt as Date, total: order.totalNio.toNumber() }));
  }

  async totalSales(): Promise<number> {
    const result = await this.db.order.aggregate({
      where: { status: { in: PAID_STATUSES } },
      _sum: { totalNio: true },
    });
    return result._sum.totalNio?.toNumber() ?? 0;
  }

  async listOrdersBetween(start: Date, endExclusive: Date): Promise<ReportOrder[]> {
    const orders = await this.db.order.findMany({
      where: { status: { in: PAID_STATUSES }, paidAt: { gte: start, lt: endExclusive } },
      select: {
        paidAt: true,
        total: true,
        totalNio: true,
        items: { select: { quantity: true, subtotal: true, product: { select: { name: true } } } },
      },
    });
    return orders.map((order) => {
      // Lines are priced in the charged currency; scale them to córdobas with the order's own ratio.
      const ratio = order.total.toNumber() > 0 ? order.totalNio.toNumber() / order.total.toNumber() : 0;
      return {
        createdAt: order.paidAt as Date,
        total: order.totalNio.toNumber(),
        items: order.items.map((item) => ({
          productName: item.product.name,
          quantity: item.quantity,
          subtotalNio: item.subtotal.toNumber() * ratio,
        })),
      };
    });
  }

  async findReport(from: Date, to: Date): Promise<BiweeklyReport | null> {
    const record = await this.db.biweeklyReport.findFirst({ where: { from, to }, include: reportInclude });
    return record && toReport(record);
  }

  async saveReport(report: NewBiweeklyReport): Promise<BiweeklyReport> {
    const record = await this.db.biweeklyReport.create({
      data: {
        code: report.code,
        currency: report.currency,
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

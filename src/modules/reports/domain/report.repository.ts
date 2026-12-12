import { BiweeklyReport, NewBiweeklyReport, ReportOrder } from "./biweekly-report";
import { SalePoint } from "./sales-stats";

export interface ReportRepository {
  listSalesSince(since: Date): Promise<SalePoint[]>;
  totalSales(): Promise<number>;
  listOrdersBetween(start: Date, endExclusive: Date): Promise<ReportOrder[]>;
  findReport(from: Date, to: Date): Promise<BiweeklyReport | null>;
  saveReport(report: NewBiweeklyReport): Promise<BiweeklyReport>;
}

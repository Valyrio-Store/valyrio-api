import { Request, Response } from "express";
import { currentUser } from "../../../shared/http/request";
import { ReportService } from "../application/report.service";

export class ReportController {
  constructor(private readonly reports: ReportService) {}

  salesSummary = async (_req: Request, res: Response) => {
    res.json({ data: await this.reports.salesSummary() });
  };

  generateBiweekly = async (req: Request, res: Response) => {
    const { report, created } = await this.reports.generateBiweekly(currentUser(req).id);
    res.status(created ? 201 : 200).json({ data: report });
  };
}

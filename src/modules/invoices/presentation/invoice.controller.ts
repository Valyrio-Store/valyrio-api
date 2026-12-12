import { Request, Response } from "express";
import { currentUser } from "../../../shared/http/request";
import { InvoiceService } from "../application/invoice.service";

export class InvoiceController {
  constructor(private readonly invoices: InvoiceService) {}

  listForUser = async (req: Request, res: Response) => {
    res.json({ data: await this.invoices.listForUser(currentUser(req), Number(req.params.userId)) });
  };

  getById = async (req: Request, res: Response) => {
    res.json({ data: await this.invoices.getById(currentUser(req), Number(req.params.id)) });
  };
}

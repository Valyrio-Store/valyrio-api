import { Request, Response } from "express";
import { currentUser } from "../../../shared/http/request";
import { OrderService } from "../application/order.service";

export class OrderController {
  constructor(private readonly orders: OrderService) {}

  list = async (_req: Request, res: Response) => {
    res.json({ data: await this.orders.listAll() });
  };

  listForUser = async (req: Request, res: Response) => {
    res.json({ data: await this.orders.listForUser(currentUser(req), Number(req.params.userId)) });
  };
}

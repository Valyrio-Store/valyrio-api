import { Request, Response } from "express";
import { currentUser } from "../../../shared/http/request";
import { CheckoutService } from "../application/checkout.service";

export class PaymentController {
  constructor(private readonly checkout: CheckoutService) {}

  create = async (req: Request, res: Response) => {
    const order = await this.checkout.createPayment(currentUser(req).id);
    res.status(201).json({ data: order });
  };

  capture = async (req: Request, res: Response) => {
    const placed = await this.checkout.capturePayment(currentUser(req).id, req.params.paypalOrderId);
    res.status(201).json({ data: placed });
  };
}

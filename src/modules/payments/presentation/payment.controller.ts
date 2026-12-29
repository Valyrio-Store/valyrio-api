import { Request, Response } from "express";
import { currentUser } from "../../../shared/http/request";
import { PayPalCheckoutService } from "../application/paypal-checkout.service";

export class PaymentController {
  constructor(private readonly checkout: PayPalCheckoutService) {}

  create = async (req: Request, res: Response) => {
    const order = await this.checkout.createPayment(currentUser(req).id, req.body.delivery, req.body.dedication);
    res.status(201).json({ data: order });
  };

  capture = async (req: Request, res: Response) => {
    const order = await this.checkout.capturePayment(currentUser(req).id, req.params.paypalOrderId);
    res.status(201).location(`${req.baseUrl}/orders/${order.id}`).json({ data: order });
  };
}

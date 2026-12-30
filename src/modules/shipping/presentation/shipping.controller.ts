import { Request, Response } from "express";
import { ShippingService } from "../application/shipping.service";

export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  listAvailable = async (_req: Request, res: Response) => {
    res.json({ data: await this.shipping.listAvailable() });
  };

  listRoutes = async (_req: Request, res: Response) => {
    res.json({ data: await this.shipping.listRoutes() });
  };

  listAll = async (_req: Request, res: Response) => {
    res.json({ data: await this.shipping.listAll() });
  };

  create = async (req: Request, res: Response) => {
    const zone = await this.shipping.create(req.body);
    res.status(201).location(`${req.baseUrl}/admin/shipping-zones/${zone.id}`).json({ data: zone });
  };

  update = async (req: Request, res: Response) => {
    res.json({ data: await this.shipping.update(Number(req.params.id), req.body) });
  };

  remove = async (req: Request, res: Response) => {
    await this.shipping.remove(Number(req.params.id));
    res.status(204).end();
  };
}

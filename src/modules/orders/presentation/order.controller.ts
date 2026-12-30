import { Request, Response } from "express";
import { currentUser } from "../../../shared/http/request";
import { sendPage } from "../../../shared/http/respond";
import { ListOrdersQuery, OrderService } from "../application/order.service";
import { OrderStatus } from "../domain/order";

const pageOf = (query: Request["query"]) => ({ page: Number(query.page), limit: Number(query.limit) });
const filtersOf = (query: Request["query"]) => query as unknown as ListOrdersQuery;

export class OrderController {
  constructor(private readonly orders: OrderService) {}

  shippingQuote = async (req: Request, res: Response) => {
    const zoneId = Number(req.query.zoneId);
    res.json({ data: await this.orders.quoteShipping(currentUser(req).id, zoneId) });
  };

  place = async (req: Request, res: Response) => {
    const { order, whatsappUrl } = await this.orders.placeWhatsAppOrder(currentUser(req).id, req.body.delivery, req.body.dedication);
    res.status(201).location(`${req.baseUrl}/orders/${order.id}`).json({ data: { order, whatsappUrl } });
  };

  list = async (req: Request, res: Response) => {
    sendPage(res, await this.orders.listAll(filtersOf(req.query), pageOf(req.query)));
  };

  listMine = async (req: Request, res: Response) => {
    sendPage(res, await this.orders.listMine(currentUser(req).id, filtersOf(req.query), pageOf(req.query)));
  };

  listDeliveries = async (req: Request, res: Response) => {
    sendPage(res, await this.orders.listDeliveries(currentUser(req).id, filtersOf(req.query), pageOf(req.query)));
  };

  assignCourier = async (req: Request, res: Response) => {
    res.json({ data: await this.orders.assignCourier(currentUser(req), Number(req.params.id), req.body.courierId) });
  };

  counts = async (_req: Request, res: Response) => {
    res.json({ data: await this.orders.countByStatus() });
  };

  get = async (req: Request, res: Response) => {
    res.json({ data: await this.orders.get(currentUser(req), Number(req.params.id)) });
  };

  changeStatus = async (req: Request, res: Response) => {
    const { status, note } = req.body as { status: OrderStatus; note?: string };
    res.json({ data: await this.orders.changeStatus(currentUser(req), Number(req.params.id), status, note) });
  };
}

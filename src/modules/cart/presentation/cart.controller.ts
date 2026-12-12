import { Request, Response } from "express";
import { currentUser } from "../../../shared/http/request";
import { CartService } from "../application/cart.service";

export class CartController {
  constructor(private readonly carts: CartService) {}

  get = async (req: Request, res: Response) => {
    res.json({ data: await this.carts.getCart(currentUser(req).id) });
  };

  addItem = async (req: Request, res: Response) => {
    res.status(201).json({ data: await this.carts.addItem(currentUser(req).id, req.body) });
  };

  updateItem = async (req: Request, res: Response) => {
    res.json({ data: await this.carts.updateItem(currentUser(req).id, Number(req.params.itemId), req.body) });
  };

  removeItem = async (req: Request, res: Response) => {
    res.json({ data: await this.carts.removeItem(currentUser(req).id, Number(req.params.itemId)) });
  };
}

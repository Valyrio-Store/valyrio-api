import { Request, Response } from "express";
import { uploadedFiles } from "../../../shared/http/request";
import { ProductService } from "../application/product.service";
import { ProductStatus } from "../domain/product";

export class ProductController {
  constructor(private readonly products: ProductService) {}

  list = async (req: Request, res: Response) => {
    const status = req.query.status as ProductStatus | undefined;
    res.json({ data: await this.products.list(req.user, status) });
  };

  getById = async (req: Request, res: Response) => {
    res.json({ data: await this.products.getById(req.user, Number(req.params.id)) });
  };

  inventorySummary = async (_req: Request, res: Response) => {
    res.json({ data: await this.products.inventorySummary() });
  };

  create = async (req: Request, res: Response) => {
    const product = await this.products.create(req.body, uploadedFiles(req));
    res.status(201).location(`${req.baseUrl}/products/${product.id}`).json({ data: product });
  };

  update = async (req: Request, res: Response) => {
    res.json({ data: await this.products.update(Number(req.params.id), req.body, uploadedFiles(req)) });
  };

  remove = async (req: Request, res: Response) => {
    await this.products.archive(Number(req.params.id));
    res.status(204).send();
  };
}

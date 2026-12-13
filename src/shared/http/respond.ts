import { Response } from "express";
import { Page } from "../application/pagination";

/** `{ data: [...], meta: { page, limit, total } }` */
export function sendPage<T>(res: Response, page: Page<T>): void {
  res.json({ data: page.items, meta: { page: page.page, limit: page.limit, total: page.total } });
}

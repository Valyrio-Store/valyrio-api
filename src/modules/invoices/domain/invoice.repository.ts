import { Invoice } from "./invoice";

export interface InvoiceRepository {
  listByUser(userId: number): Promise<Invoice[]>;
  /** Returns the invoice with the id of the user who placed the order. */
  findById(id: number): Promise<{ invoice: Invoice; ownerId: number } | null>;
}

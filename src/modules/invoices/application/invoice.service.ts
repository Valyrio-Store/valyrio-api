import { AuthUser, isAdmin } from "../../../shared/domain/auth-user";
import { NotFoundError } from "../../../shared/domain/errors";
import { Invoice } from "../domain/invoice";
import { InvoiceRepository } from "../domain/invoice.repository";

export class InvoiceService {
  constructor(private readonly invoices: InvoiceRepository) {}

  listMine(userId: number): Promise<Invoice[]> {
    return this.invoices.listByUser(userId);
  }

  async getById(requester: AuthUser, id: number): Promise<Invoice> {
    const found = await this.invoices.findById(id);
    // Someone else's invoice is reported as missing so ids cannot be probed.
    if (!found || (found.ownerId !== requester.id && !isAdmin(requester))) throw new NotFoundError("Invoice");
    return found.invoice;
  }
}

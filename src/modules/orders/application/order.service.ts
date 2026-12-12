import { assertCanAccessUser } from "../../../shared/application/access";
import { AuthUser } from "../../../shared/domain/auth-user";
import { OrderDetail, OrderSummary } from "../domain/order";
import { OrderRepository } from "../domain/order.repository";

export class OrderService {
  constructor(private readonly orders: OrderRepository) {}

  listAll(): Promise<OrderSummary[]> {
    return this.orders.listSummaries();
  }

  listForUser(requester: AuthUser, userId: number): Promise<OrderDetail[]> {
    assertCanAccessUser(requester, userId);
    return this.orders.listByUser(userId);
  }
}

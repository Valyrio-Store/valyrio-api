import { OrderDetail, OrderSummary } from "./order";

export interface OrderRepository {
  listSummaries(): Promise<OrderSummary[]>;
  listByUser(userId: number): Promise<OrderDetail[]>;
}

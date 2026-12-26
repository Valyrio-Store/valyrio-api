import { CapturedPayment, GatewayItem, GatewayOrder, GatewayShipping } from "./payment";

export interface PaymentGateway {
  createOrder(items: GatewayItem[], shipping: GatewayShipping): Promise<GatewayOrder>;
  /** Safe to call again for an order that was already captured: it returns the same result. */
  captureOrder(paypalOrderId: string): Promise<CapturedPayment>;
}

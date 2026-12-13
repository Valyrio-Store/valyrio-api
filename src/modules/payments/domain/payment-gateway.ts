import { CapturedPayment, GatewayItem, GatewayOrder } from "./payment";

export interface PaymentGateway {
  createOrder(items: GatewayItem[]): Promise<GatewayOrder>;
  /** Safe to call again for an order that was already captured: it returns the same result. */
  captureOrder(paypalOrderId: string): Promise<CapturedPayment>;
}

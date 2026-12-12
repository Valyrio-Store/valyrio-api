import { CapturedPayment, GatewayItem, GatewayOrder } from "./payment";

export interface PaymentGateway {
  createOrder(items: GatewayItem[]): Promise<GatewayOrder>;
  captureOrder(paypalOrderId: string): Promise<CapturedPayment>;
}

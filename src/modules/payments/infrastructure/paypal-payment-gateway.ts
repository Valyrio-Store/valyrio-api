import {
  ApiError,
  Client,
  CheckoutPaymentIntent,
  Environment,
  LogLevel,
  Order,
  OrdersController,
} from "@paypal/paypal-server-sdk";
import { ExternalServiceError } from "../../../shared/domain/errors";
import { CapturedPayment, GatewayItem, GatewayOrder } from "../domain/payment";
import { PaymentGateway } from "../domain/payment-gateway";

interface PayPalConfig {
  clientId: string;
  clientSecret: string;
  environment: "sandbox" | "production";
}

const money = (value: number): string => value.toFixed(2);

export class PayPalPaymentGateway implements PaymentGateway {
  private readonly orders: OrdersController;

  constructor(config: PayPalConfig) {
    const client = new Client({
      clientCredentialsAuthCredentials: {
        oAuthClientId: config.clientId,
        oAuthClientSecret: config.clientSecret,
      },
      timeout: 15_000,
      environment: config.environment === "production" ? Environment.Production : Environment.Sandbox,
      // Never log bodies or headers: they contain payer data.
      logging: { logLevel: LogLevel.Warn, logRequest: { logBody: false }, logResponse: { logHeaders: false } },
    });
    this.orders = new OrdersController(client);
  }

  async createOrder(items: GatewayItem[]): Promise<GatewayOrder> {
    const total = items.reduce((sum, item) => sum + item.unitAmountUsd * item.quantity, 0);
    try {
      const { result } = await this.orders.createOrder({
        body: {
          intent: CheckoutPaymentIntent.Capture,
          purchaseUnits: [
            {
              amount: {
                currencyCode: "USD",
                value: money(total),
                breakdown: { itemTotal: { currencyCode: "USD", value: money(total) } },
              },
              items: items.map((item) => ({
                name: item.name,
                description: item.description,
                sku: item.sku,
                quantity: String(item.quantity),
                unitAmount: { currencyCode: "USD", value: money(item.unitAmountUsd) },
              })),
            },
          ],
        },
        prefer: "return=representation",
      });
      if (!result.id) throw new Error("PayPal returned no order id");
      return { id: result.id, status: String(result.status ?? "CREATED") };
    } catch (error) {
      throw toGatewayError(error, "Could not create the PayPal order");
    }
  }

  async captureOrder(paypalOrderId: string): Promise<CapturedPayment> {
    let order: Order;
    try {
      ({ result: order } = await this.orders.captureOrder({ id: paypalOrderId, prefer: "return=representation" }));
    } catch (error) {
      throw toGatewayError(error, "Could not capture the PayPal payment");
    }

    if (order.status !== "COMPLETED") {
      throw new ExternalServiceError(`PayPal payment is not completed (status: ${order.status})`);
    }

    const unit = order.purchaseUnits?.[0];
    const capture = unit?.payments?.captures?.[0];
    if (!capture?.amount) throw new ExternalServiceError("PayPal returned no capture amount");

    const payer = order.payer;
    const address = unit?.shipping?.address;

    return {
      paypalOrderId,
      status: order.status,
      amountUsd: Number(capture.amount.value),
      currency: capture.amount.currencyCode,
      payerEmail: payer?.emailAddress ?? null,
      payerName: payer?.name ? [payer.name.givenName, payer.name.surname].filter(Boolean).join(" ") : null,
      payerPhone: payer?.phone?.phoneNumber?.nationalNumber ?? null,
      shippingAddress:
        [address?.addressLine1, address?.addressLine2, address?.adminArea2, address?.adminArea1, address?.postalCode, address?.countryCode]
          .filter(Boolean)
          .join(", ") || null,
      paymentMethod: order.paymentSource?.card ? "Tarjeta" : order.paymentSource?.paypal ? "PayPal" : "Desconocido",
    };
  }
}

function toGatewayError(error: unknown, fallback: string): ExternalServiceError {
  if (error instanceof ApiError) {
    console.error("PayPal API error:", error.statusCode, error.message);
    return new ExternalServiceError(`${fallback} (PayPal responded ${error.statusCode})`);
  }
  console.error("PayPal error:", error);
  return new ExternalServiceError(fallback);
}

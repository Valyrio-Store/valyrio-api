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
import { CapturedPayment, GatewayItem, GatewayHandling, GatewayOrder, GatewayShipping } from "../domain/payment";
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

  async createOrder(items: GatewayItem[], shipping: GatewayShipping, handling: GatewayHandling): Promise<GatewayOrder> {
    const itemTotal = items.reduce((sum, item) => sum + item.unitAmountUsd * item.quantity, 0);
    const total = itemTotal + shipping.amountUsd + handling.amountUsd;
    try {
      const { result } = await this.orders.createOrder({
        body: {
          intent: CheckoutPaymentIntent.Capture,
          purchaseUnits: [
            {
              amount: {
                currencyCode: "USD",
                value: money(total),
                breakdown: {
                  itemTotal: { currencyCode: "USD", value: money(itemTotal) },
                  shipping: { currencyCode: "USD", value: money(shipping.amountUsd) },
                  handling: { currencyCode: "USD", value: money(handling.amountUsd) },
                },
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
    const order = await this.captureOrFetch(paypalOrderId);

    if (order.status !== "COMPLETED") {
      throw new ExternalServiceError(`PayPal payment is not completed (status: ${order.status})`);
    }

    const capture = order.purchaseUnits?.[0]?.payments?.captures?.[0];
    if (!capture?.amount) throw new ExternalServiceError("PayPal returned no capture amount");

    const payer = order.payer;
    return {
      paypalOrderId,
      status: order.status,
      amountUsd: Number(capture.amount.value),
      currency: capture.amount.currencyCode,
      payerEmail: payer?.emailAddress ?? null,
      payerName: payer?.name ? [payer.name.givenName, payer.name.surname].filter(Boolean).join(" ") : null,
      paymentMethodLabel: order.paymentSource?.card ? "Tarjeta" : order.paymentSource?.paypal ? "PayPal" : "Desconocido",
    };
  }

  /**
   * Captures the order. If it was captured before (a retry after our own
   * database write failed), PayPal answers with an error; read the order instead.
   */
  private async captureOrFetch(paypalOrderId: string): Promise<Order> {
    try {
      const { result } = await this.orders.captureOrder({ id: paypalOrderId, prefer: "return=representation" });
      return result;
    } catch (error) {
      if (error instanceof ApiError && JSON.stringify(error.result ?? "").includes("ORDER_ALREADY_CAPTURED")) {
        try {
          return (await this.orders.getOrder({ id: paypalOrderId })).result;
        } catch (fetchError) {
          throw toGatewayError(fetchError, "Could not read the PayPal order");
        }
      }
      throw toGatewayError(error, "Could not capture the PayPal payment");
    }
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

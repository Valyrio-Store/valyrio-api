import { Brand } from "./brand";
import { EmailCopy, EmailKey } from "./email-catalog";
import {
  RenderedEmail,
  abandonedCartEmail,
  cartItemEmail,
  orderPlacedEmail,
  orderStatusEmail,
  passwordResetEmail,
  welcomeEmail,
  adminNewOrderEmail,
} from "./email-templates";

const recipient = { firstName: "Ana" };
const items = [
  { name: "Anillo Infinito Plata 925", size: "7", quantity: 1, amount: 650, imageUrl: null },
  { name: "Billetera Negra", size: null, quantity: 2, amount: 840, imageUrl: null },
];
const delivery = { address: "Altamira, del Shopping 2c al sur, Managua", phone: "8888 1234" };
const courier = { name: "Carlos Moto", phone: "8777 6655" };

/** Renders an email with made-up customer data, to preview or test-send it. */
export function renderSample(key: EmailKey, brand: Brand, copy: EmailCopy): RenderedEmail {
  const order = { recipient, code: "VAL-000123", orderId: 123, items, total: 1490, delivery };
  switch (key) {
    case "welcome":
      return welcomeEmail(brand, recipient, copy);
    case "cart_item":
      return cartItemEmail(brand, recipient, items[0]!, copy);
    case "abandoned_cart":
      return abandonedCartEmail(brand, { recipient, items, total: 1490 }, copy);
    case "order_placed_whatsapp":
      return orderPlacedEmail(brand, { ...order, paymentMethod: "whatsapp", whatsappUrl: "https://wa.me/50581450473" }, copy);
    case "order_placed_paypal":
      return orderPlacedEmail(brand, { ...order, paymentMethod: "paypal", whatsappUrl: null, totalUsd: 41.08, exchangeRate: 37 }, copy);
    case "admin_new_order":
      return adminNewOrderEmail(brand, { code: "VAL-000123", total: "C$ 1,490", paymentLabel: "WhatsApp (pago pendiente)" }, copy);
    case "password_reset":
      return passwordResetEmail(brand, `${brand.frontendUrl.replace(/\/$/, "")}/reset-password/ejemplo`, copy);
    default: {
      const status = key.replace("order_", "") as "confirmed" | "preparing" | "out_for_delivery" | "delivered" | "cancelled";
      return orderStatusEmail(
        brand,
        { recipient, code: "VAL-000123", orderId: 123, status, courier: status === "out_for_delivery" ? courier : null, delivery, refundPending: false },
        copy,
      );
    }
  }
}

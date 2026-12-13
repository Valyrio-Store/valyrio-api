import { describe, expect, it } from "vitest";
import { Brand } from "../src/modules/notifications/domain/brand";
import {
  abandonedCartEmail,
  cartItemEmail,
  orderPlacedEmail,
  orderStatusEmail,
  welcomeEmail,
} from "../src/modules/notifications/domain/email-templates";

const brand: Brand = {
  storeName: "Valyrio Plus",
  tagline: "Descubre más",
  color: "#8b1e3f",
  logoUrl: "https://cdn.example.com/logo.png",
  frontendUrl: "https://valyrio.example.com/",
};
const recipient = { firstName: "Ana" };

describe("email layout", () => {
  it("uses the brand color and logo", () => {
    const { html } = welcomeEmail(brand, recipient);
    expect(html).toContain("background:#8b1e3f");
    expect(html).toContain('src="https://cdn.example.com/logo.png"');
    expect(html).toContain("Descubre más");
  });

  it("falls back to the store name when there is no logo", () => {
    const { html } = welcomeEmail({ ...brand, logoUrl: null }, recipient);
    expect(html).not.toContain("<img");
    expect(html).toContain(">Valyrio Plus<");
  });

  it("builds links from the storefront URL without a double slash", () => {
    const { html } = welcomeEmail(brand, recipient);
    expect(html).toContain('href="https://valyrio.example.com"');
    expect(html).not.toContain("example.com//");
  });

  it("escapes customer and product text", () => {
    const { html } = cartItemEmail(brand, { firstName: "<script>x</script>" }, {
      name: 'Anillo "<b>oro</b>"',
      size: null,
      quantity: 1,
      amount: 100,
      imageUrl: null,
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>oro</b>");
    expect(html).toContain("&lt;b&gt;oro&lt;/b&gt;");
  });

  it("writes a plain-text version without markup", () => {
    const { text } = welcomeEmail(brand, recipient);
    expect(text).not.toMatch(/<[a-z]/i);
    expect(text).toContain("Hola Ana,");
  });
});

describe("welcome", () => {
  it("invites the customer to discover more", () => {
    const { subject, html } = welcomeEmail(brand, recipient);
    expect(subject).toContain("descubre más");
    expect(html).toContain("Descubrir productos");
  });
});

describe("cart", () => {
  it("names the product and shows its price in córdobas", () => {
    const { subject, html } = cartItemEmail(brand, recipient, {
      name: "Anillo",
      size: "M",
      quantity: 2,
      amount: 730,
      imageUrl: null,
    });
    expect(subject).toBe("Agregaste Anillo a tu carrito");
    expect(html).toContain("C$ 730.00");
    expect(html).toContain("(M)");
  });
});

describe("order placed", () => {
  const items = [{ name: "Reloj", size: null, quantity: 1, amount: 1200, imageUrl: null }];

  it("asks a WhatsApp order to be sent to the store", () => {
    const email = orderPlacedEmail(brand, {
      recipient,
      code: "VAL-000042",
      orderId: 42,
      paymentMethod: "whatsapp",
      total: 1200,
      items,
      whatsappUrl: "https://wa.me/50588887777?text=hola",
    });
    expect(email.subject).toBe("Recibimos tu pedido VAL-000042");
    expect(email.html).toContain("Enviar pedido por WhatsApp");
    expect(email.html).toContain("https://wa.me/50588887777?text=hola");
  });

  it("confirms a PayPal order as paid", () => {
    const email = orderPlacedEmail(brand, {
      recipient,
      code: "VAL-000043",
      orderId: 43,
      paymentMethod: "paypal",
      total: 1200,
      items,
      whatsappUrl: null,
    });
    expect(email.subject).toBe("¡Pago recibido! Pedido VAL-000043");
    expect(email.html).toContain("Ver mi pedido");
    expect(email.html).not.toContain("wa.me");
  });
});

describe("order status", () => {
  const base = { recipient, code: "VAL-000042", orderId: 42, courier: null, refundPending: false };

  it("has a subject and title for each announced status", () => {
    const subjects = (["confirmed", "preparing", "out_for_delivery", "delivered", "cancelled"] as const).map(
      (status) => orderStatusEmail(brand, { ...base, status }).subject,
    );
    expect(subjects).toEqual([
      "Tu pedido VAL-000042 pago confirmado",
      "Tu pedido VAL-000042 en preparación",
      "Tu pedido VAL-000042 va en camino",
      "Tu pedido VAL-000042 fue entregado",
      "Tu pedido VAL-000042 fue cancelado",
    ]);
  });

  it("tells the customer who is bringing the order", () => {
    const { html } = orderStatusEmail(brand, {
      ...base,
      status: "out_for_delivery",
      courier: { name: "Carlos Mora", phone: "88887777" },
    });
    expect(html).toContain("Carlos Mora");
    expect(html).toContain("88887777");
  });

  it("explains a refund on a cancelled PayPal order", () => {
    const { html } = orderStatusEmail(brand, { ...base, status: "cancelled", refundPending: true });
    expect(html).toContain("reembolso");
  });

  it("links to the order", () => {
    const { html } = orderStatusEmail(brand, { ...base, status: "delivered" });
    expect(html).toContain("https://valyrio.example.com/orders/42");
  });
});

describe("abandoned cart", () => {
  it("lists what is left and the total", () => {
    const { subject, html } = abandonedCartEmail(brand, {
      recipient,
      items: [{ name: "Anillo", size: null, quantity: 1, amount: 500, imageUrl: null }],
      total: 500,
    });
    expect(subject).toBe("Te dejamos tu carrito, Ana");
    expect(html).toContain("C$ 500.00");
    expect(html).toContain("Terminar mi compra");
  });

  it("does not greet with an empty name", () => {
    const { subject, html } = abandonedCartEmail(brand, { recipient: { firstName: "" }, items: [], total: 0 });
    expect(subject).toBe("Te dejamos tu carrito, aquí");
    expect(html).toContain("<p>Hola,</p>");
  });
});

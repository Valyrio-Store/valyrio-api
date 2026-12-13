import { describe, expect, it } from "vitest";
import { Brand, BUNDLED_LOGO, PALETTE } from "../src/modules/notifications/domain/brand";
import {
  abandonedCartEmail,
  cartItemEmail,
  orderPlacedEmail,
  orderStatusEmail,
  passwordResetEmail,
  welcomeEmail,
} from "../src/modules/notifications/domain/email-templates";

const brand: Brand = {
  storeName: "Valyrio Plus",
  tagline: "Accesorios que hablan por ti",
  frontendUrl: "https://valyrio.example.com/",
  logoSrc: BUNDLED_LOGO,
  instagramHandle: "valyrio_plus",
  whatsappNumber: "50581450473",
  address: "Shopping Holic, Altamira",
  city: "Managua, Nicaragua",
  freeShippingFrom: 1500,
};
const recipient = { firstName: "Ana" };
const delivery = { address: "Km 8 Carretera Norte", phone: "88887777" };
const item = { name: "Anillo de plata", size: "M", quantity: 2, amount: 730, imageUrl: null };

describe("shared design", () => {
  const everyEmail = {
    welcome: welcomeEmail(brand, recipient),
    cart: cartItemEmail(brand, recipient, item),
    placed: orderPlacedEmail(brand, { recipient, code: "VAL-000042", orderId: 42, paymentMethod: "whatsapp", total: 730, items: [item], delivery, whatsappUrl: "https://wa.me/1" }),
    status: orderStatusEmail(brand, { recipient, code: "VAL-000042", orderId: 42, status: "preparing", courier: null, delivery, refundPending: false }),
    abandoned: abandonedCartEmail(brand, { recipient, items: [item], total: 730 }),
    reset: passwordResetEmail(brand, "https://valyrio.example.com/reset-password/abc"),
  };

  it.each(Object.entries(everyEmail))("%s shows the logo, the gold and black palette and the contact data", (_name, email) => {
    expect(email.html).toContain(`src="${BUNDLED_LOGO}"`);
    expect(email.html).toContain(PALETTE.ink);
    expect(email.html).toContain(PALETTE.gold);
    expect(email.html).toContain(PALETTE.paper);
    expect(email.html).toContain("@valyrio_plus");
    expect(email.html).toContain("+505 8145 0473");
    expect(email.html).toContain("Shopping Holic, Altamira");
    expect(email.html).toContain("Accesorios que hablan por ti");
  });

  it("uses a public logo URL when one is configured", () => {
    const { html } = welcomeEmail({ ...brand, logoSrc: "https://cdn.example.com/logo.png" }, recipient);
    expect(html).toContain('src="https://cdn.example.com/logo.png"');
    expect(html).not.toContain("cid:");
  });

  it("builds links from the storefront URL without a double slash", () => {
    const { html } = welcomeEmail(brand, recipient);
    expect(html).toContain('href="https://valyrio.example.com/shop"');
    expect(html).not.toContain("example.com//");
  });

  it("escapes customer and product text", () => {
    const { html } = cartItemEmail(brand, { firstName: "<script>x</script>" }, { ...item, name: 'Anillo "<b>oro</b>"' });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>oro</b>");
    expect(html).toContain("&lt;b&gt;oro&lt;/b&gt;");
  });

  it("writes a readable plain-text version without markup or hidden text", () => {
    const { text } = welcomeEmail(brand, recipient);
    expect(text).not.toMatch(/<[a-z]/i);
    expect(text).toContain("Hola Ana,");
    expect(text).toContain("Descubrir la colección");
    expect(text).not.toContain("Tu cuenta está lista. Descubre más en");
  });
});

describe("welcome", () => {
  it("invites the customer to discover more and shows the store perks", () => {
    const { subject, html } = welcomeEmail(brand, recipient);
    expect(subject).toContain("descubre más");
    expect(html).toContain("Descubrir la colección");
    expect(html).toContain("Gratis desde C$ 1,500");
  });

  it("does not assume the customer's gender", () => {
    expect(welcomeEmail(brand, recipient).subject).toBe("Te damos la bienvenida a Valyrio Plus: descubre más");
  });
});

describe("cart", () => {
  it("names the product and shows size, quantity and price in córdobas", () => {
    const { subject, html } = cartItemEmail(brand, recipient, item);
    expect(subject).toBe("Agregaste Anillo de plata a tu carrito");
    expect(html).toContain("C$ 730.00");
    expect(html).toContain("Talla M");
    expect(html).toContain("Cantidad 2");
    expect(html).toContain('href="https://valyrio.example.com/cart"');
  });

  it("shows a product photo when there is one, and a gold V tile when there is not", () => {
    expect(cartItemEmail(brand, recipient, { ...item, imageUrl: "https://img.example.com/a.jpg" }).html).toContain(
      'src="https://img.example.com/a.jpg"',
    );
    expect(cartItemEmail(brand, recipient, item).html).toContain(">V</td>");
  });
});

describe("order placed", () => {
  const base = { recipient, code: "VAL-000042", orderId: 42, total: 730, items: [item], delivery };

  it("asks a WhatsApp order to be sent to the store", () => {
    const email = orderPlacedEmail(brand, { ...base, paymentMethod: "whatsapp", whatsappUrl: "https://wa.me/50588887777?text=hola" });
    expect(email.subject).toBe("Recibimos tu pedido VAL-000042");
    expect(email.html).toContain("Enviar pedido por WhatsApp");
    expect(email.html).toContain("https://wa.me/50588887777?text=hola");
    expect(email.html).toContain("pendiente de confirmar");
  });

  it("confirms a PayPal order as paid and links to the account", () => {
    const email = orderPlacedEmail(brand, { ...base, orderId: 43, code: "VAL-000043", paymentMethod: "paypal", whatsappUrl: null });
    expect(email.subject).toBe("¡Pago recibido! Pedido VAL-000043");
    expect(email.html).toContain("PayPal · pagado");
    expect(email.html).toContain('href="https://valyrio.example.com/account"');
    expect(email.html).not.toContain("Enviar pedido por WhatsApp");
  });

  it("shows where the order will be delivered", () => {
    const { html } = orderPlacedEmail(brand, { ...base, paymentMethod: "whatsapp", whatsappUrl: null });
    expect(html).toContain("Km 8 Carretera Norte");
    expect(html).toContain("Tel. 88887777");
  });
});

describe("order status", () => {
  const base = { recipient, code: "VAL-000042", orderId: 42, courier: null, delivery, refundPending: false };

  it("has a subject for each announced status", () => {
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

  it("shows the four-step tracker with the steps reached filled in", () => {
    const { html } = orderStatusEmail(brand, { ...base, status: "preparing" });
    for (const label of ["Pago confirmado", "Preparando", "En camino", "Entregado"]) expect(html).toContain(label);
    // Steps 1 and 2 are reached: one check mark and the highlighted current step.
    expect(html.match(/&#10003;/g)).toHaveLength(1);
    expect(html.match(new RegExp(`background:${PALETTE.gold};font-family`, "g"))).toHaveLength(2);
  });

  it("checks every step once delivered", () => {
    const { html } = orderStatusEmail(brand, { ...base, status: "delivered" });
    expect(html.match(/&#10003;/g)).toHaveLength(3);
  });

  it("tells the customer who is bringing the order and where", () => {
    const { html } = orderStatusEmail(brand, {
      ...base,
      status: "out_for_delivery",
      courier: { name: "Carlos Mora", phone: "88887777" },
    });
    expect(html).toContain("Carlos Mora");
    expect(html).toContain('href="tel:88887777"');
    expect(html).toContain("Km 8 Carretera Norte");
  });

  it("shows no tracker on a cancelled order and explains a PayPal refund", () => {
    const { html } = orderStatusEmail(brand, { ...base, status: "cancelled", refundPending: true });
    expect(html).toContain("reembolso");
    expect(html).not.toContain("Preparando");
  });
});

describe("abandoned cart", () => {
  it("lists what is left, the total and a WhatsApp contact", () => {
    const { subject, html } = abandonedCartEmail(brand, { recipient, items: [item], total: 730 });
    expect(subject).toBe("Te dejamos tu carrito, Ana");
    expect(html).toContain("C$ 730.00");
    expect(html).toContain("Terminar mi compra");
    expect(html).toContain("https://wa.me/50581450473");
  });

  it("does not greet with an empty name", () => {
    const { subject, html } = abandonedCartEmail(brand, { recipient: { firstName: "" }, items: [], total: 0 });
    expect(subject).toBe("Te dejamos tu carrito, aquí");
    expect(html).toContain(">Hola,</p>");
  });
});

describe("password reset", () => {
  it("links to the reset page and says it expires", () => {
    const { subject, html, text } = passwordResetEmail(brand, "https://valyrio.example.com/reset-password/tok123");
    expect(subject).toBe("Recupera tu contraseña");
    expect(html).toContain('href="https://valyrio.example.com/reset-password/tok123"');
    expect(html).toContain("expira en una hora");
    expect(text).toContain("https://valyrio.example.com/reset-password/tok123");
  });
});

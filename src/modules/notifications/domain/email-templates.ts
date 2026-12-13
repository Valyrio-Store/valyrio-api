import { Brand } from "./brand";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface Recipient {
  firstName: string;
}

export interface EmailItem {
  name: string;
  size: string | null;
  quantity: number;
  /** Córdobas. */
  amount: number;
  imageUrl: string | null;
}

const esc = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export const formatNio = (amount: number): string =>
  `C$ ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const greeting = (recipient: Recipient): string =>
  recipient.firstName ? `Hola ${esc(recipient.firstName)},` : "Hola,";

const button = (brand: Brand, label: string, href: string): string =>
  `<p style="margin:28px 0 0;text-align:center"><a href="${esc(href)}" style="display:inline-block;background:${brand.color};color:#fff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;

const itemsTable = (brand: Brand, items: EmailItem[], total?: number): string => {
  const rows = items
    .map(
      (item) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #eee;width:64px">${
          item.imageUrl
            ? `<img src="${esc(item.imageUrl)}" alt="" width="56" style="border-radius:6px;display:block" />`
            : ""
        }</td>
        <td style="padding:10px 8px;border-bottom:1px solid #eee">${esc(item.name)}${
          item.size ? ` <span style="color:#777">(${esc(item.size)})</span>` : ""
        }<br><span style="color:#777;font-size:13px">Cantidad: ${item.quantity}</span></td>
        <td style="padding:10px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${formatNio(item.amount)}</td>
      </tr>`,
    )
    .join("");
  const totalRow =
    total === undefined
      ? ""
      : `<tr><td colspan="2" style="padding:12px 0;text-align:right;font-weight:bold">Total</td><td style="padding:12px 0;text-align:right;font-weight:bold;color:${brand.color}">${formatNio(total)}</td></tr>`;
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:16px">${rows}${totalRow}</table>`;
};

/** Shared frame: header with the logo, the message, a footer. Every template uses it, so the store looks the same everywhere. */
function layout(brand: Brand, args: { preheader: string; title: string; body: string; cta?: { label: string; href: string } }): string {
  const header = brand.logoUrl
    ? `<img src="${esc(brand.logoUrl)}" alt="${esc(brand.storeName)}" height="48" style="display:block;margin:0 auto" />`
    : `<span style="color:#fff;font-size:24px;font-weight:bold">${esc(brand.storeName)}</span>`;
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(args.title)}</title></head>
<body style="margin:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#222">
<span style="display:none;max-height:0;overflow:hidden">${esc(args.preheader)}</span>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:24px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:12px;overflow:hidden">
  <tr><td style="background:${brand.color};padding:24px;text-align:center">${header}</td></tr>
  <tr><td style="padding:30px 28px;font-size:15px;line-height:1.55">
    <h1 style="margin:0 0 14px;font-size:22px;color:#111">${esc(args.title)}</h1>
    ${args.body}
    ${args.cta ? button(brand, args.cta.label, args.cta.href) : ""}
  </td></tr>
  <tr><td style="padding:18px 24px;background:#fafafa;font-size:12px;color:#777;text-align:center">
    <strong>${esc(brand.storeName)}</strong> · ${esc(brand.tagline)}<br>
    <a href="${esc(brand.frontendUrl)}" style="color:#777">${esc(brand.frontendUrl)}</a>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** Plain-text version for mail clients that do not render HTML. */
const toText = (html: string): string =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, "$1")
    .replace(/<\/(p|h1|tr|div|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();

const render = (subject: string, html: string): RenderedEmail => ({ subject, html, text: toText(html) });

const storeUrl = (brand: Brand, path = ""): string => `${brand.frontendUrl.replace(/\/$/, "")}${path}`;

/** Sent once, right after the account is created. */
export function welcomeEmail(brand: Brand, recipient: Recipient): RenderedEmail {
  const body = `
    <p>${greeting(recipient)}</p>
    <p>Gracias por crear tu cuenta en <strong>${esc(brand.storeName)}</strong>. Aquí encontrarás ${esc(brand.tagline.toLowerCase())}: piezas nuevas y las que más se están llevando.</p>
    <p>Puedes guardar lo que te guste en tu carrito y terminar tu compra cuando quieras.</p>`;
  return render(
    `Bienvenida a ${brand.storeName}: descubre más`,
    layout(brand, {
      preheader: `Tu cuenta está lista. Descubre más en ${brand.storeName}.`,
      title: `¡Bienvenida a ${brand.storeName}!`,
      body,
      cta: { label: "Descubrir productos", href: storeUrl(brand) },
    }),
  );
}

/** Sent each time a product is added to the cart. */
export function cartItemEmail(brand: Brand, recipient: Recipient, item: EmailItem): RenderedEmail {
  const body = `
    <p>${greeting(recipient)}</p>
    <p>Acabas de agregar esto a tu carrito:</p>
    ${itemsTable(brand, [item])}
    <p style="margin-top:18px">Tu carrito te espera. Si lo terminas pronto, aseguras tu talla antes de que se agote.</p>`;
  return render(
    `Agregaste ${item.name} a tu carrito`,
    layout(brand, {
      preheader: `${item.name} está en tu carrito.`,
      title: "Tu carrito te espera",
      body,
      cta: { label: "Ver mi carrito", href: storeUrl(brand, "/cart") },
    }),
  );
}

export interface OrderPlacedContent {
  recipient: Recipient;
  code: string;
  orderId: number;
  paymentMethod: "paypal" | "whatsapp";
  total: number;
  items: EmailItem[];
  /** Set for WhatsApp orders: the link that sends the order to the store. */
  whatsappUrl: string | null;
}

/** Sent when the order is created: waiting for WhatsApp payment, or PayPal already paid. */
export function orderPlacedEmail(brand: Brand, content: OrderPlacedContent): RenderedEmail {
  const paid = content.paymentMethod === "paypal";
  const intro = paid
    ? "Recibimos tu pago. Tu pedido ya está registrado y te avisaremos cada vez que cambie de estado."
    : "Recibimos tu pedido. Para confirmar el pago, envíalo a la tienda por WhatsApp con el botón de abajo.";
  const body = `
    <p>${greeting(content.recipient)}</p>
    <p>${intro}</p>
    <p style="color:#777">Pedido <strong style="color:#222">${esc(content.code)}</strong></p>
    ${itemsTable(brand, content.items, content.total)}`;
  const cta =
    !paid && content.whatsappUrl
      ? { label: "Enviar pedido por WhatsApp", href: content.whatsappUrl }
      : { label: "Ver mi pedido", href: storeUrl(brand, `/orders/${content.orderId}`) };
  return render(
    paid ? `¡Pago recibido! Pedido ${content.code}` : `Recibimos tu pedido ${content.code}`,
    layout(brand, {
      preheader: paid ? `Tu pago de ${content.code} fue recibido.` : `Confirma tu pedido ${content.code} por WhatsApp.`,
      title: paid ? "¡Pago recibido!" : "Tu pedido está registrado",
      body,
      cta,
    }),
  );
}

export interface OrderStatusContent {
  recipient: Recipient;
  code: string;
  orderId: number;
  status: "confirmed" | "preparing" | "out_for_delivery" | "delivered" | "cancelled";
  courier: { name: string; phone: string | null } | null;
  refundPending: boolean;
}

const STATUS_COPY: Record<OrderStatusContent["status"], { subject: string; title: string; message: string }> = {
  confirmed: {
    subject: "pago confirmado",
    title: "Pago confirmado",
    message: "Confirmamos tu pago y ya tienes tu factura. Pronto empezamos a preparar tu pedido.",
  },
  preparing: {
    subject: "en preparación",
    title: "Estamos preparando tu pedido",
    message: "Tu pedido está en preparación. Te avisaremos en cuanto salga a entrega.",
  },
  out_for_delivery: {
    subject: "va en camino",
    title: "¡Tu pedido va en camino!",
    message: "Ya salió a entrega.",
  },
  delivered: {
    subject: "fue entregado",
    title: "Pedido entregado",
    message: "Esperamos que te guste. ¡Gracias por comprar con nosotros!",
  },
  cancelled: {
    subject: "fue cancelado",
    title: "Pedido cancelado",
    message: "Tu pedido fue cancelado y el stock quedó disponible de nuevo.",
  },
};

/** Sent when an admin or courier moves the order to a status the customer should know about. */
export function orderStatusEmail(brand: Brand, content: OrderStatusContent): RenderedEmail {
  const copy = STATUS_COPY[content.status];
  let message = copy.message;
  if (content.status === "out_for_delivery" && content.courier) {
    const phone = content.courier.phone ? ` (${esc(content.courier.phone)})` : "";
    message += ` Quien lo lleva es <strong>${esc(content.courier.name)}</strong>${phone}.`;
  }
  if (content.status === "cancelled" && content.refundPending) {
    message += " Como pagaste con PayPal, te haremos el reembolso y te avisaremos cuando esté listo.";
  }
  const body = `
    <p>${greeting(content.recipient)}</p>
    <p>${message}</p>
    <p style="color:#777">Pedido <strong style="color:#222">${esc(content.code)}</strong></p>`;
  return render(
    `Tu pedido ${content.code} ${copy.subject}`,
    layout(brand, {
      preheader: `Pedido ${content.code}: ${copy.subject}.`,
      title: copy.title,
      body,
      cta: { label: "Ver mi pedido", href: storeUrl(brand, `/orders/${content.orderId}`) },
    }),
  );
}

export interface AbandonedCartContent {
  recipient: Recipient;
  items: EmailItem[];
  total: number;
}

/** The one reminder sent to a customer whose cart has been idle for days. */
export function abandonedCartEmail(brand: Brand, content: AbandonedCartContent): RenderedEmail {
  const body = `
    <p>${greeting(content.recipient)}</p>
    <p>Dejaste algunas cosas en tu carrito. Si las quieres, aquí están:</p>
    ${itemsTable(brand, content.items, content.total)}
    <p style="margin-top:18px">Los productos se pueden agotar, así que es mejor terminar tu compra cuando te quede bien.</p>`;
  return render(
    `Te dejamos tu carrito, ${content.recipient.firstName || "aquí"}`,
    layout(brand, {
      preheader: "Tus productos siguen en tu carrito.",
      title: "¿Te quedaste con ganas?",
      body,
      cta: { label: "Terminar mi compra", href: storeUrl(brand, "/cart") },
    }),
  );
}

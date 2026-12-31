import { Brand, PALETTE as P } from "./brand";
import { EmailCopy, EmailKey, definitionOf, fillVariables } from "./email-catalog";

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

const SERIF = "'Playfair Display',Georgia,'Times New Roman',serif";
const SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif";

const esc = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export const formatNio = (amount: number): string =>
  `C$ ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** `50581450473` → `+505 8145 0473` for Nicaraguan numbers, `+<digits>` otherwise. */
const formatPhone = (digits: string): string =>
  /^505\d{8}$/.test(digits) ? `+505 ${digits.slice(3, 7)} ${digits.slice(7)}` : `+${digits}`;

const url = (brand: Brand, path = ""): string => `${brand.frontendUrl.replace(/\/$/, "")}${path}`;
const whatsappUrl = (brand: Brand): string => `https://wa.me/${brand.whatsappNumber}`;

const greeting = (recipient: Recipient): string =>
  recipient.firstName ? `Hola ${esc(recipient.firstName)},` : "Hola,";

const paragraph = (html: string, extra = ""): string =>
  `<p style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:1.65;color:${P.text};${extra}">${html}</p>`;

/** Text the admin wrote, with its variables filled in and any HTML escaped. */
const text = (value: string, vars: Record<string, string>): string => esc(fillVariables(value, vars));

/** `**bold**` inside already-escaped text. */
const withBold = (escaped: string): string => escaped.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

/** Free text from the admin as paragraphs: a blank line starts a new one, a single line break stays a break. */
const messageBlock = (value: string, vars: Record<string, string>, extra = "", field?: EditableField): string => {
  const html = fillVariables(value, vars)
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => paragraph(withBold(esc(part)).replace(/\n/g, "<br>"), extra))
    .join("");
  return html && field ? `<div data-edit="${field}">${html}</div>` : html;
};

/**
 * Marks the parts of an email the admin panel lets you click and edit in place.
 * Mail clients ignore data attributes, so they are always present.
 */
type EditableField = "eyebrow" | "title" | "intro" | "message" | "closing" | "ctaLabel" | "logo" | "tagline" | "footerNote";

const copyOf = (key: EmailKey, override?: EmailCopy): EmailCopy => override ?? definitionOf(key).defaults;

/** Gold pill button. Dark text on gold keeps the contrast high. */
const button = (label: string, href: string): string =>
  `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:30px auto 0"><tr><td align="center" bgcolor="${P.gold}" style="border-radius:999px;background:${P.gold};background-image:linear-gradient(135deg,${P.goldSoft},${P.gold});border:1px solid #b98a35">
    <a data-edit="ctaLabel" href="${esc(href)}" style="display:inline-block;padding:15px 36px;font-family:${SANS};font-size:15px;font-weight:700;letter-spacing:.02em;color:${P.ink};text-decoration:none">${esc(label)}</a>
  </td></tr></table>`;

const productThumb = (item: EmailItem): string =>
  item.imageUrl
    ? `<img src="${esc(item.imageUrl)}" alt="${esc(item.name)}" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid ${P.line}" />`
    : `<table role="presentation" cellpadding="0" cellspacing="0" width="64" height="64" bgcolor="${P.ink}" style="border-radius:10px"><tr><td align="center" style="font-family:${SERIF};font-size:28px;font-weight:700;color:${P.gold}">V</td></tr></table>`;

/** The products, one row each, with a gold total underneath when given. */
function itemsList(items: EmailItem[], total?: number, totalNote?: string): string {
  const rows = items
    .map((item) => {
      const meta = [item.size ? `Talla ${esc(item.size)}` : "", `Cantidad ${item.quantity}`].filter(Boolean).join(" · ");
      return `<tr>
        <td width="80" valign="middle" style="padding:14px 0;border-bottom:1px solid ${P.line}">${productThumb(item)}</td>
        <td valign="middle" style="padding:14px 8px;border-bottom:1px solid ${P.line}">
          <div style="font-family:${SERIF};font-size:16px;font-weight:700;color:${P.ink}">${esc(item.name)}</div>
          <div style="margin-top:4px;font-family:${SANS};font-size:13px;color:${P.muted}">${meta}</div>
        </td>
        <td valign="middle" align="right" style="padding:14px 0;border-bottom:1px solid ${P.line};white-space:nowrap;font-family:${SERIF};font-size:16px;color:${P.ink}">${formatNio(item.amount)}</td>
      </tr>`;
    })
    .join("");
  const totalRow =
    total === undefined
      ? ""
      : `<tr><td colspan="2" style="padding:18px 0 0;font-family:${SANS};font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:${P.muted}">Total</td>
         <td align="right" style="padding:18px 0 0;white-space:nowrap;font-family:${SERIF};font-size:24px;font-weight:700;color:${P.goldInk}">${formatNio(total)}</td></tr>`;
  const noteRow = total === undefined || !totalNote ? "" : `<tr><td colspan="3" align="right" style="padding:4px 0 0;font-family:${SANS};font-size:13px;color:${P.muted}">${esc(totalNote)}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 4px;border-collapse:collapse">${rows}${totalRow}${noteRow}</table>`;
}

/** A soft ivory card for a short fact: the delivery address, who brings the order. */
const infoCard = (label: string, html: string): string =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0"><tr><td bgcolor="${P.paper}" style="background:${P.paper};border:1px solid ${P.line};border-left:4px solid ${P.gold};border-radius:10px;padding:16px 20px">
    <div style="font-family:${SANS};font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:${P.goldInk};font-weight:700">${esc(label)}</div>
    <div style="margin-top:6px;font-family:${SANS};font-size:15px;line-height:1.55;color:${P.text}">${html}</div>
  </td></tr></table>`;

const TRACK_STEPS = [
  { status: "confirmed", label: "Pago confirmado" },
  { status: "preparing", label: "Preparando" },
  { status: "out_for_delivery", label: "En camino" },
  { status: "delivered", label: "Entregado" },
] as const;

/**
 * Four steps with the current one highlighted: reached steps are solid gold, the rest are empty.
 * Each step is a fixed-layout row (line, circle, line) so the circle keeps its 34px width and
 * the lines share the rest equally, on any screen width.
 */
function tracker(current: (typeof TRACK_STEPS)[number]["status"]): string {
  const at = TRACK_STEPS.findIndex((step) => step.status === current);
  const last = TRACK_STEPS.length - 1;
  const lineCell = (visible: boolean, reached: boolean) =>
    `<td valign="middle" height="34" style="height:34px;padding:0">${
      visible ? `<div style="height:2px;line-height:2px;font-size:0;background:${reached ? P.gold : P.line}">&nbsp;</div>` : ""
    }</td>`;
  const cells = TRACK_STEPS.map((step, index) => {
    const reached = index <= at;
    const circle = reached
      ? `<td align="center" valign="middle" width="34" height="34" bgcolor="${P.gold}" style="width:34px;height:34px;border-radius:17px;background:${P.gold};font-family:${SANS};font-size:15px;font-weight:700;line-height:34px;color:${P.ink};${index === at ? `box-shadow:0 0 0 4px ${P.goldLight}` : ""}">${index === at ? index + 1 : "&#10003;"}</td>`
      : `<td align="center" valign="middle" width="34" height="34" bgcolor="${P.card}" style="width:34px;height:34px;border-radius:17px;background:${P.card};box-shadow:inset 0 0 0 2px ${P.line};font-family:${SANS};font-size:14px;line-height:34px;color:${P.muted}">${index + 1}</td>`;
    return `<td width="25%" align="center" valign="top" style="padding:0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>
        ${lineCell(index > 0, index <= at)}${circle}${lineCell(index < last, index < at)}
      </tr></table>
      <div style="margin-top:8px;font-family:${SANS};font-size:12px;line-height:1.3;${index === at ? `font-weight:700;color:${P.ink}` : `color:${P.muted}`}">${step.label}</div>
    </td>`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 10px;table-layout:fixed"><tr>${cells}</tr></table>`;
}

/** Three short perks of the store, shown in the marketing emails. */
function perks(brand: Brand): string {
  const perk = (title: string, text: string) =>
    `<td width="33%" valign="top" align="center" style="padding:20px 10px">
      <div style="font-family:${SERIF};font-size:14px;font-weight:700;color:${P.goldInk}">${title}</div>
      <div style="margin-top:4px;font-family:${SANS};font-size:12px;line-height:1.45;color:${P.muted}">${text}</div>
    </td>`;
  return `<tr><td bgcolor="${P.paper2}" style="background:${P.paper2};border-top:1px solid ${P.line}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    ${perk("Envíos a toda Nicaragua", `Gratis desde ${formatNio(brand.freeShippingFrom).replace(".00", "")}`)}
    ${perk("Compra a tu manera", "Por WhatsApp o con PayPal")}
    ${perk("Visítanos", `${esc(brand.address)}<br>${esc(brand.city)}`)}
  </tr></table></td></tr>`;
}

interface Frame {
  preheader: string;
  eyebrow: string;
  title: string;
  intro?: string;
  body: string;
  cta?: { label: string; href: string };
  withPerks?: boolean;
}

/** Shared design: black band with the logo, gold rule, hero, ivory body, black footer with contact data. */
function frame(brand: Brand, f: Frame): string {
  const footerLink = (href: string, label: string) =>
    `<a href="${esc(href)}" style="color:${P.gold};text-decoration:none;font-weight:700">${label}</a>`;
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(f.title)}</title></head>
<body style="margin:0;padding:0;background:${P.paper}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(f.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${P.paper}" style="background:${P.paper}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-radius:18px;overflow:hidden;box-shadow:0 18px 50px -24px rgba(11,10,9,.55)">
  <tr><td align="center" bgcolor="${P.ink}" style="background:${P.ink};padding:34px 24px 28px">
    <img data-edit="logo" src="${esc(brand.logoSrc)}" alt="${esc(brand.storeName)}" width="260" style="display:block;width:260px;max-width:80%;height:auto;margin:0 auto" />
  </td></tr>
  <tr><td height="3" bgcolor="${P.gold}" style="height:3px;line-height:3px;font-size:0;background:${P.gold};background-image:linear-gradient(90deg,${P.goldDeep},${P.goldLight},${P.goldDeep})">&nbsp;</td></tr>
  <tr><td align="center" bgcolor="${P.ink}" style="background:${P.ink};background-image:linear-gradient(180deg,${P.ink},${P.ink2});padding:40px 40px 46px">
    <div data-edit="eyebrow" style="font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:.38em;text-transform:uppercase;color:${P.gold}">${esc(f.eyebrow)}</div>
    <div style="width:44px;height:2px;line-height:2px;font-size:0;background:${P.gold};margin:16px auto 18px">&nbsp;</div>
    <h1 data-edit="title" style="margin:0;font-family:${SERIF};font-size:32px;line-height:1.2;font-weight:700;color:${P.goldLight}">${esc(f.title)}</h1>
    ${f.intro ? `<p data-edit="intro" style="margin:14px auto 0;max-width:420px;font-family:${SANS};font-size:15px;line-height:1.6;color:#e6dfd0">${f.intro}</p>` : ""}
  </td></tr>
  <tr><td bgcolor="${P.card}" style="background:${P.card};padding:36px 40px 40px">
    ${f.body}
    ${f.cta ? button(f.cta.label, f.cta.href) : ""}
  </td></tr>
  ${f.withPerks ? perks(brand) : ""}
  <tr><td align="center" bgcolor="${P.ink}" style="background:${P.ink};padding:30px 28px 32px">
    <div data-edit="tagline" style="font-family:${SERIF};font-size:15px;font-style:italic;color:${P.goldLight}">${esc(brand.tagline)}</div>
    <div style="margin-top:16px;font-family:${SANS};font-size:13px;line-height:1.9;color:${P.mutedOnInk}">
      ${footerLink(`https://instagram.com/${brand.instagramHandle}`, `@${esc(brand.instagramHandle)}`)}
      &nbsp;·&nbsp; ${footerLink(whatsappUrl(brand), esc(formatPhone(brand.whatsappNumber)))}
      &nbsp;·&nbsp; ${footerLink(url(brand), "Ir a la tienda")}<br>
      ${esc(brand.address)}, ${esc(brand.city)}
    </div>
    <div data-edit="footerNote" style="margin-top:14px;font-family:${SANS};font-size:11px;color:#7d776b">${esc(brand.footerNote ?? `Recibes este correo porque tienes una cuenta en ${brand.storeName}.`)}</div>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** Plain-text version for mail clients that do not render HTML. */
const toText = (html: string): string =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<div style="display:none[\s\S]*?<\/div>/gi, "")
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, "$1")
    .replace(/<\/(p|h1|tr|div|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#10003;/g, "✓")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();

const render = (subject: string, html: string): RenderedEmail => ({ subject, html, text: toText(html) });

/** Sent once, right after the account is created. */
export function welcomeEmail(brand: Brand, recipient: Recipient, override?: EmailCopy): RenderedEmail {
  const copy = copyOf("welcome", override);
  const vars = { storeName: brand.storeName, firstName: recipient.firstName };
  const body = [paragraph(greeting(recipient)), messageBlock(copy.message, vars, "", "message")].join("");
  return render(
    fillVariables(copy.subject, vars),
    frame(brand, {
      preheader: `Tu cuenta está lista. Descubre más en ${brand.storeName}.`,
      eyebrow: fillVariables(copy.eyebrow, vars),
      title: fillVariables(copy.title, vars),
      intro: copy.intro ? text(copy.intro, vars) : undefined,
      body,
      cta: { label: fillVariables(copy.ctaLabel, vars), href: url(brand, "/shop") },
      withPerks: true,
    }),
  );
}

/** Sent each time a product is added to the cart. */
export function cartItemEmail(brand: Brand, recipient: Recipient, item: EmailItem, override?: EmailCopy): RenderedEmail {
  const copy = copyOf("cart_item", override);
  const vars = { storeName: brand.storeName, firstName: recipient.firstName, productName: item.name };
  const body = [
    paragraph(greeting(recipient)),
    messageBlock(copy.message, vars, "", "message"),
    itemsList([item]),
    messageBlock(copy.closing, vars, "margin:16px 0 0", "closing"),
  ].join("");
  return render(
    fillVariables(copy.subject, vars),
    frame(brand, {
      preheader: `${item.name} está en tu carrito.`,
      eyebrow: fillVariables(copy.eyebrow, vars),
      title: fillVariables(copy.title, vars),
      intro: copy.intro ? text(copy.intro, vars) : undefined,
      body,
      cta: { label: fillVariables(copy.ctaLabel, vars), href: url(brand, "/cart") },
      withPerks: true,
    }),
  );
}

export interface OrderDelivery {
  address: string | null;
  phone: string | null;
}

export interface OrderPlacedContent {
  recipient: Recipient;
  code: string;
  orderId: number;
  paymentMethod: "paypal" | "whatsapp";
  total: number;
  /** PayPal orders: the amount charged in USD and the NIO-per-USD rate used for it. */
  totalUsd?: number;
  exchangeRate?: number;
  items: EmailItem[];
  delivery: OrderDelivery;
  /** Set for WhatsApp orders: the link that sends the order to the store. */
  whatsappUrl: string | null;
}

const deliveryHtml = (delivery: OrderDelivery): string =>
  [delivery.address ? esc(delivery.address) : "", delivery.phone ? `Tel. ${esc(delivery.phone)}` : ""]
    .filter(Boolean)
    .join("<br>");

/** "US$ 41.08 · tasa C$ 37 por US$ 1", or nothing when the dollar amount is unknown. */
export function usdNote(totalUsd?: number, exchangeRate?: number): string | undefined {
  if (totalUsd === undefined || exchangeRate === undefined) return undefined;
  return `Cobrado en US$ ${totalUsd.toFixed(2)} · tasa C$ ${exchangeRate} por US$ 1`;
}

/** Sent when the order is created: waiting for WhatsApp payment, or PayPal already paid. */
export function orderPlacedEmail(brand: Brand, content: OrderPlacedContent, override?: EmailCopy): RenderedEmail {
  const paid = content.paymentMethod === "paypal";
  const copy = copyOf(paid ? "order_placed_paypal" : "order_placed_whatsapp", override);
  const vars = { storeName: brand.storeName, firstName: content.recipient.firstName, orderCode: content.code };
  const body = [
    paragraph(greeting(content.recipient)),
    messageBlock(copy.message, vars, "", "message"),
    paragraph(
      `Pedido <strong style="font-family:${SERIF};font-size:17px;color:${P.ink}">${esc(content.code)}</strong>`,
      "margin-bottom:4px",
    ),
    itemsList(content.items, content.total, paid ? usdNote(content.totalUsd, content.exchangeRate) : undefined),
    deliveryHtml(content.delivery) ? infoCard("Entrega", deliveryHtml(content.delivery)) : "",
    infoCard("Pago", paid ? "PayPal · pagado" : "WhatsApp · pendiente de confirmar"),
    messageBlock(copy.closing, vars, "margin:20px 0 0", "closing"),
  ].join("");
  const cta =
    !paid && content.whatsappUrl
      ? { label: fillVariables(copy.ctaLabel, vars), href: content.whatsappUrl }
      : { label: paid ? fillVariables(copy.ctaLabel, vars) : "Ver mis pedidos", href: url(brand, "/account") };
  return render(
    fillVariables(copy.subject, vars),
    frame(brand, {
      preheader: paid ? `Tu pago de ${content.code} fue recibido.` : `Confirma tu pedido ${content.code} por WhatsApp.`,
      eyebrow: fillVariables(copy.eyebrow, vars),
      title: fillVariables(copy.title, vars),
      intro: copy.intro ? text(copy.intro, vars) : undefined,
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
  delivery: OrderDelivery;
  refundPending: boolean;
}

const STATUS_KEY = {
  confirmed: "order_confirmed",
  preparing: "order_preparing",
  out_for_delivery: "order_out_for_delivery",
  delivered: "order_delivered",
  cancelled: "order_cancelled",
} as const satisfies Record<OrderStatusContent["status"], EmailKey>;

/** Sent when an admin or courier moves the order to a status the customer should know about. */
export function orderStatusEmail(brand: Brand, content: OrderStatusContent, override?: EmailCopy): RenderedEmail {
  const copy = copyOf(STATUS_KEY[content.status], override);
  const vars = {
    storeName: brand.storeName,
    firstName: content.recipient.firstName,
    orderCode: content.code,
    courierName: content.courier?.name ?? "",
  };
  const parts: string[] = [
    paragraph(greeting(content.recipient)),
    messageBlock(copy.message, vars, "", "message"),
    paragraph(`Pedido <strong style="font-family:${SERIF};font-size:17px;color:${P.ink}">${esc(content.code)}</strong>`, "margin-bottom:0"),
  ];

  if (content.status === "cancelled") {
    const refund = content.refundPending
      ? "Como pagaste con PayPal, te haremos el reembolso y te avisaremos cuando esté listo."
      : "Si tienes dudas, escríbenos por WhatsApp y lo revisamos juntos.";
    parts.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0"><tr><td bgcolor="${P.dangerBg}" style="background:${P.dangerBg};border-radius:10px;padding:16px 20px;font-family:${SANS};font-size:15px;line-height:1.6;color:${P.danger}">${refund}</td></tr></table>`,
    );
  } else {
    parts.push(tracker(content.status));
  }

  if (content.status === "out_for_delivery") {
    if (content.courier) {
      const phone = content.courier.phone
        ? `<br><a href="tel:${esc(content.courier.phone)}" style="color:${P.goldInk};font-weight:700">${esc(content.courier.phone)}</a>`
        : "";
      parts.push(infoCard("Quien lo lleva", `<strong>${esc(content.courier.name)}</strong>${phone}`));
    }
    if (deliveryHtml(content.delivery)) parts.push(infoCard("Dirección de entrega", deliveryHtml(content.delivery)));
  }
  parts.push(messageBlock(copy.closing, vars, "margin:20px 0 0", "closing"));

  return render(
    fillVariables(copy.subject, vars),
    frame(brand, {
      preheader: `Pedido ${content.code}: ${fillVariables(copy.eyebrow, vars).toLowerCase()}.`,
      eyebrow: fillVariables(copy.eyebrow, vars),
      title: fillVariables(copy.title, vars),
      intro: copy.intro ? text(copy.intro, vars) : undefined,
      body: parts.join(""),
      cta: { label: fillVariables(copy.ctaLabel, vars), href: url(brand, "/account") },
    }),
  );
}

export interface AbandonedCartContent {
  recipient: Recipient;
  items: EmailItem[];
  total: number;
}

/** The one reminder sent to a customer whose cart has been idle for days. */
export function abandonedCartEmail(brand: Brand, content: AbandonedCartContent, override?: EmailCopy): RenderedEmail {
  const copy = copyOf("abandoned_cart", override);
  const vars = { storeName: brand.storeName, firstName: content.recipient.firstName || "aquí" };
  const body = [
    paragraph(greeting(content.recipient)),
    messageBlock(copy.message, vars, "", "message"),
    itemsList(content.items, content.total),
    messageBlock(copy.closing, vars, "margin:18px 0 0", "closing"),
  ].join("");
  return render(
    fillVariables(copy.subject, vars),
    frame(brand, {
      preheader: "Tus productos siguen en tu carrito.",
      eyebrow: fillVariables(copy.eyebrow, vars),
      title: fillVariables(copy.title, vars),
      intro: copy.intro ? text(copy.intro, vars) : undefined,
      body,
      cta: { label: fillVariables(copy.ctaLabel, vars), href: url(brand, "/cart") },
      withPerks: true,
    }),
  );
}

/** Password recovery link. The link works for one hour. */
export function passwordResetEmail(brand: Brand, resetUrl: string, override?: EmailCopy): RenderedEmail {
  const copy = copyOf("password_reset", override);
  const vars = { storeName: brand.storeName };
  const body = [
    paragraph("Hola,"),
    messageBlock(copy.message, vars, "", "message"),
    messageBlock(copy.closing, vars, `color:${P.muted};margin-bottom:0`, "closing"),
  ].join("");
  const fallback = `<p style="margin:26px 0 0;font-family:${SANS};font-size:12px;line-height:1.6;color:${P.muted}">Si el botón no funciona, copia y pega este enlace en tu navegador:<br><span style="word-break:break-all;color:${P.goldInk}">${esc(resetUrl)}</span></p>`;
  return render(
    fillVariables(copy.subject, vars),
    frame(brand, {
      preheader: "Cambia tu contraseña de forma segura.",
      eyebrow: fillVariables(copy.eyebrow, vars),
      title: fillVariables(copy.title, vars),
      intro: copy.intro ? text(copy.intro, vars) : undefined,
      body: body + button(fillVariables(copy.ctaLabel, vars), resetUrl) + fallback,
    }),
  );
}

export interface AdminNewOrderContent {
  code: string;
  total: string;
  paymentLabel: string;
}

/** Sent to the admins when an order comes in. Text is editable from the Correos page. */
export function adminNewOrderEmail(brand: Brand, content: AdminNewOrderContent, override?: EmailCopy): RenderedEmail {
  const copy = copyOf("admin_new_order", override);
  const vars = { storeName: brand.storeName, orderCode: content.code, total: content.total };
  const body = [
    paragraph(`Pedido <strong style="font-family:${SERIF};font-size:17px;color:${P.ink}">${esc(content.code)}</strong>`),
    paragraph(`Total: <strong>${esc(content.total)}</strong>`),
    paragraph(`Pago: ${esc(content.paymentLabel)}`),
    messageBlock(copy.message, vars, "", "message"),
  ].join("");
  return render(
    fillVariables(copy.subject, vars),
    frame(brand, {
      preheader: `Nuevo pedido ${content.code} en ${brand.storeName}.`,
      eyebrow: fillVariables(copy.eyebrow, vars),
      title: fillVariables(copy.title, vars),
      intro: copy.intro ? text(copy.intro, vars) : undefined,
      body,
      cta: { label: fillVariables(copy.ctaLabel, vars), href: url(brand, "/admin/orders") },
    }),
  );
}

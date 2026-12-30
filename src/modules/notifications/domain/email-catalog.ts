/**
 * Every email the store sends, with the text it ships with and the parts an admin may change.
 * The structure of each email (header, tracker, product list, cards) stays fixed; the admin
 * edits the words around it. Texts may use `{{variables}}`, replaced when the email is sent.
 */
export const EMAIL_KEYS = [
  "welcome",
  "cart_item",
  "order_placed_whatsapp",
  "order_placed_paypal",
  "order_confirmed",
  "order_preparing",
  "order_out_for_delivery",
  "order_delivered",
  "order_cancelled",
  "admin_new_order",
  "abandoned_cart",
  "password_reset",
] as const;
export type EmailKey = (typeof EMAIL_KEYS)[number];

export const COPY_FIELDS = ["subject", "eyebrow", "title", "intro", "message", "closing", "ctaLabel"] as const;
export type CopyField = (typeof COPY_FIELDS)[number];

/** The editable words of one email. An empty `intro`, `message` or `closing` simply hides that part. */
export type EmailCopy = Record<CopyField, string>;

/** Fields that cannot be left empty: without them the email makes no sense. */
export const REQUIRED_FIELDS: readonly CopyField[] = ["subject", "title", "ctaLabel"];

export const COPY_LIMITS: Record<CopyField, number> = {
  subject: 150,
  eyebrow: 60,
  title: 120,
  intro: 300,
  message: 2000,
  closing: 1000,
  ctaLabel: 40,
};

export type EmailGroup = "Cuenta" | "Carrito" | "Pedidos" | "Seguridad";

export interface EmailVariable {
  name: string;
  description: string;
  example: string;
}

export interface EmailDefinition {
  key: EmailKey;
  group: EmailGroup;
  /** Name shown to the admin. */
  name: string;
  /** When the customer receives it. */
  trigger: string;
  /** Password recovery cannot be switched off: a customer locked out would have no way back. */
  canDisable: boolean;
  variables: EmailVariable[];
  defaults: EmailCopy;
}

const STORE: EmailVariable = { name: "storeName", description: "Nombre de la tienda", example: "Valyrio Plus" };
const FIRST_NAME: EmailVariable = { name: "firstName", description: "Nombre del cliente", example: "Ana" };
const ORDER_CODE: EmailVariable = { name: "orderCode", description: "Código del pedido", example: "VAL-000123" };

const orderStatus = (
  key: EmailKey,
  name: string,
  trigger: string,
  defaults: Pick<EmailCopy, "subject" | "eyebrow" | "title" | "intro">,
  extra: EmailVariable[] = [],
): EmailDefinition => ({
  key,
  group: "Pedidos",
  name,
  trigger,
  canDisable: true,
  variables: [STORE, FIRST_NAME, ORDER_CODE, ...extra],
  defaults: { ...defaults, message: "", closing: "", ctaLabel: "Ver mis pedidos" },
});

export const EMAIL_DEFINITIONS: EmailDefinition[] = [
  {
    key: "welcome",
    group: "Cuenta",
    name: "Bienvenida",
    trigger: "Cuando el cliente crea su cuenta (con correo o con Google).",
    canDisable: true,
    variables: [STORE, FIRST_NAME],
    defaults: {
      subject: "Te damos la bienvenida a {{storeName}}: descubre más",
      eyebrow: "Te damos la bienvenida",
      title: "Descubre más",
      intro: "Tu cuenta en {{storeName}} ya está lista.",
      message:
        "Gracias por crear tu cuenta en **{{storeName}}**. Aquí encontrarás accesorios con personalidad: piezas nuevas y las que más se están llevando.\n\nGuarda lo que te guste en tu carrito y termina tu compra cuando quieras: por WhatsApp o con PayPal.",
      closing: "",
      ctaLabel: "Descubrir la colección",
    },
  },
  {
    key: "cart_item",
    group: "Carrito",
    name: "Producto agregado al carrito",
    trigger: "Cada vez que el cliente agrega un producto a su carrito.",
    canDisable: true,
    variables: [STORE, FIRST_NAME, { name: "productName", description: "Producto agregado", example: "Anillo Infinito Plata 925" }],
    defaults: {
      subject: "Agregaste {{productName}} a tu carrito",
      eyebrow: "Tu carrito",
      title: "Buena elección",
      intro: "Lo guardamos para ti.",
      message: "Esto es lo que acabas de agregar a tu carrito:",
      closing: "Si lo terminas pronto, aseguras tu talla antes de que se agote.",
      ctaLabel: "Ver mi carrito",
    },
  },
  {
    key: "abandoned_cart",
    group: "Carrito",
    name: "Recordatorio de carrito abandonado",
    trigger: "Una sola vez, cuando el carrito lleva varios días sin movimiento.",
    canDisable: true,
    variables: [STORE, FIRST_NAME],
    defaults: {
      subject: "Te dejamos tu carrito, {{firstName}}",
      eyebrow: "Tu carrito te espera",
      title: "¿Te quedaste con ganas?",
      intro: "Lo que elegiste sigue aquí.",
      message: "Dejaste estas piezas en tu carrito. Las guardamos para ti:",
      closing: "Los productos se pueden agotar, así que termina tu compra cuando te quede bien. ¿Dudas? Escríbenos por WhatsApp.",
      ctaLabel: "Terminar mi compra",
    },
  },
  {
    key: "order_placed_whatsapp",
    group: "Pedidos",
    name: "Pedido recibido (pago por WhatsApp)",
    trigger: "Cuando el cliente hace un pedido y va a pagar por WhatsApp.",
    canDisable: true,
    variables: [STORE, FIRST_NAME, ORDER_CODE],
    defaults: {
      subject: "Recibimos tu pedido {{orderCode}}",
      eyebrow: "Pedido registrado",
      title: "Ya casi es tuyo",
      intro: "Para confirmar el pago, envía tu pedido a la tienda por WhatsApp con el botón de abajo.",
      message: "",
      closing: "",
      ctaLabel: "Enviar pedido por WhatsApp",
    },
  },
  {
    key: "order_placed_paypal",
    group: "Pedidos",
    name: "Pago recibido (PayPal)",
    trigger: "Cuando el cliente paga con PayPal y el pago queda verificado.",
    canDisable: true,
    variables: [STORE, FIRST_NAME, ORDER_CODE],
    defaults: {
      subject: "¡Pago recibido! Pedido {{orderCode}}",
      eyebrow: "Pago recibido",
      title: "¡Gracias por tu compra!",
      intro: "Recibimos tu pago. Te avisaremos cada vez que tu pedido avance.",
      message: "",
      closing: "",
      ctaLabel: "Ver mis pedidos",
    },
  },
  orderStatus("order_confirmed", "Pedido: pago confirmado", "Cuando el admin confirma el pago del pedido.", {
    subject: "Tu pedido {{orderCode}} pago confirmado",
    eyebrow: "Pago confirmado",
    title: "Tu pago está confirmado",
    intro: "Ya tienes tu factura. Pronto empezamos a preparar tu pedido.",
  }),
  orderStatus("order_preparing", "Pedido: en preparación", "Cuando el pedido pasa a preparación.", {
    subject: "Tu pedido {{orderCode}} en preparación",
    eyebrow: "En preparación",
    title: "Estamos preparando tu pedido",
    intro: "Lo estamos dejando listo. Te avisaremos en cuanto salga a entrega.",
  }),
  orderStatus(
    "order_out_for_delivery",
    "Pedido: en camino",
    "Cuando el pedido sale a entrega (el correo incluye al motorizado y la dirección).",
    {
      subject: "Tu pedido {{orderCode}} va en camino",
      eyebrow: "En camino",
      title: "¡Tu pedido va en camino!",
      intro: "Ya salió a entrega. Mantén tu teléfono a la mano.",
    },
    [{ name: "courierName", description: "Motorizado asignado (vacío si no hay)", example: "Carlos Moto" }],
  ),
  orderStatus("order_delivered", "Pedido: entregado", "Cuando el motorizado o el admin marca el pedido como entregado.", {
    subject: "Tu pedido {{orderCode}} fue entregado",
    eyebrow: "Entregado",
    title: "Tu pedido llegó",
    intro: "Esperamos que lo disfrutes. ¡Gracias por comprar con nosotros!",
  }),
  orderStatus("order_cancelled", "Pedido: cancelado", "Cuando se cancela el pedido (por el cliente o por el admin).", {
    subject: "Tu pedido {{orderCode}} fue cancelado",
    eyebrow: "Pedido cancelado",
    title: "Tu pedido fue cancelado",
    intro: "El stock quedó disponible de nuevo.",
  }),
  {
    key: "admin_new_order",
    group: "Pedidos",
    name: "Pedido nuevo (aviso al admin)",
    trigger: "Cada vez que entra un pedido nuevo. Se envía a todos los admins activos.",
    canDisable: true,
    variables: [STORE, ORDER_CODE, { name: "total", description: "Total del pedido en córdobas", example: "C$ 1,520" }],
    defaults: {
      subject: "Nuevo pedido {{orderCode}}",
      eyebrow: "Pedido nuevo",
      title: "Llegó un pedido",
      intro: "Revísalo en el panel de administración.",
      message: "",
      closing: "",
      ctaLabel: "Abrir pedidos",
    },
  },
  {
    key: "password_reset",
    group: "Seguridad",
    name: "Recuperar contraseña",
    trigger: "Cuando alguien pide restablecer su contraseña. No se puede desactivar.",
    canDisable: false,
    variables: [STORE],
    defaults: {
      subject: "Recupera tu contraseña",
      eyebrow: "Seguridad",
      title: "Recupera tu contraseña",
      intro: "",
      message:
        "Recibimos una solicitud para restablecer la contraseña de tu cuenta. Si no fuiste tú, puedes ignorar este correo: tu contraseña no cambia.",
      closing: "Por seguridad, este enlace expira en una hora.",
      ctaLabel: "Cambiar contraseña",
    },
  },
];

export const definitionOf = (key: EmailKey): EmailDefinition => EMAIL_DEFINITIONS.find((d) => d.key === key)!;

export const isEmailKey = (value: string): value is EmailKey => (EMAIL_KEYS as readonly string[]).includes(value);

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z]+)\s*\}\}/g;

/** Names used in `text` that the email does not provide, so a typo is caught on save, not in a customer's inbox. */
export const unknownVariables = (text: string, allowed: readonly EmailVariable[]): string[] => {
  const names = new Set(allowed.map((v) => v.name));
  const bad = new Set<string>();
  for (const match of text.matchAll(VARIABLE_PATTERN)) if (!names.has(match[1]!)) bad.add(match[1]!);
  return [...bad];
};

/** Replaces `{{name}}` with the value. Values are inserted as given: escaping is the renderer's job. */
export const fillVariables = (text: string, values: Record<string, string>): string =>
  text.replace(VARIABLE_PATTERN, (_all, name: string) => values[name] ?? "");

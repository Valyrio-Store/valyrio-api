/** The store's colors, taken from the storefront (`tokens.css`): deep black and gold on warm ivory. */
export const PALETTE = {
  ink: "#0b0a09",
  ink2: "#1c1a17",
  gold: "#d4ad57",
  goldLight: "#f7e3a1",
  goldSoft: "#f1d78e",
  goldDeep: "#9b7426",
  /** Dark gold for text on light backgrounds (passes contrast). */
  goldInk: "#7d5c17",
  paper: "#f6f1e8",
  paper2: "#eee6d7",
  card: "#fffdf9",
  line: "#ddd4c4",
  text: "#2a2620",
  muted: "#6b6558",
  /** Muted text on the black bands. */
  mutedOnInk: "#a8a193",
  danger: "#991b1b",
  dangerBg: "#fee2e2",
} as const;

/** Reference to the logo bundled with the API, attached to the email as an inline image. */
export const BUNDLED_LOGO = "cid:valyrio-logo";

/** Who the store is in emails. Built from configuration, so it can change without code. */
export interface Brand {
  storeName: string;
  tagline: string;
  /** Public URL of the storefront, the base for every link in an email. */
  frontendUrl: string;
  /** `cid:` reference to the bundled logo, or a public URL that replaces it. */
  logoSrc: string;
  instagramHandle: string;
  /** WhatsApp number, digits only with country code. */
  whatsappNumber: string;
  address: string;
  city: string;
  /** Córdobas. Shown as a perk in marketing emails. */
  freeShippingFrom: number;
  /** Small print at the bottom of every email. Defaults to "you receive this because you have an account". */
  footerNote?: string;
}

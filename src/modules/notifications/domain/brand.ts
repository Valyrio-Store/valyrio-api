/** How the store looks in emails. Set from environment variables, so it can change without code. */
export interface Brand {
  storeName: string;
  tagline: string;
  /** Hex color used for the header and the buttons. */
  color: string;
  /** Public URL of the logo. When empty, the store name is shown instead. */
  logoUrl: string | null;
  /** Public URL of the storefront, the base for every link in an email. */
  frontendUrl: string;
}

import { PaymentSnapshot } from "./payment";

interface ChargedLine {
  productId: number;
  sizeId: number | null;
  /** In the charged currency: US$ for PayPal. */
  unitPrice: number;
  subtotal: number;
}

/**
 * The córdobas price of a line of a PayPal order. The payment snapshot keeps the original prices;
 * converting with the rate is only the fallback, because it can be off by a few centavos
 * (C$ 1,200 would read C$ 1,199.91).
 */
export function nioPrices(line: ChargedLine, exchangeRate: number | null, snapshot?: PaymentSnapshot): { unitPrice: number; subtotal: number } {
  const paid = snapshot?.lines.find((l) => l.productId === line.productId && (l.sizeId ?? null) === line.sizeId);
  if (paid) return { unitPrice: paid.unitPriceNio, subtotal: paid.subtotalNio };

  const convert = (usd: number) => Math.round(usd * (exchangeRate ?? 1) * 100) / 100;
  return { unitPrice: convert(line.unitPrice), subtotal: convert(line.subtotal) };
}

import { PaymentRecord, PaymentSnapshot } from "./payment";

export interface NewPayment {
  paypalOrderId: string;
  userId: number;
  amountUsd: number;
  exchangeRate: number;
  snapshot: PaymentSnapshot;
}

export interface PaymentRepository {
  create(payment: NewPayment): Promise<void>;
  findByPaypalOrderId(paypalOrderId: string): Promise<PaymentRecord | null>;
  markCaptured(paypalOrderId: string, at: Date): Promise<void>;
}

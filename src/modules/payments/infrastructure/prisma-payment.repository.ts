import { Prisma, PrismaClient } from "@prisma/client";
import { PaymentRecord, PaymentSnapshot } from "../domain/payment";
import { NewPayment, PaymentRepository } from "../domain/payment.repository";

export class PrismaPaymentRepository implements PaymentRepository {
  constructor(private readonly db: PrismaClient) {}

  async create(payment: NewPayment): Promise<void> {
    await this.db.payment.create({
      data: {
        paypalOrderId: payment.paypalOrderId,
        userId: payment.userId,
        amount: payment.amountUsd,
        exchangeRate: payment.exchangeRate,
        snapshot: payment.snapshot as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async findByPaypalOrderId(paypalOrderId: string): Promise<PaymentRecord | null> {
    const record = await this.db.payment.findUnique({ where: { paypalOrderId } });
    if (!record) return null;
    return {
      id: record.id,
      paypalOrderId: record.paypalOrderId,
      userId: record.userId,
      status: record.status,
      amountUsd: record.amount.toNumber(),
      exchangeRate: record.exchangeRate.toNumber(),
      snapshot: record.snapshot as unknown as PaymentSnapshot,
    };
  }

  async markCaptured(paypalOrderId: string, at: Date): Promise<void> {
    await this.db.payment.update({ where: { paypalOrderId }, data: { status: "captured", capturedAt: at } });
  }
}

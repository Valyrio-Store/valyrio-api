import { PrismaClient } from "@prisma/client";
import { Role } from "../../../shared/domain/roles";
import { CourierDirectory } from "../domain/order.repository";

export class PrismaCourierDirectory implements CourierDirectory {
  constructor(private readonly db: PrismaClient) {}

  async isActiveCourier(userId: number): Promise<boolean> {
    const count = await this.db.user.count({ where: { id: userId, roleId: Role.COURIER, status: "Activo" } });
    return count === 1;
  }
}

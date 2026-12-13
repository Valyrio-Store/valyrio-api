import { describe, expect, it } from "vitest";
import { OrderService } from "../src/modules/orders/application/order.service";
import { Order, OrderStatus } from "../src/modules/orders/domain/order";
import { CourierAssignment, OrderRepository, StatusChange } from "../src/modules/orders/domain/order.repository";

const baseOrder = (status: OrderStatus, courierId: number | null): Order =>
  ({
    id: 1,
    status,
    paymentMethod: "whatsapp",
    paidAt: null,
    customer: { id: 10, name: "Ana", email: "a@x.com" },
    courier: courierId ? { id: courierId, name: "Moto", phone: null } : null,
    delivery: { address: "Km 8", phone: "88887777", notes: null },
  }) as unknown as Order;

function setup(order: Order, activeCouriers: number[] = [5]) {
  const calls: { transition?: StatusChange; assign?: CourierAssignment } = {};
  const repo = {
    findById: async () => order,
    transition: async (change: StatusChange) => ((calls.transition = change), order),
    assignCourier: async (assignment: CourierAssignment) => ((calls.assign = assignment), order),
  } as unknown as OrderRepository;
  const service = new OrderService(
    repo,
    {} as never,
    { storeName: "V", whatsappNumber: "1", timeZone: "UTC" },
    { isActiveCourier: async (id) => activeCouriers.includes(id) },
  );
  return { service, calls };
}

const admin = { id: 1, roleId: 1 };
const courier = { id: 5, roleId: 3 };

describe("courier permissions", () => {
  it("lets the assigned courier start and finish a delivery", async () => {
    const { service, calls } = setup(baseOrder("preparing", 5));
    await service.changeStatus(courier, 1, "out_for_delivery", "On my way");
    expect(calls.transition).toMatchObject({ to: "out_for_delivery", actorId: 5, note: "On my way" });
  });

  it("does not let a courier do anything else", async () => {
    const { service } = setup(baseOrder("preparing", 5));
    await expect(service.changeStatus(courier, 1, "cancelled")).rejects.toMatchObject({ status: 403 });
    await expect(service.changeStatus(courier, 1, "preparing")).rejects.toMatchObject({ status: 403 });
  });

  it("hides orders of other couriers", async () => {
    const { service } = setup(baseOrder("preparing", 6));
    await expect(service.get(courier, 1)).rejects.toMatchObject({ status: 404 });
    await expect(service.changeStatus(courier, 1, "delivered")).rejects.toMatchObject({ status: 404 });
  });

  it("does not let a courier skip an unpaid order past confirmation", async () => {
    const { service } = setup(baseOrder("pending_payment", 5));
    await expect(service.changeStatus(courier, 1, "delivered")).rejects.toMatchObject({ status: 409 });
  });
});

describe("assigning a courier", () => {
  it("accepts an active courier", async () => {
    const { service, calls } = setup(baseOrder("confirmed", null));
    await service.assignCourier(admin, 1, 5);
    expect(calls.assign).toMatchObject({ orderId: 1, courierId: 5, actorId: 1 });
  });

  it("rejects users that are not active couriers", async () => {
    const { service } = setup(baseOrder("confirmed", null));
    await expect(service.assignCourier(admin, 1, 77)).rejects.toMatchObject({ status: 422 });
  });

  it("can clear the courier", async () => {
    const { service, calls } = setup(baseOrder("confirmed", 5));
    await service.assignCourier(admin, 1, null);
    expect(calls.assign?.courierId).toBeNull();
  });

  it("refuses finished orders", async () => {
    for (const status of ["delivered", "cancelled"] as const) {
      const { service } = setup(baseOrder(status, 5));
      await expect(service.assignCourier(admin, 1, 5)).rejects.toMatchObject({ status: 409 });
    }
  });
});

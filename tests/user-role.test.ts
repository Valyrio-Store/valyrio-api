import { describe, expect, it } from "vitest";
import { UserService } from "../src/modules/users/application/user.service";
import { UserProfile } from "../src/modules/users/domain/user";
import { UserRepository } from "../src/modules/users/domain/user.repository";
import { ConflictError, ForbiddenError, NotFoundError } from "../src/shared/domain/errors";
import { Role } from "../src/shared/domain/roles";

const profileOf = (id: number, roleId: number) => ({ id, roleId }) as UserProfile;

function setup(opts: { roleId: number; openDeliveries?: number }) {
  const calls: { id: number; roleId: number }[] = [];
  const repo = {
    findProfile: async (id: number) => (id === 9 ? profileOf(9, opts.roleId) : null),
    countOpenDeliveries: async () => opts.openDeliveries ?? 0,
    updateRole: async (id: number, roleId: number) => {
      calls.push({ id, roleId });
      return profileOf(id, roleId);
    },
  } as unknown as UserRepository;
  const service = new UserService(repo, {} as never, {} as never, "avatars");
  return { service, calls };
}
const admin = { id: 1, roleId: Role.ADMIN };

describe("UserService.updateRole", () => {
  it("promotes a customer to admin", async () => {
    const { service, calls } = setup({ roleId: Role.CUSTOMER });
    const result = await service.updateRole(admin, 9, "admin");
    expect(result.roleId).toBe(Role.ADMIN);
    expect(calls).toEqual([{ id: 9, roleId: Role.ADMIN }]);
  });

  it("does nothing when the role is already that one", async () => {
    const { service, calls } = setup({ roleId: Role.COURIER });
    await service.updateRole(admin, 9, "courier");
    expect(calls).toEqual([]);
  });

  it("does not let an admin change their own role", async () => {
    const { service } = setup({ roleId: Role.ADMIN });
    await expect(service.updateRole({ id: 9, roleId: Role.ADMIN }, 9, "customer")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("refuses to move a courier who still has orders to deliver", async () => {
    const { service, calls } = setup({ roleId: Role.COURIER, openDeliveries: 2 });
    await expect(service.updateRole(admin, 9, "admin")).rejects.toBeInstanceOf(ConflictError);
    expect(calls).toEqual([]);
  });

  it("moves a courier without pending orders", async () => {
    const { service } = setup({ roleId: Role.COURIER, openDeliveries: 0 });
    expect((await service.updateRole(admin, 9, "customer")).roleId).toBe(Role.CUSTOMER);
  });

  it("reports a missing user", async () => {
    const { service } = setup({ roleId: Role.CUSTOMER });
    await expect(service.updateRole(admin, 77, "admin")).rejects.toBeInstanceOf(NotFoundError);
  });
});

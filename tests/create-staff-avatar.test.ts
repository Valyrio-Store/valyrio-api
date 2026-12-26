import { describe, expect, it, vi } from "vitest";
import { UserService } from "../src/modules/users/application/user.service";
import { NewUser } from "../src/modules/users/domain/user";

function setup() {
  const created: NewUser[] = [];
  const users = {
    findAccountByEmail: async () => null,
    create: vi.fn(async (user: NewUser) => (created.push(user), { id: 7 })),
    findProfile: async () => ({ id: 7 }),
  };
  const storage = { upload: vi.fn(async () => "https://cdn.example.com/avatar/a.png") };
  const hasher = { hash: async () => "hash" };
  const service = new UserService(users as never, storage as never, hasher as never, "avatar");
  return { service, storage, created };
}
const input = { role: "courier" as const, email: "m@example.com", password: "12345678", firstName: "Mo", lastName: "Tor" };
const file = { buffer: Buffer.from("x"), originalName: "a.png", mimeType: "image/png" };

describe("UserService.createStaff avatar", () => {
  it("uploads the optional photo and stores its url", async () => {
    const { service, storage, created } = setup();
    await service.createStaff(input, file);
    expect(storage.upload).toHaveBeenCalledWith("avatar", file);
    expect(created[0].avatarUrl).toBe("https://cdn.example.com/avatar/a.png");
  });

  it("does not upload or set an avatar when none is given", async () => {
    const { service, storage, created } = setup();
    await service.createStaff(input);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(created[0].avatarUrl).toBeUndefined();
  });
});

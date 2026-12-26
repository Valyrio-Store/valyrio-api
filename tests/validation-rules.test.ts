import { describe, expect, it } from "vitest";
import { createStaffSchema, updateProfileSchema } from "../src/modules/users/presentation/user.schemas";
import { passwordRule, phoneRule } from "../src/shared/http/validation-rules";

describe("passwordRule", () => {
  it.each(["abc12345", "Valyrio2026", "x".repeat(127) + "1"])("accepts %s", (value) => {
    expect(passwordRule.safeParse(value).success).toBe(true);
  });
  it.each([
    ["short1", "at least 8"],
    ["onlyletters", "one number"],
    ["12345678", "one letter"],
    ["a1".repeat(65), "at most 128"],
  ])("rejects %s", (value, message) => {
    const result = passwordRule.safeParse(value);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain(message);
  });
});

describe("phoneRule", () => {
  it.each(["8888 1234", "+505 8888-1234", "(505) 8888.1234", ""])("accepts '%s'", (value) => {
    expect(phoneRule.safeParse(value).success).toBe(true);
  });
  it.each(["1234567", "abc12345678", "1".repeat(16), "8888 1234 ext 5", "+".repeat(30)])("rejects '%s'", (value) => {
    expect(phoneRule.safeParse(value).success).toBe(false);
  });
});

describe("schemas that use the rules", () => {
  const staff = { role: "courier", email: "m@example.com", password: "abc12345", firstName: "Mo", lastName: "Tor" };
  it("creates staff with an optional phone", () => {
    expect(createStaffSchema.safeParse(staff).success).toBe(true);
    expect(createStaffSchema.safeParse({ ...staff, phone: "8888 1234" }).success).toBe(true);
    expect(createStaffSchema.safeParse({ ...staff, phone: "12" }).success).toBe(false);
    expect(createStaffSchema.safeParse({ ...staff, password: "12345678" }).success).toBe(false);
  });
  it("lets a profile clear the phone but not save a bad one", () => {
    expect(updateProfileSchema.safeParse({ phone: null }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ phone: "x".repeat(40) }).success).toBe(false);
  });
});

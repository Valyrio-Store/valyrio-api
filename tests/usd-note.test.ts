import { describe, expect, it } from "vitest";
import { usdNote } from "../src/modules/notifications/domain/email-templates";

describe("usdNote", () => {
  it("shows the dollar amount and the rate used", () => {
    expect(usdNote(41.08, 37)).toBe("Cobrado en US$ 41.08 · tasa C$ 37 por US$ 1");
  });

  it("shows nothing when either value is unknown", () => {
    expect(usdNote(undefined, 37)).toBeUndefined();
    expect(usdNote(41.08, undefined)).toBeUndefined();
  });
});

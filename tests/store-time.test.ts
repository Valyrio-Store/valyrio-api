import { describe, expect, it } from "vitest";
import { addDays, localDateKey, parseLocalDate, startOfLocalDay } from "../src/shared/domain/store-time";

const TZ = "America/Managua";

describe("store time", () => {
  it("finds the local date of an instant", () => {
    expect(localDateKey(new Date("2026-12-13T05:59:00Z"), TZ)).toBe("2026-12-12");
    expect(localDateKey(new Date("2026-12-13T06:00:00Z"), TZ)).toBe("2026-12-13");
  });

  it("starts the local day at 06:00 UTC", () => {
    expect(startOfLocalDay(new Date("2026-12-12T20:30:00Z"), TZ).toISOString()).toBe("2026-12-12T06:00:00.000Z");
    expect(startOfLocalDay(new Date("2026-12-13T01:00:00Z"), TZ).toISOString()).toBe("2026-12-12T06:00:00.000Z");
  });

  it("reads YYYY-MM-DD as a local day", () => {
    expect(parseLocalDate("2026-12-12", TZ).toISOString()).toBe("2026-12-12T06:00:00.000Z");
    expect(addDays(parseLocalDate("2026-12-12", TZ), 1).toISOString()).toBe("2026-12-13T06:00:00.000Z");
  });

  it("works for UTC itself", () => {
    expect(parseLocalDate("2026-12-12", "UTC").toISOString()).toBe("2026-12-12T00:00:00.000Z");
  });
});

import { describe, expect, it } from "vitest";
import { buildReport, reportWindow } from "../src/modules/reports/domain/biweekly-report";
import { dayKey, groupSales, isoWeekKey, monthKey } from "../src/modules/reports/domain/sales-stats";

describe("period keys", () => {
  it("uses ISO weeks, including the year boundary", () => {
    expect(isoWeekKey(new Date("2026-12-12T10:00:00Z"))).toBe("2026-W50");
    expect(isoWeekKey(new Date("2021-01-03T10:00:00Z"))).toBe("2020-W53");
    expect(isoWeekKey(new Date("2024-12-30T10:00:00Z"))).toBe("2025-W01");
  });

  it("formats days and months in UTC", () => {
    expect(dayKey(new Date("2026-03-05T23:30:00Z"))).toBe("2026-03-05");
    expect(monthKey(new Date("2026-03-05T23:30:00Z"))).toBe("2026-03");
  });
});

describe("groupSales", () => {
  it("sums totals per period, counts orders and sorts by period", () => {
    const buckets = groupSales(
      [
        { createdAt: new Date("2026-03-06T10:00:00Z"), total: 10.1 },
        { createdAt: new Date("2026-03-05T10:00:00Z"), total: 5 },
        { createdAt: new Date("2026-03-06T20:00:00Z"), total: 0.2 },
      ],
      dayKey,
    );
    expect(buckets).toEqual([
      { period: "2026-03-05", total: 5, orders: 1 },
      { period: "2026-03-06", total: 10.3, orders: 2 },
    ]);
  });
});

describe("biweekly report", () => {
  it("covers the last 15 UTC days, today included", () => {
    const { from, to, end } = reportWindow(new Date("2026-12-12T15:45:00Z"));
    expect(from.toISOString()).toBe("2026-11-28T00:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-12T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-13T00:00:00.000Z");
  });

  it("totals sales, units and the per-product share", () => {
    const window = reportWindow(new Date("2026-12-12T15:45:00Z"));
    const report = buildReport(
      [
        {
          createdAt: new Date("2026-12-10T10:00:00Z"),
          total: 30,
          items: [
            { productName: "Ring", quantity: 1, subtotalUsd: 10 },
            { productName: "Watch", quantity: 3, subtotalUsd: 20 },
          ],
        },
        {
          createdAt: new Date("2026-12-11T10:00:00Z"),
          total: 15,
          items: [{ productName: "Ring", quantity: 1, subtotalUsd: 15 }],
        },
      ],
      window,
      "RQ-1",
      7,
    );

    expect(report.totalSales).toBe(45);
    expect(report.unitsSold).toBe(5);
    expect(report.ordersProcessed).toBe(2);
    expect(report.dailyAverage).toBe(3);
    expect(report.dailySales.map((day) => day.totalSales)).toEqual([30, 15]);
    expect(report.productBreakdown).toEqual([
      { productName: "Watch", quantitySold: 3, totalAmount: 20, percentage: 60 },
      { productName: "Ring", quantitySold: 2, totalAmount: 25, percentage: 40 },
    ]);
  });

  it("handles a window without orders", () => {
    const report = buildReport([], reportWindow(new Date("2026-12-12T00:00:00Z")), "RQ-2", 1);
    expect(report).toMatchObject({ totalSales: 0, unitsSold: 0, dailyAverage: 0, productBreakdown: [] });
  });
});

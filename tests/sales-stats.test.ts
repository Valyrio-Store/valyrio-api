import { describe, expect, it } from "vitest";
import { buildReport, reportWindow } from "../src/modules/reports/domain/biweekly-report";
import { dayKey, groupSales, isoWeekKey, monthKey } from "../src/modules/reports/domain/sales-stats";

const TZ = "America/Managua"; // UTC-6, no daylight saving time

describe("period keys use the store's time zone", () => {
  it("puts an evening sale on the local day, not the UTC day", () => {
    // 8 pm in Managua on March 5 is already March 6 in UTC.
    const evening = new Date("2026-03-06T02:00:00Z");
    expect(dayKey(evening, TZ)).toBe("2026-03-05");
    expect(dayKey(evening, "UTC")).toBe("2026-03-06");
  });

  it("uses local months, so a sale just after midnight UTC on the 1st still belongs to the previous month", () => {
    expect(monthKey(new Date("2026-04-01T03:00:00Z"), TZ)).toBe("2026-03");
  });

  it("uses ISO weeks, including the year boundary", () => {
    expect(isoWeekKey(new Date("2026-12-12T16:00:00Z"), TZ)).toBe("2026-W50");
    expect(isoWeekKey(new Date("2021-01-03T16:00:00Z"), TZ)).toBe("2020-W53");
    expect(isoWeekKey(new Date("2024-12-30T16:00:00Z"), TZ)).toBe("2025-W01");
  });
});

describe("groupSales", () => {
  it("sums totals per period, counts orders and sorts by period", () => {
    const buckets = groupSales(
      [
        { createdAt: new Date("2026-03-06T16:00:00Z"), total: 10.1 },
        { createdAt: new Date("2026-03-05T16:00:00Z"), total: 5 },
        { createdAt: new Date("2026-03-06T20:00:00Z"), total: 0.2 },
      ],
      (date) => dayKey(date, TZ),
    );
    expect(buckets).toEqual([
      { period: "2026-03-05", total: 5, orders: 1 },
      { period: "2026-03-06", total: 10.3, orders: 2 },
    ]);
  });
});

describe("biweekly report", () => {
  it("covers the last 15 local days, today included", () => {
    // 11 pm in Managua on Dec 12 is Dec 13 in UTC, but the report must still end on the 12th.
    const { from, to, end } = reportWindow(new Date("2026-12-13T05:00:00Z"), TZ);
    expect(from.toISOString()).toBe("2026-11-28T06:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-12T06:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-13T06:00:00.000Z");
  });

  it("totals sales, units and the per-product share, in córdobas", () => {
    const window = reportWindow(new Date("2026-12-12T16:00:00Z"), TZ);
    const report = buildReport(
      [
        {
          createdAt: new Date("2026-12-10T16:00:00Z"),
          total: 300,
          items: [
            { productName: "Ring", quantity: 1, subtotalNio: 100 },
            { productName: "Watch", quantity: 3, subtotalNio: 200 },
          ],
        },
        {
          createdAt: new Date("2026-12-11T16:00:00Z"),
          total: 150,
          items: [{ productName: "Ring", quantity: 1, subtotalNio: 150 }],
        },
      ],
      window,
      "RQ-1",
      7,
      TZ,
    );

    expect(report.currency).toBe("NIO");
    expect(report.totalSales).toBe(450);
    expect(report.unitsSold).toBe(5);
    expect(report.ordersProcessed).toBe(2);
    expect(report.dailyAverage).toBe(30);
    expect(report.dailySales.map((day) => day.totalSales)).toEqual([300, 150]);
    expect(report.productBreakdown).toEqual([
      { productName: "Watch", quantitySold: 3, totalAmount: 200, percentage: 60 },
      { productName: "Ring", quantitySold: 2, totalAmount: 250, percentage: 40 },
    ]);
  });

  it("handles a window without orders", () => {
    const report = buildReport([], reportWindow(new Date("2026-12-12T16:00:00Z"), TZ), "RQ-2", 1, TZ);
    expect(report).toMatchObject({ totalSales: 0, unitsSold: 0, dailyAverage: 0, productBreakdown: [] });
  });
});

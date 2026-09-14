import { describe, expect, it } from "vitest";
import { getPublishingWeek } from "./week";

describe("getPublishingWeek", () => {
  it("calculates the September 14, 2026 publishing week", () => {
    const result = getPublishingWeek(new Date(2026, 8, 14, 12));
    expect(result.week).toBe("2026-W38");
    expect(result.dates.Monday).toBe("2026-09-14");
    expect(result.dates.Friday).toBe("2026-09-18");
  });
  it("keeps Sunday in the week that just ended", () => {
    expect(getPublishingWeek(new Date(2026, 8, 20, 12)).dates.Monday).toBe("2026-09-14");
  });
});

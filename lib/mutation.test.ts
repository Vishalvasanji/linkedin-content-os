import { describe, expect, it } from "vitest";
import { contentIdFor } from "./mutation";

describe("contentIdFor", () => {
  it("derives the Master Content Index key from canonical week and day data", () => {
    expect(contentIdFor({
      id: "drive-file-id",
      fileId: "drive-file-id",
      week: "2026-W38",
      day: "Monday"
    })).toBe("2026-W38-MON");
  });

  it("preserves an explicit content ID returned by the connector", () => {
    expect(contentIdFor({
      id: "2026-W38-MON",
      fileId: "drive-file-id",
      week: "2026-W38",
      day: "Monday"
    })).toBe("2026-W38-MON");
  });
});

it("assigns distinct weekend fallback IDs", () => {
  const item = {id:"doc", fileId:"doc", week:"2026-W53"};
  expect(contentIdFor({...item,day:"Saturday"})).toBe("2026-W53-SAT");
  expect(contentIdFor({...item,day:"Sunday"})).toBe("2026-W53-SUN");
});

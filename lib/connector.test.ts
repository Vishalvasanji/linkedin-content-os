import { describe, expect, it } from "vitest";
import { normalizeItem, normalizeList } from "./connector";

describe("connector normalization", () => {
  it("normalizes snake-case Drive records", () => {
    expect(normalizeItem({ data: { content_id: "2026-W38-MON", drive_file_id: "file-1", title: "2026-09-14 — Monday Housing News Roundup — Review Package", week_of: "2026-W38", publication_date: "09/14/26", day: "Monday", status: "Ready for Review", content_category: "News Roundup", body: "Post body", updated_at: "2026-09-13T15:14:37.066Z" } })).toMatchObject({ id: "2026-W38-MON", fileId: "file-1", plannedDate: "2026-09-14", status: "Ready for Review" });
  });
  it("drops malformed records", () => { expect(normalizeList({ data: { items: [{ id: "bad" }] } })).toEqual([]); });
  it("drops index-only seed rows without a canonical Drive file ID", () => {
    expect(normalizeList({ data: { items: [{ id: "2026-W37-TUE", title: "2026-09-08 — Tuesday POV", week: "2026-W37", day: "Tuesday", status: "Approved" }] } })).toEqual([]);
  });
});

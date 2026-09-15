import { describe, expect, it } from "vitest";
import { mergeItems } from "./sync";
import type { ContentItem } from "./types";

const item: ContentItem = {
  id: "file-1",
  fileId: "file-1",
  title: "Review Package",
  week: "2026-W38",
  day: "Monday",
  plannedDate: "2026-09-14",
  status: "Approved",
  category: "Housing News Roundup",
  finalPost: "Post",
  reviewPackageUrl: "https://docs.google.com/document/d/file-1/edit",
  updatedAt: "2026-09-14T19:30:10.290Z"
};

describe("mergeItems", () => {
  it("removes a Drive item reported as deleted by incremental sync", () => {
    expect(mergeItems([item], [], new Set(["file-1"]))).toEqual([]);
  });

  it("merges canonical Drive updates by file ID", () => {
    const updated = { ...item, status: "Ready for Review" as const };
    expect(mergeItems([item], [updated])).toEqual([updated]);
  });
});

import { describe, expect, it } from "vitest";
import { normalizeItem, normalizeList, normalizeStatus } from "./connector";

describe("connector normalization", () => {
  it("normalizes snake-case Drive records", () => {
    expect(normalizeItem({ data: { content_id: "2026-W38-MON", drive_file_id: "file-1", title: "2026-09-14 — Monday Housing News Roundup — Review Package", week_of: "2026-W38", publication_date: "09/14/26", day: "Monday", status: "Ready for Review", content_category: "News Roundup", body: "Post body", updated_at: "2026-09-13T15:14:37.066Z" } })).toMatchObject({ id: "2026-W38-MON", fileId: "file-1", plannedDate: "2026-09-14", status: "Ready for Review" });
  });
  it("drops malformed records", () => { expect(normalizeList({ data: { items: [{ id: "bad" }] } })).toEqual([]); });
  it("drops index-only seed rows without a canonical Drive file ID", () => {
    expect(normalizeList({ data: { items: [{ id: "2026-W37-TUE", title: "2026-09-08 — Tuesday POV", week: "2026-W37", day: "Tuesday", status: "Approved" }] } })).toEqual([]);
  });
  it("normalizes Drive file listings and parses status from document text", () => {
    expect(normalizeItem({ success: true, id: "drive-file-1", name: "2026-09-14 — Monday Housing News Roundup — Review Package", content: "Status: Ready for Review (not approved)\n\nFinal LinkedIn Post\nThe canonical post.\n\nSelected Developments", updatedAt: "2026-09-14T10:00:00.000Z", url: "https://docs.google.com/document/d/drive-file-1/edit" })).toMatchObject({ id: "drive-file-1", fileId: "drive-file-1", status: "Ready for Review", finalPost: "The canonical post." });
  });
  it("normalizes the established connector status response", () => {
    expect(normalizeStatus({ success: true, connected: true, syncedAt: "2026-09-14T10:00:00.000Z", folders: { contentBrain: { itemCount: 8 }, workingAssets: { itemCount: 1 }, video: { itemCount: 2 }, published: { itemCount: 3 } } })).toEqual({ healthy: true, lastSync: "2026-09-14T10:00:00.000Z", counts: { contentBrain: 8, workingAssets: 1, video: 2, published: 3 }, message: "" });
  });
});

it("reads dated editorial packages without publishing internal notes", () => {
  const item = normalizeItem({fileId:"doc", title:"2026-10-30 — Operator's Notebook — Gate 1 Review",
    content:"STATUS: READY FOR REVIEW — written copy only\nFINAL WRITTEN POST — GATE 1\n\nCopy.\n\nMEDIA CONCEPT — DIRECTION ONLY\nPrivate notes"});
  expect(item).toMatchObject({day:"Friday",status:"Ready for Review", finalPost:"Copy."});
});
it("holds a package with no recognizable copy section", () => {
  expect(normalizeItem({fileId:"doc",title:"2026-10-30 — Test",content:"Content ID: 123\nAgent notes"})?.finalPost).toBe("");
});

it("extracts the proposed LinkedIn copy without editorial metadata", () => {
  const doc = {fileId:"doc",title:"2026-10-28 — Deal Spotlight",content:"Content ID: LINKEDIN-2026-10-28-WED\nStatus: Ready for Review (NOT approved)\nFINAL PROPOSED LINKEDIN COPY — GATE 1\n\nText here.\n\nPROJECT FACT SHEET\nInternal only"};
  expect(normalizeItem(doc)).toMatchObject({id:"LINKEDIN-2026-10-28-WED",day:"Wednesday",finalPost:"Text here."});
});

it("loads weekend review packages without weekday themes or internal notes", () => {
  const content = "Status: Ready for Review\nFinal LinkedIn Post\n\nDraft copy.\n\nReview Notes\nPrivate sources";
  const weekend = normalizeList({items: [
    { fileId:"sat", title:"2027-01-02 — AI — Gate 1 Review", content },
    { fileId:"sun", title:"2027-01-03 — Friday costs — Gate 1 Review", content }
  ]});
  expect(weekend).toMatchObject([
    {day:"Saturday", week:"2026-W53", finalPost:"Draft copy."},
    {day:"Sunday", week:"2026-W53", finalPost:"Draft copy."}
  ]);
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { contentIdFor, mutate } from "./mutation";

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

describe("Sheet review snapshots", () => {
  const original = {id:"doc", fileId:"doc", title:"2027-01-02 — Review", status:"Ready for Review",
    finalPost:"Initial copy", updatedAt:"2027-01-02T10:00:00Z"};
  const approved = {...original, status:"Approved", updatedAt:"2027-01-02T11:00:00Z"};
  function request(extra = {}) {
    return new Request("https://review.test/api/content/approve", {
      method:"POST", headers:{origin:"https://review.test", "Content-Type":"application/json"},
      body:JSON.stringify({fileId:"doc", expectedUpdatedAt:original.updatedAt, expectedPost:original.finalPost, ...extra})
    });
  }
  function stub(before = original, after = approved) {
    vi.stubEnv("CONTENT_INDEX_URL", "https://drive.test/");
    vi.stubEnv("CONTENT_INDEX_SECRET", "test");
    const mock = vi.fn().mockResolvedValueOnce(Response.json({source:"Content Index",data:before}))
      .mockResolvedValueOnce(Response.json({source:"Content Index",data:after}));
    vi.stubGlobal("fetch",mock);
    return mock;
  }
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("confirms the approved version and its exact post", async () => {
    stub();
    const response = await mutate(request(), "approvePost");
    expect((await response.json()).data).toMatchObject({finalPost:original.finalPost,status:"Approved"});
  });
  it("refuses stale visible copy before writing even if timestamps match", async () => {
    const mock = stub();
    await expect(mutate(request({expectedPost:"Previous copy"}),"approvePost")).rejects.toMatchObject({code:"NOT_READY"});
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it.each(["Approved","Rejected"])("locks %s copy", async status => {
    const mock = stub({...original,status});
    await expect(mutate(request({finalPost:"Replacement"}),"updatePost")).rejects.toMatchObject({code:"LOCKED_COPY"});
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it.each([{status:"Ready for Review"}, {fileId:"other",id:"other"}, {finalPost:"Changed"}])(
    "rejects inconsistent approval readback %j", async patch => {
      stub(original,{...approved,...patch});
      await expect(mutate(request(),"approvePost")).rejects.toMatchObject({code:"UNVERIFIED_COPY"});
    });
  it("keeps Final Post literal including heading-like text", async () => {
    const finalPost = "Opening.\n\nResearch takes time.\nReview Notes\nAnother paragraph.";
    stub({...original,finalPost},{...approved,finalPost});
    const response = await mutate(request({expectedPost:finalPost}), "approvePost");
    expect((await response.json()).data.finalPost).toEqual(finalPost);
  });
});

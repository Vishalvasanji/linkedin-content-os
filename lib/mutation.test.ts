import { beforeEach, describe, expect, it, vi } from "vitest";

const { callConnector, generateRemix } = vi.hoisted(() => ({ callConnector: vi.fn(), generateRemix: vi.fn() }));

vi.mock("./connector", () => ({
  callConnector,
  normalizeItem: (value: unknown) => value,
  ConnectorError: class ConnectorError extends Error {
    constructor(message: string, public status = 502, public code = "CONNECTOR_ERROR") { super(message); }
  }
}));
vi.mock("./remix", () => ({ generateRemix }));

import { mutate } from "./mutation";

describe("mutation payloads", () => {
  beforeEach(() => { callConnector.mockReset(); generateRemix.mockReset(); });

  it("re-reads canonical content before sending a remix", async () => {
    const source = { fileId: "file-1", finalPost: "Canonical post", updatedAt: "2026-09-14T18:00:00.000Z" };
    const remixed = { ...source, finalPost: "Remixed post", updatedAt: "2026-09-14T18:01:00.000Z" };
    generateRemix.mockResolvedValue("Remixed post");
    callConnector.mockResolvedValueOnce(source).mockResolvedValueOnce({ success: true }).mockResolvedValueOnce(remixed);

    const response = await mutate(new Request("http://localhost/api/content/remix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId: "file-1", expectedUpdatedAt: source.updatedAt, instructions: "Change the structure" })
    }), "remixPost");

    expect(callConnector).toHaveBeenNthCalledWith(2, "remixPost", expect.objectContaining({
      method: "POST",
      body: expect.objectContaining({ content: "Remixed post", finalPost: "Remixed post", instructions: "Change the structure", expectedUpdatedAt: source.updatedAt })
    }));
    expect(generateRemix).toHaveBeenCalledWith("Canonical post", "Change the structure");
    expect(await response.json()).toEqual({ success: true, data: remixed });
  });
});

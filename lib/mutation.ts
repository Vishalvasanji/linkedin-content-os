import { callConnector, normalizeItem, ConnectorError } from "./connector";
import { readJson, requiredString, success } from "./api";
import type { ContentItem } from "./types";

const DAY_CODES: Record<ContentItem["day"], string> = {
  Monday: "MON",
  Tuesday: "TUE",
  Wednesday: "WED",
  Thursday: "THU",
  Friday: "FRI",
  Saturday: "SAT",
  Sunday: "SUN"
};

export function contentIdFor(item: Pick<ContentItem, "id" | "fileId" | "week" | "day">): string {
  return item.id !== item.fileId ? item.id : `${item.week}-${DAY_CODES[item.day]}`;
}

export async function mutate(request: Request, action: "updatePost" | "approvePost" | "rejectPost") {
  if (request.headers.get("origin") !== new URL(request.url).origin) throw new ConnectorError("Open the review page before editing.", 403, "INVALID_ORIGIN");
  const body = await readJson(request);
  const fileId = requiredString(body, "fileId", 256);
  const expectedUpdatedAt = requiredString(body, "expectedUpdatedAt", 256);
  const current = normalizeItem(await callConnector("file", { params: { id: fileId, fileId } }));
  if (!current) throw new ConnectorError("The Drive file could not be read before updating it.", 502, "MALFORMED_RESPONSE");
  if (current.fileId !== fileId || current.updatedAt !== expectedUpdatedAt || current.updatedAt === new Date(0).toISOString())
    throw new ConnectorError("Draft changed. Refresh before continuing.",409,"CONFLICT");
  if (current.status === "Approved" || current.status === "Published")
    throw new ConnectorError("This version is locked. Start a separate revision.", 409, "LOCKED_COPY");
  if (action === "approvePost" && (current.status !== "Ready for Review" || !current.finalPost.trim() ||
      current.finalPost.length > 3000 || body.expectedPost !== current.finalPost))
    throw new ConnectorError("Check this draft before approving.",409,"NOT_READY");
  const outgoing: Record<string, unknown> = {
    fileId,
    id: fileId,
    contentId: contentIdFor(current),
    expectedUpdatedAt
  };
  if (action === "updatePost") outgoing.finalPost = outgoing.body = outgoing.content = requiredString(body, "finalPost");
  if (action === "rejectPost" && typeof body.reason === "string") outgoing.reason = body.reason.trim().slice(0, 4000);
  await callConnector(action, { method: "POST", body: outgoing, retry: false });
  const canonical = normalizeItem(await callConnector("file", { params: { id: fileId, fileId } }));
  if (!canonical) throw new ConnectorError("The updated Drive file could not be re-read.", 502, "MALFORMED_RESPONSE");
  const expectedStatus = action === "approvePost" ? "Approved" : action === "rejectPost" ? "Rejected" : "Ready for Review";
  const expectedPost = action === "updatePost" ? outgoing.finalPost : current.finalPost;
  if (canonical.fileId !== fileId || contentIdFor(canonical) !== contentIdFor(current) ||
      canonical.status !== expectedStatus || canonical.finalPost !== expectedPost ||
      canonical.updatedAt === new Date(0).toISOString())
    throw new ConnectorError("Could not verify this version. Check the saved Drive copy before continuing.", 409, "UNVERIFIED_COPY");
  return success(canonical);
}

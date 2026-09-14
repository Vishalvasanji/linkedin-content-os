import { callConnector, normalizeItem, ConnectorError } from "./connector";
import { readJson, requiredString, success } from "./api";

export async function mutate(request: Request, action: "updatePost" | "approvePost" | "rejectPost" | "remixPost") {
  const body = await readJson(request);
  const fileId = requiredString(body, "fileId", 256);
  const expectedUpdatedAt = requiredString(body, "expectedUpdatedAt", 256);
  const outgoing: Record<string, unknown> = { fileId, id: fileId, expectedUpdatedAt };
  if (action === "updatePost") outgoing.finalPost = outgoing.body = outgoing.content = requiredString(body, "finalPost");
  if (action === "remixPost") outgoing.instructions = outgoing.remixInstruction = requiredString(body, "instructions", 4000);
  if (action === "rejectPost" && typeof body.reason === "string") outgoing.reason = body.reason.trim().slice(0, 4000);
  await callConnector(action, { method: "POST", body: outgoing, retry: false });
  const canonical = normalizeItem(await callConnector("file", { params: { id: fileId, fileId } }));
  if (!canonical) throw new ConnectorError("The updated Drive file could not be re-read.", 502, "MALFORMED_RESPONSE");
  return success(canonical);
}

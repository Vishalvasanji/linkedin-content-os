import { callConnector, normalizeItem, ConnectorError } from "./connector";
import { readJson, requiredString, success } from "./api";
import { generateRemix } from "./remix";

export async function mutate(request: Request, action: "updatePost" | "approvePost" | "rejectPost" | "remixPost") {
  const body = await readJson(request);
  const fileId = requiredString(body, "fileId", 256);
  const expectedUpdatedAt = requiredString(body, "expectedUpdatedAt", 256);
  const outgoing: Record<string, unknown> = { fileId, id: fileId, expectedUpdatedAt };
  if (action === "updatePost") outgoing.finalPost = outgoing.body = outgoing.content = requiredString(body, "finalPost");
  if (action === "remixPost") {
    const instructions = requiredString(body, "instructions", 4000);
    const source = normalizeItem(await callConnector("file", { params: { id: fileId, fileId } }));
    if (!source?.finalPost) throw new ConnectorError("The canonical Drive post could not be loaded for remixing.", 502, "MALFORMED_RESPONSE");
    outgoing.instructions = outgoing.remixInstruction = outgoing.instruction = instructions;
    outgoing.content = outgoing.finalPost = await generateRemix(source.finalPost, instructions);
  }
  if (action === "rejectPost" && typeof body.reason === "string") outgoing.reason = body.reason.trim().slice(0, 4000);
  await callConnector(action, { method: "POST", body: outgoing, retry: false });
  const canonical = normalizeItem(await callConnector("file", { params: { id: fileId, fileId } }));
  if (!canonical) throw new ConnectorError("The updated Drive file could not be re-read.", 502, "MALFORMED_RESPONSE");
  return success(canonical);
}
